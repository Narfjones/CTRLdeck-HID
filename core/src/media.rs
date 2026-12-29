//! Cross-platform Now Playing (Windows GSMTC) and Discord Voice / Screen Share monitor.
//!
//! Runs on a lightweight, normal-priority background thread so it never blocks the
//! HID hot path, WASAPI audio thread, or Tauri UI thread.

use parking_lot::RwLock;
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const WINDOWS_TO_UNIX_EPOCH_100NS: i64 = 116_444_736_000_000_000;

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct NowPlayingInfo {
    /// True when any media session is active (playing or paused) with track metadata.
    pub active: bool,
    /// True when media is actively playing (false when paused/stopped).
    pub playing: bool,
    /// Track or video title.
    pub title: String,
    /// Artist, creator, or channel name.
    pub artist: String,
    /// Album title (optional).
    pub album: String,
    /// Friendly source app name (e.g. "Spotify", "Chrome", "Edge", "VLC").
    pub source_app: String,
    /// Current playback position in milliseconds.
    pub position_ms: u64,
    /// Total track duration in milliseconds (0 for live streams).
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct DiscordStatus {
    /// True when the Discord desktop application is detected running.
    pub running: bool,
    /// True when connected to a Discord voice channel or call.
    pub in_voice: bool,
    /// Name of the Discord server (guild), if detected.
    pub server_name: String,
    /// Name of the active Discord voice channel, if detected.
    pub channel_name: String,
    /// True when Discord screen sharing (Go Live) is active.
    pub screen_sharing: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MediaTransportAction {
    PlayPause,
    Next,
    Prev,
}

#[derive(Debug, Clone)]
struct AnchoredNowPlaying {
    info: NowPlayingInfo,
    captured_at: Instant,
    playback_rate: f64,
}

impl Default for AnchoredNowPlaying {
    fn default() -> Self {
        Self {
            info: NowPlayingInfo::default(),
            captured_at: Instant::now(),
            playback_rate: 1.0,
        }
    }
}

fn clamp_playback_rate(rate: f64) -> f64 {
    if rate.is_finite() && rate > 0.0 {
        rate.clamp(0.25, 4.0)
    } else {
        1.0
    }
}

/// Current UTC timestamp in Windows FILETIME / WinRT DateTime units (100-ns ticks since 1601-01-01).
pub fn current_windows_time_100ns() -> i64 {
    let unix = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    WINDOWS_TO_UNIX_EPOCH_100NS
        .saturating_add((unix.as_secs() as i64).saturating_mul(10_000_000))
        .saturating_add((unix.subsec_nanos() as i64) / 100)
}

/// Compute the live playback position in milliseconds from a Windows GSMTC timeline snapshot.
/// Windows media sessions only push `Position` on play/pause/seek and expect consumers to
/// advance from `LastUpdatedTime` using `PlaybackRate` while playing.
pub fn compute_live_position_ms(
    reported_pos_ms: u64,
    duration_ms: u64,
    last_updated_100ns: i64,
    now_100ns: i64,
    playing: bool,
    playback_rate: f64,
) -> u64 {
    let mut pos = reported_pos_ms;
    if playing && last_updated_100ns > 0 && now_100ns > last_updated_100ns {
        let elapsed_ms = ((now_100ns - last_updated_100ns) / 10_000) as f64;
        // Ignore obviously bogus or day-old stale timestamps
        if elapsed_ms < 86_400_000.0 {
            let rate = clamp_playback_rate(playback_rate);
            pos = pos.saturating_add((elapsed_ms * rate).round() as u64);
        }
    }
    if duration_ms > 0 {
        pos.min(duration_ms)
    } else {
        pos
    }
}

pub struct MediaDiscordMonitor {
    now_playing: Arc<RwLock<AnchoredNowPlaying>>,
    discord: Arc<RwLock<DiscordStatus>>,
    shutdown: Arc<AtomicBool>,
}

impl MediaDiscordMonitor {
    pub fn new() -> Self {
        Self {
            now_playing: Arc::new(RwLock::new(AnchoredNowPlaying::default())),
            discord: Arc::new(RwLock::new(DiscordStatus::default())),
            shutdown: Arc::new(AtomicBool::new(false)),
        }
    }

    pub fn start(&self) {
        let np = Arc::clone(&self.now_playing);
        let dc = Arc::clone(&self.discord);
        let shutdown = Arc::clone(&self.shutdown);

        let _ = thread::Builder::new()
            .name("pulsedeck-media-discord".into())
            .spawn(move || {
                run_monitor_loop(np, dc, shutdown);
            });
    }

    pub fn stop(&self) {
        self.shutdown.store(true, Ordering::SeqCst);
    }

    pub fn now_playing(&self) -> NowPlayingInfo {
        let guard = self.now_playing.read();
        let mut info = guard.info.clone();
        if info.active && info.playing {
            let elapsed_ms = guard.captured_at.elapsed().as_millis() as f64;
            let rate = clamp_playback_rate(guard.playback_rate);
            let live = info
                .position_ms
                .saturating_add((elapsed_ms * rate).round() as u64);
            info.position_ms = if info.duration_ms > 0 {
                live.min(info.duration_ms)
            } else {
                live
            };
        }
        info
    }

    pub fn discord(&self) -> DiscordStatus {
        self.discord.read().clone()
    }

    pub fn transport(&self, action: MediaTransportAction) {
        send_transport_command(action);
    }
}

/// Convert a Windows AUMID / executable name (e.g. `SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify`
/// or `chrome.exe`) into a short user-friendly source label.
pub fn friendly_source_name(raw_id: &str) -> String {
    let trimmed = raw_id.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let lower = trimmed.to_ascii_lowercase();
    if lower.contains("spotify") {
        return "Spotify".into();
    }
    if lower.contains("chrome") {
        return "Chrome".into();
    }
    if lower.contains("msedge") || lower.contains("edge") {
        return "Edge".into();
    }
    if lower.contains("firefox") || lower == "308046b0af4a39cb" {
        return "Firefox".into();
    }
    if lower.contains("brave") {
        return "Brave".into();
    }
    if lower.contains("opera") {
        return "Opera".into();
    }
    if lower.contains("vivaldi") {
        return "Vivaldi".into();
    }
    if lower.contains("applemusic") || lower.contains("itunes") {
        return "Apple Music".into();
    }
    if lower.contains("tidal") {
        return "Tidal".into();
    }
    if lower.contains("vlc") {
        return "VLC".into();
    }
    if lower.contains("foobar") {
        return "foobar2000".into();
    }
    if lower.contains("musicbee") {
        return "MusicBee".into();
    }
    if lower.contains("winamp") {
        return "Winamp".into();
    }
    if lower.contains("zune") || lower.contains("mediaplayer") {
        return "Media Player".into();
    }
    if lower.contains("discord") {
        return "Discord".into();
    }

    // Generic cleanup: strip `!App`, package hash `_...`, path, and `.exe`
    let before_bang = trimmed.split('!').next().unwrap_or(trimmed);
    let base = before_bang
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or(before_bang);
    let no_hash = base.split('_').next().unwrap_or(base);
    let no_ext = no_hash
        .strip_suffix(".exe")
        .or_else(|| no_hash.strip_suffix(".EXE"))
        .unwrap_or(no_hash);
    let leaf = no_ext.rsplit('.').next().unwrap_or(no_ext);
    let mut chars = leaf.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
        None => String::new(),
    }
}

/// Parse Discord's bottom-left voice link text (`"Channel Name / Server Name"`).
pub fn parse_discord_voice_pair(text: &str) -> Option<(String, String)> {
    let trimmed = text.trim();
    if trimmed.is_empty()
        || trimmed.contains("http://")
        || trimmed.contains("https://")
        || trimmed.len() > 140
    {
        return None;
    }
    let (left, right) = trimmed.split_once(" / ")?;
    let channel = left.trim();
    let server = right.trim();
    if channel.is_empty() || server.is_empty() {
        return None;
    }
    Some((channel.to_string(), server.to_string()))
}

/// Fallback parser for Discord's main window title (`"• Discord | #general | My Server"`).
pub fn parse_discord_window_title(title: &str) -> (String, String) {
    let cleaned = title.trim().trim_start_matches('•').trim();
    let parts: Vec<&str> = cleaned
        .split(" | ")
        .map(|s| s.trim())
        .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("discord"))
        .collect();
    match parts.as_slice() {
        [channel, server, ..] => (
            channel.trim_start_matches('#').to_string(),
            (*server).to_string(),
        ),
        [only] => (only.trim_start_matches('#').to_string(), String::new()),
        _ => (String::new(), String::new()),
    }
}

