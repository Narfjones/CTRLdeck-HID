//! PulseDeck Core — Ultra-low-latency Arduino Pro Micro HID audio mixer & macro engine.

pub mod audio;
pub mod config;
pub mod dsp;
pub mod engine;
pub mod macro_engine;
pub mod protocol;

pub use config::{
    AppConfig, AudioTarget, HardwareConfig, MacroAction, NoiseReduction, Profile, ThemePreset,
};
pub use engine::{DeviceStatus, PulseDeckEngine, RuntimeSnapshot, SliderRuntimeState};
pub use protocol::{DeviceModel, HidInputReport, HidOutputReport};
