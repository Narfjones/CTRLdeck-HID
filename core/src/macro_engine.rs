//! Sub-millisecond macro dispatcher.
//!
//! Uses native OS input injection:
//! - Windows: direct Win32 `SendInput` (zero subprocess overhead, <0.2ms key injection)
//! - macOS: CoreGraphics `CGEvent` hook point
//! - Non-destructive fallback logging in Linux dev / simulator environments

use crate::config::{KeyStep, MacroAction, MediaCommand};
use serde::{Deserialize, Serialize};
#[cfg(any(target_os = "windows", target_os = "macos"))]
use std::process::Command;
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MacroExecutionEvent {
    pub button_index: usize,
    pub label: String,
    pub summary: String,
    pub latency_us: u64,
    pub timestamp_ms: u64,
}

#[derive(Debug, Clone)]
pub enum InternalMacroEffect {
    None,
    ToggleSliderMute(usize),
    ToggleMicMute,
    SetChannelVolume { slider_index: usize, percent: u8 },
    SwitchProfile { profile_id: Option<String> },
}

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Dispatch a macro action. Returns an `InternalMacroEffect` if the action targets
/// PulseDeck's own mixer or profile state, or executes OS input/launch directly.
pub fn execute_macro_action(action: &MacroAction) -> (InternalMacroEffect, String) {
    match action {
        MacroAction::None => (InternalMacroEffect::None, "No action assigned".into()),
        MacroAction::KeyCombo { keys } => {
            send_key_combo(keys);
            (
                InternalMacroEffect::None,
                format!("Sent combo {}", keys.join("+")),
            )
        }
        MacroAction::KeySequence { steps } => {
            let steps_owned = steps.clone();
            let count = steps_owned.len();
            // Run multi-step timed sequences on a detached thread so the HID hot path never sleeps!
            thread::spawn(move || run_key_sequence(&steps_owned));
            (
                InternalMacroEffect::None,
                format!("Running {count}-step sequence"),
            )
        }
        MacroAction::TypeText { text } => {
            let text_owned = text.clone();
            thread::spawn(move || send_unicode_text(&text_owned));
            (
                InternalMacroEffect::None,
                format!("Typed \"{}\"", truncate(text, 24)),
            )
        }
        MacroAction::Media { command } => {
            send_media_command(*command);
            (InternalMacroEffect::None, format!("Media: {command:?}"))
        }
        MacroAction::ToggleSliderMute { slider_index } => (
            InternalMacroEffect::ToggleSliderMute(*slider_index),
            format!("Toggled mute on Slider {}", slider_index + 1),
        ),
        MacroAction::ToggleMicMute => (
            InternalMacroEffect::ToggleMicMute,
            "Toggled Microphone Mute".into(),
        ),
        MacroAction::SetChannelVolume {
            slider_index,
            percent,
        } => (
            InternalMacroEffect::SetChannelVolume {
                slider_index: *slider_index,
                percent: (*percent).min(100),
            },
            format!("Set Slider {} to {}%", slider_index + 1, (*percent).min(100)),
        ),
        MacroAction::LaunchApp { path, args } => {
            launch_app(path, args);
            (
                InternalMacroEffect::None,
                format!("Launched {}", truncate(path, 28)),
            )
        }
        MacroAction::RunCommand { command } => {
            run_shell_command(command);
            (
                InternalMacroEffect::None,
                format!("Ran `{}`", truncate(command, 28)),
            )
        }
        MacroAction::SwitchProfile { profile_id } => (
            InternalMacroEffect::SwitchProfile {
                profile_id: profile_id.clone(),
            },
            match profile_id {
                Some(id) => format!("Switched to profile {id}"),
                None => "Cycled to next profile".into(),
            },
        ),
    }
}

fn truncate(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        s.to_string()
    } else {
        let mut out: String = s.chars().take(max.saturating_sub(1)).collect();
        out.push('…');
        out
    }
}

fn run_key_sequence(steps: &[KeyStep]) {
    for step in steps {
        if !step.keys.is_empty() {
            send_key_combo(&step.keys);
        }
        if step.delay_ms > 0 {
            thread::sleep(Duration::from_millis(step.delay_ms as u64));
        }
    }
}

fn launch_app(path: &str, args: &[String]) {
    if path.trim().is_empty() {
        return;
    }
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        if path.contains("://") {
            let _ = Command::new("cmd")
                .args(["/C", "start", "", path])
                .creation_flags(CREATE_NO_WINDOW)
                .spawn();
        } else {
            let _ = Command::new(path).args(args).spawn();
        }
    }
    #[cfg(target_os = "macos")]
    {
        let _ = Command::new("open").arg(path).args(args).spawn();
    }
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        let _ = (path, args);
        tracing::info!("Simulated LaunchApp: {path}");
    }
}

