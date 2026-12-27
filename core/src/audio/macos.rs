//! Ultra-low-latency macOS CoreAudio HAL + macOS 14.2+ CoreAudio Process Tap audio backend.
//!
//! Zero external apps, zero virtual audio drivers, zero kexts:
//! - Master & Mic volume/mute via CoreAudio HAL (`AudioObjectSetPropertyData`)
//! - Named audio devices via `kAudioHardwarePropertyDevices`
//! - Per-app volume, mute, and live VU peak meters via macOS 14.2+ `AudioHardwareCreateProcessTap`
//!   (`CATapDescription` + private Aggregate Device + lock-free atomic gain IOProc)
//! - Active Window App (`CurrentApp`) via `NSWorkspace.sharedWorkspace.frontmostApplication`

#![cfg(target_os = "macos")]

use crate::audio::{AudioBackend, AudioSessionInfo};
use crate::config::AudioTarget;
use parking_lot::RwLock;
use std::collections::{HashMap, HashSet};
use std::ffi::{CStr, CString};
use std::os::raw::c_char;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

#[repr(C)]
#[derive(Clone, Copy)]
struct MacAudioProcessEntry {
    pid: i32,
    object_id: u32,
    active: u8,
    peak: f32,
    process_name: [c_char; 128],
    display_name: [c_char; 128],
    bundle_id: [c_char; 160],
}

extern "C" {
    fn ctrldeck_macos_set_master_volume(vol: f32) -> bool;
    fn ctrldeck_macos_get_master_volume() -> f32;
    fn ctrldeck_macos_set_master_mute(muted: bool) -> bool;
    fn ctrldeck_macos_get_master_mute() -> bool;
    fn ctrldeck_macos_set_mic_volume(vol: f32) -> bool;
    fn ctrldeck_macos_set_mic_mute(muted: bool) -> bool;
    fn ctrldeck_macos_get_mic_mute() -> bool;
    fn ctrldeck_macos_set_named_device_volume(name: *const c_char, vol: f32) -> bool;
    fn ctrldeck_macos_set_named_device_mute(name: *const c_char, muted: bool) -> bool;
    fn ctrldeck_macos_frontmost_pid() -> i32;
    fn ctrldeck_macos_set_process_gain(pid: i32, process_obj_id: u32, gain: f32, muted: bool);
    fn ctrldeck_macos_get_process_peak(pid: i32) -> f32;
    fn ctrldeck_macos_cleanup_dead_taps();
    fn ctrldeck_macos_list_audio_processes(
        out_buf: *mut MacAudioProcessEntry,
        max_entries: u32,
    ) -> u32;
}

#[derive(Debug, Clone)]
struct CachedMacApp {
    pid: i32,
    object_id: u32,
    process_name: String, // lowercase canonical key
    display_name: String,
    bundle_id: String,
    active: bool,
}

#[derive(Debug, Clone, Copy)]
struct GainState {
    volume: f32,
    muted: bool,
}

impl Default for GainState {
    fn default() -> Self {
        Self {
            volume: 1.0,
            muted: false,
        }
    }
}

pub struct MacOsAudioBackend {
    apps: Arc<RwLock<Vec<CachedMacApp>>>,
    gain_by_pid: Arc<RwLock<HashMap<i32, GainState>>>,
    mic_muted: Arc<AtomicBool>,
    frontmost_pid: Arc<RwLock<i32>>,
}

impl MacOsAudioBackend {
    pub fn new() -> Self {
        let apps = Arc::new(RwLock::new(Vec::new()));
        let gain_by_pid = Arc::new(RwLock::new(HashMap::new()));
        let mic_muted = Arc::new(AtomicBool::new(unsafe { ctrldeck_macos_get_mic_mute() }));
        let frontmost_pid = Arc::new(RwLock::new(unsafe { ctrldeck_macos_frontmost_pid() }));

        let backend = Self {
            apps: Arc::clone(&apps),
            gain_by_pid: Arc::clone(&gain_by_pid),
            mic_muted: Arc::clone(&mic_muted),
            frontmost_pid: Arc::clone(&frontmost_pid),
        };
        backend.refresh_sessions();

        // Lightweight background watcher: refreshes macOS audio process list off the slider hot path
        let apps_bg = Arc::clone(&apps);
        let mic_bg = Arc::clone(&mic_muted);
        let fg_bg = Arc::clone(&frontmost_pid);
        let _ = thread::Builder::new()
            .name("ctrldeck-macos-audio".into())
            .spawn(move || loop {
                thread::sleep(Duration::from_millis(250));
                unsafe {
                    *fg_bg.write() = ctrldeck_macos_frontmost_pid();
                    mic_bg.store(ctrldeck_macos_get_mic_mute(), Ordering::Relaxed);
                }
                let list = query_audio_processes();
                *apps_bg.write() = list;
                unsafe {
                    ctrldeck_macos_cleanup_dead_taps();
                }
            });

        backend
    }

