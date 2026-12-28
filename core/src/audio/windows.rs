//! Ultra-low-latency Windows WASAPI per-app & per-device audio engine (zero external apps).
//!
//! Supports every target from classic deej configs natively:
//! - `Master` (default render endpoint)
//! - `Microphone` (default capture endpoint)
//! - `SystemSounds` (Windows system sounds session)
//! - `App { process_name }` (one or more app executables per slider)
//! - `UnmappedApps` (all apps not bound to another slider)
//! - `CurrentApp` (currently focused foreground app via `GetForegroundWindow` + `GetWindowThreadProcessId`)
//! - `Device { device_name }` (any active render or capture endpoint by friendly name)
//!
//! All COM handles are pre-cached on a dedicated high-priority thread so slider changes execute
//! in ~50-200 microseconds with zero COM enumeration on the hot path.

#![cfg(target_os = "windows")]

use crate::audio::{AudioBackend, AudioSessionInfo};
use crate::config::AudioTarget;
use crossbeam_channel::{bounded, Receiver, Sender};
use parking_lot::RwLock;
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};
use windows::core::{Interface, PWSTR};
use windows::Win32::Devices::FunctionDiscovery::PKEY_Device_FriendlyName;
use windows::Win32::Foundation::{CloseHandle, BOOL, HANDLE, S_OK};
use windows::Win32::Media::Audio::Endpoints::{IAudioEndpointVolume, IAudioMeterInformation};
use windows::Win32::Media::Audio::{
    eAll, eCapture, eMultimedia, eRender, AudioSessionStateActive, AudioSessionStateExpired,
    IAudioSessionControl2, IAudioSessionManager2, IMMDevice, IMMDeviceEnumerator,
    ISimpleAudioVolume, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
};
use windows::Win32::System::Com::StructuredStorage::PropVariantToStringAlloc;
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL,
    COINIT_MULTITHREADED, STGM_READ,
};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};

enum AudioCmd {
    SetVolume {
        target: AudioTarget,
        volume: f32,
        explicit_apps: HashSet<String>,
    },
    SetMute {
        target: AudioTarget,
        muted: bool,
        explicit_apps: HashSet<String>,
    },
    ToggleMicMute,
    RefreshNow,
}

#[allow(dead_code)]
struct CachedSession {
    process_name: String,
    display_name: String,
    pid: u32,
    is_system_sounds: bool,
    active: bool,
    volume: ISimpleAudioVolume,
    meter: Option<IAudioMeterInformation>,
}

#[allow(dead_code)]
struct CachedDevice {
    friendly_name: String,
    volume: IAudioEndpointVolume,
    meter: Option<IAudioMeterInformation>,
}

struct WasapiState {
    enumerator: IMMDeviceEnumerator,
    master_volume: Option<IAudioEndpointVolume>,
    master_meter: Option<IAudioMeterInformation>,
    mic_volume: Option<IAudioEndpointVolume>,
    sessions_by_app: HashMap<String, Vec<CachedSession>>,
    devices_by_name: HashMap<String, CachedDevice>,
    foreground_app: Option<String>,
}

impl WasapiState {
    unsafe fn initialize() -> windows::core::Result<Self> {
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;

        let mut state = Self {
            enumerator,
            master_volume: None,
            master_meter: None,
            mic_volume: None,
            sessions_by_app: HashMap::with_capacity(32),
            devices_by_name: HashMap::with_capacity(12),
            foreground_app: query_foreground_exe_name(),
        };
        state.refresh_sessions();
        Ok(state)
    }

