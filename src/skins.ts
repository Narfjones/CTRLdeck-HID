import type {
  SkinBevelStyle,
  SkinColors,
  SkinCornerStyle,
  SkinDefinition,
  SkinFaderCapStyle,
  SkinFontStyle,
  SkinImageFit,
  SkinTexture,
} from "./types";

export const DEFAULT_SKIN_ID = "hifi-amber";

export const BUILTIN_SKINS: SkinDefinition[] = [
  {
    id: "hifi-amber",
    name: "Hi-Fi Amber",
    author: "CTRLdeck",
    builtin: true,
    colors: {
      bg_canvas: "#0d0f14",
      bg_frame: "#161921",
      bg_surface: "#1b1f29",
      bg_elevated: "#232836",
      bg_recessed: "#0b0d12",
      bg_lcd: "#07090c",
      text_primary: "#eceff4",
      text_secondary: "#98a2b3",
      text_muted: "#667085",
      brand_lcd: "#39d353",
      accent: "#f5a623",
      led_green: "#39d353",
      danger: "#e5534b",
    },
    texture: "brushed",
    corner_style: "rack",
    fader_cap_style: "metallic",
    bevel_style: "winamp",
    font_style: "mono",
    lcd_glow: false,
    background_image: null,
    background_opacity: 0.22,
  },
  {
    id: "winamp-classic",
    name: "Winamp 2.91 Classic",
    author: "CTRLdeck",
    builtin: true,
    colors: {
      bg_canvas: "#141622",
      bg_frame: "#23273b",
      bg_surface: "#2b3048",
      bg_elevated: "#373d5a",
      bg_recessed: "#161926",
      bg_lcd: "#000000",
      text_primary: "#e6ebff",
      text_secondary: "#a7b1d1",
      text_muted: "#747fa3",
      brand_lcd: "#33ff66",
      accent: "#33ff66",
      led_green: "#33ff66",
      danger: "#ff4f4f",
    },
    texture: "brushed",
    corner_style: "classic",
    fader_cap_style: "retro",
    bevel_style: "winamp",
    font_style: "retro",
    lcd_glow: true,
    background_image: null,
    background_opacity: 0.22,
  },
  {
    id: "cyber-deck-2099",
    name: "Cyber Deck 2099",
    author: "CTRLdeck",
    builtin: true,
    colors: {
      bg_canvas: "#070812",
      bg_frame: "#0f1124",
      bg_surface: "#151833",
      bg_elevated: "#20254a",
      bg_recessed: "#090b18",
      bg_lcd: "#04050d",
      text_primary: "#e8f6ff",
      text_secondary: "#8fa8d6",
      text_muted: "#5b6f9e",
      brand_lcd: "#00f0ff",
      accent: "#ff2a85",
      led_green: "#00f0ff",
      danger: "#ff3b5c",
    },
    texture: "grid",
    corner_style: "classic",
    fader_cap_style: "neon",
    bevel_style: "flat",
    font_style: "retro",
    lcd_glow: true,
    background_image: null,
    background_opacity: 0.22,
  },
  {
    id: "teenage-field",
    name: "Field Lab Light",
    author: "CTRLdeck",
    builtin: true,
    colors: {
      bg_canvas: "#d7dae0",
      bg_frame: "#e6e8ed",
      bg_surface: "#f2f3f6",
      bg_elevated: "#ffffff",
      bg_recessed: "#d9dce3",
      bg_lcd: "#14161a",
      text_primary: "#181b20",
      text_secondary: "#4e5563",
      text_muted: "#767e8c",
      brand_lcd: "#10b981",
      accent: "#ff5a1f",
      led_green: "#10b981",
      danger: "#dc2626",
    },
    texture: "noise",
    corner_style: "rounded",
    fader_cap_style: "studio",
    bevel_style: "flat",
    font_style: "clean",
    lcd_glow: false,
    background_image: null,
    background_opacity: 0.22,
  },
  {
    id: "vintage-walnut-78",
    name: "1978 Walnut Hi-Fi",
    author: "CTRLdeck",
    builtin: true,
    colors: {
      bg_canvas: "#140d09",
      bg_frame: "#261912",
      bg_surface: "#332218",
      bg_elevated: "#463124",
      bg_recessed: "#1b120d",
      bg_lcd: "#0c0e10",
      text_primary: "#f5ead6",
      text_secondary: "#c7b194",
      text_muted: "#8f7960",
      brand_lcd: "#38d9c0",
      accent: "#f4b942",
      led_green: "#38d9c0",
      danger: "#e05a47",
    },
    texture: "woodgrain",
    corner_style: "rack",
    fader_cap_style: "retro",
    bevel_style: "heavy",
    font_style: "mono",
    lcd_glow: true,
    background_image: null,
    background_opacity: 0.22,
  },
  {
    id: "dmg-pocket-89",
    name: "DMG Pocket '89",
    author: "CTRLdeck",
    builtin: true,
    colors: {
      bg_canvas: "#c2c1b8",
      bg_frame: "#d4d3cb",
      bg_surface: "#dfded7",
      bg_elevated: "#ecebe4",
      bg_recessed: "#bebdb4",
      bg_lcd: "#1e2e16",
      text_primary: "#1e1f26",
      text_secondary: "#4b4e5a",
      text_muted: "#70737f",
      brand_lcd: "#9bbc0f",
      accent: "#8f1d4e",
      led_green: "#8bac0f",
      danger: "#b82046",
    },
    texture: "matte",
    corner_style: "classic",
    fader_cap_style: "retro",
    bevel_style: "winamp",
    font_style: "retro",
    lcd_glow: false,
    background_image: null,
    background_opacity: 0.22,
  },
  {
    id: "vapor-cassette",
    name: "Vapor Cassette",
    author: "CTRLdeck",
    builtin: true,
    colors: {
      bg_canvas: "#110a1c",
      bg_frame: "#1b112c",
      bg_surface: "#24173a",
      bg_elevated: "#322050",
      bg_recessed: "#130b20",
      bg_lcd: "#090410",
      text_primary: "#f9ecff",
      text_secondary: "#c4a7dc",
      text_muted: "#876ba3",
      brand_lcd: "#2ef2e0",
      accent: "#ff5fa2",
      led_green: "#2ef2e0",
      danger: "#ff477e",
    },
    texture: "scanlines",
    corner_style: "rounded",
    fader_cap_style: "neon",
    bevel_style: "winamp",
    font_style: "mono",
    lcd_glow: true,
    background_image: null,
    background_opacity: 0.22,
  },
  {
    id: "nordic-studio",
    name: "Nordic Studio",
    author: "CTRLdeck",
    builtin: true,
    colors: {
      bg_canvas: "#1c2029",
      bg_frame: "#242933",
      bg_surface: "#2e3440",
      bg_elevated: "#3b4252",
      bg_recessed: "#1f242e",
      bg_lcd: "#141820",
      text_primary: "#eceff4",
      text_secondary: "#b8c4d9",
      text_muted: "#7e8ba3",
      brand_lcd: "#a3be8c",
      accent: "#88c0d0",
      led_green: "#a3be8c",
      danger: "#bf616a",
    },
    texture: "matte",
    corner_style: "rounded",
    fader_cap_style: "studio",
    bevel_style: "flat",
    font_style: "clean",
    lcd_glow: false,
    background_image: null,
    background_opacity: 0.22,
  },
  {
    id: "tactical-olive",
    name: "Field Radio OD",
    author: "CTRLdeck",
    builtin: true,
    colors: {
      bg_canvas: "#111510",
      bg_frame: "#1d231a",
      bg_surface: "#252d21",
      bg_elevated: "#313b2c",
      bg_recessed: "#141912",
      bg_lcd: "#0a0d09",
      text_primary: "#e5e2ce",
      text_secondary: "#aba892",
      text_muted: "#747360",
      brand_lcd: "#a3d95b",
      accent: "#e5b82e",
      led_green: "#8cc63f",
      danger: "#d9534f",
    },
    texture: "noise",
    corner_style: "classic",
    fader_cap_style: "retro",
    bevel_style: "heavy",
    font_style: "retro",
    lcd_glow: false,
    background_image: null,
    background_opacity: 0.22,
  },
  {
    id: "blueprint-cad",
    name: "Blueprint CAD",
    author: "CTRLdeck",
    builtin: true,
    colors: {
      bg_canvas: "#071221",
      bg_frame: "#0c1d35",
      bg_surface: "#112747",
      bg_elevated: "#183661",
      bg_recessed: "#081629",
      bg_lcd: "#050d18",
      text_primary: "#e8f4ff",
      text_secondary: "#9bc1e6",
      text_muted: "#5f89b5",
      brand_lcd: "#64d2ff",
      accent: "#64d2ff",
      led_green: "#4de8b0",
      danger: "#ff6b6b",
    },
    texture: "grid",
    corner_style: "classic",
    fader_cap_style: "neon",
    bevel_style: "flat",
    font_style: "mono",
    lcd_glow: true,
    background_image: null,
    background_opacity: 0.22,
  },
  {
    id: "obsidian-green",
    name: "Obsidian Phosphor",
    author: "CTRLdeck",
    builtin: true,
    colors: {
      bg_canvas: "#080b09",
      bg_frame: "#101512",
      bg_surface: "#151c18",
      bg_elevated: "#1d2721",
      bg_recessed: "#090c0a",
      bg_lcd: "#040705",
      text_primary: "#eaf5ed",
      text_secondary: "#94a89a",
      text_muted: "#5f7365",
      brand_lcd: "#39d353",
      accent: "#39d353",
      led_green: "#39d353",
      danger: "#e5534b",
    },
    texture: "carbon",
    corner_style: "rack",
    fader_cap_style: "metallic",
    bevel_style: "winamp",
    font_style: "mono",
    lcd_glow: true,
    background_image: null,
    background_opacity: 0.22,
  },
  {
    id: "studio-crimson",
    name: "Studio Crimson",
    author: "CTRLdeck",
    builtin: true,
    colors: {
      bg_canvas: "#0e0b0c",
      bg_frame: "#171214",
      bg_surface: "#1f181b",
      bg_elevated: "#292024",
      bg_recessed: "#0b090a",
      bg_lcd: "#070506",
      text_primary: "#f3eef0",
      text_secondary: "#aa9aa0",
      text_muted: "#75666c",
      brand_lcd: "#ff6b63",
      accent: "#e5534b",
      led_green: "#39d353",
      danger: "#ff4742",
    },
    texture: "matte",
    corner_style: "rack",
    fader_cap_style: "studio",
    bevel_style: "winamp",
    font_style: "clean",
    lcd_glow: false,
    background_image: null,
    background_opacity: 0.22,
  },
  {
    id: "crt-amber",
    name: "Retro CRT Amber",
    author: "CTRLdeck",
    builtin: true,
    colors: {
      bg_canvas: "#090704",
      bg_frame: "#141009",
      bg_surface: "#1b150c",
      bg_elevated: "#261e12",
      bg_recessed: "#0c0905",
      bg_lcd: "#050402",
      text_primary: "#ffdf9e",
      text_secondary: "#c49b56",
      text_muted: "#876937",
      brand_lcd: "#ffb000",
      accent: "#ffb000",
      led_green: "#ffb000",
      danger: "#ff5533",
    },
    texture: "scanlines",
    corner_style: "classic",
    fader_cap_style: "retro",
    bevel_style: "heavy",
    font_style: "retro",
    lcd_glow: true,
    background_image: null,
    background_opacity: 0.22,
  },
  {
    id: "brushed-titanium",
    name: "Brushed Titanium",
    author: "CTRLdeck",
    builtin: true,
    colors: {
      bg_canvas: "#1b1e24",
      bg_frame: "#2a2f38",
      bg_surface: "#333944",
      bg_elevated: "#3f4654",
      bg_recessed: "#1e2229",
      bg_lcd: "#0d1117",
      text_primary: "#f2f5f9",
      text_secondary: "#c0c8d4",
      text_muted: "#8b95a5",
      brand_lcd: "#58c4ff",
      accent: "#58c4ff",
      led_green: "#39d353",
      danger: "#f05a52",
    },
    texture: "brushed",
    corner_style: "rounded",
    fader_cap_style: "metallic",
    bevel_style: "winamp",
    font_style: "clean",
    lcd_glow: false,
    background_image: null,
    background_opacity: 0.22,
  },
];

const HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.trim();
  if (!HEX_RE.test(clean)) return [245, 166, 35];
  let h = clean.slice(1);
  if (h.length === 3) {
    h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  }
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
  );
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const lig = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let r = 0,
    g = 0,
    b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function mixHex(hexA: string, hexB: string, weightA: number): string {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const w = Math.max(0, Math.min(1, weightA));
  return rgbToHex(
    r1 * w + r2 * (1 - w),
    g1 * w + g2 * (1 - w),
    b1 * w + b2 * (1 - w)
  );
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function sanitizeSkinId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\-_ ]+/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return cleaned || "custom-skin";
}

export function isBuiltinSkinId(id: string): boolean {
  return BUILTIN_SKINS.some((s) => s.id === id);
}

const CORNER_RADII: Record<
  SkinCornerStyle,
  { chassis: string; bay: string; ctrl: string }
> = {
  classic: { chassis: "2px", bay: "2px", ctrl: "2px" },
  rack: { chassis: "8px", bay: "6px", ctrl: "4px" },
  rounded: { chassis: "14px", bay: "10px", ctrl: "7px" },
};

function cssUrl(dataUrl?: string | null): string {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) return "none";
  return `url("${dataUrl.replace(/"/g, '\\"')}")`;
}

const IMAGE_FIT_CSS: Record<SkinImageFit, { size: string; repeat: string }> = {
  cover: { size: "cover", repeat: "no-repeat" },
  contain: { size: "contain", repeat: "no-repeat" },
  tile: { size: "auto", repeat: "repeat" },
  stretch: { size: "100% 100%", repeat: "no-repeat" },
};