#[cfg(target_os = "windows")]
struct PolledMediaSample {
    info: NowPlayingInfo,
    raw_pos_ms: u64,
    last_updated_100ns: i64,
    playback_rate: f64,
}

#[cfg(target_os = "windows")]
fn run_monitor_loop(
    now_playing: Arc<RwLock<AnchoredNowPlaying>>,
    discord: Arc<RwLock<DiscordStatus>>,
    shutdown: Arc<AtomicBool>,
) {
    use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};

    unsafe {
        let com_ok = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        let mut tick: u32 = 0;
        let mut prev_fallback_sig: Option<(String, String, u64, u64)> = None;
        let mut fallback_anchor = Instant::now();

        while !shutdown.load(Ordering::Relaxed) {
            let anchored = match poll_windows_gsmtc() {
                Some(mut sample) => {
                    let now_inst = Instant::now();
                    if sample.info.playing {
                        if sample.last_updated_100ns > 0 {
                            sample.info.position_ms = compute_live_position_ms(
                                sample.raw_pos_ms,
                                sample.info.duration_ms,
                                sample.last_updated_100ns,
                                current_windows_time_100ns(),
                                true,
                                sample.playback_rate,
                            );
                            prev_fallback_sig = None;
                        } else {
                            // Fallback for media apps that leave LastUpdatedTime unset (0)
                            let sig = (
                                sample.info.title.clone(),
                                sample.info.artist.clone(),
                                sample.raw_pos_ms,
                                sample.info.duration_ms,
                            );
                            if prev_fallback_sig.as_ref() != Some(&sig) {
                                prev_fallback_sig = Some(sig);
                                fallback_anchor = now_inst;
                            }
                            let elapsed_ms = fallback_anchor.elapsed().as_millis() as f64;
                            let rate = clamp_playback_rate(sample.playback_rate);
                            let live = sample
                                .raw_pos_ms
                                .saturating_add((elapsed_ms * rate).round() as u64);
                            sample.info.position_ms = if sample.info.duration_ms > 0 {
                                live.min(sample.info.duration_ms)
                            } else {
                                live
                            };
                        }
                    } else {
                        prev_fallback_sig = None;
                    }

                    AnchoredNowPlaying {
                        info: sample.info,
                        captured_at: now_inst,
                        playback_rate: sample.playback_rate,
                    }
                }
                None => {
                    prev_fallback_sig = None;
                    AnchoredNowPlaying::default()
                }
            };
            *now_playing.write() = anchored;

            // Poll Discord UI Automation every ~1.6s (2 ticks) to stay ultra-lightweight
            if tick % 2 == 0 {
                let dc = poll_windows_discord();
                *discord.write() = dc;
            }
            tick = tick.wrapping_add(1);

            for _ in 0..8 {
                if shutdown.load(Ordering::Relaxed) {
                    break;
                }
                thread::sleep(Duration::from_millis(100));
            }
        }

        if com_ok {
            CoUninitialize();
        }
    }
}

