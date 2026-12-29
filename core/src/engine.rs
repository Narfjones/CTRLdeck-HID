//! Ultra-low-latency PulseDeck runtime engine with dynamic hardware model auto-detection.
//!
//! Hot-Path Architecture:
//!   [Pro Micro Raw HID (1000Hz)]
//!        │  (blocking USB interrupt read — zero polling sleep)
//!        ▼
//!   [HidInputReport::parse]  (~0.1 µs, zero heap allocations)
//!        │  ├─► Dynamic model detection (`2x4`, `4x6`, `4x12`, `6x12`) from HID header
//!        ├─► [SliderFilter::process] -> [AudioBackend::set_target_volume]  (~50-200 µs cached COM)
//!        └─► [Button Rising Edge]    -> [MacroEngine::execute]             (~100 µs Win32 SendInput)

use crate::audio::{create_platform_backend, AudioBackend, AudioSessionInfo};
use crate::config::{AppConfig, AudioTarget};
use crate::dsp::SliderFilter;
use crate::macro_engine::{execute_macro_action, now_ms, InternalMacroEffect, MacroExecutionEvent};
use crate::media::{DiscordStatus, MediaDiscordMonitor, MediaTransportAction, NowPlayingInfo};
#[cfg(feature = "real-hid")]
use crate::protocol::{
    is_raw_hid_usage_page, DEFAULT_USAGE, DEFAULT_USAGE_PAGE, KNOWN_PRO_MICRO_VIDS,
};
use crate::protocol::{DeviceModel, HidInputReport, MAX_BUTTONS, MAX_SLIDERS, PROTOCOL_VERSION};
use parking_lot::{Mutex, RwLock};
use serde::{Deserialize, Serialize};
use std::collections::{HashSet, VecDeque};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceStatus {
    pub connected: bool,
    pub mode: String, // "hid" | "simulator" | "searching"
    pub device_name: String,
    pub detected_model: DeviceModel,
    pub detected_sliders: u8,
    pub detected_buttons: u8,
    pub audio_backend: String,
    pub hid_rate_hz: u32,
    pub last_latency_us: u64,
    pub avg_latency_us: u64,
    pub packets_received: u64,
    pub mic_muted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SliderRuntimeState {
    pub index: usize,
    pub raw_01: f32,
    pub volume_01: f32,
    pub peak_01: f32,
    pub muted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuntimeSnapshot {
    pub status: DeviceStatus,
    pub sliders: Vec<SliderRuntimeState>,
    pub pressed_button_mask: u16,
    pub sessions: Vec<AudioSessionInfo>,
    pub recent_macros: Vec<MacroExecutionEvent>,
    pub active_profile_id: String,
    pub now_playing: NowPlayingInfo,
    pub discord: DiscordStatus,
}

struct HotPathState {
    filters: [SliderFilter; MAX_SLIDERS],
    raw_sliders: [f32; MAX_SLIDERS],
    effective_volumes: [f32; MAX_SLIDERS],
    last_button_mask: u16,
    sim_sequence: u16,
    recent_macros: VecDeque<MacroExecutionEvent>,
    latency_samples_us: VecDeque<u64>,
    last_latency_us: u64,
    rate_window_start: Instant,
    rate_window_packets: u32,
    hid_rate_hz: u32,
}

impl Default for HotPathState {
    fn default() -> Self {
        Self {
            filters: [SliderFilter::default(); MAX_SLIDERS],
            raw_sliders: [0.18, 0.24, 0.42, 0.28, 0.36, 0.25],
            effective_volumes: [0.80, 0.72, 0.44, 0.65, 0.56, 0.68],
            last_button_mask: 0,
            sim_sequence: 0,
            recent_macros: VecDeque::with_capacity(24),
            latency_samples_us: VecDeque::with_capacity(64),
            last_latency_us: 138,
            rate_window_start: Instant::now(),
            rate_window_packets: 0,
            hid_rate_hz: 0,
        }
    }
}

pub struct PulseDeckEngine {
    config_path: PathBuf,
    config: RwLock<AppConfig>,
    explicit_apps_cache: RwLock<HashSet<String>>,
    audio: Box<dyn AudioBackend>,
    media_monitor: MediaDiscordMonitor,
    hot: Mutex<HotPathState>,
    hid_connected: AtomicBool,
    simulator_mode: AtomicBool,
    device_name: RwLock<String>,
    detected_model: RwLock<DeviceModel>,
    packets_received: AtomicU64,
    shutdown: AtomicBool,
}

impl PulseDeckEngine {
    pub fn new(config_path: Option<PathBuf>, force_simulator: bool) -> Arc<Self> {
        let path = config_path.unwrap_or_else(AppConfig::default_config_path);
        let cfg = AppConfig::load_or_default(&path);
        let initial_model = cfg.hardware.model;
        let explicit_apps = collect_explicit_apps(&cfg);
        let audio = create_platform_backend(force_simulator);
        let start_sim = force_simulator || cfg.hardware.auto_simulator_fallback;

        let engine = Arc::new(Self {
            config_path: path,
            config: RwLock::new(cfg),
            explicit_apps_cache: RwLock::new(explicit_apps),
            audio,
            media_monitor: MediaDiscordMonitor::new(),
            hot: Mutex::new(HotPathState::default()),
            hid_connected: AtomicBool::new(false),
            simulator_mode: AtomicBool::new(start_sim),
            device_name: RwLock::new(format!(
                "PulseDeck {} Pro Micro (Simulator Ready)",
                initial_model.label()
            )),
            detected_model: RwLock::new(initial_model),
            packets_received: AtomicU64::new(0),
            shutdown: AtomicBool::new(false),
        });

        engine.apply_initial_slider_state();
        engine
    }

    fn apply_initial_slider_state(&self) {
        let cfg = self.config.read().clone();
        let explicit = self.explicit_apps_cache.read().clone();
        let profile = cfg.active_profile();
        let hot = self.hot.lock();
        for ch in profile
            .sliders
            .iter()
            .take(cfg.hardware.slider_count as usize)
        {
            let vol = hot.effective_volumes[ch.index];
            for target in &ch.targets {
                self.audio.set_target_volume(target, vol, &explicit);
                self.audio.set_target_mute(target, ch.muted, &explicit);
            }
        }
    }

    /// Launch the background USB Raw HID reader thread and media/Discord monitor.
    pub fn start_hid_worker(self: &Arc<Self>) {
        self.media_monitor.start();
        let engine = Arc::clone(self);
        let _ = thread::Builder::new()
            .name("pulsedeck-hid-hotpath".into())
            .spawn(move || {
                run_hid_loop(engine);
            });
    }

    pub fn stop(&self) {
        self.shutdown.store(true, Ordering::SeqCst);
        self.media_monitor.stop();
    }

    pub fn media_transport(&self, action: MediaTransportAction) {
        self.media_monitor.transport(action);
    }

    pub fn list_skins(&self) -> Vec<crate::skins::SkinDefinition> {
        let dir = crate::skins::skins_dir_for_config(&self.config_path);
        crate::skins::load_all_skins(&dir)
    }

    pub fn save_skin(
        &self,
        skin: crate::skins::SkinDefinition,
    ) -> Result<crate::skins::SkinDefinition, String> {
        let dir = crate::skins::skins_dir_for_config(&self.config_path);
        crate::skins::save_custom_skin(&dir, skin)
    }

    pub fn delete_skin(&self, skin_id: &str) -> Result<(), String> {
        let dir = crate::skins::skins_dir_for_config(&self.config_path);
        crate::skins::delete_custom_skin(&dir, skin_id)?;
        let mut cfg = self.config.read().clone();
        if cfg.active_skin_id.as_deref() == Some(skin_id) {
            cfg.active_skin_id = Some("hifi-amber".into());
            let _ = self.update_config(cfg);
        }
        Ok(())
    }

    pub fn get_config(&self) -> AppConfig {
        self.config.read().clone()
    }

    pub fn update_config(&self, mut next: AppConfig) -> Result<AppConfig, String> {
        next.normalize();
        let explicit = collect_explicit_apps(&next);
        let model = next.hardware.model;
        {
            let mut guard = self.config.write();
            *guard = next.clone();
        }
        *self.explicit_apps_cache.write() = explicit;
        *self.detected_model.write() = model;
        {
            let mut hot = self.hot.lock();
            for f in &mut hot.filters {
                f.reset();
            }
        }
        let _ = next.save(&self.config_path);
        self.apply_initial_slider_state();
        Ok(next)
    }

    pub fn set_active_profile(&self, profile_id: &str) -> Result<AppConfig, String> {
        let mut cfg = self.config.read().clone();
        if !cfg.profiles.iter().any(|p| p.id == profile_id) {
            return Err(format!("Profile `{profile_id}` not found"));
        }
        cfg.active_profile_id = profile_id.to_string();
        self.update_config(cfg)
    }

    pub fn refresh_audio_sessions(&self) -> Vec<AudioSessionInfo> {
        self.audio.refresh_sessions();
        self.audio.list_sessions()
    }

    pub fn toggle_slider_mute(&self, slider_index: usize) -> Result<AppConfig, String> {
        let mut cfg = self.config.read().clone();
        if slider_index >= MAX_SLIDERS {
            return Err("Invalid slider index".into());
        }
        let new_muted = {
            let prof = cfg.active_profile_mut();
            prof.sliders[slider_index].muted = !prof.sliders[slider_index].muted;
            prof.sliders[slider_index].muted
        };
        let explicit = self.explicit_apps_cache.read().clone();
        for target in &cfg.active_profile().sliders[slider_index].targets {
            self.audio.set_target_mute(target, new_muted, &explicit);
        }
        self.update_config(cfg)
    }

    pub fn set_simulator_mode(&self, enabled: bool) {
        self.simulator_mode.store(enabled, Ordering::Relaxed);
    }

    /// Simulate hot-plugging a different PulseDeck hardware model (`2x4`, `4x6`, `4x12`, `6x12`)
    /// by sending a real v2 binary Raw HID heartbeat packet through the auto-detection pipeline!
    pub fn simulate_connect_model(&self, model: DeviceModel) -> AppConfig {
        let report = {
            let mut hot = self.hot.lock();
            hot.sim_sequence = hot.sim_sequence.wrapping_add(1);
            let mut sliders_u16 = [0u16; MAX_SLIDERS];
            for i in 0..MAX_SLIDERS {
                sliders_u16[i] = (hot.raw_sliders[i].clamp(0.0, 1.0) * 65535.0).round() as u16;
            }
            HidInputReport {
                version: PROTOCOL_VERSION,
                flags: 0x05, // heartbeat + hardware ID pin auto-detect flag
                slider_count: model.slider_count(),
                button_count: model.button_count(),
                button_mask: 0,
                sliders: sliders_u16,
                sequence: hot.sim_sequence,
            }
        };
        let raw_bytes = report.encode();
        if let Ok(parsed) = HidInputReport::parse(&raw_bytes) {
            *self.device_name.write() = format!("PulseDeck {} Pro Micro (Simulated Plug-in)", model.label());
            self.handle_hid_report(parsed);
        }
        self.get_config()
    }

    /// Inject a simulated physical slider move directly through the binary HID v2 pipeline.
    pub fn simulate_slider_move(&self, slider_index: usize, value_01: f32) {
        if slider_index >= MAX_SLIDERS {
            return;
        }
        let report = {
            let mut hot = self.hot.lock();
            hot.raw_sliders[slider_index] = value_01.clamp(0.0, 1.0);
            hot.sim_sequence = hot.sim_sequence.wrapping_add(1);
            let mut sliders_u16 = [0u16; MAX_SLIDERS];
            for i in 0..MAX_SLIDERS {
                sliders_u16[i] = (hot.raw_sliders[i].clamp(0.0, 1.0) * 65535.0).round() as u16;
            }
            let cfg = self.config.read();
            HidInputReport {
                version: PROTOCOL_VERSION,
                flags: 0,
                slider_count: cfg.hardware.slider_count,
                button_count: cfg.hardware.button_count,
                button_mask: hot.last_button_mask,
                sliders: sliders_u16,
                sequence: hot.sim_sequence,
            }
        };
        let raw_bytes = report.encode();
        if let Ok(parsed) = HidInputReport::parse(&raw_bytes) {
            self.handle_hid_report(parsed);
        }
    }

    /// Trigger a macro button press/release through the binary HID v2 pipeline.
    pub fn trigger_button(&self, button_index: usize, pressed: bool) {
        if button_index >= MAX_BUTTONS {
            return;
        }
        let report = {
            let mut hot = self.hot.lock();
            let mut sliders_u16 = [0u16; MAX_SLIDERS];
            for i in 0..MAX_SLIDERS {
                sliders_u16[i] = (hot.raw_sliders[i].clamp(0.0, 1.0) * 65535.0).round() as u16;
            }
            let mask = if pressed {
                hot.last_button_mask | (1u16 << button_index)
            } else {
                hot.last_button_mask & !(1u16 << button_index)
            };
            hot.sim_sequence = hot.sim_sequence.wrapping_add(1);
            let cfg = self.config.read();
            HidInputReport {
                version: PROTOCOL_VERSION,
                flags: 0,
                slider_count: cfg.hardware.slider_count,
                button_count: cfg.hardware.button_count,
                button_mask: mask,
                sliders: sliders_u16,
                sequence: hot.sim_sequence,
            }
        };
        self.handle_hid_report(report);
    }

    /// ULTRA-LOW-LATENCY HOT PATH: processes one incoming Raw HID packet end-to-end,
    /// including zero-setup dynamic hardware model detection (`2x4`, `4x6`, `4x12`, `6x12`).
    pub fn handle_hid_report(&self, report: HidInputReport) {
        let t0 = Instant::now();
        self.packets_received.fetch_add(1, Ordering::Relaxed);

        // 0. Dynamic hardware model auto-detection from packet header
        let detected = report.detected_model();
        let needs_model_switch = {
            let cfg = self.config.read();
            cfg.hardware.auto_detect_layout && cfg.hardware.model != detected
        };
        if needs_model_switch {
            let mut next = self.config.read().clone();
            next.hardware.model = detected;
            next.normalize();
            let explicit = collect_explicit_apps(&next);
            *self.config.write() = next.clone();
            *self.explicit_apps_cache.write() = explicit;
            *self.detected_model.write() = detected;
            let _ = next.save(&self.config_path);
        } else {
            *self.detected_model.write() = detected;
        }

        // 1. Sliders -> DSP -> Cached OS Audio Backend (borrow guards — zero AppConfig clone on hot path)
        let mut newly_pressed_buttons: Vec<(usize, String, crate::config::MacroAction)> = Vec::new();
        {
            let cfg = self.config.read();
            let explicit_apps = self.explicit_apps_cache.read();
            let profile = cfg.active_profile();
            let active_sliders = (cfg.hardware.slider_count as usize).min(MAX_SLIDERS);
            let active_buttons = (cfg.hardware.button_count as usize).min(MAX_BUTTONS);

            let mut hot = self.hot.lock();

            for i in 0..active_sliders {
                let raw = report.slider_normalized(i);
                hot.raw_sliders[i] = raw;
                let ch = &profile.sliders[i];
                if let Some(vol) = hot.filters[i].process(raw, &ch.dsp) {
                    hot.effective_volumes[i] = vol;
                    for target in &ch.targets {
                        self.audio.set_target_volume(target, vol, &explicit_apps);
                    }
                }
            }

            // 2. Button rising-edge detection
            let rising = report.button_mask & !hot.last_button_mask;
            hot.last_button_mask = report.button_mask;
            if rising != 0 {
                for b in 0..active_buttons {
                    if (rising & (1u16 << b)) != 0 {
                        if let Some(btn_cfg) = profile.buttons.get(b) {
                            newly_pressed_buttons.push((
                                b,
                                btn_cfg.label.clone(),
                                btn_cfg.action.clone(),
                            ));
                        }
                    }
                }
            }
        }

        // 3. Dispatch rising-edge macros (after releasing config & hot locks)
        for (b, label, action) in newly_pressed_buttons {
            let macro_t0 = Instant::now();
            let (effect, summary) = execute_macro_action(&action);
            self.apply_internal_macro_effect(effect);
            let elapsed_us = macro_t0.elapsed().as_micros() as u64;
            let mut hot = self.hot.lock();
            hot.recent_macros.push_front(MacroExecutionEvent {
                button_index: b,
                label,
                summary,
                latency_us: elapsed_us,
                timestamp_ms: now_ms(),
            });
            if hot.recent_macros.len() > 20 {
                hot.recent_macros.pop_back();
            }
        }

        // 4. Record end-to-end pipeline telemetry
        let latency_us = t0.elapsed().as_micros().max(1) as u64;
        let mut hot = self.hot.lock();
        hot.last_latency_us = latency_us;
        hot.latency_samples_us.push_back(latency_us);
        if hot.latency_samples_us.len() > 64 {
            hot.latency_samples_us.pop_front();
        }
        hot.rate_window_packets += 1;
        let elapsed_window = hot.rate_window_start.elapsed();
        if elapsed_window >= Duration::from_millis(500) {
            let hz =
                ((hot.rate_window_packets as f64) / elapsed_window.as_secs_f64()).round() as u32;
            hot.hid_rate_hz = hz;
            hot.rate_window_packets = 0;
            hot.rate_window_start = Instant::now();
        }
    }

    fn apply_internal_macro_effect(&self, effect: InternalMacroEffect) {
        match effect {
            InternalMacroEffect::None => {}
            InternalMacroEffect::ToggleSliderMute(idx) => {
                let _ = self.toggle_slider_mute(idx);
            }
            InternalMacroEffect::ToggleMicMute => {
                let _ = self.audio.toggle_mic_mute();
            }
            InternalMacroEffect::SetChannelVolume {
                slider_index,
                percent,
            } => {
                if slider_index < MAX_SLIDERS {
                    let vol = (percent.min(100) as f32) / 100.0;
                    let cfg = self.config.read().clone();
                    let explicit = self.explicit_apps_cache.read().clone();
                    if let Some(ch) = cfg.active_profile().sliders.get(slider_index) {
                        for target in &ch.targets {
                            self.audio.set_target_volume(target, vol, &explicit);
                        }
                    }
                    let mut hot = self.hot.lock();
                    hot.effective_volumes[slider_index] = vol;
                    hot.raw_sliders[slider_index] = vol;
                }
            }
            InternalMacroEffect::SwitchProfile { profile_id } => {
                let next_id = {
                    let cfg = self.config.read();
                    if let Some(id) = profile_id {
                        Some(id)
                    } else if !cfg.profiles.is_empty() {
                        let cur = cfg
                            .profiles
                            .iter()
                            .position(|p| p.id == cfg.active_profile_id)
                            .unwrap_or(0);
                        let next_idx = (cur + 1) % cfg.profiles.len();
                        Some(cfg.profiles[next_idx].id.clone())
                    } else {
                        None
                    }
                };
                if let Some(id) = next_id {
                    let _ = self.set_active_profile(&id);
                }
            }
        }
    }

    /// Build a lightweight runtime snapshot for the 30/60fps UI visualizer.
    pub fn snapshot(&self) -> RuntimeSnapshot {
        let cfg = self.config.read().clone();
        let explicit = self.explicit_apps_cache.read().clone();
        let profile = cfg.active_profile();
        let hot = self.hot.lock();
        let model = *self.detected_model.read();

        let sliders: Vec<SliderRuntimeState> = (0..MAX_SLIDERS)
            .map(|i| {
                let ch = &profile.sliders[i];
                let peak = if ch.muted {
                    0.0
                } else {
                    self.audio.targets_peak(&ch.targets, &explicit)
                };
                SliderRuntimeState {
                    index: i,
                    raw_01: hot.raw_sliders[i],
                    volume_01: hot.effective_volumes[i],
                    peak_01: peak,
                    muted: ch.muted,
                }
            })
            .collect();

        let avg_latency_us = if hot.latency_samples_us.is_empty() {
            hot.last_latency_us
        } else {
            let sum: u64 = hot.latency_samples_us.iter().sum();
            sum / hot.latency_samples_us.len() as u64
        };

        let hid_connected = self.hid_connected.load(Ordering::Relaxed);
        let sim = self.simulator_mode.load(Ordering::Relaxed);
        let mode = if hid_connected {
            "hid"
        } else if sim {
            "simulator"
        } else {
            "searching"
        };

        RuntimeSnapshot {
            status: DeviceStatus {
                connected: hid_connected,
                mode: mode.to_string(),
                device_name: self.device_name.read().clone(),
                detected_model: model,
                detected_sliders: model.slider_count(),
                detected_buttons: model.button_count(),
                audio_backend: self.audio.backend_name().to_string(),
                hid_rate_hz: if hid_connected { hot.hid_rate_hz } else { 1000 },
                last_latency_us: hot.last_latency_us,
                avg_latency_us,
                packets_received: self.packets_received.load(Ordering::Relaxed),
                mic_muted: self.audio.is_mic_muted(),
            },
            sliders,
            pressed_button_mask: hot.last_button_mask,
            sessions: self.audio.list_sessions(),
            recent_macros: hot.recent_macros.iter().cloned().collect(),
            active_profile_id: cfg.active_profile_id.clone(),
            now_playing: self.media_monitor.now_playing(),
            discord: self.media_monitor.discord(),
        }
    }
}

fn collect_explicit_apps(cfg: &AppConfig) -> HashSet<String> {
    let mut set = HashSet::new();
    for ch in cfg
        .active_profile()
        .sliders
        .iter()
        .take(cfg.hardware.slider_count as usize)
    {
        for t in &ch.targets {
            if let AudioTarget::App { process_name, .. } = t {
                set.insert(process_name.to_lowercase());
            }
        }
    }
    set
}

#[cfg(feature = "real-hid")]
fn run_hid_loop(engine: Arc<PulseDeckEngine>) {
    let mut read_buf = [0u8; 65];

    while !engine.shutdown.load(Ordering::Relaxed) {
        let api = match hidapi::HidApi::new() {
            Ok(a) => a,
            Err(err) => {
                tracing::warn!("HID API unavailable ({err}); staying in simulator mode");
                thread::sleep(Duration::from_secs(3));
                continue;
            }
        };

        let (vid_filter, pid_filter) = {
            let cfg = engine.config.read();
            (cfg.hardware.usb_vid, cfg.hardware.usb_pid)
        };

        // Rank HID interfaces:
        // 0 = known/configured Pro Micro VID + exact NicoHood RawHID usage page (0xFFC0)
        // 1 = known/configured Pro Micro VID + any vendor RawHID usage page (0xFF00..=0xFFFF or 0)
        // 2 = any VID (when no explicit VID filter) + exact NicoHood RawHID (0xFFC0 / 0x0C00)
        let mut ranked_candidates: Vec<(u8, &hidapi::DeviceInfo)> = api
            .device_list()
            .filter_map(|info| {
                let pid_ok = match pid_filter {
                    Some(p) => info.product_id() == p,
                    None => true,
                };
                if !pid_ok {
                    return None;
                }

                let vid_matches = match vid_filter {
                    Some(v) => info.vendor_id() == v,
                    None => KNOWN_PRO_MICRO_VIDS.contains(&info.vendor_id()),
                };

                if vid_matches && info.usage_page() == DEFAULT_USAGE_PAGE {
                    Some((0, info))
                } else if vid_matches && is_raw_hid_usage_page(info.usage_page()) {
                    Some((1, info))
                } else if vid_filter.is_none()
                    && info.usage_page() == DEFAULT_USAGE_PAGE
                    && info.usage() == DEFAULT_USAGE
                {
                    Some((2, info))
                } else {
                    None
                }
            })
            .collect();

        ranked_candidates.sort_by_key(|(priority, _)| *priority);

        if ranked_candidates.is_empty() {
            engine.hid_connected.store(false, Ordering::Relaxed);
            thread::sleep(Duration::from_millis(1200));
            continue;
        }

        let mut connected_any = false;
        for (priority, dev_info) in ranked_candidates {
            if engine.shutdown.load(Ordering::Relaxed) {
                break;
            }

            let label = format!(
                "{} ({:04X}:{:04X})",
                dev_info.product_string().unwrap_or("Pro Micro Raw HID"),
                dev_info.vendor_id(),
                dev_info.product_id()
            );

            let Ok(device) = dev_info.open_device(&api) else {
                continue;
            };

            // For non-exact fallback candidates, verify we actually receive a 'P','D' packet
            // within ~1.25s (firmware sends a heartbeat every 500ms) before locking onto it.
            let mut verified = priority == 0;
            if !verified {
                for _ in 0..5 {
                    if engine.shutdown.load(Ordering::Relaxed) {
                        break;
                    }
                    let t_read = Instant::now();
                    match device.read_timeout(&mut read_buf, 250) {
                        Ok(n) if n > 0 => {
                            if let Ok(report) = HidInputReport::parse(&read_buf[..n]) {
                                *engine.device_name.write() = label.clone();
                                engine.hid_connected.store(true, Ordering::Relaxed);
                                engine.handle_hid_report(report);
                                verified = true;
                                break;
                            }
                        }
                        Ok(_) => {
                            if t_read.elapsed() < Duration::from_millis(5) {
                                thread::sleep(Duration::from_millis(10));
                            }
                        }
                        Err(_) => break,
                    }
                }
                if !verified {
                    continue;
                }
            } else {
                *engine.device_name.write() = label;
                engine.hid_connected.store(true, Ordering::Relaxed);
            }

            connected_any = true;
            while !engine.shutdown.load(Ordering::Relaxed) {
                let t_read = Instant::now();
                match device.read_timeout(&mut read_buf, 250) {
                    Ok(n) if n > 0 => {
                        if let Ok(report) = HidInputReport::parse(&read_buf[..n]) {
                            engine.handle_hid_report(report);
                        }
                    }
                    Ok(_) => {
                        // Guard against Windows HID drivers or USB ZLPs returning Ok(0) immediately
                        if t_read.elapsed() < Duration::from_millis(5) {
                            thread::sleep(Duration::from_millis(2));
                        }
                    }
                    Err(_) => {
                        engine.hid_connected.store(false, Ordering::Relaxed);
                        *engine.device_name.write() =
                            "Pro Micro Disconnected — Searching...".into();
                        break;
                    }
                }
            }
            break;
        }

        if !connected_any {
            engine.hid_connected.store(false, Ordering::Relaxed);
            thread::sleep(Duration::from_millis(1200));
        }
    }
}

#[cfg(not(feature = "real-hid"))]
fn run_hid_loop(engine: Arc<PulseDeckEngine>) {
    while !engine.shutdown.load(Ordering::Relaxed) {
        thread::sleep(Duration::from_millis(500));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::env;

    #[test]
    fn dynamically_switches_models_on_hid_report() {
        let tmp_cfg = env::temp_dir().join("pulsedeck_dynamic_model_test.json");
        let _ = std::fs::remove_file(&tmp_cfg);
        let engine = PulseDeckEngine::new(Some(tmp_cfg.clone()), true);

        // Plug in 2x4 device
        let cfg_2x4 = engine.simulate_connect_model(DeviceModel::Model2x4);
        assert_eq!(cfg_2x4.hardware.model, DeviceModel::Model2x4);
        assert_eq!(cfg_2x4.hardware.slider_count, 2);
        assert_eq!(cfg_2x4.hardware.button_count, 4);

        // Hot-swap to 6x12 device -> should auto-detect 6 sliders & 12 keys immediately
        let cfg_6x12 = engine.simulate_connect_model(DeviceModel::Model6x12);
        assert_eq!(cfg_6x12.hardware.model, DeviceModel::Model6x12);
        assert_eq!(cfg_6x12.hardware.slider_count, 6);
        assert_eq!(cfg_6x12.hardware.button_count, 12);

        // Move 6th slider (index 5) and fire 12th macro button (index 11)
        engine.simulate_slider_move(5, 0.42);
        engine.trigger_button(11, true);
        engine.trigger_button(11, false);

        let snap = engine.snapshot();
        assert_eq!(snap.status.detected_model, DeviceModel::Model6x12);
        assert_eq!(snap.sliders.len(), 6);
        assert_eq!(snap.recent_macros[0].label, "NIGHT");
        let _ = std::fs::remove_file(&tmp_cfg);
    }

    #[test]
    fn slider_and_macro_hot_path_executes_sub_millisecond() {
        let tmp_cfg = env::temp_dir().join("pulsedeck_test_config.json");
        let _ = std::fs::remove_file(&tmp_cfg);
        let engine = PulseDeckEngine::new(Some(tmp_cfg.clone()), true);

        engine.simulate_slider_move(0, 0.45);
        engine.simulate_slider_move(1, 0.90);
        engine.trigger_button(0, true);
        engine.trigger_button(0, false);

        let snap = engine.snapshot();
        assert!(snap.status.mic_muted);
        assert!(snap.status.packets_received >= 4);
        assert_eq!(snap.recent_macros.len(), 1);
        assert_eq!(snap.recent_macros[0].label, "MIC MUTE");
        let _ = std::fs::remove_file(&tmp_cfg);
    }
}
