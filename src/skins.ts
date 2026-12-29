import type {
  SkinColors,
  SkinCornerStyle,
  SkinDefinition,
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

function relativeLuminance(hex: string): number {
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

export function applySkinToDocument(skin: SkinDefinition): void {
  const root = document.documentElement;
  const c = skin.colors;
  const radii = CORNER_RADII[skin.corner_style] ?? CORNER_RADII.rack;

  root.setAttribute("data-texture", skin.texture);
  root.setAttribute("data-corner-style", skin.corner_style);

  const vars: Record<string, string> = {
    "--bg-canvas": c.bg_canvas,
    "--bg-frame": c.bg_frame,
    "--bg-surface": c.bg_surface,
    "--bg-elevated": c.bg_elevated,
    "--bg-recessed": c.bg_recessed,
    "--bg-lcd": c.bg_lcd,

    "--bg-window-top": c.bg_surface,
    "--bg-window-bottom": c.bg_frame,
    "--bg-bar-top": mixHex(c.bg_elevated, "#ffffff", 0.94),
    "--bg-bar-bottom": c.bg_frame,
    "--bg-drawer-top": c.bg_surface,
    "--bg-drawer-bottom": mixHex(c.bg_frame, "#000000", 0.88),
    "--bg-chassis-top": mixHex(c.bg_surface, c.bg_elevated, 0.72),
    "--bg-chassis-bottom": c.bg_frame,
    "--bg-strip-top": mixHex(c.bg_frame, c.bg_surface, 0.45),
    "--bg-strip-bottom": mixHex(c.bg_frame, c.bg_recessed, 0.65),
    "--bg-strip-selected-top": mixHex(c.bg_elevated, c.accent, 0.9),
    "--bg-strip-selected-bottom": c.bg_surface,
    "--bg-btn-top": mixHex(c.bg_elevated, "#ffffff", 0.93),
    "--bg-btn-bottom": c.bg_surface,
    "--bg-key-top": c.bg_elevated,
    "--bg-key-bottom": c.bg_frame,
    "--bg-key-selected-top": mixHex(c.bg_elevated, c.accent, 0.88),
    "--bg-key-selected-bottom": c.bg_surface,

    "--text-primary": c.text_primary,
    "--text-secondary": c.text_secondary,
    "--text-muted": c.text_muted,

    "--brand-lcd": c.brand_lcd,
    "--accent": c.accent,
    "--accent-dim": hexToRgba(c.accent, 0.16),
    "--accent-border": hexToRgba(c.accent, 0.36),
    "--accent-text": relativeLuminance(c.accent) > 0.45 ? "#0b0d12" : "#ffffff",
    "--led-green": c.led_green,
    "--led-amber": c.accent,
    "--danger": c.danger,
    "--danger-dim": hexToRgba(c.danger, 0.16),
    "--danger-border": hexToRgba(c.danger, 0.52),
    "--danger-soft": mixHex(c.danger, "#ffffff", 0.7),

    "--radius-chassis": radii.chassis,
    "--radius-bay": radii.bay,
    "--radius-ctrl": radii.ctrl,

    "--skin-bg-image": skin.background_image
      ? `url("${skin.background_image.replace(/"/g, '\\"')}")`
      : "none",
    "--skin-bg-opacity": skin.background_image
      ? String(Math.max(0.05, Math.min(0.85, skin.background_opacity ?? 0.22)))
      : "0",
  };

  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}

export function createDraftSkinFrom(base: SkinDefinition): SkinDefinition {
  const clone: SkinDefinition = structuredClone(base);
  if (clone.builtin) {
    clone.id = "";
    clone.name = `${base.name} Copy`;
    clone.author = "Custom";
    clone.builtin = false;
  }
  return clone;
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
];
const VALID_CORNERS: SkinCornerStyle[] = ["classic", "rack", "rounded"];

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

  let background_image: string | null = null;
  if (
    typeof obj.background_image === "string" &&
    obj.background_image.startsWith("data:image/")
  ) {
    if (obj.background_image.length > 2_500_000) {
      throw new Error("Skin background image exceeds the 1.8 MB limit.");
    }
    background_image = obj.background_image;
  }

  const rawOpacity =
    typeof obj.background_opacity === "number" ? obj.background_opacity : 0.22;
  const background_opacity = Math.max(0.05, Math.min(0.85, rawOpacity));

  const rawId = typeof obj.id === "string" && obj.id.trim() ? obj.id : name;
  let id = sanitizeSkinId(rawId);
  if (isBuiltinSkinId(id)) {
    id = `${id}-custom`;
  }

  return {
    id,
    name: name.slice(0, 40),
    author:
      typeof obj.author === "string" ? obj.author.trim().slice(0, 32) : "Imported",
    builtin: false,
    colors,
    texture,
    corner_style,
    background_image,
    background_opacity,
  };
}