#[cfg(target_os = "windows")]
fn poll_windows_gsmtc() -> Option<PolledMediaSample> {
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSessionManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus,
    };

    let mgr = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .ok()?
        .get()
        .ok()?;

    // Prefer an actively playing session; otherwise fall back to Windows' current session.
    let mut chosen = mgr.GetCurrentSession().ok();
    if let Ok(sessions) = mgr.GetSessions() {
        let count = sessions.Size().unwrap_or(0);
        let current_is_playing = chosen
            .as_ref()
            .and_then(|s| s.GetPlaybackInfo().ok())
            .and_then(|p| p.PlaybackStatus().ok())
            == Some(GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing);

        if !current_is_playing {
            for i in 0..count {
                if let Ok(sess) = sessions.GetAt(i) {
                    if let Ok(info) = sess.GetPlaybackInfo() {
                        if info.PlaybackStatus().ok()
                            == Some(GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
                        {
                            chosen = Some(sess);
                            break;
                        }
                    }
                }
            }
        }
    }

    let session = chosen?;
    let props = session.TryGetMediaPropertiesAsync().ok()?.get().ok()?;
    let title = props.Title().map(|s| s.to_string()).unwrap_or_default();
    let artist = props.Artist().map(|s| s.to_string()).unwrap_or_default();
    let album = props.AlbumTitle().map(|s| s.to_string()).unwrap_or_default();

    if title.trim().is_empty() && artist.trim().is_empty() {
        return None;
    }

    let playback_info = session.GetPlaybackInfo().ok();
    let playback_status = playback_info
        .as_ref()
        .and_then(|p| p.PlaybackStatus().ok())
        .unwrap_or(GlobalSystemMediaTransportControlsSessionPlaybackStatus::Closed);
    let playback_rate = playback_info
        .as_ref()
        .and_then(|p| p.PlaybackRate().ok())
        .and_then(|r| r.Value().ok())
        .map(clamp_playback_rate)
        .unwrap_or(1.0);

    let playing = playback_status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing;
    let source_raw = session
        .SourceAppUserModelId()
        .map(|s| s.to_string())
        .unwrap_or_default();

    let (raw_pos_ms, duration_ms, last_updated_100ns) = session
        .GetTimelineProperties()
        .ok()
        .map(|tl| {
            let pos = tl
                .Position()
                .map(|t| (t.Duration / 10_000).max(0) as u64)
                .unwrap_or(0);
            let dur = tl
                .EndTime()
                .map(|t| (t.Duration / 10_000).max(0) as u64)
                .unwrap_or(0);
            let updated = tl
                .LastUpdatedTime()
                .map(|dt| dt.UniversalTime)
                .unwrap_or(0);
            (pos, dur, updated)
        })
        .unwrap_or((0, 0, 0));

    Some(PolledMediaSample {
        info: NowPlayingInfo {
            active: true,
            playing,
            title,
            artist,
            album,
            source_app: friendly_source_name(&source_raw),
            position_ms: raw_pos_ms,
            duration_ms,
        },
        raw_pos_ms,
        last_updated_100ns,
        playback_rate,
    })
}