export function applySkinToDocument(skin: SkinDefinition): void {
  const root = document.documentElement;
  const c = skin.colors;
  const radii = CORNER_RADII[skin.corner_style] ?? CORNER_RADII.rack;
  const isLight = relativeLuminance(c.bg_frame) > 0.52;
  const lcdIsLight = relativeLuminance(c.bg_lcd) > 0.48;
  const faderCap: SkinFaderCapStyle = skin.fader_cap_style ?? "metallic";
  const bevel: SkinBevelStyle = skin.bevel_style ?? "winamp";
  const font: SkinFontStyle = skin.font_style ?? "mono";
  const glow = Boolean(skin.lcd_glow);

  const hasBgImage = Boolean(
    skin.background_image && skin.background_image.startsWith("data:image/")
  );
  const hasTitlebarImage = Boolean(
    skin.titlebar_image && skin.titlebar_image.startsWith("data:image/")
  );
  const hasCapImage = Boolean(
    skin.fader_cap_image && skin.fader_cap_image.startsWith("data:image/")
  );
  const hasKeycapImage = Boolean(
    skin.keycap_image && skin.keycap_image.startsWith("data:image/")
  );
  const hasTickerImage = Boolean(
    skin.ticker_image && skin.ticker_image.startsWith("data:image/")
  );

  const bgFit: SkinImageFit = skin.background_fit ?? "cover";
  const fitStyle = IMAGE_FIT_CSS[bgFit] ?? IMAGE_FIT_CSS.cover;
  const panelAlpha = hasBgImage
    ? Math.max(0, Math.min(1, skin.panel_opacity ?? 0.52))
    : 1;

  root.setAttribute("data-texture", skin.texture);
  root.setAttribute("data-corner-style", skin.corner_style);
  root.setAttribute("data-fader-cap", faderCap);
  root.setAttribute("data-bevel", bevel);
  root.setAttribute("data-font-style", font);
  root.setAttribute("data-lcd-glow", glow ? "on" : "off");
  root.setAttribute("data-surface-mode", isLight ? "light" : "dark");
  root.setAttribute("data-has-bg-image", hasBgImage ? "on" : "off");
  root.setAttribute("data-has-titlebar-image", hasTitlebarImage ? "on" : "off");
  root.setAttribute("data-has-cap-image", hasCapImage ? "on" : "off");
  root.setAttribute("data-has-keycap-image", hasKeycapImage ? "on" : "off");
  root.setAttribute("data-has-ticker-image", hasTickerImage ? "on" : "off");

  // Adaptive border, bevel, and LCD text tokens so both dark & light skins stay razor-sharp
  const borderSubtle = isLight
    ? "rgba(15, 23, 42, 0.11)"
    : "rgba(255, 255, 255, 0.075)";
  const borderStrong = isLight
    ? "rgba(15, 23, 42, 0.22)"
    : "rgba(255, 255, 255, 0.14)";
  const borderHover = isLight
    ? "rgba(15, 23, 42, 0.36)"
    : "rgba(255, 255, 255, 0.25)";
  const bevelLight = isLight
    ? "rgba(255, 255, 255, 0.85)"
    : "rgba(255, 255, 255, 0.11)";
  const frameSeam = isLight
    ? "rgba(15, 23, 42, 0.2)"
    : "rgba(0, 0, 0, 0.72)";
  const keyShadow = isLight
    ? "rgba(15, 23, 42, 0.28)"
    : "rgba(0, 0, 0, 0.78)";
  const lcdTextPrimary = lcdIsLight ? "#14161a" : "#f2f5f9";
  const lcdTextMuted = lcdIsLight ? "#4b5563" : "#7c889c";

  const chassisTopHex = mixHex(c.bg_surface, c.bg_elevated, 0.72);
  const stripTopHex = isLight
    ? c.bg_surface
    : mixHex(c.bg_frame, c.bg_surface, 0.45);
  const stripBottomHex = isLight
    ? c.bg_frame
    : mixHex(c.bg_frame, c.bg_recessed, 0.65);
  const keyBottomHex = isLight ? c.bg_surface : c.bg_frame;

  const surfaceTint = (hex: string, factor = 1) =>
    hasBgImage ? hexToRgba(hex, Math.max(0, Math.min(1, panelAlpha * factor))) : hex;

  const vars: Record<string, string> = {
    "--bg-canvas": c.bg_canvas,
    "--bg-frame": c.bg_frame,
    "--bg-surface": c.bg_surface,
    "--bg-elevated": c.bg_elevated,
    "--bg-recessed": surfaceTint(c.bg_recessed, 0.82),
    "--bg-lcd": c.bg_lcd,

    "--bg-window-top": c.bg_surface,
    "--bg-window-bottom": c.bg_frame,
    "--bg-bar-top": isLight
      ? mixHex(c.bg_elevated, c.bg_surface, 0.6)
      : mixHex(c.bg_elevated, "#ffffff", 0.94),
    "--bg-bar-bottom": c.bg_frame,
    "--bg-drawer-top": c.bg_surface,
    "--bg-drawer-bottom": isLight
      ? c.bg_frame
      : mixHex(c.bg_frame, "#000000", 0.88),
    "--bg-chassis-top": surfaceTint(chassisTopHex, 0.92),
    "--bg-chassis-bottom": surfaceTint(c.bg_frame, 0.92),
    "--bg-strip-top": surfaceTint(stripTopHex, 0.88),
    "--bg-strip-bottom": surfaceTint(stripBottomHex, 0.88),
    "--bg-strip-selected-top": surfaceTint(
      mixHex(c.bg_elevated, c.accent, 0.9),
      0.96
    ),
    "--bg-strip-selected-bottom": surfaceTint(c.bg_surface, 0.96),
    "--bg-btn-top": isLight
      ? c.bg_elevated
      : mixHex(c.bg_elevated, "#ffffff", 0.93),
    "--bg-btn-bottom": c.bg_surface,
    "--bg-key-top": hasBgImage
      ? hexToRgba(c.bg_elevated, Math.min(1, panelAlpha * 0.9 + 0.12))
      : c.bg_elevated,
    "--bg-key-bottom": hasBgImage
      ? hexToRgba(keyBottomHex, Math.min(1, panelAlpha * 0.9 + 0.12))
      : keyBottomHex,
    "--bg-key-selected-top": mixHex(c.bg_elevated, c.accent, 0.88),
    "--bg-key-selected-bottom": c.bg_surface,

    "--bevel-light": bevelLight,
    "--border-subtle": borderSubtle,
    "--border-strong": borderStrong,
    "--border-hover": borderHover,
    "--frame-seam": frameSeam,
    "--key-shadow": keyShadow,
    "--lcd-text": lcdTextPrimary,
    "--lcd-muted": lcdTextMuted,

    "--text-primary": c.text_primary,
    "--text-secondary": c.text_secondary,
    "--text-muted": c.text_muted,

    "--brand-lcd": c.brand_lcd,
    "--brand-lcd-glow": glow
      ? `0 0 8px ${hexToRgba(c.brand_lcd, 0.55)}`
      : "none",
    "--accent": c.accent,
    "--accent-glow": glow ? `0 0 8px ${hexToRgba(c.accent, 0.55)}` : "none",
    "--accent-dim": hexToRgba(c.accent, isLight ? 0.13 : 0.16),
    "--accent-border": hexToRgba(c.accent, isLight ? 0.45 : 0.36),
    "--accent-text": relativeLuminance(c.accent) > 0.45 ? "#0b0d12" : "#ffffff",
    "--led-green": c.led_green,
    "--led-amber": c.accent,
    "--danger": c.danger,
    "--danger-dim": hexToRgba(c.danger, 0.16),
    "--danger-border": hexToRgba(c.danger, 0.52),
    "--danger-soft": isLight ? c.danger : mixHex(c.danger, "#ffffff", 0.7),

    "--radius-chassis": radii.chassis,
    "--radius-bay": radii.bay,
    "--radius-ctrl": radii.ctrl,

    "--skin-bg-image": cssUrl(skin.background_image),
    "--skin-bg-opacity": hasBgImage
      ? String(Math.max(0.05, Math.min(1, skin.background_opacity ?? 0.75)))
      : "0",
    "--skin-bg-size": fitStyle.size,
    "--skin-bg-repeat": fitStyle.repeat,

    "--skin-titlebar-image": cssUrl(skin.titlebar_image),
    "--skin-cap-image": cssUrl(skin.fader_cap_image),
    "--skin-keycap-image": cssUrl(skin.keycap_image),
    "--skin-ticker-image": cssUrl(skin.ticker_image),
  };

  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}

