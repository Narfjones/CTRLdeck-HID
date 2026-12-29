//! Fixed-size, zero-allocation binary Raw HID report protocol (v2) for Arduino Pro Micro (ATmega32U4).
//!
//! Supports dynamic hardware auto-detection for all 4 CTRLdeck layouts:
//!   - 2x6  (2 sliders,  6 macro keys)  -> DeviceModel::Model2x6  (id = 1)
//!   - 4x6  (4 sliders,  6 macro keys)  -> DeviceModel::Model4x6  (id = 2)
//!   - 4x12 (4 sliders, 12 macro keys)  -> DeviceModel::Model4x12 (id = 3)
//!   - 6x12 (6 sliders, 12 macro keys)  -> DeviceModel::Model6x12 (id = 4)
//!
//! Input Report (Device -> PC, 64 bytes max, active payload = 22 bytes):
//!   [0]      MAGIC_0 = 0x50 ('P')
//!   [1]      MAGIC_1 = 0x44 ('D')
//!   [2]      PROTOCOL_VERSION = 0x02 (v1 also accepted for backwards compatibility)
//!   [3]      FLAGS (bit 0: heartbeat, bit 1: calibration mode, bit 2: hardware ID pins used)
//!   [4]      SLIDER_COUNT (2, 4, or 6)
//!   [5]      BUTTON_COUNT (6 or 12)
//!   [6..8]   BUTTON_MASK (u16 LE: bit i = 1 means macro key i is pressed)
//!   [8..10]  SLIDER_0 (u16 LE: 0..=65535)
//!   [10..12] SLIDER_1 (u16 LE)
//!   [12..14] SLIDER_2 (u16 LE)
//!   [14..16] SLIDER_3 (u16 LE)
//!   [16..18] SLIDER_4 (u16 LE)  [v2+]
//!   [18..20] SLIDER_5 (u16 LE)  [v2+]
//!   [20..22] SEQUENCE (u16 LE rolling packet counter; at [16..18] in v1)
//!   [22..64] Reserved (0x00)

use serde::{Deserialize, Serialize};

pub const MAGIC_0: u8 = b'P';
pub const MAGIC_1: u8 = b'D';
pub const PROTOCOL_VERSION: u8 = 2;
pub const MAX_SLIDERS: usize = 6;
pub const MAX_BUTTONS: usize = 12;
pub const RAW_HID_REPORT_LEN: usize = 64;

/// Default NicoHood HID-Project RawHID Usage Page (`0xFFC0`) & Usage (`0x0C00`),
/// plus legacy/custom vendor usage page (`0xFF00`).
pub const DEFAULT_USAGE_PAGE: u16 = 0xFFC0;
pub const DEFAULT_USAGE: u16 = 0x0C00;
pub const ALT_USAGE_PAGE: u16 = 0xFF00;
pub const KNOWN_PRO_MICRO_VIDS: &[u16] = &[
    0x1B4F, // SparkFun Pro Micro
    0x2341, // Arduino Leonardo / Micro
    0x2A03, // Arduino.org Leonardo / Micro
    0x239A, // Adafruit ATmega32U4 boards
    0x16C0, // Generic V-USB / custom Raw HID
];

/// Returns true if a HID interface's usage page can carry PulseDeck / NicoHood RawHID reports.
#[inline]
pub const fn is_raw_hid_usage_page(usage_page: u16) -> bool {
    usage_page == DEFAULT_USAGE_PAGE
        || usage_page == ALT_USAGE_PAGE
        || usage_page >= 0xFF00
        || usage_page == 0
}

/// Supported CTRLdeck hardware configurations detected dynamically from HID reports.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum DeviceModel {
    #[serde(rename = "2x6", alias = "2x4")]
    Model2x6,
    #[serde(rename = "4x6")]
    Model4x6,
    #[serde(rename = "4x12")]
    Model4x12,
    #[serde(rename = "6x12")]
    Model6x12,
}