#[cfg(target_os = "windows")]
unsafe fn poll_windows_discord() -> DiscordStatus {
    use windows::core::{PWSTR, VARIANT};
    use windows::Win32::Foundation::{CloseHandle, BOOL, HANDLE, HWND, LPARAM};
    use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_ALL};
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::Accessibility::{
        CUIAutomation, IUIAutomation, TreeScope_Descendants, UIA_ButtonControlTypeId,
        UIA_ControlTypePropertyId, UIA_HyperlinkControlTypeId,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible,
    };

    struct DiscordWindowHit {
        hwnd: HWND,
        title: String,
    }

    unsafe extern "system" fn enum_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 {
            return BOOL(1);
        }
        let Ok(handle): windows::core::Result<HANDLE> =
            OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid)
        else {
            return BOOL(1);
        };
        let mut path_buf = [0u16; 260];
        let mut len = path_buf.len() as u32;
        let ok = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(path_buf.as_mut_ptr()),
            &mut len,
        )
        .is_ok();
        let _ = CloseHandle(handle);
        if !ok || len == 0 {
            return BOOL(1);
        }
        let full = String::from_utf16_lossy(&path_buf[..len as usize]);
        let exe = full.rsplit(['\\', '/']).next().unwrap_or("");
        if exe.eq_ignore_ascii_case("discord.exe")
            || exe.eq_ignore_ascii_case("discordptb.exe")
            || exe.eq_ignore_ascii_case("discordcanary.exe")
        {
            let mut title_buf = [0u16; 256];
            let tlen = GetWindowTextW(hwnd, &mut title_buf);
            let title = if tlen > 0 {
                String::from_utf16_lossy(&title_buf[..tlen as usize])
            } else {
                String::new()
            };
            if !title.is_empty() {
                let hits = &mut *(lparam.0 as *mut Vec<DiscordWindowHit>);
                hits.push(DiscordWindowHit { hwnd, title });
            }
        }
        BOOL(1)
    }

    let mut hits: Vec<DiscordWindowHit> = Vec::new();
    let _ = EnumWindows(Some(enum_cb), LPARAM(&mut hits as *mut _ as isize));

    if hits.is_empty() {
        return DiscordStatus::default();
    }

    let mut status = DiscordStatus {
        running: true,
        ..Default::default()
    };

    // Detect popped-out screen share / Go Live window as an immediate signal
    for h in &hits {
        let lower = h.title.to_ascii_lowercase();
        if lower.contains("screen share") || lower.contains("go live") {
            status.screen_sharing = true;
            status.in_voice = true;
        }
    }

    // Pick the primary Discord window (longest title containing "Discord")
    let primary = hits
        .iter()
        .find(|h| h.title.to_ascii_lowercase().contains("discord"))
        .unwrap_or(&hits[0]);

    // Inspect Discord's Buttons & Hyperlinks via Windows UI Automation (zero-setup!)
    if let Ok(automation) = CoCreateInstance::<_, IUIAutomation>(&CUIAutomation, None, CLSCTX_ALL) {
        if let Ok(root) = automation.ElementFromHandle(primary.hwnd) {
            let btn_cond = automation
                .CreatePropertyCondition(
                    UIA_ControlTypePropertyId,
                    &VARIANT::from(UIA_ButtonControlTypeId.0),
                )
                .ok();
            let link_cond = automation
                .CreatePropertyCondition(
                    UIA_ControlTypePropertyId,
                    &VARIANT::from(UIA_HyperlinkControlTypeId.0),
                )
                .ok();

            let combined = match (btn_cond, link_cond) {
                (Some(b), Some(l)) => automation.CreateOrCondition(&b, &l).ok(),
                (Some(b), None) => Some(b),
                (None, Some(l)) => Some(l),
                (None, None) => None,
            };

            if let Some(cond) = combined {
                if let Ok(elements) = root.FindAll(TreeScope_Descendants, &cond) {
                    let count = elements.Length().unwrap_or(0).min(600);
                    let mut voice_pair: Option<(String, String)> = None;

                    for i in 0..count {
                        let Ok(el) = elements.GetElement(i) else {
                            continue;
                        };
                        let Ok(bstr) = el.CurrentName() else {
                            continue;
                        };
                        let name = bstr.to_string();
                        let trimmed = name.trim();
                        if trimmed.is_empty() {
                            continue;
                        }
                        let lower = trimmed.to_ascii_lowercase();

                        if lower == "disconnect"
                            || lower == "voice connected"
                            || lower.starts_with("voice connected")
                            || lower == "rtc connected"
                        {
                            status.in_voice = true;
                        }

                        if lower.contains("stop streaming")
                            || lower.contains("stop sharing")
                            || lower.contains("stop screen share")
                            || lower == "stream options"
                        {
                            status.screen_sharing = true;
                            status.in_voice = true;
                        }

                        if voice_pair.is_none() {
                            if let Some(pair) = parse_discord_voice_pair(trimmed) {
                                voice_pair = Some(pair);
                            }
                        }
                    }

                    if let Some((channel, server)) = voice_pair {
                        status.in_voice = true;
                        status.channel_name = channel;
                        status.server_name = server;
                    }
                }
            }
        }
    }

    // If connected to voice but UIA link wasn't labeled "Channel / Server", fall back to window title
    if status.in_voice && status.channel_name.is_empty() {
        let (ch, srv) = parse_discord_window_title(&primary.title);
        status.channel_name = ch;
        status.server_name = srv;
    }

    status
}

