export type ThemePreset = "logitech" | "razer" | "redragon";

export type DeviceModel = "2x6" | "4x6" | "4x12" | "6x12";

export type NoiseReduction = "low" | "default" | "high";

export type ResponseCurve = "linear" | "logarithmic" | "studio_taper";

export const DEVICE_MODEL_SPECS: Record<
  DeviceModel,
  { sliders: number; buttons: number; name: string; subtitle: string }
> = {
  "2x6": { sliders: 2, buttons: 6, name: "2x6", subtitle: "2 Sliders · 6 Keys" },
  "4x6": { sliders: 4, buttons: 6, name: "4x6", subtitle: "4 Sliders · 6 Keys" },
  "4x12": { sliders: 4, buttons: 12, name: "4x12", subtitle: "4 Sliders · 12 Keys" },
  "6x12": { sliders: 6, buttons: 12, name: "6x12", subtitle: "6 Sliders · 12 Keys" },
};

export interface SliderDspConfig {
  curve: ResponseCurve;
  inverted: boolean;
  min_trim: number;
  max_trim: number;
  deadband: number;
  smoothing_alpha: number;
}

export type AudioTarget =
  | { kind: "master" }
  | { kind: "microphone" }
  | { kind: "system_sounds" }
  | { kind: "unmapped_apps" }
  | { kind: "current_app" }
  | { kind: "device"; device_name: string }
  | { kind: "app"; process_name: string; display_name: string };

export interface SliderChannelConfig {
  index: number;
  label: string;
  accent_hex: string;
  targets: AudioTarget[];
  dsp: SliderDspConfig;
  muted: boolean;
}

export interface KeyStep {
  keys: string[];
  delay_ms: number;
}

export type MediaCommand =
  | "play_pause"
  | "next_track"
  | "prev_track"
  | "stop"
  | "volume_mute"
  | "volume_up"
  | "volume_down";

export type MacroAction =
  | { type: "none" }
  | { type: "key_combo"; keys: string[] }
  | { type: "key_sequence"; steps: KeyStep[] }
  | { type: "type_text"; text: string }
  | { type: "media"; command: MediaCommand }
  | { type: "toggle_slider_mute"; slider_index: number }
  | { type: "toggle_mic_mute" }
  | { type: "set_channel_volume"; slider_index: number; percent: number }
  | { type: "launch_app"; path: string; args: string[] }
  | { type: "run_command"; command: string }
  | { type: "switch_profile"; profile_id: string | null };

export interface MacroButtonConfig {
  index: number;
  label: string;
  subtitle: string;
  icon: string;
  color_hex: string;
  action: MacroAction;
}

export const DEFAULT_PROFILE_ID = "gaming";

export interface Profile {
  id: string;
  name: string;
  description: string;
  sliders: SliderChannelConfig[];
  buttons: MacroButtonConfig[];
}

export interface HardwareConfig {
  model: DeviceModel;
  slider_count: number;
  button_count: number;
  auto_detect_layout: boolean;
  noise_reduction: NoiseReduction;
  usb_vid: number | null;
  usb_pid: number | null;
  auto_simulator_fallback: boolean;
  high_priority_thread: boolean;
}

export type SkinTexture =
  | "brushed"
  | "matte"
  | "scanlines"
  | "carbon"
  | "grid"
  | "woodgrain"
  | "noise";

export type SkinCornerStyle = "classic" | "rack" | "rounded";

export type SkinFaderCapStyle = "metallic" | "studio" | "neon" | "retro";

export type SkinBevelStyle = "winamp" | "flat" | "heavy";

export type SkinFontStyle = "mono" | "clean" | "retro";

export type SkinImageFit = "cover" | "contain" | "tile" | "stretch";

export interface SkinColors {
  bg_canvas: string;
  bg_frame: string;
  bg_surface: string;
  bg_elevated: string;
  bg_recessed: string;
  bg_lcd: string;
  text_primary: string;
  text_secondary: string;
  text_muted: string;
  brand_lcd: string;
  accent: string;
  led_green: string;
  danger: string;
}

export interface SkinDefinition {
  id: string;
  name: string;
  author: string;
  builtin: boolean;
  colors: SkinColors;
  texture: SkinTexture;
  corner_style: SkinCornerStyle;
  fader_cap_style?: SkinFaderCapStyle;
  bevel_style?: SkinBevelStyle;
  font_style?: SkinFontStyle;
  lcd_glow?: boolean;
  background_image?: string | null;
  background_opacity: number;
  background_fit?: SkinImageFit;
  panel_opacity?: number;
  titlebar_image?: string | null;
  fader_cap_image?: string | null;
  keycap_image?: string | null;
  ticker_image?: string | null;
}

export interface AppConfig {
  version: number;
  theme: ThemePreset;
  active_skin_id?: string | null;
  start_minimized: boolean;
  launch_on_startup: boolean;
  hardware: HardwareConfig;
  active_profile_id: string;
  profiles: Profile[];
}

export interface AudioSessionInfo {
  process_name: string;
  display_name: string;
  volume: number;
  muted: boolean;
  peak: number;
  active: boolean;
  pid: number | null;
}

export interface MacroExecutionEvent {
  button_index: number;
  label: string;
  summary: string;
  latency_us: number;
  timestamp_ms: number;
}

export interface DeviceStatus {
  connected: boolean;
  mode: "hid" | "simulator" | "searching" | string;
  device_name: string;
  detected_model: DeviceModel;
  detected_sliders: number;
  detected_buttons: number;
  audio_backend: string;
  hid_rate_hz: number;
  last_latency_us: number;
  avg_latency_us: number;
  packets_received: number;
  mic_muted: boolean;
}

export interface SliderRuntimeState {
  index: number;
  raw_01: number;
  volume_01: number;
  peak_01: number;
  muted: boolean;
}

export interface NowPlayingInfo {
  active: boolean;
  playing: boolean;
  title: string;
  artist: string;
  album: string;
  source_app: string;
  position_ms: number;
  duration_ms: number;
}

export interface DiscordStatus {
  running: boolean;
  in_voice: boolean;
  server_name: string;
  channel_name: string;
  screen_sharing: boolean;
}

export interface RuntimeSnapshot {
  status: DeviceStatus;
  sliders: SliderRuntimeState[];
  pressed_button_mask: number;
  sessions: AudioSessionInfo[];
  recent_macros: MacroExecutionEvent[];
  active_profile_id: string;
  now_playing: NowPlayingInfo;
  discord: DiscordStatus;
}
