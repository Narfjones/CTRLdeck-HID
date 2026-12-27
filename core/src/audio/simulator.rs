//! Cross-platform software audio mixer backend for live UI testing and Linux dev preview.
//! Simulates realistic per-app audio sessions (including Rocket League, Path of Exile, Discord,
//! Spotify, Chrome, OBS, CurrentApp, and named Devices) with dynamic peak VU meters.

use crate::audio::{AudioBackend, AudioSessionInfo};
use crate::config::AudioTarget;
use parking_lot::RwLock;
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Instant;

struct SimSession {
    process_name: String,
    display_name: String,
    volume: f32,
    muted: bool,
    active: bool,
    pid: Option<u32>,
    phase: f32,
}

pub struct SimulatorAudioBackend {
    sessions: RwLock<HashMap<String, SimSession>>,
    mic_muted: AtomicBool,
    started_at: Instant,
}

impl SimulatorAudioBackend {
    pub fn new() -> Self {
        let mut map = HashMap::new();
        let defaults = [
            ("__master__", "Master Output", 0.82, true, None, 0.3),
            ("__system__", "System Sounds", 0.65, false, None, 1.1),
            ("discord.exe", "Discord", 0.78, true, Some(4812), 1.9),
            ("spotify.exe", "Spotify", 0.56, true, Some(6204), 2.7),
            ("rocketleague.exe", "Rocket League", 0.72, true, Some(9108), 3.4),
            ("pathofexile_x64.exe", "Path of Exile", 0.72, false, Some(8420), 3.9),
            ("chrome.exe", "Google Chrome", 0.64, true, Some(3310), 4.4),
            ("obs64.exe", "OBS Studio", 0.85, false, Some(7450), 5.0),
        ];

        for (proc_name, display, vol, active, pid, phase) in defaults {
            map.insert(
                proc_name.to_string(),
                SimSession {
                    process_name: proc_name.to_string(),
                    display_name: display.to_string(),
                    volume: vol,
                    muted: false,
                    active,
                    pid,
                    phase,
                },
            );
        }

        Self {
            sessions: RwLock::new(map),
            mic_muted: AtomicBool::new(false),
            started_at: Instant::now(),
        }
    }

    fn compute_peak(&self, session: &SimSession) -> f32 {
        if !session.active || session.muted || session.volume <= 0.005 {
            return 0.0;
        }
        let t = self.started_at.elapsed().as_secs_f32();
        let wave = ((t * 5.2 + session.phase).sin() * 0.5 + 0.5) * 0.55
            + ((t * 11.7 + session.phase * 1.7).cos() * 0.5 + 0.5) * 0.30
            + 0.12;
        (wave * session.volume).clamp(0.0, 1.0)
    }
}

impl Default for SimulatorAudioBackend {
    fn default() -> Self {
        Self::new()
    }
}