    fn apply_pid_gain(&self, app: &CachedMacApp, volume: Option<f32>, muted: Option<bool>) {
        let state = {
            let mut map = self.gain_by_pid.write();
            let entry = map.entry(app.pid).or_default();
            if let Some(v) = volume {
                entry.volume = v.clamp(0.0, 1.0);
            }
            if let Some(m) = muted {
                entry.muted = m;
            }
            *entry
        };
        unsafe {
            ctrldeck_macos_set_process_gain(app.pid, app.object_id, state.volume, state.muted);
        }
    }
}

impl Default for MacOsAudioBackend {
    fn default() -> Self {
        Self::new()
    }
}

fn cstr_buf_to_string(buf: &[c_char]) -> String {
    unsafe { CStr::from_ptr(buf.as_ptr()) }
        .to_string_lossy()
        .into_owned()
}

fn query_audio_processes() -> Vec<CachedMacApp> {
    let mut raw = vec![
        MacAudioProcessEntry {
            pid: 0,
            object_id: 0,
            active: 0,
            peak: 0.0,
            process_name: [0; 128],
            display_name: [0; 128],
            bundle_id: [0; 160],
        };
        64
    ];
    let count =
        unsafe { ctrldeck_macos_list_audio_processes(raw.as_mut_ptr(), raw.len() as u32) } as usize;
    raw.into_iter()
        .take(count)
        .map(|e| {
            let proc_raw = cstr_buf_to_string(&e.process_name);
            let display = cstr_buf_to_string(&e.display_name);
            let bundle = cstr_buf_to_string(&e.bundle_id);
            CachedMacApp {
                pid: e.pid,
                object_id: e.object_id,
                process_name: proc_raw.to_lowercase(),
                display_name: display,
                bundle_id: bundle.to_lowercase(),
                active: e.active != 0,
            }
        })
        .collect()
}

/// Normalize cross-platform app names so Windows profiles (`discord.exe`, `chrome.exe`, `spotify.exe`)
/// match macOS processes (`Discord`, `Google Chrome`, `com.spotify.client`) seamlessly!
fn normalize_app_needle(name: &str) -> String {
    let lower = name.trim().to_ascii_lowercase();
    lower
        .strip_suffix(".exe")
        .or_else(|| lower.strip_suffix(".app"))
        .unwrap_or(&lower)
        .to_string()
}

fn app_matches_target(app: &CachedMacApp, target_proc: &str) -> bool {
    let needle = normalize_app_needle(target_proc);
    if needle.is_empty() {
        return false;
    }
    let proc_norm = normalize_app_needle(&app.process_name);
    let disp_norm = app.display_name.to_ascii_lowercase();
    proc_norm == needle
        || disp_norm == needle
        || disp_norm.contains(&needle)
        || app.bundle_id == needle
        || app.bundle_id.ends_with(&format!(".{needle}"))
}

fn app_is_explicitly_bound(app: &CachedMacApp, explicit_apps: &HashSet<String>) -> bool {
    explicit_apps.iter().any(|bound| app_matches_target(app, bound))
}