export function createDraftSkinFrom(base: SkinDefinition): SkinDefinition {
  const clone: SkinDefinition = structuredClone(base);
  clone.fader_cap_style = clone.fader_cap_style ?? "metallic";
  clone.bevel_style = clone.bevel_style ?? "winamp";
  clone.font_style = clone.font_style ?? "mono";
  clone.lcd_glow = Boolean(clone.lcd_glow);
  clone.background_fit = clone.background_fit ?? "cover";
  clone.panel_opacity = clone.panel_opacity ?? 0.52;
  clone.titlebar_image = clone.titlebar_image ?? null;
  clone.fader_cap_image = clone.fader_cap_image ?? null;
  clone.keycap_image = clone.keycap_image ?? null;
  clone.ticker_image = clone.ticker_image ?? null;
  if (clone.builtin) {
    clone.id = "";
    clone.name = `${base.name} Remix`;
    clone.author = "Custom";
    clone.builtin = false;
  }
  return clone;
}

/**
 * Resize and optimize any user-chosen image in an offscreen canvas so high-res
 * photos, PNG sprites, and WebP graphics fit cleanly inside portable skin JSON files.
 */
export async function optimizeSkinImageFile(
  file: File,
  opts: { maxWidth: number; maxHeight: number; preserveAlpha?: boolean }
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a PNG, JPG, or WebP image file.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image file."));
      el.src = objectUrl;
    });

    const scale = Math.min(
      1,
      opts.maxWidth / Math.max(1, img.naturalWidth),
      opts.maxHeight / Math.max(1, img.naturalHeight)
    );
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not initialize image canvas.");
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, width, height);

    const isTransparentFormat =
      file.type === "image/png" ||
      file.type === "image/webp" ||
      file.type === "image/gif";

    if (opts.preserveAlpha) {
      return canvas.toDataURL("image/png");
    }

    if (isTransparentFormat) {
      const webp = canvas.toDataURL("image/webp", 0.88);
      if (webp.startsWith("data:image/webp")) {
        return webp;
      }
      return canvas.toDataURL("image/png");
    }

    return canvas.toDataURL("image/jpeg", 0.86);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Generate a fresh cohesive random custom skin for users to remix & customize. */
