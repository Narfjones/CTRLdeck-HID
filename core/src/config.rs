//! Persistent configuration, dynamic hardware layout (2x6, 4x6, 4x12, 6x12), profiles, and macros.

use crate::dsp::{ResponseCurve, SliderDspConfig};
use crate::protocol::{DeviceModel, MAX_BUTTONS, MAX_SLIDERS};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ThemePreset {
    /// Logitech G HUB inspired: matte charcoal + electric cyan
    Logitech,
    /// Razer Synapse inspired: obsidian carbon + venom neon green
    Razer,
    /// Redragon inspired: gunmetal dark + crimson red
    Redragon,
}

impl Default for ThemePreset {
    fn default() -> Self {
        Self::Logitech
    }
}

/// Hardware potentiometer noise-reduction profile (matching deej's low/default/high concept).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NoiseReduction {
    /// High-precision pots: tightest deadband, zero host lag
    Low,
    /// Standard 10k slide pots: balanced deadband with instant response
    Default,
    /// Noisy pots or long wires: wider deadband + light smoothing
    High,
}

impl Default for NoiseReduction {
    fn default() -> Self {
        Self::Default
    }
}

impl NoiseReduction {
    pub fn apply_to_dsp(self, dsp: &mut SliderDspConfig) {
        match self {
            Self::Low => {
                dsp.deadband = 0.0015;
                dsp.smoothing_alpha = 1.0;
            }
            Self::Default => {
                dsp.deadband = 0.0025;
                dsp.smoothing_alpha = 1.0;
            }
            Self::High => {
                dsp.deadband = 0.008;
                dsp.smoothing_alpha = 0.55;
            }
        }
    }
}