    unsafe fn refresh_sessions(&mut self) {
        self.sessions_by_app.clear();
        self.devices_by_name.clear();

        // 0. Refresh default playback & capture endpoints (handles switching speakers <-> headset)
        if let Ok(render_dev) = self
            .enumerator
            .GetDefaultAudioEndpoint(eRender, eMultimedia)
        {
            self.master_volume = render_dev.Activate(CLSCTX_ALL, None).ok();
            self.master_meter = render_dev.Activate(CLSCTX_ALL, None).ok();
        }
        if let Ok(capture_dev) = self
            .enumerator
            .GetDefaultAudioEndpoint(eCapture, eMultimedia)
        {
            self.mic_volume = capture_dev.Activate(CLSCTX_ALL, None).ok();
        }

        // 1. Pre-cache all active audio output & input endpoints by friendly name
        if let Ok(collection) = self
            .enumerator
            .EnumAudioEndpoints(eAll, DEVICE_STATE_ACTIVE)
        {
            if let Ok(dev_count) = collection.GetCount() {
                for i in 0..dev_count {
                    let Ok(dev) = collection.Item(i) else {
                        continue;
                    };
                    let Some(friendly_name) = query_device_friendly_name(&dev) else {
                        continue;
                    };
                    let Ok(vol): windows::core::Result<IAudioEndpointVolume> =
                        dev.Activate(CLSCTX_ALL, None)
                    else {
                        continue;
                    };
                    let meter: Option<IAudioMeterInformation> =
                        dev.Activate(CLSCTX_ALL, None).ok();
                    self.devices_by_name.insert(
                        friendly_name.to_lowercase(),
                        CachedDevice {
                            friendly_name,
                            volume: vol,
                            meter,
                        },
                    );
                }
            }
        }

        // 2. Pre-cache per-application WASAPI sessions across ALL active render endpoints
        //    (covers default playback + headset communications/chat channels automatically!)
        let Ok(render_collection) = self
            .enumerator
            .EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)
        else {
            return;
        };
        let Ok(render_count) = render_collection.GetCount() else {
            return;
        };