export function generateRandomSkinDraft(existing?: SkinDefinition): SkinDefinition {
  const baseHue = Math.floor(Math.random() * 360);
  const accentHue = (baseHue + 125 + Math.floor(Math.random() * 90)) % 360;
  const brandHue = (accentHue + 95 + Math.floor(Math.random() * 70)) % 360;
  const isLight = Math.random() < 0.28;

  const bg_frame = isLight
    ? hslToHex(baseHue, 0.14, 0.89)
    : hslToHex(baseHue, 0.24, 0.12);
  const bg_canvas = isLight
    ? hslToHex(baseHue, 0.14, 0.82)
    : hslToHex(baseHue, 0.26, 0.07);
  const bg_surface = isLight
    ? hslToHex(baseHue, 0.12, 0.94)
    : hslToHex(baseHue, 0.22, 0.16);
  const bg_elevated = isLight
    ? hslToHex(baseHue, 0.1, 0.98)
    : hslToHex(baseHue, 0.22, 0.22);
  const bg_recessed = isLight
    ? hslToHex(baseHue, 0.14, 0.83)
    : hslToHex(baseHue, 0.25, 0.08);
  const bg_lcd = isLight
    ? hslToHex(baseHue, 0.18, 0.1)
    : hslToHex(baseHue, 0.3, 0.04);

  const text_primary = isLight ? "#171a21" : hslToHex(baseHue, 0.18, 0.93);
  const text_secondary = mixHex(text_primary, bg_frame, 0.68);
  const text_muted = mixHex(text_primary, bg_frame, 0.44);

  const accent = hslToHex(accentHue, isLight ? 0.78 : 0.88, isLight ? 0.48 : 0.58);
  const brand_lcd = hslToHex(brandHue, 0.86, 0.58);
  const led_green = hslToHex(135 + Math.floor(Math.random() * 25), 0.74, 0.52);
  const danger = hslToHex(356, 0.78, 0.56);

  const textures: SkinTexture[] = [
    "brushed",
    "matte",
    "scanlines",
    "carbon",
    "grid",
    "woodgrain",
    "noise",
  ];
  const corners: SkinCornerStyle[] = ["classic", "rack", "rounded"];
  const caps: SkinFaderCapStyle[] = ["metallic", "studio", "neon", "retro"];
  const bevels: SkinBevelStyle[] = ["winamp", "flat", "heavy"];
  const fonts: SkinFontStyle[] = ["mono", "clean", "retro"];

  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

  return {
    id: existing?.id ?? "",
    name: existing?.name?.trim()
      ? existing.name
      : `Remix #${Math.floor(100 + Math.random() * 900)}`,
    author: existing?.author?.trim() ? existing.author : "Custom",
    builtin: false,
    colors: {
      bg_canvas,
      bg_frame,
      bg_surface,
      bg_elevated,
      bg_recessed,
      bg_lcd,
      text_primary,
      text_secondary,
      text_muted,
      brand_lcd,
      accent,
      led_green,
      danger,
    },
    texture: pick(textures),
    corner_style: pick(corners),
    fader_cap_style: pick(caps),
    bevel_style: pick(bevels),
    font_style: pick(fonts),
    lcd_glow: !isLight && Math.random() < 0.55,
    background_image: existing?.background_image ?? null,
    background_opacity: existing?.background_opacity ?? 0.78,
    background_fit: existing?.background_fit ?? "cover",
    panel_opacity: existing?.panel_opacity ?? 0.52,
    titlebar_image: existing?.titlebar_image ?? null,
    fader_cap_image: existing?.fader_cap_image ?? null,
    keycap_image: existing?.keycap_image ?? null,
    ticker_image: existing?.ticker_image ?? null,
  };
}