#[cfg(target_os = "windows")]
fn send_transport_command(action: MediaTransportAction) {
    use crate::config::{MacroAction, MediaCommand};
    use crate::macro_engine::execute_macro_action;
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSessionManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus,
    };
    use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};

    let com_ok = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED).is_ok() };

    let handled = (|| -> Option<bool> {
        let mgr = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .ok()?
            .get()
            .ok()?;
        let mut chosen = mgr.GetCurrentSession().ok();
        if let Ok(sessions) = mgr.GetSessions() {
            let count = sessions.Size().unwrap_or(0);
            for i in 0..count {
                if let Ok(sess) = sessions.GetAt(i) {
                    if sess
                        .GetPlaybackInfo()
                        .ok()
                        .and_then(|p| p.PlaybackStatus().ok())
                        == Some(GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
                    {
                        chosen = Some(sess);
                        break;
                    }
                }
            }
        }
        let session = chosen?;
        match action {
            MediaTransportAction::PlayPause => session.TryTogglePlayPauseAsync().ok()?.get().ok(),
            MediaTransportAction::Next => session.TrySkipNextAsync().ok()?.get().ok(),
            MediaTransportAction::Prev => session.TrySkipPreviousAsync().ok()?.get().ok(),
        }
    })()
    .unwrap_or(false);

    if com_ok {
        unsafe {
            CoUninitialize();
        }
    }

    if !handled {
        let cmd = match action {
            MediaTransportAction::PlayPause => MediaCommand::PlayPause,
            MediaTransportAction::Next => MediaCommand::NextTrack,
            MediaTransportAction::Prev => MediaCommand::PrevTrack,
        };
        let _ = execute_macro_action(&MacroAction::Media { command: cmd });
    }
}