impl AudioBackend for MacOsAudioBackend {
    fn backend_name(&self) -> &'static str {
        "macOS CoreAudio (HAL + Process Taps)"
    }

    fn set_target_volume(
        &self,
        target: &AudioTarget,
        volume: f32,
        explicitly_bound_apps: &HashSet<String>,
    ) {
        let vol = volume.clamp(0.0, 1.0);
        match target {
            AudioTarget::Master => unsafe {
                let _ = ctrldeck_macos_set_master_volume(vol);
            },
            AudioTarget::Microphone => unsafe {
                let _ = ctrldeck_macos_set_mic_volume(vol);
            },
            AudioTarget::Device { device_name } => {
                if let Ok(c) = CString::new(device_name.as_str()) {
                    unsafe {
                        let _ = ctrldeck_macos_set_named_device_volume(c.as_ptr(), vol);
                    }
                }
            }
            AudioTarget::CurrentApp => {
                let fg_pid = *self.frontmost_pid.read();
                let apps = self.apps.read().clone();
                for app in apps.iter().filter(|a| a.pid == fg_pid) {
                    self.apply_pid_gain(app, Some(vol), None);
                }
            }
            AudioTarget::App { process_name, .. } => {
                let apps = self.apps.read().clone();
                for app in apps.iter().filter(|a| app_matches_target(a, process_name)) {
                    self.apply_pid_gain(app, Some(vol), None);
                }
            }
            AudioTarget::UnmappedApps => {
                let apps = self.apps.read().clone();
                for app in apps
                    .iter()
                    .filter(|a| !app_is_explicitly_bound(a, explicitly_bound_apps))
                {
                    self.apply_pid_gain(app, Some(vol), None);
                }
            }
            AudioTarget::SystemSounds => {
                // macOS routes alert sounds through coreaudiod; no separate user-space alert process tap
            }
        }
    }

    fn set_target_mute(
        &self,
        target: &AudioTarget,
        muted: bool,
        explicitly_bound_apps: &HashSet<String>,
    ) {
        match target {
            AudioTarget::Master => unsafe {
                let _ = ctrldeck_macos_set_master_mute(muted);
            },
            AudioTarget::Microphone => {
                unsafe {
                    let _ = ctrldeck_macos_set_mic_mute(muted);
                }
                self.mic_muted.store(muted, Ordering::Relaxed);
            }
            AudioTarget::Device { device_name } => {
                if let Ok(c) = CString::new(device_name.as_str()) {
                    unsafe {
                        let _ = ctrldeck_macos_set_named_device_mute(c.as_ptr(), muted);
                    }
                }
            }
            AudioTarget::CurrentApp => {
                let fg_pid = *self.frontmost_pid.read();
                let apps = self.apps.read().clone();
                for app in apps.iter().filter(|a| a.pid == fg_pid) {
                    self.apply_pid_gain(app, None, Some(muted));
                }
            }
            AudioTarget::App { process_name, .. } => {
                let apps = self.apps.read().clone();
                for app in apps.iter().filter(|a| app_matches_target(a, process_name)) {
                    self.apply_pid_gain(app, None, Some(muted));
                }
            }
            AudioTarget::UnmappedApps => {
                let apps = self.apps.read().clone();
                for app in apps
                    .iter()
                    .filter(|a| !app_is_explicitly_bound(a, explicitly_bound_apps))
                {
                    self.apply_pid_gain(app, None, Some(muted));
                }
            }
            AudioTarget::SystemSounds => {}
        }
    }

    fn toggle_mic_mute(&self) -> bool {
        let next = !self.mic_muted.load(Ordering::Relaxed);
        unsafe {
            let _ = ctrldeck_macos_set_mic_mute(next);
        }
        self.mic_muted.store(next, Ordering::Relaxed);
        next
    }

    fn is_mic_muted(&self) -> bool {
        self.mic_muted.load(Ordering::Relaxed)
    }

    fn refresh_sessions(&self) {
        let list = query_audio_processes();
        *self.apps.write() = list;
        unsafe {
            *self.frontmost_pid.write() = ctrldeck_macos_frontmost_pid();
            self.mic_muted
                .store(ctrldeck_macos_get_mic_mute(), Ordering::Relaxed);
        }
    }

    fn list_sessions(&self) -> Vec<AudioSessionInfo> {
        let apps = self.apps.read();
        let gains = self.gain_by_pid.read();
        let mut out = Vec::with_capacity(apps.len() + 1);

        let master_vol = unsafe { ctrldeck_macos_get_master_volume() };
        let master_muted = unsafe { ctrldeck_macos_get_master_mute() };
        out.push(AudioSessionInfo {
            process_name: "__master__".into(),
            display_name: "Master Output".into(),
            volume: master_vol,
            muted: master_muted,
            peak: 0.0,
            active: true,
            pid: None,
        });

        for app in apps.iter() {
            let g = gains.get(&app.pid).copied().unwrap_or_default();
            let peak = unsafe { ctrldeck_macos_get_process_peak(app.pid) };
            out.push(AudioSessionInfo {
                process_name: app.process_name.clone(),
                display_name: app.display_name.clone(),
                volume: g.volume,
                muted: g.muted,
                peak,
                active: app.active,
                pid: Some(app.pid as u32),
            });
        }

        out.sort_by(|a, b| a.display_name.cmp(&b.display_name));
        out
    }

    fn targets_peak(
        &self,
        targets: &[AudioTarget],
        explicitly_bound_apps: &HashSet<String>,
    ) -> f32 {
        let apps = self.apps.read();
        let fg_pid = *self.frontmost_pid.read();
        let mut max_peak = 0.0f32;
        for target in targets {
            match target {
                AudioTarget::App { process_name, .. } => {
                    for app in apps.iter().filter(|a| app_matches_target(a, process_name)) {
                        let p = unsafe { ctrldeck_macos_get_process_peak(app.pid) };
                        max_peak = max_peak.max(p);
                    }
                }
                AudioTarget::CurrentApp => {
                    for app in apps.iter().filter(|a| a.pid == fg_pid) {
                        let p = unsafe { ctrldeck_macos_get_process_peak(app.pid) };
                        max_peak = max_peak.max(p);
                    }
                }
                AudioTarget::UnmappedApps => {
                    for app in apps
                        .iter()
                        .filter(|a| !app_is_explicitly_bound(a, explicitly_bound_apps))
                    {
                        let p = unsafe { ctrldeck_macos_get_process_peak(app.pid) };
                        max_peak = max_peak.max(p);
                    }
                }
                AudioTarget::Master => {
                    for app in apps.iter() {
                        let p = unsafe { ctrldeck_macos_get_process_peak(app.pid) };
                        max_peak = max_peak.max(p);
                    }
                }
                _ => {}
            }
        }
        max_peak
    }
}
