//! PulseDeck Core — Ultra-low-latency Arduino Pro Micro HID audio mixer & macro engine.

pub mod audio;
pub mod config;
pub mod dsp;
pub mod engine;
pub mod macro_engine;
pub mod media;
pub mod protocol;
pub mod skins;

pub use config::{
    AppConfig, AudioTarget, HardwareConfig, MacroAction, NoiseReduction, Profile, ThemePreset,
};
pub use engine::{DeviceStatus, PulseDeckEngine, RuntimeSnapshot, SliderRuntimeState};
pub use media::{DiscordStatus, MediaTransportAction, NowPlayingInfo};
pub use protocol::{DeviceModel, HidInputReport, HidOutputReport};
pub use skins::{
    SkinBevelStyle, SkinColors, SkinCornerStyle, SkinDefinition, SkinFaderCapStyle, SkinFontStyle,
    SkinImageFit, SkinTexture,
};