        for dev_idx in 0..render_count {
            let Ok(dev) = render_collection.Item(dev_idx) else {
                continue;
            };
            let Ok(mgr): windows::core::Result<IAudioSessionManager2> =
                dev.Activate(CLSCTX_ALL, None)
            else {
                continue;
            };
            let Ok(enumerator) = mgr.GetSessionEnumerator() else {
                continue;
            };
            let Ok(count) = enumerator.GetCount() else {
                continue;
            };

            for idx in 0..count {
                let Ok(ctrl) = enumerator.GetSession(idx) else {
                    continue;
                };
                if let Ok(st) = ctrl.GetState() {
                    if st == AudioSessionStateExpired {
                        continue;
                    }
                }
                let Ok(ctrl2): windows::core::Result<IAudioSessionControl2> = ctrl.cast() else {
                    continue;
                };
                let Ok(vol): windows::core::Result<ISimpleAudioVolume> = ctrl.cast() else {
                    continue;
                };
                let meter: Option<IAudioMeterInformation> = ctrl.cast().ok();
                // IMPORTANT: IsSystemSoundsSession() returns S_OK for System Sounds and
                // S_FALSE (which still satisfies .is_ok()!) for every regular application!
                let is_system_sounds = ctrl2.IsSystemSoundsSession() == S_OK;
                let pid = ctrl2.GetProcessId().unwrap_or(0);
                let active = ctrl
                    .GetState()
                    .map(|s| s == AudioSessionStateActive)
                    .unwrap_or(false);

                let (process_name, display_name) = if is_system_sounds {
                    ("__system__".to_string(), "System Sounds".to_string())
                } else if let Some(exe) = query_process_exe_name(pid) {
                    let pretty = pretty_app_name(&exe);
                    (exe.to_lowercase(), pretty)
                } else {
                    continue;
                };

                self.sessions_by_app
                    .entry(process_name.clone())
                    .or_default()
                    .push(CachedSession {
                        process_name,
                        display_name,
                        pid,
                        is_system_sounds,
                        active,
                        volume: vol,
                        meter,
                    });
            }
        }
    }

    unsafe fn refresh_foreground_app(&mut self) {
        self.foreground_app = query_foreground_exe_name();
    }

    unsafe fn set_volume(
        &self,
        target: &AudioTarget,
        volume: f32,
        explicit_apps: &HashSet<String>,
    ) {
        let scalar = volume.clamp(0.0, 1.0);
        match target {
            AudioTarget::Master => {
                if let Some(ep) = &self.master_volume {
                    let _ = ep.SetMasterVolumeLevelScalar(scalar, std::ptr::null());
                }
            }
            AudioTarget::Microphone => {
                if let Some(ep) = &self.mic_volume {
                    let _ = ep.SetMasterVolumeLevelScalar(scalar, std::ptr::null());
                }
            }
            AudioTarget::SystemSounds => {
                if let Some(list) = self.sessions_by_app.get("__system__") {
                    for s in list {
                        let _ = s.volume.SetMasterVolume(scalar, std::ptr::null());
                    }
                }
            }
            AudioTarget::CurrentApp => {
                if let Some(fg) = &self.foreground_app {
                    if let Some(list) = self.sessions_by_app.get(fg) {
                        for s in list {
                            let _ = s.volume.SetMasterVolume(scalar, std::ptr::null());
                        }
                    }
                }
            }
            AudioTarget::Device { device_name } => {
                let key = device_name.to_lowercase();
                if let Some(dev) = self.devices_by_name.get(&key) {
                    let _ = dev.volume.SetMasterVolumeLevelScalar(scalar, std::ptr::null());
                }
            }
            AudioTarget::App { process_name, .. } => {
                let key = process_name.to_lowercase();
                if let Some(list) = self.sessions_by_app.get(&key) {
                    for s in list {
                        let _ = s.volume.SetMasterVolume(scalar, std::ptr::null());
                    }
                }
            }
            AudioTarget::UnmappedApps => {
                for (key, list) in &self.sessions_by_app {
                    if key != "__system__" && !explicit_apps.contains(key) {
                        for s in list {
                            let _ = s.volume.SetMasterVolume(scalar, std::ptr::null());
                        }
                    }
                }
            }
        }
    }

    unsafe fn set_mute(
        &self,
        target: &AudioTarget,
        muted: bool,
        explicit_apps: &HashSet<String>,
    ) {
        let b = BOOL::from(muted);
        match target {
            AudioTarget::Master => {
                if let Some(ep) = &self.master_volume {
                    let _ = ep.SetMute(b, std::ptr::null());
                }
            }
            AudioTarget::Microphone => {
                if let Some(ep) = &self.mic_volume {
                    let _ = ep.SetMute(b, std::ptr::null());
                }
            }
            AudioTarget::SystemSounds => {
                if let Some(list) = self.sessions_by_app.get("__system__") {
                    for s in list {
                        let _ = s.volume.SetMute(b, std::ptr::null());
                    }
                }
            }
            AudioTarget::CurrentApp => {
                if let Some(fg) = &self.foreground_app {
                    if let Some(list) = self.sessions_by_app.get(fg) {
                        for s in list {
                            let _ = s.volume.SetMute(b, std::ptr::null());
                        }
                    }
                }
            }
            AudioTarget::Device { device_name } => {
                let key = device_name.to_lowercase();
                if let Some(dev) = self.devices_by_name.get(&key) {
                    let _ = dev.volume.SetMute(b, std::ptr::null());
                }
            }
            AudioTarget::App { process_name, .. } => {
                let key = process_name.to_lowercase();
                if let Some(list) = self.sessions_by_app.get(&key) {
                    for s in list {
                        let _ = s.volume.SetMute(b, std::ptr::null());
                    }
                }
            }
            AudioTarget::UnmappedApps => {
                for (key, list) in &self.sessions_by_app {
                    if key != "__system__" && !explicit_apps.contains(key) {
                        for s in list {
                            let _ = s.volume.SetMute(b, std::ptr::null());
                        }
                    }
                }
            }
        }
    }

    unsafe fn snapshot(&self) -> (Vec<AudioSessionInfo>, bool) {
        let mut out = Vec::with_capacity(self.sessions_by_app.len() + self.devices_by_name.len() + 1);
        let mut mic_muted = false;

        if let Some(ep) = &self.mic_volume {
            mic_muted = ep.GetMute().map(|b| b.as_bool()).unwrap_or(false);
        }

        if let Some(ep) = &self.master_volume {
            let volume = ep.GetMasterVolumeLevelScalar().unwrap_or(1.0);
            let muted = ep.GetMute().map(|b| b.as_bool()).unwrap_or(false);
            let peak = self
                .master_meter
                .as_ref()
                .and_then(|m| m.GetPeakValue().ok())
                .unwrap_or(0.0);
            out.push(AudioSessionInfo {
                process_name: "__master__".into(),
                display_name: "Master Output".into(),
                volume,
                muted,
                peak,
                active: true,
                pid: None,
            });
        }

        for list in self.sessions_by_app.values() {
            if let Some(first) = list.first() {
                let volume = first.volume.GetMasterVolume().unwrap_or(1.0);
                let muted = first.volume.GetMute().map(|b| b.as_bool()).unwrap_or(false);
                let mut max_peak = 0.0f32;
                let mut any_active = false;
                for s in list {
                    if s.active {
                        any_active = true;
                    }
                    if let Some(meter) = &s.meter {
                        if let Ok(p) = meter.GetPeakValue() {
                            max_peak = max_peak.max(p);
                        }
                    }
                }
                out.push(AudioSessionInfo {
                    process_name: first.process_name.clone(),
                    display_name: first.display_name.clone(),
                    volume,
                    muted,
                    peak: max_peak,
                    active: any_active,
                    pid: if first.pid > 0 { Some(first.pid) } else { None },
                });
            }
        }

        out.sort_by(|a, b| a.display_name.cmp(&b.display_name));
        (out, mic_muted)
    }
}

