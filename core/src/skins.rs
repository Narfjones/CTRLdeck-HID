//! Winamp-inspired skin system for CTRLdeck.
//!
//! Ships curated built-in skins and persists user-created / imported `.ctrldeck-skin.json`
//! files in `<config_dir>/skins/` so skins can be created, loaded, exported, and shared.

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
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SkinCornerStyle {
    Classic,
    #[default]
    Rack,
    Rounded,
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
    /// Optional base64 data URL (PNG/JPEG/WebP) used as a custom chassis texture overlay.
    #[serde(default)]
    pub background_image: Option<String>,
    /// Overlay opacity for `background_image` (clamped to 0.05..=0.85).
    #[serde(default = "default_bg_opacity")]
    pub background_opacity: f32,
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
            background_image: None,
            background_opacity: 0.22,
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
            background_image: None,
            background_opacity: 0.22,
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
            background_image: None,
            background_opacity: 0.22,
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
            background_image: None,
            background_opacity: 0.22,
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
            background_image: None,
            background_opacity: 0.22,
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
            background_image: None,
            background_opacity: 0.22,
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
                skin.background_opacity = skin.background_opacity.clamp(0.05, 0.85);
                custom.push(skin);
            }
        }
    }
    custom.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    skins.extend(custom);
    skins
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
    skin.background_opacity = skin.background_opacity.clamp(0.05, 0.85);

    // Guard against huge embedded background images (>2.5 MB base64)
    if let Some(img) = &skin.background_image {
        if img.len() > 2_500_000 {
            return Err("Background image is too large (max ~1.8 MB)".into());
        }
        if !img.starts_with("data:image/") {
            skin.background_image = None;
        }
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

        let saved = save_custom_skin(&dir, custom).expect("save custom skin");
        assert_eq!(saved.id, "my-cool-skin");
        assert!(!saved.builtin);

        let all = load_all_skins(&dir);
        assert!(all.iter().any(|s| s.id == "my-cool-skin" && s.colors.accent == "#00ffcc"));

        assert!(delete_custom_skin(&dir, "winamp-classic").is_err());
        delete_custom_skin(&dir, "my-cool-skin").expect("delete custom skin");
        let after = load_all_skins(&dir);
        assert!(!after.iter().any(|s| s.id == "my-cool-skin"));

        let _ = fs::remove_dir_all(&dir);
    }
}