export function exportSkinFile(skin: SkinDefinition): void {
  const payload: SkinDefinition = {
    ...structuredClone(skin),
    builtin: false,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${sanitizeSkinId(skin.id || skin.name)}.ctrldeck-skin.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const VALID_TEXTURES: SkinTexture[] = [
  "brushed",
  "matte",
  "scanlines",
  "carbon",
  "grid",
  "woodgrain",
  "noise",
];
const VALID_CORNERS: SkinCornerStyle[] = ["classic", "rack", "rounded"];
const VALID_CAPS: SkinFaderCapStyle[] = ["metallic", "studio", "neon", "retro"];
const VALID_BEVELS: SkinBevelStyle[] = ["winamp", "flat", "heavy"];
const VALID_FONTS: SkinFontStyle[] = ["mono", "clean", "retro"];
const VALID_FITS: SkinImageFit[] = ["cover", "contain", "tile", "stretch"];

function pickDataImage(
  val: unknown,
  maxBytes: number,
  label: string
): string | null {
  if (typeof val !== "string" || !val.startsWith("data:image/")) return null;
  if (val.length > maxBytes) {
    throw new Error(`${label} image exceeds the skin size limit.`);
  }
  return val;
}

export function parseImportedSkin(rawJson: string): SkinDefinition {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("Invalid JSON file. Please choose a valid CTRLdeck skin.");
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Skin file must be a JSON object.");
  }

  const obj = parsed as Record<string, unknown>;
  const name = typeof obj.name === "string" ? obj.name.trim() : "";
  if (!name) {
    throw new Error("Skin file is missing a valid 'name' field.");
  }

  const rawColors =
    obj.colors && typeof obj.colors === "object"
      ? (obj.colors as Record<string, unknown>)
      : null;
  if (!rawColors) {
    throw new Error("Skin file is missing its 'colors' palette.");
  }

  const fallback = BUILTIN_SKINS[0].colors;
  const pickHex = (key: keyof SkinColors): string => {
    const val = rawColors[key];
    if (typeof val === "string" && HEX_RE.test(val.trim())) {
      return val.trim();
    }
    return fallback[key];
  };

  const colors: SkinColors = {
    bg_canvas: pickHex("bg_canvas"),
    bg_frame: pickHex("bg_frame"),
    bg_surface: pickHex("bg_surface"),
    bg_elevated: pickHex("bg_elevated"),
    bg_recessed: pickHex("bg_recessed"),
    bg_lcd: pickHex("bg_lcd"),
    text_primary: pickHex("text_primary"),
    text_secondary: pickHex("text_secondary"),
    text_muted: pickHex("text_muted"),
    brand_lcd: pickHex("brand_lcd"),
    accent: pickHex("accent"),
    led_green: pickHex("led_green"),
    danger: pickHex("danger"),
  };

  const texture: SkinTexture = VALID_TEXTURES.includes(
    obj.texture as SkinTexture
  )
    ? (obj.texture as SkinTexture)
    : "brushed";

  const corner_style: SkinCornerStyle = VALID_CORNERS.includes(
    obj.corner_style as SkinCornerStyle
  )
    ? (obj.corner_style as SkinCornerStyle)
    : "rack";

  const fader_cap_style: SkinFaderCapStyle = VALID_CAPS.includes(
    obj.fader_cap_style as SkinFaderCapStyle
  )
    ? (obj.fader_cap_style as SkinFaderCapStyle)
    : "metallic";

  const bevel_style: SkinBevelStyle = VALID_BEVELS.includes(
    obj.bevel_style as SkinBevelStyle
  )
    ? (obj.bevel_style as SkinBevelStyle)
    : "winamp";

  const font_style: SkinFontStyle = VALID_FONTS.includes(
    obj.font_style as SkinFontStyle
  )
    ? (obj.font_style as SkinFontStyle)
    : "mono";

  const background_fit: SkinImageFit = VALID_FITS.includes(
    obj.background_fit as SkinImageFit
  )
    ? (obj.background_fit as SkinImageFit)
    : "cover";

  const lcd_glow = typeof obj.lcd_glow === "boolean" ? obj.lcd_glow : false;

  const background_image = pickDataImage(
    obj.background_image,
    2_500_000,
    "Faceplate"
  );
  const titlebar_image = pickDataImage(
    obj.titlebar_image,
    1_500_000,
    "Titlebar"
  );
  const fader_cap_image = pickDataImage(
    obj.fader_cap_image,
    750_000,
    "Fader knob"
  );
  const keycap_image = pickDataImage(obj.keycap_image, 750_000, "Keycap");
  const ticker_image = pickDataImage(obj.ticker_image, 1_500_000, "Ticker");

  const rawOpacity =
    typeof obj.background_opacity === "number" ? obj.background_opacity : 0.75;
  const background_opacity = Math.max(0.05, Math.min(1.0, rawOpacity));

  const rawPanelOpacity =
    typeof obj.panel_opacity === "number" ? obj.panel_opacity : 0.52;
  const panel_opacity = Math.max(0.0, Math.min(1.0, rawPanelOpacity));

  const rawId = typeof obj.id === "string" && obj.id.trim() ? obj.id : name;
  let id = sanitizeSkinId(rawId);
  if (isBuiltinSkinId(id)) {
    id = `${id}-custom`;
  }

  return {
    id,
    name: name.slice(0, 40),
    author:
      typeof obj.author === "string"
        ? obj.author.trim().slice(0, 32)
        : "Imported",
    builtin: false,
    colors,
    texture,
    corner_style,
    fader_cap_style,
    bevel_style,
    font_style,
    lcd_glow,
    background_image,
    background_opacity,
    background_fit,
    panel_opacity,
    titlebar_image,
    fader_cap_image,
    keycap_image,
    ticker_image,
  };
}