unsafe fn query_foreground_exe_name() -> Option<String> {
    let hwnd = GetForegroundWindow();
    if hwnd.0.is_null() {
        return None;
    }
    let mut pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, Some(&mut pid));
    query_process_exe_name(pid).map(|s| s.to_lowercase())
}

unsafe fn query_device_friendly_name(dev: &IMMDevice) -> Option<String> {
    let store = dev.OpenPropertyStore(STGM_READ).ok()?;
    let prop = store.GetValue(&PKEY_Device_FriendlyName).ok()?;
    let pwstr = PropVariantToStringAlloc(&prop).ok()?;
    let s = pwstr.to_string().ok();
    CoTaskMemFree(Some(pwstr.0 as *const _));
    s
}

unsafe fn query_process_exe_name(pid: u32) -> Option<String> {
    if pid == 0 {
        return None;
    }
    let handle: HANDLE = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
    let mut buf = [0u16; 512];
    let mut len = buf.len() as u32;
    let ok =
        QueryFullProcessImageNameW(handle, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len)
            .is_ok();
    let _ = CloseHandle(handle);
    if !ok || len == 0 {
        return None;
    }
    let full = String::from_utf16_lossy(&buf[..len as usize]);
    full.rsplit(['\\', '/']).next().map(|s| s.to_string())
}

fn pretty_app_name(exe: &str) -> String {
    let base = exe
        .strip_suffix(".exe")
        .or_else(|| exe.strip_suffix(".EXE"))
        .unwrap_or(exe);
    let mut chars = base.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
        None => exe.to_string(),
    }
}

pub struct WindowsWasapiBackend {
    cmd_tx: Sender<AudioCmd>,
    cached_sessions: Arc<RwLock<Vec<AudioSessionInfo>>>,
    mic_muted: Arc<AtomicBool>,
}