/// Target controlled by a physical slider channel (zero external apps required).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum AudioTarget {
    /// Master Windows/macOS output endpoint volume
    Master,
    /// Default microphone / capture endpoint volume
    Microphone,
    /// Windows System Sounds session
    SystemSounds,
    /// Every currently playing audio app NOT explicitly bound to another slider
    UnmappedApps,
    /// Currently focused / foreground application on Windows (equivalent to `deej.current`)
    CurrentApp,
    /// Specific OS audio output or input device by friendly name
    Device { device_name: String },
    /// Specific application process name (case-insensitive, e.g. "discord.exe")
    App {
        process_name: String,
        display_name: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SliderChannelConfig {
    pub index: usize,
    pub label: String,
    pub accent_hex: String,
    pub targets: Vec<AudioTarget>,
    pub dsp: SliderDspConfig,
    pub muted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KeyStep {
    pub keys: Vec<String>,
    pub delay_ms: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MediaCommand {
    PlayPause,
    NextTrack,
    PrevTrack,
    Stop,
    VolumeMute,
    VolumeUp,
    VolumeDown,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum MacroAction {
    None,
    KeyCombo { keys: Vec<String> },
    KeySequence { steps: Vec<KeyStep> },
    TypeText { text: String },
    Media { command: MediaCommand },
    ToggleSliderMute { slider_index: usize },
    ToggleMicMute,
    SetChannelVolume { slider_index: usize, percent: u8 },
    LaunchApp { path: String, args: Vec<String> },
    RunCommand { command: String },
    SwitchProfile { profile_id: Option<String> },
}

impl Default for MacroAction {
    fn default() -> Self {
        Self::None
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MacroButtonConfig {
    pub index: usize,
    pub label: String,
    pub subtitle: String,
    pub icon: String,
    pub color_hex: String,
    pub action: MacroAction,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Profile {
    pub id: String,
    pub name: String,
    pub description: String,
    pub sliders: Vec<SliderChannelConfig>,
    pub buttons: Vec<MacroButtonConfig>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HardwareConfig {
    /// Active hardware model (`2x6`, `4x6`, `4x12`, `6x12`) — updated automatically from HID reports!
    pub model: DeviceModel,
    /// Derived active physical slider count (2, 4, or 6)
    pub slider_count: u8,
    /// Derived active physical macro key count (4, 6, or 12)
    pub button_count: u8,
    /// Dynamically switch layout whenever a different PulseDeck model connects over USB HID
    pub auto_detect_layout: bool,
    /// Global hardware potentiometer noise-reduction preset
    pub noise_reduction: NoiseReduction,
    /// Optional explicit USB Vendor ID filter (None = auto-detect known Pro Micro VIDs + usage page 0xFF00)
    pub usb_vid: Option<u16>,
    /// Optional explicit USB Product ID filter
    pub usb_pid: Option<u16>,
    /// Keep deck interactive in simulator mode when no Pro Micro is plugged in
    pub auto_simulator_fallback: bool,
    /// Elevate HID/Audio worker thread priority for lowest jitter on Windows
    pub high_priority_thread: bool,
}

impl Default for HardwareConfig {
    fn default() -> Self {
        let model = DeviceModel::Model4x12;
        Self {
            model,
            slider_count: model.slider_count(),
            button_count: model.button_count(),
            auto_detect_layout: true,
            noise_reduction: NoiseReduction::Default,
            usb_vid: None,
            usb_pid: None,
            auto_simulator_fallback: true,
            high_priority_thread: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfig {
    pub version: u32,
    pub theme: ThemePreset,
    #[serde(default)]
    pub active_skin_id: Option<String>,
    pub start_minimized: bool,
    pub launch_on_startup: bool,
    pub hardware: HardwareConfig,
    pub active_profile_id: String,
    pub profiles: Vec<Profile>,
}

impl Default for AppConfig {
    fn default() -> Self {
        let gaming = default_gaming_profile();
        let streaming = default_streaming_profile();
        let studio = default_studio_profile();
        Self {
            version: 3,
            theme: ThemePreset::Logitech,
            active_skin_id: Some("hifi-amber".into()),
            start_minimized: false,
            launch_on_startup: false,
            hardware: HardwareConfig::default(),
            active_profile_id: gaming.id.clone(),
            profiles: vec![gaming, streaming, studio],
        }
    }
}

pub const DEFAULT_PROFILE_ID: &str = "gaming";

impl AppConfig {
    pub fn active_profile(&self) -> &Profile {
        self.profiles
            .iter()
            .find(|p| p.id == self.active_profile_id)
            .unwrap_or(&self.profiles[0])
    }

    pub fn active_profile_mut(&mut self) -> &mut Profile {
        if let Some(pos) = self
            .profiles
            .iter()
            .position(|p| p.id == self.active_profile_id)
        {
            &mut self.profiles[pos]
        } else {
            &mut self.profiles[0]
        }
    }

    /// Sync derived counts from `hardware.model`, guarantee the original default profile
    /// (`DEFAULT_PROFILE_ID`) can never be deleted, and ensure every profile always has all
    /// 6 slider slots and 12 macro slots allocated so switching between 2x6 / 4x6 / 4x12 / 6x12
    /// never loses saved bindings.
    pub fn normalize(&mut self) {
        self.hardware.slider_count = self.hardware.model.slider_count();
        self.hardware.button_count = self.hardware.model.button_count();

        // The original default profile is permanent and undeletable (though it may be renamed)
        if !self.profiles.iter().any(|p| p.id == DEFAULT_PROFILE_ID) {
            self.profiles.insert(0, default_gaming_profile());
        }
        let default_sliders = default_gaming_profile().sliders;
        let default_buttons = default_gaming_profile().buttons;

        let migrate_to_v3 = self.version < 3;
        let valid_ids: std::collections::HashSet<String> =
            self.profiles.iter().map(|p| p.id.clone()).collect();

        for (p_idx, profile) in self.profiles.iter_mut().enumerate() {
            let trimmed: String = profile.name.trim().chars().take(32).collect();
            profile.name = if trimmed.is_empty() {
                if profile.id == DEFAULT_PROFILE_ID {
                    "Gaming".into()
                } else {
                    format!("Profile {}", p_idx + 1)
                }
            } else {
                trimmed
            };

            while profile.sliders.len() < MAX_SLIDERS {
                let idx = profile.sliders.len();
                let fallback = default_sliders.get(idx).cloned().unwrap_or_else(|| {
                    SliderChannelConfig {
                        index: idx,
                        label: format!("CH {}", idx + 1),
                        accent_hex: "#00B8FC".into(),
                        targets: vec![],
                        dsp: SliderDspConfig::default(),
                        muted: false,
                    }
                });
                profile.sliders.push(fallback);
            }
            for slider in &mut profile.sliders {
                slider.dsp.curve = ResponseCurve::StudioTaper;
                if migrate_to_v3 {
                    slider.dsp.inverted = true;
                }
            }
            while profile.buttons.len() < MAX_BUTTONS {
                let idx = profile.buttons.len();
                let fallback = default_buttons.get(idx).cloned().unwrap_or_else(|| {
                    MacroButtonConfig {
                        index: idx,
                        label: format!("M{}", idx + 1),
                        subtitle: "Unassigned".into(),
                        icon: "zap".into(),
                        color_hex: "#00B8FC".into(),
                        action: MacroAction::None,
                    }
                });
                profile.buttons.push(fallback);
            }
            for button in &mut profile.buttons {
                if let MacroAction::SwitchProfile {
                    profile_id: Some(target_id),
                } = &mut button.action
                {
                    if !valid_ids.contains(target_id.as_str()) {
                        button.action = MacroAction::SwitchProfile { profile_id: None };
                    }
                }
            }
        }
        if migrate_to_v3 {
            self.version = 3;
        }
        if !self.profiles.iter().any(|p| p.id == self.active_profile_id) {
            self.active_profile_id = DEFAULT_PROFILE_ID.to_string();
        }
    }

    pub fn default_config_path() -> PathBuf {
        if let Some(proj) = directories::ProjectDirs::from("io", "pulsedeck", "PulseDeck") {
            proj.config_dir().join("config.json")
        } else {
            PathBuf::from("pulsedeck.config.json")
        }
    }

    pub fn load_or_default(path: &Path) -> Self {
        if let Ok(raw) = fs::read_to_string(path) {
            if let Ok(mut cfg) = serde_json::from_str::<AppConfig>(&raw) {
                let was_old = cfg.version < 3;
                cfg.normalize();
                if was_old {
                    let _ = cfg.save(path);
                }
                return cfg;
            }
        }
        let mut cfg = Self::default();
        cfg.normalize();
        cfg
    }

    pub fn save(&self, path: &Path) -> std::io::Result<()> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let json = serde_json::to_string_pretty(self)
            .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
        fs::write(path, json)
    }
}

fn default_gaming_profile() -> Profile {
    Profile {
        id: "gaming".into(),
        name: "Gaming".into(),
        description: "Master, voice, music, and game volume faders".into(),
        sliders: vec![
            SliderChannelConfig {
                index: 0,
                label: "MASTER".into(),
                accent_hex: "#00B8FC".into(),
                targets: vec![AudioTarget::Master],
                dsp: SliderDspConfig::default(),
                muted: false,
            },
            SliderChannelConfig {
                index: 1,
                label: "VOICE".into(),
                accent_hex: "#38BDF8".into(),
                targets: vec![AudioTarget::App {
                    process_name: "discord.exe".into(),
                    display_name: "Discord".into(),
                }],
                dsp: SliderDspConfig::default(),
                muted: false,
            },
            SliderChannelConfig {
                index: 2,
                label: "MUSIC".into(),
                accent_hex: "#22C55E".into(),
                targets: vec![AudioTarget::App {
                    process_name: "spotify.exe".into(),
                    display_name: "Spotify".into(),
                }],
                dsp: SliderDspConfig::default(),
                muted: false,
            },
            SliderChannelConfig {
                index: 3,
                label: "GAME".into(),
                accent_hex: "#F59E0B".into(),
                targets: vec![
                    AudioTarget::App {
                        process_name: "rocketleague.exe".into(),
                        display_name: "Rocket League".into(),
                    },
                    AudioTarget::App {
                        process_name: "pathofexile_x64.exe".into(),
                        display_name: "Path of Exile".into(),
                    },
                    AudioTarget::UnmappedApps,
                ],
                dsp: SliderDspConfig::default(),
                muted: false,
            },
            SliderChannelConfig {
                index: 4,
                label: "BROWSER".into(),
                accent_hex: "#06B6D4".into(),
                targets: vec![AudioTarget::App {
                    process_name: "chrome.exe".into(),
                    display_name: "Google Chrome".into(),
                }],
                dsp: SliderDspConfig::default(),
                muted: false,
            },
            SliderChannelConfig {
                index: 5,
                label: "ACTIVE".into(),
                accent_hex: "#F97316".into(),
                targets: vec![AudioTarget::CurrentApp],
                dsp: SliderDspConfig::default(),
                muted: false,
            },
        ],
        buttons: vec![
            MacroButtonConfig {
                index: 0,
                label: "MIC MUTE".into(),
                subtitle: "Toggle Mic".into(),
                icon: "mic-off".into(),
                color_hex: "#EF4444".into(),
                action: MacroAction::ToggleMicMute,
            },
            MacroButtonConfig {
                index: 1,
                label: "DEAFEN".into(),
                subtitle: "Ctrl+Shift+D".into(),
                icon: "headphones".into(),
                color_hex: "#F97316".into(),
                action: MacroAction::KeyCombo {
                    keys: vec!["Ctrl".into(), "Shift".into(), "D".into()],
                },
            },
            MacroButtonConfig {
                index: 2,
                label: "MUTE VC".into(),
                subtitle: "CH 2 Mute".into(),
                icon: "volume-x".into(),
                color_hex: "#38BDF8".into(),
                action: MacroAction::ToggleSliderMute { slider_index: 1 },
            },
            MacroButtonConfig {
                index: 3,
                label: "CLIP 30S".into(),
                subtitle: "Alt+F10".into(),
                icon: "video".into(),
                color_hex: "#00B8FC".into(),
                action: MacroAction::KeyCombo {
                    keys: vec!["Alt".into(), "F10".into()],
                },
            },
            MacroButtonConfig {
                index: 4,
                label: "PREV".into(),
                subtitle: "Prev Track".into(),
                icon: "skip-back".into(),
                color_hex: "#22C55E".into(),
                action: MacroAction::Media {
                    command: MediaCommand::PrevTrack,
                },
            },
            MacroButtonConfig {
                index: 5,
                label: "PLAY".into(),
                subtitle: "Play / Pause".into(),
                icon: "play".into(),
                color_hex: "#22C55E".into(),
                action: MacroAction::Media {
                    command: MediaCommand::PlayPause,
                },
            },
            MacroButtonConfig {
                index: 6,
                label: "NEXT".into(),
                subtitle: "Next Track".into(),
                icon: "skip-forward".into(),
                color_hex: "#22C55E".into(),
                action: MacroAction::Media {
                    command: MediaCommand::NextTrack,
                },
            },
            MacroButtonConfig {
                index: 7,
                label: "PROFILE".into(),
                subtitle: "Cycle Next".into(),
                icon: "layers".into(),
                color_hex: "#EAB308".into(),
                action: MacroAction::SwitchProfile { profile_id: None },
            },
            MacroButtonConfig {
                index: 8,
                label: "MUTE GAME".into(),
                subtitle: "CH 4 Mute".into(),
                icon: "gamepad-2".into(),
                color_hex: "#F59E0B".into(),
                action: MacroAction::ToggleSliderMute { slider_index: 3 },
            },
            MacroButtonConfig {
                index: 9,
                label: "DISCORD".into(),
                subtitle: "Launch App".into(),
                icon: "rocket".into(),
                color_hex: "#38BDF8".into(),
                action: MacroAction::LaunchApp {
                    path: "discord://".into(),
                    args: vec![],
                },
            },
            MacroButtonConfig {
                index: 10,
                label: "GG WP".into(),
                subtitle: "Type Macro".into(),
                icon: "terminal".into(),
                color_hex: "#00B8FC".into(),
                action: MacroAction::TypeText {
                    text: "gg wp!".into(),
                },
            },
            MacroButtonConfig {
                index: 11,
                label: "NIGHT".into(),
                subtitle: "Master 35%".into(),
                icon: "moon".into(),
                color_hex: "#94A3B8".into(),
                action: MacroAction::SetChannelVolume {
                    slider_index: 0,
                    percent: 35,
                },
            },
        ],
    }
}

fn default_streaming_profile() -> Profile {
    let mut p = default_gaming_profile();
    p.id = "streaming".into();
    p.name = "Streaming".into();
    p.description = "OBS scene hotkeys, browser audio, mic level, and active window".into();
    p.sliders[2].label = "BROWSER".into();
    p.sliders[2].targets = vec![AudioTarget::App {
        process_name: "chrome.exe".into(),
        display_name: "Google Chrome".into(),
    }];
    p.sliders[3].label = "OBS".into();
    p.sliders[3].targets = vec![
        AudioTarget::App {
            process_name: "obs64.exe".into(),
            display_name: "OBS Studio".into(),
        },
        AudioTarget::UnmappedApps,
    ];
    p.sliders[4].label = "MIC GAIN".into();
    p.sliders[4].targets = vec![AudioTarget::Microphone];
    p.buttons[3].label = "SCENE 1".into();
    p.buttons[3].subtitle = "Ctrl+Alt+F1".into();
    p.buttons[3].action = MacroAction::KeyCombo {
        keys: vec!["Ctrl".into(), "Alt".into(), "F1".into()],
    };
    p
}

fn default_studio_profile() -> Profile {
    let mut p = default_gaming_profile();
    p.id = "studio".into();
    p.name = "Work & Focus".into();
    p.description = "Clean calls, focus music, system alerts, and productivity macros".into();
    p.sliders[1].label = "MEETINGS".into();
    p.sliders[1].targets = vec![
        AudioTarget::App {
            process_name: "chrome.exe".into(),
            display_name: "Google Chrome".into(),
        },
        AudioTarget::App {
            process_name: "discord.exe".into(),
            display_name: "Discord".into(),
        },
    ];
    p.sliders[3].label = "SYSTEM".into();
    p.sliders[3].targets = vec![AudioTarget::SystemSounds, AudioTarget::UnmappedApps];
    p
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_profile_is_undeletable_and_renamable() {
        let mut cfg = AppConfig::default();

        // Renaming the original default profile persists cleanly
        cfg.profiles[0].name = "  Main Desk  ".into();
        // Deleting a non-default profile works
        cfg.profiles.retain(|p| p.id != "streaming");
        cfg.active_profile_id = "streaming".into();
        cfg.normalize();

        assert_eq!(cfg.active_profile_id, DEFAULT_PROFILE_ID);
        assert_eq!(cfg.profiles.len(), 2);
        assert_eq!(cfg.profiles[0].id, DEFAULT_PROFILE_ID);
        assert_eq!(cfg.profiles[0].name, "Main Desk");

        // Attempting to remove the original default profile restores it automatically
        cfg.profiles.retain(|p| p.id != DEFAULT_PROFILE_ID);
        cfg.normalize();
        assert!(cfg.profiles.iter().any(|p| p.id == DEFAULT_PROFILE_ID));
        assert_eq!(cfg.profiles[0].id, DEFAULT_PROFILE_ID);
    }
}