#[cfg(not(target_os = "windows"))]
fn run_monitor_loop(
    _now_playing: Arc<RwLock<AnchoredNowPlaying>>,
    _discord: Arc<RwLock<DiscordStatus>>,
    shutdown: Arc<AtomicBool>,
) {
    while !shutdown.load(Ordering::Relaxed) {
        thread::sleep(Duration::from_millis(500));
    }
}

#[cfg(not(target_os = "windows"))]
fn send_transport_command(action: MediaTransportAction) {
    use crate::config::{MacroAction, MediaCommand};
    use crate::macro_engine::execute_macro_action;

    let cmd = match action {
        MediaTransportAction::PlayPause => MediaCommand::PlayPause,
        MediaTransportAction::Next => MediaCommand::NextTrack,
        MediaTransportAction::Prev => MediaCommand::PrevTrack,
    };
    let _ = execute_macro_action(&MacroAction::Media { command: cmd });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_windows_aumids_cleanly() {
        assert_eq!(
            friendly_source_name("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify"),
            "Spotify"
        );
        assert_eq!(friendly_source_name("chrome.exe"), "Chrome");
        assert_eq!(friendly_source_name("308046B0AF4A39CB"), "Firefox");
        assert_eq!(friendly_source_name("vlc.exe"), "VLC");
    }

    #[test]
    fn parses_discord_voice_channel_and_title() {
        assert_eq!(
            parse_discord_voice_pair("General / Squad Server"),
            Some(("General".into(), "Squad Server".into()))
        );
        assert_eq!(parse_discord_voice_pair("https://discord.com/app"), None);
        assert_eq!(
            parse_discord_window_title("• Discord | #lounge | My Server"),
            ("lounge".into(), "My Server".into())
        );
    }

    #[test]
    fn extrapolates_live_timeline_position_accurately() {
        let base_time: i64 = 133_500_000_000_000_000;
        let ten_secs_later = base_time + 10 * 10_000_000;

        // Playing at 1.0x advances 10s
        assert_eq!(
            compute_live_position_ms(30_000, 180_000, base_time, ten_secs_later, true, 1.0),
            40_000
        );

        // Playing at 1.5x advances 15s
        assert_eq!(
            compute_live_position_ms(30_000, 180_000, base_time, ten_secs_later, true, 1.5),
            45_000
        );

        // Paused does not advance
        assert_eq!(
            compute_live_position_ms(30_000, 180_000, base_time, ten_secs_later, false, 1.0),
            30_000
        );

        // Never exceeds track duration
        assert_eq!(
            compute_live_position_ms(175_000, 180_000, base_time, ten_secs_later, true, 1.0),
            180_000
        );

        // Zero LastUpdatedTime leaves reported position untouched
        assert_eq!(
            compute_live_position_ms(30_000, 180_000, 0, ten_secs_later, true, 1.0),
            30_000
        );
    }
}