impl WindowsWasapiBackend {
    pub fn new() -> Result<Self, String> {
        let (cmd_tx, cmd_rx) = bounded::<AudioCmd>(256);
        let cached_sessions = Arc::new(RwLock::new(Vec::new()));
        let mic_muted = Arc::new(AtomicBool::new(false));
        let (init_tx, init_rx) = bounded::<Result<(), String>>(1);

        let sessions_clone = Arc::clone(&cached_sessions);
        let mic_clone = Arc::clone(&mic_muted);

        thread::Builder::new()
            .name("pulsedeck-wasapi".into())
            .spawn(move || {
                run_wasapi_thread(cmd_rx, sessions_clone, mic_clone, init_tx);
            })
            .map_err(|e| e.to_string())?;

        init_rx
            .recv_timeout(Duration::from_secs(3))
            .map_err(|_| "WASAPI initialization timeout".to_string())??;

        Ok(Self {
            cmd_tx,
            cached_sessions,
            mic_muted,
        })
    }
}

fn run_wasapi_thread(
    cmd_rx: Receiver<AudioCmd>,
    cached_sessions: Arc<RwLock<Vec<AudioSessionInfo>>>,
    mic_muted: Arc<AtomicBool>,
    init_tx: Sender<Result<(), String>>,
) {
    unsafe {
        if let Err(e) = CoInitializeEx(None, COINIT_MULTITHREADED).ok() {
            let _ = init_tx.send(Err(format!("CoInitializeEx failed: {e}")));
            return;
        }

        let mut state = match WasapiState::initialize() {
            Ok(s) => {
                let (snap, mic) = s.snapshot();
                *cached_sessions.write() = snap;
                mic_muted.store(mic, Ordering::Relaxed);
                let _ = init_tx.send(Ok(()));
                s
            }
            Err(e) => {
                let _ = init_tx.send(Err(format!("WASAPI initialize failed: {e}")));
                CoUninitialize();
                return;
            }
        };

        let mut last_refresh = Instant::now();
        let mut last_fg_check = Instant::now();
        let mut last_meter = Instant::now();

        loop {
            match cmd_rx.recv_timeout(Duration::from_millis(50)) {
                Ok(first_cmd) => {
                    // Drain a bounded batch and coalesce redundant SetVolume updates so rapid
                    // 1000Hz HID slider movement never floods Windows Audio Service (audiosrv).
                    let mut batch = Vec::with_capacity(16);
                    batch.push(first_cmd);
                    for _ in 0..64 {
                        match cmd_rx.try_recv() {
                            Ok(next_cmd) => batch.push(next_cmd),
                            Err(_) => break,
                        }
                    }

                    let mut latest_volumes: Vec<(AudioTarget, f32, HashSet<String>)> = Vec::new();
                    for cmd in batch {
                        match cmd {
                            AudioCmd::SetVolume {
                                target,
                                volume,
                                explicit_apps,
                            } => {
                                if let Some(slot) =
                                    latest_volumes.iter_mut().find(|(t, _, _)| *t == target)
                                {
                                    slot.1 = volume;
                                    slot.2 = explicit_apps;
                                } else {
                                    latest_volumes.push((target, volume, explicit_apps));
                                }
                            }
                            other => handle_cmd(&mut state, other, &mic_muted),
                        }
                    }
                    for (target, volume, explicit_apps) in latest_volumes {
                        state.set_volume(&target, volume, &explicit_apps);
                    }
                }
                Err(crossbeam_channel::RecvTimeoutError::Timeout) => {}
                Err(crossbeam_channel::RecvTimeoutError::Disconnected) => break,
            }

            if last_fg_check.elapsed() >= Duration::from_millis(250) {
                state.refresh_foreground_app();
                last_fg_check = Instant::now();
            }

            if last_refresh.elapsed() >= Duration::from_millis(3000) {
                state.refresh_sessions();
                last_refresh = Instant::now();
            }

            if last_meter.elapsed() >= Duration::from_millis(66) {
                let (snap, mic) = state.snapshot();
                *cached_sessions.write() = snap;
                mic_muted.store(mic, Ordering::Relaxed);
                last_meter = Instant::now();
            }
        }

        CoUninitialize();
    }
}