fn run_shell_command(command: &str) {
    if command.trim().is_empty() {
        return;
    }
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let _ = Command::new("cmd")
            .args(["/C", command])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
    }
    #[cfg(target_os = "macos")]
    {
        let _ = Command::new("sh").args(["-c", command]).spawn();
    }
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        tracing::info!("Simulated RunCommand: {command}");
    }
}

#[cfg(target_os = "windows")]
fn send_key_combo(keys: &[String]) {
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, VIRTUAL_KEY,
    };

    let vks: Vec<u16> = keys.iter().filter_map(|k| parse_windows_vk(k)).collect();
    if vks.is_empty() {
        return;
    }

    let mut inputs = Vec::with_capacity(vks.len() * 2);
    for &vk in &vks {
        inputs.push(INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: VIRTUAL_KEY(vk),
                    ..Default::default()
                },
            },
        });
    }
    for &vk in vks.iter().rev() {
        inputs.push(INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: VIRTUAL_KEY(vk),
                    dwFlags: KEYEVENTF_KEYUP,
                    ..Default::default()
                },
            },
        });
    }

    unsafe {
        let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
    }
}

#[cfg(target_os = "windows")]
fn send_unicode_text(text: &str) {
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, KEYEVENTF_UNICODE,
    };

    let mut inputs = Vec::with_capacity(text.len() * 2);
    for unit in text.encode_utf16() {
        inputs.push(INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wScan: unit,
                    dwFlags: KEYEVENTF_UNICODE,
                    ..Default::default()
                },
            },
        });
        inputs.push(INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wScan: unit,
                    dwFlags: KEYEVENTF_UNICODE | KEYEVENTF_KEYUP,
                    ..Default::default()
                },
            },
        });
    }
    if !inputs.is_empty() {
        unsafe {
            let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
        }
    }
}

#[cfg(target_os = "windows")]
fn send_media_command(cmd: MediaCommand) {
    let key = match cmd {
        MediaCommand::PlayPause => "MediaPlayPause",
        MediaCommand::NextTrack => "MediaNext",
        MediaCommand::PrevTrack => "MediaPrev",
        MediaCommand::Stop => "MediaStop",
        MediaCommand::VolumeMute => "VolumeMute",
        MediaCommand::VolumeUp => "VolumeUp",
        MediaCommand::VolumeDown => "VolumeDown",
    };
    send_key_combo(&[key.to_string()]);
}

#[cfg(target_os = "windows")]
fn parse_windows_vk(name: &str) -> Option<u16> {
    let lower = name.trim().to_ascii_lowercase();
    let vk: u16 = match lower.as_str() {
        "ctrl" | "control" => 0x11,
        "shift" => 0x10,
        "alt" => 0x12,
        "win" | "meta" | "super" | "cmd" => 0x5B,
        "enter" | "return" => 0x0D,
        "esc" | "escape" => 0x1B,
        "tab" => 0x09,
        "space" => 0x20,
        "backspace" => 0x08,
        "delete" | "del" => 0x2E,
        "up" | "arrowup" => 0x26,
        "down" | "arrowdown" => 0x28,
        "left" | "arrowleft" => 0x25,
        "right" | "arrowright" => 0x27,
        "mediaplaypause" => 0xB3,
        "medianext" => 0xB0,
        "mediaprev" => 0xB1,
        "mediastop" => 0xB2,
        "volumemute" => 0xAD,
        "volumedown" => 0xAE,
        "volumeup" => 0xAF,
        _ => {
            if let Some(num) = lower.strip_prefix('f').and_then(|n| n.parse::<u16>().ok()) {
                if (1..=24).contains(&num) {
                    return Some(0x6F + num);
                }
            }
            let mut chars = lower.chars();
            if let (Some(ch), None) = (chars.next(), chars.next()) {
                let up = ch.to_ascii_uppercase();
                if up.is_ascii_alphanumeric() {
                    return Some(up as u16);
                }
            }
            return None;
        }
    };
    Some(vk)
}

#[cfg(target_os = "macos")]
extern "C" {
    fn ctrldeck_macos_send_key_combo(keycodes: *const u16, count: usize, flags: u64);
    fn ctrldeck_macos_send_unicode_text(utf16: *const u16, len: usize);
    fn ctrldeck_macos_send_media_key(nx_key_type: i32);
}