impl Default for DeviceModel {
    fn default() -> Self {
        Self::Model4x12
    }
}

impl DeviceModel {
    #[inline]
    pub const fn slider_count(self) -> u8 {
        match self {
            Self::Model2x6 => 2,
            Self::Model4x6 => 4,
            Self::Model4x12 => 4,
            Self::Model6x12 => 6,
        }
    }

    #[inline]
    pub const fn button_count(self) -> u8 {
        match self {
            Self::Model2x6 => 6,
            Self::Model4x6 => 6,
            Self::Model4x12 => 12,
            Self::Model6x12 => 12,
        }
    }

    #[inline]
    pub const fn label(self) -> &'static str {
        match self {
            Self::Model2x6 => "2x6",
            Self::Model4x6 => "4x6",
            Self::Model4x12 => "4x12",
            Self::Model6x12 => "6x12",
        }
    }

    /// Resolve the closest canonical CTRLdeck model from firmware-reported slider & button counts.
    #[inline]
    pub const fn from_counts(sliders: u8, buttons: u8) -> Self {
        match (sliders, buttons) {
            (0..=2, _) => Self::Model2x6,
            (3..=4, 0..=6) => Self::Model4x6,
            (3..=4, _) => Self::Model4x12,
            _ => Self::Model6x12,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct HidInputReport {
    pub version: u8,
    pub flags: u8,
    pub slider_count: u8,
    pub button_count: u8,
    pub button_mask: u16,
    pub sliders: [u16; MAX_SLIDERS],
    pub sequence: u16,
}

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum ProtocolError {
    #[error("packet too short: expected at least 18 bytes, got {0}")]
    TooShort(usize),
    #[error("invalid magic bytes: expected 'PD' (0x50 0x44), got 0x{0:02X} 0x{1:02X}")]
    InvalidMagic(u8, u8),
    #[error("unsupported protocol version: {0}")]
    UnsupportedVersion(u8),
}

impl HidInputReport {
    /// Zero-allocation parser for incoming USB Raw HID packets (supports both v1 and v2).
    #[inline]
    pub fn parse(raw: &[u8]) -> Result<Self, ProtocolError> {
        let buf = if raw.len() >= 19 && raw[0] == 0x00 && raw[1] == MAGIC_0 && raw[2] == MAGIC_1 {
            &raw[1..]
        } else {
            raw
        };

        if buf.len() < 18 {
            return Err(ProtocolError::TooShort(buf.len()));
        }
        if buf[0] != MAGIC_0 || buf[1] != MAGIC_1 {
            return Err(ProtocolError::InvalidMagic(buf[0], buf[1]));
        }

        let version = buf[2];
        if version != 1 && version != PROTOCOL_VERSION {
            return Err(ProtocolError::UnsupportedVersion(version));
        }

        if version == PROTOCOL_VERSION && buf.len() < 22 {
            return Err(ProtocolError::TooShort(buf.len()));
        }

        let slider_count = buf[4].clamp(2, MAX_SLIDERS as u8);
        let button_count = buf[5].clamp(4, MAX_BUTTONS as u8);
        let button_mask = u16::from_le_bytes([buf[6], buf[7]]);

        let mut sliders = [0u16; MAX_SLIDERS];
        sliders[0] = u16::from_le_bytes([buf[8], buf[9]]);
        sliders[1] = u16::from_le_bytes([buf[10], buf[11]]);
        sliders[2] = u16::from_le_bytes([buf[12], buf[13]]);
        sliders[3] = u16::from_le_bytes([buf[14], buf[15]]);

        let sequence = if version == PROTOCOL_VERSION {
            sliders[4] = u16::from_le_bytes([buf[16], buf[17]]);
            sliders[5] = u16::from_le_bytes([buf[18], buf[19]]);
            u16::from_le_bytes([buf[20], buf[21]])
        } else {
            u16::from_le_bytes([buf[16], buf[17]])
        };

        Ok(Self {
            version,
            flags: buf[3],
            slider_count,
            button_count,
            button_mask,
            sliders,
            sequence,
        })
    }

    /// Encode report to a 64-byte fixed v2 array.
    #[inline]
    pub fn encode(&self) -> [u8; RAW_HID_REPORT_LEN] {
        let mut out = [0u8; RAW_HID_REPORT_LEN];
        out[0] = MAGIC_0;
        out[1] = MAGIC_1;
        out[2] = PROTOCOL_VERSION;
        out[3] = self.flags;
        out[4] = self.slider_count;
        out[5] = self.button_count;
        let mask_bytes = self.button_mask.to_le_bytes();
        out[6] = mask_bytes[0];
        out[7] = mask_bytes[1];
        for i in 0..MAX_SLIDERS {
            let bytes = self.sliders[i].to_le_bytes();
            out[8 + i * 2] = bytes[0];
            out[9 + i * 2] = bytes[1];
        }
        let seq = self.sequence.to_le_bytes();
        out[20] = seq[0];
        out[21] = seq[1];
        out
    }

    /// Canonical PulseDeck model derived dynamically from this packet's reported counts.
    #[inline]
    pub const fn detected_model(&self) -> DeviceModel {
        DeviceModel::from_counts(self.slider_count, self.button_count)
    }

    #[inline]
    pub fn is_heartbeat(&self) -> bool {
        (self.flags & 0x01) != 0
    }

    #[inline]
    pub fn slider_normalized(&self, index: usize) -> f32 {
        if index >= MAX_SLIDERS {
            return 0.0;
        }
        self.sliders[index] as f32 / 65535.0
    }

    #[inline]
    pub fn is_button_pressed(&self, index: usize) -> bool {
        if index >= MAX_BUTTONS {
            return false;
        }
        (self.button_mask & (1u16 << index)) != 0
    }
}

/// Output Report (PC -> Device, 64 bytes) for status LEDs / mute indicators / active profile index.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct HidOutputReport {
    pub profile_index: u8,
    pub muted_slider_mask: u8,
    pub led_brightness: u8,
    pub accent_rgb: [u8; 3],
}

impl HidOutputReport {
    pub fn encode(&self) -> [u8; RAW_HID_REPORT_LEN] {
        let mut out = [0u8; RAW_HID_REPORT_LEN];
        out[0] = MAGIC_0;
        out[1] = MAGIC_1;
        out[2] = PROTOCOL_VERSION;
        out[3] = 0x80;
        out[4] = self.profile_index;
        out[5] = self.muted_slider_mask;
        out[6] = self.led_brightness;
        out[7] = self.accent_rgb[0];
        out[8] = self.accent_rgb[1];
        out[9] = self.accent_rgb[2];
        out
    }
}

/// Backwards-compatible parser for legacy CTRLdeck pipe-delimited serial lines
/// (e.g. `512|1023|0|768` from CTRLDeck-12x4.ino or `45|100|0|80` from CTRLDeck-6x4.ino).
/// Automatically normalizes both 0..100 and 0..1023 ranges into 0..65535 and infers slider count.
pub fn parse_legacy_serial_line(
    line: &str,
    sequence: u16,
    existing_button_count: u8,
) -> Option<HidInputReport> {
    let trimmed = line.trim();
    if trimmed.is_empty() || !trimmed.contains('|') {
        return None;
    }
    let mut raw_vals = [0u16; MAX_SLIDERS];
    let mut count = 0usize;
    let mut max_seen = 0u16;
    for part in trimmed.split('|') {
        if count >= MAX_SLIDERS {
            break;
        }
        let val: u16 = part.trim().parse().ok()?;
        raw_vals[count] = val;
        if val > max_seen {
            max_seen = val;
        }
        count += 1;
    }
    if count < 2 {
        return None;
    }

    // Legacy CTRLDeck-6x4 / 6x2 mapped values to 0..100; CTRLDeck-12x4 sent raw 0..1023 ADC.
    let scale_max = if max_seen <= 100 { 100.0f32 } else { 1023.0f32 };
    let mut sliders = [0u16; MAX_SLIDERS];
    for i in 0..count {
        let norm = (raw_vals[i] as f32 / scale_max).clamp(0.0, 1.0);
        sliders[i] = (norm * 65535.0).round() as u16;
    }

    Some(HidInputReport {
        version: PROTOCOL_VERSION,
        flags: 0,
        slider_count: count as u8,
        button_count: existing_button_count.clamp(4, MAX_BUTTONS as u8),
        button_mask: 0,
        sliders,
        sequence,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_legacy_ctrldeck_serial_lines() {
        // CTRLDeck-12x4.ino raw 10-bit format
        let r1 = parse_legacy_serial_line("0|512|1023|256\r\n", 1, 12).expect("valid 10-bit line");
        assert_eq!(r1.slider_count, 4);
        assert_eq!(r1.detected_model(), DeviceModel::Model4x12);
        assert_eq!(r1.sliders[0], 0);
        assert_eq!(r1.sliders[2], 65535);

        // CTRLDeck-6x4.ino mapped 0..100 format
        let r2 = parse_legacy_serial_line("100|50|0|75\n", 2, 6).expect("valid 0..100 line");
        assert_eq!(r2.slider_count, 4);
        assert_eq!(r2.detected_model(), DeviceModel::Model4x6);
        assert_eq!(r2.sliders[0], 65535);
    }

    #[test]
    fn roundtrip_6x12_raw_hid_packet() {
        let report = HidInputReport {
            version: PROTOCOL_VERSION,
            flags: 0,
            slider_count: 6,
            button_count: 12,
            button_mask: 0b0000_1010_0001_0101,
            sliders: [0, 12000, 32768, 49152, 58000, 65535],
            sequence: 4201,
        };
        let encoded = report.encode();
        let decoded = HidInputReport::parse(&encoded).expect("valid v2 packet");
        assert_eq!(report, decoded);
        assert_eq!(decoded.detected_model(), DeviceModel::Model6x12);
        assert!((decoded.slider_normalized(5) - 1.0).abs() < 1e-6);
    }

    #[test]
    fn resolves_all_four_device_models() {
        assert_eq!(DeviceModel::from_counts(2, 6), DeviceModel::Model2x6);
        assert_eq!(DeviceModel::from_counts(4, 6), DeviceModel::Model4x6);
        assert_eq!(DeviceModel::from_counts(4, 12), DeviceModel::Model4x12);
        assert_eq!(DeviceModel::from_counts(6, 12), DeviceModel::Model6x12);
    }

    #[test]
    fn handles_leading_zero_report_id() {
        let report = HidInputReport {
            version: PROTOCOL_VERSION,
            flags: 1,
            slider_count: 2,
            button_count: 6,
            button_mask: 0x003F,
            sliders: [1000, 2000, 0, 0, 0, 0],
            sequence: 99,
        };
        let encoded = report.encode();
        let mut with_id = [0u8; RAW_HID_REPORT_LEN + 1];
        with_id[0] = 0x00;
        with_id[1..].copy_from_slice(&encoded);
        let decoded = HidInputReport::parse(&with_id).expect("handles report ID 0");
        assert_eq!(report, decoded);
        assert_eq!(decoded.detected_model(), DeviceModel::Model2x6);
        assert!(decoded.is_heartbeat());
    }

    #[test]
    fn matches_nicohood_and_vendor_usage_pages() {
        assert_eq!(DEFAULT_USAGE_PAGE, 0xFFC0);
        assert_eq!(DEFAULT_USAGE, 0x0C00);
        assert!(is_raw_hid_usage_page(0xFFC0));
        assert!(is_raw_hid_usage_page(0xFF00));
        assert!(is_raw_hid_usage_page(0x0000));
        assert!(!is_raw_hid_usage_page(0x0001)); // Generic Desktop (Keyboard/Mouse)
    }
}