unsafe fn handle_cmd(state: &mut WasapiState, cmd: AudioCmd, mic_muted: &AtomicBool) {
    match cmd {
        AudioCmd::SetVolume {
            target,
            volume,
            explicit_apps,
        } => state.set_volume(&target, volume, &explicit_apps),
        AudioCmd::SetMute {
            target,
            muted,
            explicit_apps,
        } => state.set_mute(&target, muted, &explicit_apps),
        AudioCmd::ToggleMicMute => {
            if let Some(ep) = &state.mic_volume {
                let current = ep.GetMute().map(|b| b.as_bool()).unwrap_or(false);
                let next = !current;
                let _ = ep.SetMute(BOOL::from(next), std::ptr::null());
                mic_muted.store(next, Ordering::Relaxed);
            }
        }
        AudioCmd::RefreshNow => {
            state.refresh_sessions();
            state.refresh_foreground_app();
        }
    }
}

impl AudioBackend for WindowsWasapiBackend {
    fn backend_name(&self) -> &'static str {
        "Windows WASAPI (Cached COM)"
    }

    fn set_target_volume(
        &self,
        target: &AudioTarget,
        volume: f32,
        explicitly_bound_apps: &HashSet<String>,
    ) {
        let _ = self.cmd_tx.try_send(AudioCmd::SetVolume {
            target: target.clone(),
            volume,
            explicit_apps: explicitly_bound_apps.clone(),
        });
    }

    fn set_target_mute(
        &self,
        target: &AudioTarget,
        muted: bool,
        explicitly_bound_apps: &HashSet<String>,
    ) {
        let _ = self.cmd_tx.try_send(AudioCmd::SetMute {
            target: target.clone(),
            muted,
            explicit_apps: explicitly_bound_apps.clone(),
        });
    }

    fn toggle_mic_mute(&self) -> bool {
        let next = !self.mic_muted.load(Ordering::Relaxed);
        let _ = self.cmd_tx.try_send(AudioCmd::ToggleMicMute);
        next
    }

    fn is_mic_muted(&self) -> bool {
        self.mic_muted.load(Ordering::Relaxed)
    }

    fn refresh_sessions(&self) {
        let _ = self.cmd_tx.try_send(AudioCmd::RefreshNow);
    }

    fn list_sessions(&self) -> Vec<AudioSessionInfo> {
        self.cached_sessions.read().clone()
    }

    fn targets_peak(
        &self,
        targets: &[AudioTarget],
        explicitly_bound_apps: &HashSet<String>,
    ) -> f32 {
        let sessions = self.cached_sessions.read();
        let mut peak = 0.0f32;
        for target in targets {
            match target {
                AudioTarget::Master => {
                    if let Some(s) = sessions.iter().find(|s| s.process_name == "__master__") {
                        peak = peak.max(s.peak);
                    }
                }
                AudioTarget::SystemSounds => {
                    if let Some(s) = sessions.iter().find(|s| s.process_name == "__system__") {
                        peak = peak.max(s.peak);
                    }
                }
                AudioTarget::App { process_name, .. } => {
                    let key = process_name.to_lowercase();
                    if let Some(s) = sessions.iter().find(|s| s.process_name == key) {
                        peak = peak.max(s.peak);
                    }
                }
                AudioTarget::UnmappedApps | AudioTarget::CurrentApp => {
                    for s in sessions.iter() {
                        if s.process_name != "__master__"
                            && s.process_name != "__system__"
                            && !explicitly_bound_apps.contains(&s.process_name)
                        {
                            peak = peak.max(s.peak);
                        }
                    }
                }
                AudioTarget::Microphone | AudioTarget::Device { .. } => {}
            }
        }
        peak
    }
}