#[cfg(target_os = "macos")]
fn send_key_combo(keys: &[String]) {
    // CGEventFlags bitmasks
    const FLAG_SHIFT: u64 = 0x0002_0000;
    const FLAG_CONTROL: u64 = 0x0004_0000;
    const FLAG_ALTERNATE: u64 = 0x0008_0000;
    const FLAG_COMMAND: u64 = 0x0010_0000;

    let mut flags: u64 = 0;
    let mut keycodes: Vec<u16> = Vec::with_capacity(keys.len());

    for k in keys {
        match k.trim().to_ascii_lowercase().as_str() {
            "ctrl" | "control" => flags |= FLAG_CONTROL,
            "shift" => flags |= FLAG_SHIFT,
            "alt" | "option" | "opt" => flags |= FLAG_ALTERNATE,
            "cmd" | "command" | "meta" | "win" | "super" => flags |= FLAG_COMMAND,
            other => {
                if let Some(code) = parse_macos_keycode(other) {
                    keycodes.push(code);
                }
            }
        }
    }

    if !keycodes.is_empty() {
        unsafe {
            ctrldeck_macos_send_key_combo(keycodes.as_ptr(), keycodes.len(), flags);
        }
    }
}

#[cfg(target_os = "macos")]
fn send_unicode_text(text: &str) {
    let units: Vec<u16> = text.encode_utf16().collect();
    if !units.is_empty() {
        unsafe {
            ctrldeck_macos_send_unicode_text(units.as_ptr(), units.len());
        }
    }
}

#[cfg(target_os = "macos")]
fn send_media_command(cmd: MediaCommand) {
    // NX_KEYTYPE constants from IOKit/hidsystem/ev_keymap.h
    let nx_code: i32 = match cmd {
        MediaCommand::VolumeUp => 0,
        MediaCommand::VolumeDown => 1,
        MediaCommand::VolumeMute => 7,
        MediaCommand::PlayPause => 16,
        MediaCommand::NextTrack => 17,
        MediaCommand::PrevTrack => 18,
        MediaCommand::Stop => 16, // macOS maps media stop to play/pause
    };
    unsafe {
        ctrldeck_macos_send_media_key(nx_code);
    }
}

#[cfg(target_os = "macos")]
fn parse_macos_keycode(lower: &str) -> Option<u16> {
    // Standard macOS virtual keycodes (HIToolbox/Events.h)
    let code: u16 = match lower {
        "a" => 0x00, "s" => 0x01, "d" => 0x02, "f" => 0x03, "h" => 0x04,
        "g" => 0x05, "z" => 0x06, "x" => 0x07, "c" => 0x08, "v" => 0x09,
        "b" => 0x0B, "q" => 0x0C, "w" => 0x0D, "e" => 0x0E, "r" => 0x0F,
        "y" => 0x10, "t" => 0x11, "1" => 0x12, "2" => 0x13, "3" => 0x14,
        "4" => 0x15, "6" => 0x16, "5" => 0x17, "9" => 0x19, "7" => 0x1A,
        "8" => 0x1C, "0" => 0x1D, "o" => 0x1F, "u" => 0x20, "i" => 0x22,
        "p" => 0x23, "l" => 0x25, "j" => 0x26, "k" => 0x28, "n" => 0x2D,
        "m" => 0x2E,
        "enter" | "return" => 0x24,
        "tab" => 0x30,
        "space" => 0x31,
        "backspace" => 0x33,
        "esc" | "escape" => 0x35,
        "delete" | "del" => 0x75,
        "left" | "arrowleft" => 0x7B,
        "right" | "arrowright" => 0x7C,
        "down" | "arrowdown" => 0x7D,
        "up" | "arrowup" => 0x7E,
        "f1" => 0x7A, "f2" => 0x78, "f3" => 0x63, "f4" => 0x76,
        "f5" => 0x60, "f6" => 0x61, "f7" => 0x62, "f8" => 0x64,
        "f9" => 0x65, "f10" => 0x6D, "f11" => 0x67, "f12" => 0x6F,
        "f13" => 0x69, "f14" => 0x6B, "f15" => 0x71, "f16" => 0x6A,
        "f17" => 0x40, "f18" => 0x4F, "f19" => 0x50, "f20" => 0x5A,
        _ => return None,
    };
    Some(code)
}

#[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
fn send_key_combo(keys: &[String]) {
    tracing::debug!("Simulated key combo: {}", keys.join("+"));
}

#[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
fn send_unicode_text(text: &str) {
    tracing::debug!("Simulated unicode text: {text}");
}

#[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
fn send_media_command(cmd: MediaCommand) {
    tracing::debug!("Simulated media command: {cmd:?}");
}
