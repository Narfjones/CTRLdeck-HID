//! Cross-platform, ultra-low-latency audio control abstraction.
//!
//! Architecture for minimum slider-to-audio latency:
//! - On Windows (`windows.rs`): pre-caches WASAPI COM `ISimpleAudioVolume` and `IAudioEndpointVolume`
//!   handles indexed by lowercase executable name so slider changes execute in ~0.05-0.2 ms
//!   without ever enumerating sessions or querying processes on the hot path.
//! - On macOS (`macos.rs`): CoreAudio HAL master/input control + clean extension hooks for
//!   macOS 14.2+ `AudioHardwareCreateProcessTap` per-app gain routing.
//! - On Linux / dev / Simulator Mode (`simulator.rs`): software mixer with simulated apps & VU meters.

pub mod simulator;

#[cfg(target_os = "windows")]
pub mod windows;

#[cfg(target_os = "macos")]
pub mod macos;

use crate::config::AudioTarget;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioSessionInfo {
    /// Lowercase process name, e.g. "discord.exe" (or special id like "__master__", "__mic__")
    pub process_name: String,
    /// Human-friendly display label, e.g. "Discord"
    pub display_name: String,
    /// Current scalar volume (0.0..=1.0)
    pub volume: f32,
    /// Current mute state
    pub muted: bool,
    /// Live peak audio meter level (0.0..=1.0) for visual VU feedback
    pub peak: f32,
    /// Whether the session is actively playing audio right now
    pub active: bool,
    /// Process ID if backed by an OS process
    pub pid: Option<u32>,
}

/// Platform-agnostic trait implemented by Windows WASAPI, macOS CoreAudio, and the Simulator.
pub trait AudioBackend: Send + Sync {
    /// Name of the active OS audio engine (e.g. "Windows WASAPI (Cached COM)", "Simulator").
    fn backend_name(&self) -> &'static str;

    /// Apply scalar volume (0.0..=1.0) to a single target on the hot path.
    /// Must avoid allocations and OS enumeration wherever possible.
    fn set_target_volume(
        &self,
        target: &AudioTarget,
        volume: f32,
        explicitly_bound_apps: &HashSet<String>,
    );

    /// Apply mute state to a single target on the hot path.
    fn set_target_mute(
        &self,
        target: &AudioTarget,
        muted: bool,
        explicitly_bound_apps: &HashSet<String>,
    );

    /// Toggle default microphone mute; returns the new mute state.
    fn toggle_mic_mute(&self) -> bool;

    /// Get current default microphone mute state.
    fn is_mic_muted(&self) -> bool;

    /// Refresh OS audio sessions (called off the slider hot path).
    fn refresh_sessions(&self);

    /// Return snapshot of currently known audio sessions + peak levels for UI display.
    fn list_sessions(&self) -> Vec<AudioSessionInfo>;

    /// Compute peak meter (0.0..=1.0) for a set of slider targets.
    fn targets_peak(
        &self,
        targets: &[AudioTarget],
        explicitly_bound_apps: &HashSet<String>,
    ) -> f32;
}

/// Create the optimal native audio backend for the current platform.
pub fn create_platform_backend(force_simulator: bool) -> Box<dyn AudioBackend> {
    if force_simulator {
        return Box::new(simulator::SimulatorAudioBackend::new());
    }

    #[cfg(target_os = "windows")]
    {
        match windows::WindowsWasapiBackend::new() {
            Ok(backend) => return Box::new(backend),
            Err(err) => {
                tracing::warn!(
                    "Failed to initialize Windows WASAPI backend ({err}), falling back to simulator"
                );
            }
        }
    }

    #[cfg(target_os = "macos")]
    {
        return Box::new(macos::MacOsAudioBackend::new());
    }

    Box::new(simulator::SimulatorAudioBackend::new())
}
