//! Winamp-inspired skin system for CTRLdeck.
//!
//! Ships curated built-in skins and persists user-created / imported `.ctrldeck-skin.json`
//! files in `<config_dir>/skins/` so skins can be created, loaded, exported, and shared.
//! Every built-in skin is defined with the exact same user-editable schema so users can
//! clone, inspect, remix, or design their own from scratch.

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

fn default_bg_opacity() -> f32 {
    0.22
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SkinTexture {
    #[default]
    Brushed,
    Matte,
    Scanlines,
    Carbon,
    Grid,
    Woodgrain,
    Noise,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SkinCornerStyle {
    Classic,
    #[default]
    Rack,
    Rounded,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SkinFaderCapStyle {
    #[default]
    Metallic,
    Studio,
    Neon,
    Retro,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SkinBevelStyle {
    #[default]
    Winamp,
    Flat,
    Heavy,
}

fn default_panel_opacity() -> f32 {
    0.52
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SkinFontStyle {
    #[default]
    Mono,
    Clean,
    Retro,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SkinImageFit {
    #[default]
    Cover,
    Contain,
    Tile,
    Stretch,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SkinColors {
    pub bg_canvas: String,
    pub bg_frame: String,
    pub bg_surface: String,
    pub bg_elevated: String,
    pub bg_recessed: String,
    pub bg_lcd: String,
    pub text_primary: String,
    pub text_secondary: String,
    pub text_muted: String,
    pub brand_lcd: String,
    pub accent: String,
    pub led_green: String,
    pub danger: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SkinDefinition {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub builtin: bool,
    pub colors: SkinColors,
    #[serde(default)]
    pub texture: SkinTexture,
    #[serde(default)]
    pub corner_style: SkinCornerStyle,
    #[serde(default)]
    pub fader_cap_style: SkinFaderCapStyle,
    #[serde(default)]
    pub bevel_style: SkinBevelStyle,
    #[serde(default)]
    pub font_style: SkinFontStyle,
    #[serde(default)]
    pub lcd_glow: bool,
    /// Optional base64 data URL (PNG/JPEG/WebP) used as the main Winamp faceplate artwork.
    #[serde(default)]
    pub background_image: Option<String>,
    /// Visibility/opacity for `background_image` (clamped to 0.05..=1.0).
    #[serde(default = "default_bg_opacity")]
    pub background_opacity: f32,
    /// How `background_image` is fitted across the deck faceplate.
    #[serde(default)]
    pub background_fit: SkinImageFit,
    /// Panel tint opacity when `background_image` is active (0.0 = pure artwork, 1.0 = solid panels).
    #[serde(default = "default_panel_opacity")]
    pub panel_opacity: f32,
    /// Optional Winamp-style custom top Windowshade titlebar image.
    #[serde(default)]
    pub titlebar_image: Option<String>,
    /// Optional Winamp-style custom fader slider knob graphic (transparent PNG/WebP supported).
    #[serde(default)]
    pub fader_cap_image: Option<String>,
    /// Optional custom macro keycap artwork texture.
    #[serde(default)]
    pub keycap_image: Option<String>,
    /// Optional custom bottom Now Playing / Discord ticker bar image.
    #[serde(default)]
    pub ticker_image: Option<String>,
}

pub fn builtin_skins() -> Vec<SkinDefinition> {
    vec![
        SkinDefinition {
            id: "hifi-amber".into(),
            name: "Hi-Fi Amber".into(),
            author: "CTRLdeck".into(),
            builtin: true,
            colors: SkinColors {
                bg_canvas: "#0d0f14".into(),
                bg_frame: "#161921".into(),
                bg_surface: "#1b1f29".into(),
                bg_elevated: "#232836".into(),
                bg_recessed: "#0b0d12".into(),
                bg_lcd: "#07090c".into(),
                text_primary: "#eceff4".into(),
                text_secondary: "#98a2b3".into(),
                text_muted: "#667085".into(),
                brand_lcd: "#39d353".into(),
                accent: "#f5a623".into(),
                led_green: "#39d353".into(),
                danger: "#e5534b".into(),
            },
            texture: SkinTexture::Brushed,
            corner_style: SkinCornerStyle::Rack,
            fader_cap_style: SkinFaderCapStyle::Metallic,
            bevel_style: SkinBevelStyle::Winamp,
            font_style: SkinFontStyle::Mono,
            lcd_glow: false,
            background_image: None,
            background_opacity: 0.75,
            background_fit: SkinImageFit::Cover,
            panel_opacity: 0.52,
            titlebar_image: None,
            fader_cap_image: None,
            keycap_image: None,
            ticker_image: None,
        },
        SkinDefinition {
            id: "winamp-classic".into(),
            name: "Winamp 2.91 Classic".into(),
            author: "CTRLdeck".into(),
            builtin: true,
            colors: SkinColors {
                bg_canvas: "#141622".into(),
                bg_frame: "#23273b".into(),
                bg_surface: "#2b3048".into(),
                bg_elevated: "#373d5a".into(),
                bg_recessed: "#161926".into(),
                bg_lcd: "#000000".into(),
                text_primary: "#e6ebff".into(),
                text_secondary: "#a7b1d1".into(),
                text_muted: "#747fa3".into(),
                brand_lcd: "#33ff66".into(),
                accent: "#33ff66".into(),
                led_green: "#33ff66".into(),
                danger: "#ff4f4f".into(),
            },
            texture: SkinTexture::Brushed,
            corner_style: SkinCornerStyle::Classic,
            fader_cap_style: SkinFaderCapStyle::Retro,
            bevel_style: SkinBevelStyle::Winamp,
            font_style: SkinFontStyle::Retro,
            lcd_glow: true,
            background_image: None,
            background_opacity: 0.75,
            background_fit: SkinImageFit::Cover,
            panel_opacity: 0.52,
            titlebar_image: None,
            fader_cap_image: None,
            keycap_image: None,
            ticker_image: None,
        },
        SkinDefinition {
            id: "cyber-deck-2099".into(),
            name: "Cyber Deck 2099".into(),
            author: "CTRLdeck".into(),
            builtin: true,
            colors: SkinColors {
                bg_canvas: "#070812".into(),
                bg_frame: "#0f1124".into(),
                bg_surface: "#151833".into(),
                bg_elevated: "#20254a".into(),
                bg_recessed: "#090b18".into(),
                bg_lcd: "#04050d".into(),
                text_primary: "#e8f6ff".into(),
                text_secondary: "#8fa8d6".into(),
                text_muted: "#5b6f9e".into(),
                brand_lcd: "#00f0ff".into(),
                accent: "#ff2a85".into(),
                led_green: "#00f0ff".into(),
                danger: "#ff3b5c".into(),
            },
            texture: SkinTexture::Grid,
            corner_style: SkinCornerStyle::Classic,
            fader_cap_style: SkinFaderCapStyle::Neon,
            bevel_style: SkinBevelStyle::Flat,
            font_style: SkinFontStyle::Retro,
            lcd_glow: true,
            background_image: None,
            background_opacity: 0.75,
            background_fit: SkinImageFit::Cover,
            panel_opacity: 0.52,
            titlebar_image: None,
            fader_cap_image: None,
            keycap_image: None,
            ticker_image: None,
        },
        SkinDefinition {
            id: "teenage-field".into(),
            name: "Field Lab Light".into(),
            author: "CTRLdeck".into(),
            builtin: true,
            colors: SkinColors {
                bg_canvas: "#d7dae0".into(),
                bg_frame: "#e6e8ed".into(),
                bg_surface: "#f2f3f6".into(),
                bg_elevated: "#ffffff".into(),
                bg_recessed: "#d9dce3".into(),
                bg_lcd: "#14161a".into(),
                text_primary: "#181b20".into(),
                text_secondary: "#4e5563".into(),
                text_muted: "#767e8c".into(),
                brand_lcd: "#10b981".into(),
                accent: "#ff5a1f".into(),
                led_green: "#10b981".into(),
                danger: "#dc2626".into(),
            },
            texture: SkinTexture::Noise,
            corner_style: SkinCornerStyle::Rounded,
            fader_cap_style: SkinFaderCapStyle::Studio,
            bevel_style: SkinBevelStyle::Flat,
            font_style: SkinFontStyle::Clean,
            lcd_glow: false,
            background_image: None,
            background_opacity: 0.75,
            background_fit: SkinImageFit::Cover,
            panel_opacity: 0.52,
            titlebar_image: None,
            fader_cap_image: None,
            keycap_image: None,
            ticker_image: None,
        },
        SkinDefinition {
            id: "vintage-walnut-78".into(),
            name: "1978 Walnut Hi-Fi".into(),
            author: "CTRLdeck".into(),
            builtin: true,
            colors: SkinColors {
                bg_canvas: "#140d09".into(),
                bg_frame: "#261912".into(),
                bg_surface: "#332218".into(),
                bg_elevated: "#463124".into(),
                bg_recessed: "#1b120d".into(),
                bg_lcd: "#0c0e10".into(),
                text_primary: "#f5ead6".into(),
                text_secondary: "#c7b194".into(),
                text_muted: "#8f7960".into(),
                brand_lcd: "#38d9c0".into(),
                accent: "#f4b942".into(),
                led_green: "#38d9c0".into(),
                danger: "#e05a47".into(),
            },
            texture: SkinTexture::Woodgrain,
            corner_style: SkinCornerStyle::Rack,
            fader_cap_style: SkinFaderCapStyle::Retro,
            bevel_style: SkinBevelStyle::Heavy,
            font_style: SkinFontStyle::Mono,
            lcd_glow: true,
            background_image: None,
            background_opacity: 0.75,
            background_fit: SkinImageFit::Cover,
            panel_opacity: 0.52,
            titlebar_image: None,
            fader_cap_image: None,
            keycap_image: None,
            ticker_image: None,
        },
        SkinDefinition {
            id: "dmg-pocket-89".into(),
            name: "DMG Pocket '89".into(),
            author: "CTRLdeck".into(),
            builtin: true,
            colors: SkinColors {
                bg_canvas: "#c2c1b8".into(),
                bg_frame: "#d4d3cb".into(),
                bg_surface: "#dfded7".into(),
                bg_elevated: "#ecebe4".into(),
                bg_recessed: "#bebdb4".into(),
                bg_lcd: "#1e2e16".into(),
                text_primary: "#1e1f26".into(),
                text_secondary: "#4b4e5a".into(),
                text_muted: "#70737f".into(),
                brand_lcd: "#9bbc0f".into(),
                accent: "#8f1d4e".into(),
                led_green: "#8bac0f".into(),
                danger: "#b82046".into(),
            },
            texture: SkinTexture::Matte,
            corner_style: SkinCornerStyle::Classic,
            fader_cap_style: SkinFaderCapStyle::Retro,
            bevel_style: SkinBevelStyle::Winamp,
            font_style: SkinFontStyle::Retro,
            lcd_glow: false,
            background_image: None,
            background_opacity: 0.75,
            background_fit: SkinImageFit::Cover,
            panel_opacity: 0.52,
            titlebar_image: None,
            fader_cap_image: None,
            keycap_image: None,
            ticker_image: None,
        },
        SkinDefinition {
            id: "vapor-cassette".into(),
            name: "Vapor Cassette".into(),
            author: "CTRLdeck".into(),
            builtin: true,
            colors: SkinColors {
                bg_canvas: "#110a1c".into(),
                bg_frame: "#1b112c".into(),
                bg_surface: "#24173a".into(),
                bg_elevated: "#322050".into(),
                bg_recessed: "#130b20".into(),
                bg_lcd: "#090410".into(),
                text_primary: "#f9ecff".into(),
                text_secondary: "#c4a7dc".into(),
                text_muted: "#876ba3".into(),
                brand_lcd: "#2ef2e0".into(),
                accent: "#ff5fa2".into(),
                led_green: "#2ef2e0".into(),
                danger: "#ff477e".into(),
            },
            texture: SkinTexture::Scanlines,
            corner_style: SkinCornerStyle::Rounded,
            fader_cap_style: SkinFaderCapStyle::Neon,
            bevel_style: SkinBevelStyle::Winamp,
            font_style: SkinFontStyle::Mono,
            lcd_glow: true,
            background_image: None,
            background_opacity: 0.75,
            background_fit: SkinImageFit::Cover,
            panel_opacity: 0.52,
            titlebar_image: None,
            fader_cap_image: None,
            keycap_image: None,
            ticker_image: None,
        },
        SkinDefinition {
            id: "nordic-studio".into(),
            name: "Nordic Studio".into(),
            author: "CTRLdeck".into(),
            builtin: true,
            colors: SkinColors {
                bg_canvas: "#1c2029".into(),
                bg_frame: "#242933".into(),
                bg_surface: "#2e3440".into(),
                bg_elevated: "#3b4252".into(),
                bg_recessed: "#1f242e".into(),
                bg_lcd: "#141820".into(),
                text_primary: "#eceff4".into(),
                text_secondary: "#b8c4d9".into(),
                text_muted: "#7e8ba3".into(),
                brand_lcd: "#a3be8c".into(),
                accent: "#88c0d0".into(),
                led_green: "#a3be8c".into(),
                danger: "#bf616a".into(),
            },
            texture: SkinTexture::Matte,
            corner_style: SkinCornerStyle::Rounded,
            fader_cap_style: SkinFaderCapStyle::Studio,
            bevel_style: SkinBevelStyle::Flat,
            font_style: SkinFontStyle::Clean,
            lcd_glow: false,
            background_image: None,
            background_opacity: 0.75,
            background_fit: SkinImageFit::Cover,
            panel_opacity: 0.52,
            titlebar_image: None,
            fader_cap_image: None,
            keycap_image: None,
            ticker_image: None,
        },
        SkinDefinition {
            id: "tactical-olive".into(),
            name: "Field Radio OD".into(),
            author: "CTRLdeck".into(),
            builtin: true,
            colors: SkinColors {
                bg_canvas: "#111510".into(),
                bg_frame: "#1d231a".into(),
                bg_surface: "#252d21".into(),
                bg_elevated: "#313b2c".into(),
                bg_recessed: "#141912".into(),
                bg_lcd: "#0a0d09".into(),
                text_primary: "#e5e2ce".into(),
                text_secondary: "#aba892".into(),
                text_muted: "#747360".into(),
                brand_lcd: "#a3d95b".into(),
                accent: "#e5b82e".into(),
                led_green: "#8cc63f".into(),
                danger: "#d9534f".into(),
            },
            texture: SkinTexture::Noise,
            corner_style: SkinCornerStyle::Classic,
            fader_cap_style: SkinFaderCapStyle::Retro,
            bevel_style: SkinBevelStyle::Heavy,
            font_style: SkinFontStyle::Retro,
            lcd_glow: false,
            background_image: None,
            background_opacity: 0.75,
            background_fit: SkinImageFit::Cover,
            panel_opacity: 0.52,
            titlebar_image: None,
            fader_cap_image: None,
            keycap_image: None,
            ticker_image: None,
        },
        SkinDefinition {
            id: "blueprint-cad".into(),
            name: "Blueprint CAD".into(),
            author: "CTRLdeck".into(),
            builtin: true,
            colors: SkinColors {
                bg_canvas: "#071221".into(),
                bg_frame: "#0c1d35".into(),
                bg_surface: "#112747".into(),
                bg_elevated: "#183661".into(),
                bg_recessed: "#081629".into(),
                bg_lcd: "#050d18".into(),
                text_primary: "#e8f4ff".into(),
                text_secondary: "#9bc1e6".into(),
                text_muted: "#5f89b5".into(),
                brand_lcd: "#64d2ff".into(),
                accent: "#64d2ff".into(),
                led_green: "#4de8b0".into(),
                danger: "#ff6b6b".into(),
            },
            texture: SkinTexture::Grid,
            corner_style: SkinCornerStyle::Classic,
            fader_cap_style: SkinFaderCapStyle::Neon,
            bevel_style: SkinBevelStyle::Flat,
            font_style: SkinFontStyle::Mono,
            lcd_glow: true,
            background_image: None,
            background_opacity: 0.75,
            background_fit: SkinImageFit::Cover,
            panel_opacity: 0.52,
            titlebar_image: None,
            fader_cap_image: None,
            keycap_image: None,
            ticker_image: None,
        },
        SkinDefinition {
            id: "obsidian-green".into(),
            name: "Obsidian Phosphor".into(),
            author: "CTRLdeck".into(),
            builtin: true,
            colors: SkinColors {
                bg_canvas: "#080b09".into(),
                bg_frame: "#101512".into(),
                bg_surface: "#151c18".into(),
                bg_elevated: "#1d2721".into(),
                bg_recessed: "#090c0a".into(),
                bg_lcd: "#040705".into(),
                text_primary: "#eaf5ed".into(),
                text_secondary: "#94a89a".into(),
                text_muted: "#5f7365".into(),
                brand_lcd: "#39d353".into(),
                accent: "#39d353".into(),
                led_green: "#39d353".into(),
                danger: "#e5534b".into(),
            },
            texture: SkinTexture::Carbon,
            corner_style: SkinCornerStyle::Rack,
            fader_cap_style: SkinFaderCapStyle::Metallic,
            bevel_style: SkinBevelStyle::Winamp,
            font_style: SkinFontStyle::Mono,
            lcd_glow: true,
            background_image: None,
            background_opacity: 0.75,
            background_fit: SkinImageFit::Cover,
            panel_opacity: 0.52,
            titlebar_image: None,
            fader_cap_image: None,
            keycap_image: None,
            ticker_image: None,
        },
        SkinDefinition {
            id: "studio-crimson".into(),
            name: "Studio Crimson".into(),
            author: "CTRLdeck".into(),
            builtin: true,
            colors: SkinColors {
                bg_canvas: "#0e0b0c".into(),
                bg_frame: "#171214".into(),
                bg_surface: "#1f181b".into(),
                bg_elevated: "#292024".into(),
                bg_recessed: "#0b090a".into(),
                bg_lcd: "#070506".into(),
                text_primary: "#f3eef0".into(),
                text_secondary: "#aa9aa0".into(),
                text_muted: "#75666c".into(),
                brand_lcd: "#ff6b63".into(),
                accent: "#e5534b".into(),
                led_green: "#39d353".into(),
                danger: "#ff4742".into(),
            },
            texture: SkinTexture::Matte,
            corner_style: SkinCornerStyle::Rack,
            fader_cap_style: SkinFaderCapStyle::Studio,
            bevel_style: SkinBevelStyle::Winamp,
            font_style: SkinFontStyle::Clean,
            lcd_glow: false,
            background_image: None,
            background_opacity: 0.75,
            background_fit: SkinImageFit::Cover,
            panel_opacity: 0.52,
            titlebar_image: None,
            fader_cap_image: None,
            keycap_image: None,
            ticker_image: None,
        },
        SkinDefinition {
            id: "crt-amber".into(),
            name: "Retro CRT Amber".into(),
            author: "CTRLdeck".into(),
            builtin: true,
            colors: SkinColors {
                bg_canvas: "#090704".into(),
                bg_frame: "#141009".into(),
                bg_surface: "#1b150c".into(),
                bg_elevated: "#261e12".into(),
                bg_recessed: "#0c0905".into(),
                bg_lcd: "#050402".into(),
                text_primary: "#ffdf9e".into(),
                text_secondary: "#c49b56".into(),
                text_muted: "#876937".into(),
                brand_lcd: "#ffb000".into(),
                accent: "#ffb000".into(),
                led_green: "#ffb000".into(),
                danger: "#ff5533".into(),
            },
            texture: SkinTexture::Scanlines,
            corner_style: SkinCornerStyle::Classic,
            fader_cap_style: SkinFaderCapStyle::Retro,
            bevel_style: SkinBevelStyle::Heavy,
            font_style: SkinFontStyle::Retro,
            lcd_glow: true,
            background_image: None,
            background_opacity: 0.75,
            background_fit: SkinImageFit::Cover,
            panel_opacity: 0.52,
            titlebar_image: None,
            fader_cap_image: None,
            keycap_image: None,
            ticker_image: None,
        },
        SkinDefinition {
            id: "brushed-titanium".into(),
            name: "Brushed Titanium".into(),
            author: "CTRLdeck".into(),
            builtin: true,
            colors: SkinColors {
                bg_canvas: "#1b1e24".into(),
                bg_frame: "#2a2f38".into(),
                bg_surface: "#333944".into(),
                bg_elevated: "#3f4654".into(),
                bg_recessed: "#1e2229".into(),
                bg_lcd: "#0d1117".into(),
                text_primary: "#f2f5f9".into(),
                text_secondary: "#c0c8d4".into(),
                text_muted: "#8b95a5".into(),
                brand_lcd: "#58c4ff".into(),
                accent: "#58c4ff".into(),
                led_green: "#39d353".into(),
                danger: "#f05a52".into(),
            },
            texture: SkinTexture::Brushed,
            corner_style: SkinCornerStyle::Rounded,
            fader_cap_style: SkinFaderCapStyle::Metallic,
            bevel_style: SkinBevelStyle::Winamp,
            font_style: SkinFontStyle::Clean,
            lcd_glow: false,
            background_image: None,
            background_opacity: 0.75,
            background_fit: SkinImageFit::Cover,
            panel_opacity: 0.52,
            titlebar_image: None,
            fader_cap_image: None,
            keycap_image: None,
            ticker_image: None,
        },
    ]
}

pub fn skins_dir_for_config(config_path: &Path) -> PathBuf {
    config_path
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join("skins")
}

/// Sanitize a skin ID so it is safe as a filename (lowercase ASCII alphanumeric + `-` / `_`).
pub fn sanitize_skin_id(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    for ch in raw.trim().chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
        } else if ch == '-' || ch == '_' || ch == ' ' {
            if !out.ends_with('-') && !out.is_empty() {
                out.push('-');
            }
        }
    }
    let trimmed = out.trim_matches('-').to_string();
    if trimmed.is_empty() {
        "custom-skin".to_string()
    } else {
        trimmed.chars().take(48).collect()
    }
}

pub fn is_builtin_skin_id(id: &str) -> bool {
    builtin_skins().iter().any(|s| s.id == id)
}

/// Load all built-in skins followed by user-saved custom skins from `<skins_dir>/*.json`.
pub fn load_all_skins(skins_dir: &Path) -> Vec<SkinDefinition> {
    let mut skins = builtin_skins();
    let Ok(entries) = fs::read_dir(skins_dir) else {
        return skins;
    };
    let mut custom: Vec<SkinDefinition> = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }
        if let Ok(raw) = fs::read_to_string(&path) {
            if let Ok(mut skin) = serde_json::from_str::<SkinDefinition>(&raw) {
                skin.id = sanitize_skin_id(&skin.id);
                if is_builtin_skin_id(&skin.id) {
                    skin.id = format!("{}-custom", skin.id);
                }
                skin.builtin = false;
                skin.background_opacity = skin.background_opacity.clamp(0.05, 1.0);
                skin.panel_opacity = skin.panel_opacity.clamp(0.0, 1.0);
                custom.push(skin);
            }
        }
    }
    custom.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    skins.extend(custom);
    skins
}

fn validate_image_slot(
    slot: &mut Option<String>,
    max_len: usize,
    label: &str,
) -> Result<(), String> {
    if let Some(img) = slot.as_ref() {
        if img.len() > max_len {
            return Err(format!("{label} image is too large"));
        }
        if !img.starts_with("data:image/") {
            *slot = None;
        }
    }
    Ok(())
}

/// Save a custom skin JSON file to `<skins_dir>/<id>.json`.
pub fn save_custom_skin(
    skins_dir: &Path,
    mut skin: SkinDefinition,
) -> Result<SkinDefinition, String> {
    if skin.name.trim().is_empty() {
        return Err("Skin name cannot be empty".into());
    }
    let base_id = if skin.id.trim().is_empty() {
        sanitize_skin_id(&skin.name)
    } else {
        sanitize_skin_id(&skin.id)
    };
    skin.id = if is_builtin_skin_id(&base_id) {
        format!("{base_id}-custom")
    } else {
        base_id
    };
    skin.name = skin.name.trim().chars().take(40).collect();
    skin.author = skin.author.trim().chars().take(32).collect();
    skin.builtin = false;
    skin.background_opacity = skin.background_opacity.clamp(0.05, 1.0);
    skin.panel_opacity = skin.panel_opacity.clamp(0.0, 1.0);

    validate_image_slot(&mut skin.background_image, 2_500_000, "Faceplate")?;
    validate_image_slot(&mut skin.titlebar_image, 1_500_000, "Titlebar")?;
    validate_image_slot(&mut skin.fader_cap_image, 750_000, "Fader knob")?;
    validate_image_slot(&mut skin.keycap_image, 750_000, "Keycap")?;
    validate_image_slot(&mut skin.ticker_image, 1_500_000, "Ticker")?;

    let total_img_bytes: usize = [
        &skin.background_image,
        &skin.titlebar_image,
        &skin.fader_cap_image,
        &skin.keycap_image,
        &skin.ticker_image,
    ]
    .iter()
    .filter_map(|s| s.as_ref().map(|v| v.len()))
    .sum();
    if total_img_bytes > 5_000_000 {
        return Err("Combined skin artwork exceeds the 3.6 MB skin limit".into());
    }

    fs::create_dir_all(skins_dir).map_err(|e| format!("Could not create skins folder: {e}"))?;
    let target = skins_dir.join(format!("{}.json", skin.id));
    let json = serde_json::to_string_pretty(&skin)
        .map_err(|e| format!("Failed to serialize skin: {e}"))?;
    fs::write(&target, json).map_err(|e| format!("Failed to write skin file: {e}"))?;
    Ok(skin)
}

/// Delete a user-saved custom skin by ID. Built-in skins cannot be deleted.
pub fn delete_custom_skin(skins_dir: &Path, skin_id: &str) -> Result<(), String> {
    let clean = sanitize_skin_id(skin_id);
    if is_builtin_skin_id(&clean) {
        return Err("Built-in skins cannot be deleted".into());
    }
    let target = skins_dir.join(format!("{clean}.json"));
    if target.exists() {
        fs::remove_file(&target).map_err(|e| format!("Failed to delete skin: {e}"))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::env;

    #[test]
    fn saves_loads_and_deletes_custom_skin() {
        let dir = env::temp_dir().join("pulsedeck_skins_unit_test");
        let _ = fs::remove_dir_all(&dir);

        let mut custom = builtin_skins()[0].clone();
        custom.id = "My Cool Skin!!".into();
        custom.name = "My Cool Skin".into();
        custom.author = "Tester".into();
        custom.colors.accent = "#00ffcc".into();
        custom.texture = SkinTexture::Grid;
        custom.fader_cap_style = SkinFaderCapStyle::Neon;
        custom.bevel_style = SkinBevelStyle::Flat;
        custom.font_style = SkinFontStyle::Retro;
        custom.lcd_glow = true;

        let saved = save_custom_skin(&dir, custom).expect("save custom skin");
        assert_eq!(saved.id, "my-cool-skin");
        assert!(!saved.builtin);

        let all = load_all_skins(&dir);
        assert!(all.len() >= 14);
        assert!(all.iter().any(|s| s.id == "my-cool-skin"
            && s.colors.accent == "#00ffcc"
            && s.texture == SkinTexture::Grid
            && s.fader_cap_style == SkinFaderCapStyle::Neon
            && s.lcd_glow));

        assert!(delete_custom_skin(&dir, "winamp-classic").is_err());
        delete_custom_skin(&dir, "my-cool-skin").expect("delete custom skin");
        let after = load_all_skins(&dir);
        assert!(!after.iter().any(|s| s.id == "my-cool-skin"));

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn deserializes_legacy_skin_without_hardware_fields() {
        let legacy = r##"{
            "id": "legacy-test",
            "name": "Legacy Test",
            "colors": {
                "bg_canvas": "#0d0f14",
                "bg_frame": "#161921",
                "bg_surface": "#1b1f29",
                "bg_elevated": "#232836",
                "bg_recessed": "#0b0d12",
                "bg_lcd": "#07090c",
                "text_primary": "#eceff4",
                "text_secondary": "#98a2b3",
                "text_muted": "#667085",
                "brand_lcd": "#39d353",
                "accent": "#f5a623",
                "led_green": "#39d353",
                "danger": "#e5534b"
            }
        }"##;
        let parsed: SkinDefinition = serde_json::from_str(legacy).expect("parse legacy skin");
        assert_eq!(parsed.texture, SkinTexture::Brushed);
        assert_eq!(parsed.fader_cap_style, SkinFaderCapStyle::Metallic);
        assert_eq!(parsed.bevel_style, SkinBevelStyle::Winamp);
        assert_eq!(parsed.font_style, SkinFontStyle::Mono);
        assert!(!parsed.lcd_glow);
    }
}