impl AudioBackend for SimulatorAudioBackend {
    fn backend_name(&self) -> &'static str {
        "Software Audio Simulator"
    }

    fn set_target_volume(
        &self,
        target: &AudioTarget,
        volume: f32,
        explicitly_bound_apps: &HashSet<String>,
    ) {
        let vol = volume.clamp(0.0, 1.0);
        let mut guard = self.sessions.write();
        match target {
            AudioTarget::Master => {
                if let Some(s) = guard.get_mut("__master__") {
                    s.volume = vol;
                }
            }
            AudioTarget::SystemSounds => {
                if let Some(s) = guard.get_mut("__system__") {
                    s.volume = vol;
                }
            }
            AudioTarget::CurrentApp => {
                if let Some(s) = guard.get_mut("rocketleague.exe") {
                    s.volume = vol;
                }
            }
            AudioTarget::App {
                process_name,
                display_name,
            } => {
                let key = process_name.to_lowercase();
                guard
                    .entry(key.clone())
                    .and_modify(|s| s.volume = vol)
                    .or_insert_with(|| SimSession {
                        process_name: key,
                        display_name: display_name.clone(),
                        volume: vol,
                        muted: false,
                        active: true,
                        pid: Some(12000),
                        phase: 0.9,
                    });
            }
            AudioTarget::UnmappedApps => {
                for (k, s) in guard.iter_mut() {
                    if k != "__master__" && k != "__system__" && !explicitly_bound_apps.contains(k)
                    {
                        s.volume = vol;
                    }
                }
            }
            AudioTarget::Microphone | AudioTarget::Device { .. } => {}
        }
    }

    fn set_target_mute(
        &self,
        target: &AudioTarget,
        muted: bool,
        explicitly_bound_apps: &HashSet<String>,
    ) {
        let mut guard = self.sessions.write();
        match target {
            AudioTarget::Master => {
                if let Some(s) = guard.get_mut("__master__") {
                    s.muted = muted;
                }
            }
            AudioTarget::SystemSounds => {
                if let Some(s) = guard.get_mut("__system__") {
                    s.muted = muted;
                }
            }
            AudioTarget::CurrentApp => {
                if let Some(s) = guard.get_mut("rocketleague.exe") {
                    s.muted = muted;
                }
            }
            AudioTarget::App { process_name, .. } => {
                let key = process_name.to_lowercase();
                if let Some(s) = guard.get_mut(&key) {
                    s.muted = muted;
                }
            }
            AudioTarget::UnmappedApps => {
                for (k, s) in guard.iter_mut() {
                    if k != "__master__" && k != "__system__" && !explicitly_bound_apps.contains(k)
                    {
                        s.muted = muted;
                    }
                }
            }
            AudioTarget::Microphone => {
                self.mic_muted.store(muted, Ordering::Relaxed);
            }
            AudioTarget::Device { .. } => {}
        }
    }

    fn toggle_mic_mute(&self) -> bool {
        let prev = self.mic_muted.fetch_xor(true, Ordering::Relaxed);
        !prev
    }

    fn is_mic_muted(&self) -> bool {
        self.mic_muted.load(Ordering::Relaxed)
    }

    fn refresh_sessions(&self) {}

    fn list_sessions(&self) -> Vec<AudioSessionInfo> {
        let guard = self.sessions.read();
        let mut out: Vec<AudioSessionInfo> = guard
            .values()
            .map(|s| AudioSessionInfo {
                process_name: s.process_name.clone(),
                display_name: s.display_name.clone(),
                volume: s.volume,
                muted: s.muted,
                peak: self.compute_peak(s),
                active: s.active,
                pid: s.pid,
            })
            .collect();
        out.sort_by(|a, b| a.display_name.cmp(&b.display_name));
        out
    }

    fn targets_peak(
        &self,
        targets: &[AudioTarget],
        explicitly_bound_apps: &HashSet<String>,
    ) -> f32 {
        let guard = self.sessions.read();
        let mut max_peak = 0.0f32;
        for target in targets {
            match target {
                AudioTarget::Master => {
                    if let Some(s) = guard.get("__master__") {
                        max_peak = max_peak.max(self.compute_peak(s));
                    }
                }
                AudioTarget::SystemSounds => {
                    if let Some(s) = guard.get("__system__") {
                        max_peak = max_peak.max(self.compute_peak(s));
                    }
                }
                AudioTarget::CurrentApp => {
                    if let Some(s) = guard.get("rocketleague.exe") {
                        max_peak = max_peak.max(self.compute_peak(s));
                    }
                }
                AudioTarget::App { process_name, .. } => {
                    if let Some(s) = guard.get(&process_name.to_lowercase()) {
                        max_peak = max_peak.max(self.compute_peak(s));
                    }
                }
                AudioTarget::UnmappedApps => {
                    for (k, s) in guard.iter() {
                        if k != "__master__"
                            && k != "__system__"
                            && !explicitly_bound_apps.contains(k)
                        {
                            max_peak = max_peak.max(self.compute_peak(s));
                        }
                    }
                }
                AudioTarget::Microphone | AudioTarget::Device { .. } => {}
            }
        }
        max_peak
    }
}
