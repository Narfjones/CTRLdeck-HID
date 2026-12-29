import { invoke } from "@tauri-apps/api/core";
import {
  DEVICE_MODEL_SPECS,
  type AppConfig,
  type AudioSessionInfo,
  type AudioTarget,
  type DeviceModel,
  type MacroExecutionEvent,
  type Profile,
  type ResponseCurve,
  type RuntimeSnapshot,
  type SkinDefinition,
} from "./types";
import {
  BUILTIN_SKINS,
  DEFAULT_SKIN_ID,
  isBuiltinSkinId,
  sanitizeSkinId,
} from "./skins";

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);
}

const STORAGE_KEY = "pulsedeck_config_v2";
const CUSTOM_SKINS_KEY = "pulsedeck_custom_skins_v1";

function applyCurve(x: number, curve: ResponseCurve): number {
  const c = Math.max(0, Math.min(1, x));
  if (curve === "linear") return c;
  if (curve === "logarithmic") return c * c;
  return Math.pow(c, 1.45);
}

export function createDefaultConfig(): AppConfig {
  const gaming: Profile = {
    id: "gaming",
    name: "Gaming",
    description:
      "Low-latency master, voice, music, game, browser, and active-app separation",
    sliders: [
      {
        index: 0,
        label: "Master",
        accent_hex: "#4A90D9",
        targets: [{ kind: "master" }],
        dsp: {
          curve: "studio_taper",
          inverted: true,
          min_trim: 0.015,
          max_trim: 0.985,
          deadband: 0.0025,
          smoothing_alpha: 1.0,
        },
        muted: false,
      },
      {
        index: 1,
        label: "Voice",
        accent_hex: "#4A90D9",
        targets: [
          { kind: "app", process_name: "discord.exe", display_name: "Discord" },
        ],
        dsp: {
          curve: "studio_taper",
          inverted: true,
          min_trim: 0.015,
          max_trim: 0.985,
          deadband: 0.0025,
          smoothing_alpha: 1.0,
        },
        muted: false,
      },
      {
        index: 2,
        label: "Music",
        accent_hex: "#4A90D9",
        targets: [
          { kind: "app", process_name: "spotify.exe", display_name: "Spotify" },
        ],
        dsp: {
          curve: "studio_taper",
          inverted: true,
          min_trim: 0.015,
          max_trim: 0.985,
          deadband: 0.0025,
          smoothing_alpha: 1.0,
        },
        muted: false,
      },
      {
        index: 3,
        label: "Game",
        accent_hex: "#4A90D9",
        targets: [
          {
            kind: "app",
            process_name: "rocketleague.exe",
            display_name: "Rocket League",
          },
          {
            kind: "app",
            process_name: "pathofexile_x64.exe",
            display_name: "Path of Exile",
          },
          { kind: "unmapped_apps" },
        ],
        dsp: {
          curve: "studio_taper",
          inverted: true,
          min_trim: 0.015,
          max_trim: 0.985,
          deadband: 0.0025,
          smoothing_alpha: 1.0,
        },
        muted: false,
      },
      {
        index: 4,
        label: "Browser",
        accent_hex: "#4A90D9",
        targets: [
          {
            kind: "app",
            process_name: "chrome.exe",
            display_name: "Google Chrome",
          },
        ],
        dsp: {
          curve: "studio_taper",
          inverted: true,
          min_trim: 0.015,
          max_trim: 0.985,
          deadband: 0.0025,
          smoothing_alpha: 1.0,
        },
        muted: false,
      },
      {
        index: 5,
        label: "Active",
        accent_hex: "#4A90D9",
        targets: [{ kind: "current_app" }],
        dsp: {
          curve: "studio_taper",
          inverted: true,
          min_trim: 0.015,
          max_trim: 0.985,
          deadband: 0.0025,
          smoothing_alpha: 1.0,
        },
        muted: false,
      },
    ],
    buttons: [
      {
        index: 0,
        label: "MIC MUTE",
        subtitle: "Toggle Mic",
        icon: "mic-off",
        color_hex: "#EF4444",
        action: { type: "toggle_mic_mute" },
      },
      {
        index: 1,
        label: "DEAFEN",
        subtitle: "Ctrl+Shift+D",
        icon: "headphones",
        color_hex: "#F97316",
        action: { type: "key_combo", keys: ["Ctrl", "Shift", "D"] },
      },
      {
        index: 2,
        label: "MUTE VC",
        subtitle: "CH 2 Mute",
        icon: "volume-x",
        color_hex: "#38BDF8",
        action: { type: "toggle_slider_mute", slider_index: 1 },
      },
      {
        index: 3,
        label: "CLIP 30S",
        subtitle: "Alt+F10",
        icon: "video",
        color_hex: "#00B8FC",
        action: { type: "key_combo", keys: ["Alt", "F10"] },
      },
      {
        index: 4,
        label: "PREV",
        subtitle: "Prev Track",
        icon: "skip-back",
        color_hex: "#22C55E",
        action: { type: "media", command: "prev_track" },
      },
      {
        index: 5,
        label: "PLAY",
        subtitle: "Play / Pause",
        icon: "play",
        color_hex: "#22C55E",
        action: { type: "media", command: "play_pause" },
      },
      {
        index: 6,
        label: "NEXT",
        subtitle: "Next Track",
        icon: "skip-forward",
        color_hex: "#22C55E",
        action: { type: "media", command: "next_track" },
      },
      {
        index: 7,
        label: "PROFILE",
        subtitle: "Cycle Next",
        icon: "layers",
        color_hex: "#EAB308",
        action: { type: "switch_profile", profile_id: null },
      },
      {
        index: 8,
        label: "MUTE GAME",
        subtitle: "CH 4 Mute",
        icon: "gamepad-2",
        color_hex: "#F59E0B",
        action: { type: "toggle_slider_mute", slider_index: 3 },
      },
      {
        index: 9,
        label: "DISCORD",
        subtitle: "Launch App",
        icon: "rocket",
        color_hex: "#38BDF8",
        action: { type: "launch_app", path: "discord://", args: [] },
      },
      {
        index: 10,
        label: "GG WP",
        subtitle: "Type Macro",
        icon: "terminal",
        color_hex: "#00B8FC",
        action: { type: "type_text", text: "gg wp!" },
      },
      {
        index: 11,
        label: "NIGHT",
        subtitle: "Master 35%",
        icon: "moon",
        color_hex: "#94A3B8",
        action: { type: "set_channel_volume", slider_index: 0, percent: 35 },
      },
    ],
  };

  const streaming: Profile = JSON.parse(JSON.stringify(gaming));
  streaming.id = "streaming";
  streaming.name = "Streaming";
  streaming.description =
    "OBS scene hotkeys, browser audio, mic gain, and active window";
  streaming.sliders[2].label = "BROWSER";
  streaming.sliders[2].targets = [
    { kind: "app", process_name: "chrome.exe", display_name: "Google Chrome" },
  ];
  streaming.sliders[3].label = "OBS";
  streaming.sliders[3].targets = [
    { kind: "app", process_name: "obs64.exe", display_name: "OBS Studio" },
    { kind: "unmapped_apps" },
  ];
  streaming.sliders[4].label = "MIC GAIN";
  streaming.sliders[4].targets = [{ kind: "microphone" }];
  streaming.buttons[3].label = "SCENE 1";
  streaming.buttons[3].subtitle = "Ctrl+Alt+F1";
  streaming.buttons[3].action = {
    type: "key_combo",
    keys: ["Ctrl", "Alt", "F1"],
  };

  const studio: Profile = JSON.parse(JSON.stringify(gaming));
  studio.id = "studio";
  studio.name = "Work & Focus";
  studio.description =
    "Clean calls, focus music, system alerts, and quick productivity macros";
  studio.sliders[1].label = "MEETINGS";
  studio.sliders[1].targets = [
    { kind: "app", process_name: "chrome.exe", display_name: "Google Chrome" },
    { kind: "app", process_name: "discord.exe", display_name: "Discord" },
  ];
  studio.sliders[3].label = "SYSTEM";
  studio.sliders[3].targets = [
    { kind: "system_sounds" },
    { kind: "unmapped_apps" },
  ];

  return {
    version: 3,
    theme: "logitech",
    active_skin_id: DEFAULT_SKIN_ID,
    start_minimized: false,
    launch_on_startup: false,
    hardware: {
      model: "4x12",
      slider_count: 4,
      button_count: 12,
      auto_detect_layout: true,
      noise_reduction: "default",
      usb_vid: null,
      usb_pid: null,
      auto_simulator_fallback: true,
      high_priority_thread: true,
    },
    active_profile_id: "gaming",
    profiles: [gaming, streaming, studio],
  };
}

class BrowserMockBackend {
  private config: AppConfig;
  private rawSliders = [0.18, 0.24, 0.42, 0.28, 0.36, 0.25];
  private effectiveVolumes = [0.8, 0.72, 0.44, 0.65, 0.56, 0.68];
  private pressedMask = 0;
  private micMuted = false;
  private packets = 128;
  private lastLatencyUs = 138;
  private recentMacros: MacroExecutionEvent[] = [];
  private startedAt = performance.now();
  private sessions: Map<
    string,
    {
      process_name: string;
      display_name: string;
      volume: number;
      muted: boolean;
      active: boolean;
      pid: number | null;
      phase: number;
    }
  > = new Map();

  constructor() {
    this.config = this.loadConfig();
    const initial: Array<[string, string, number, boolean, number | null, number]> = [
      ["__master__", "Master Output", 0.8, true, null, 0.4],
      ["__system__", "System Sounds", 0.65, false, null, 1.2],
      ["discord.exe", "Discord", 0.72, true, 4812, 2.0],
      ["spotify.exe", "Spotify", 0.44, true, 6204, 2.8],
      ["rocketleague.exe", "Rocket League", 0.65, true, 9108, 3.5],
      ["pathofexile_x64.exe", "Path of Exile", 0.65, false, 8420, 4.0],
      ["chrome.exe", "Google Chrome", 0.56, true, 3310, 4.5],
      ["obs64.exe", "OBS Studio", 0.85, false, 7450, 5.1],
    ];
    for (const [proc, name, vol, active, pid, phase] of initial) {
      this.sessions.set(proc, {
        process_name: proc,
        display_name: name,
        volume: vol,
        muted: false,
        active,
        pid,
        phase,
      });
    }
  }

  private loadConfig(): AppConfig {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppConfig;
        if (parsed.version === 3 && parsed.hardware?.model) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return createDefaultConfig();
  }

  private saveConfig() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.config));
    } catch {
      // ignore
    }
  }

  private activeProfile(): Profile {
    return (
      this.config.profiles.find((p) => p.id === this.config.active_profile_id) ??
      this.config.profiles[0]
    );
  }

  private explicitApps(): Set<string> {
    const set = new Set<string>();
    const prof = this.activeProfile();
    for (let i = 0; i < this.config.hardware.slider_count; i++) {
      for (const t of prof.sliders[i]?.targets ?? []) {
        if (t.kind === "app") set.add(t.process_name.toLowerCase());
      }
    }
    return set;
  }

  getConfig(): AppConfig {
    return structuredClone(this.config);
  }

  updateConfig(next: AppConfig): AppConfig {
    const spec = DEVICE_MODEL_SPECS[next.hardware.model];
    next.hardware.slider_count = spec.sliders;
    next.hardware.button_count = spec.buttons;
    if (!next.profiles.some((p) => p.id === "gaming")) {
      const def = createDefaultConfig().profiles[0];
      next.profiles.unshift(def);
    }
    if (!next.profiles.some((p) => p.id === next.active_profile_id)) {
      next.active_profile_id = "gaming";
    }
    this.config = structuredClone(next);
    this.saveConfig();
    this.syncSliderTargetsToSessions();
    return structuredClone(this.config);
  }

  simulateConnectModel(model: DeviceModel): AppConfig {
    const spec = DEVICE_MODEL_SPECS[model];
    this.config.hardware.model = model;
    this.config.hardware.slider_count = spec.sliders;
    this.config.hardware.button_count = spec.buttons;
    this.packets += 1;
    this.lastLatencyUs = 118;
    this.recentMacros.unshift({
      button_index: 0,
      label: "USB HID",
      summary: `Auto-detected CTRLdeck ${model} (${spec.sliders} sliders, ${spec.buttons} keys)`,
      latency_us: this.lastLatencyUs,
      timestamp_ms: Date.now(),
    });
    if (this.recentMacros.length > 16) this.recentMacros.pop();
    this.saveConfig();
    this.syncSliderTargetsToSessions();
    return structuredClone(this.config);
  }

  setActiveProfile(profileId: string): AppConfig {
    if (this.config.profiles.some((p) => p.id === profileId)) {
      this.config.active_profile_id = profileId;
      this.saveConfig();
      this.syncSliderTargetsToSessions();
    }
    return structuredClone(this.config);
  }

  toggleSliderMute(sliderIndex: number): AppConfig {
    const prof = this.activeProfile();
    if (prof.sliders[sliderIndex]) {
      prof.sliders[sliderIndex].muted = !prof.sliders[sliderIndex].muted;
      this.saveConfig();
      this.syncSliderTargetsToSessions();
    }
    return structuredClone(this.config);
  }

  simulateSlider(sliderIndex: number, raw01: number) {
    const t0 = performance.now();
    const prof = this.activeProfile();
    const ch = prof.sliders[sliderIndex];
    if (!ch) return;

    let x = Math.max(0, Math.min(1, raw01));
    this.rawSliders[sliderIndex] = x;
    if (ch.dsp.inverted) x = 1 - x;
    const lo = Math.min(0.45, Math.max(0, ch.dsp.min_trim));
    const hi = Math.max(0.55, Math.min(1, ch.dsp.max_trim));
    const trimmed = x <= lo ? 0 : x >= hi ? 1 : (x - lo) / (hi - lo);
    const vol = applyCurve(trimmed, ch.dsp.curve);
    this.effectiveVolumes[sliderIndex] = vol;
    this.packets += 1;

    const explicit = this.explicitApps();
    for (const target of ch.targets) {
      this.applyTargetVolume(target, vol, explicit);
    }

    this.lastLatencyUs = Math.max(
      85,
      Math.round((performance.now() - t0) * 1000) + 108
    );
  }

  triggerButton(buttonIndex: number, pressed: boolean) {
    if (pressed) {
      this.pressedMask |= 1 << buttonIndex;
      const prof = this.activeProfile();
      const btn = prof.buttons[buttonIndex];
      if (btn) {
        let summary = "No action assigned";
        const act = btn.action;
        if (act.type === "toggle_mic_mute") {
          this.micMuted = !this.micMuted;
          summary = this.micMuted ? "Microphone Muted" : "Microphone Live";
        } else if (act.type === "toggle_slider_mute") {
          this.toggleSliderMute(act.slider_index);
          summary = `Toggled Slider ${act.slider_index + 1} Mute`;
        } else if (act.type === "set_channel_volume") {
          this.simulateSlider(act.slider_index, act.percent / 100);
          summary = `Set Slider ${act.slider_index + 1} -> ${act.percent}%`;
        } else if (act.type === "key_combo") {
          summary = `Sent ${act.keys.join("+")}`;
        } else if (act.type === "key_sequence") {
          summary = `Executed ${act.steps.length}-step sequence`;
        } else if (act.type === "type_text") {
          summary = `Typed "${act.text.slice(0, 22)}"`;
        } else if (act.type === "media") {
          summary = `Media: ${act.command.replace("_", " ")}`;
        } else if (act.type === "launch_app") {
          summary = `Launched ${act.path}`;
        } else if (act.type === "run_command") {
          summary = `Ran ${act.command.slice(0, 24)}`;
        } else if (act.type === "switch_profile") {
          const idx = this.config.profiles.findIndex(
            (p) => p.id === this.config.active_profile_id
          );
          const targetId =
            act.profile_id ??
            this.config.profiles[(idx + 1) % this.config.profiles.length].id;
          this.setActiveProfile(targetId);
          summary = `Switched profile -> ${this.activeProfile().name}`;
        }
        this.packets += 1;
        this.lastLatencyUs = 124 + (buttonIndex % 5) * 9;
        this.recentMacros.unshift({
          button_index: buttonIndex,
          label: btn.label,
          summary,
          latency_us: this.lastLatencyUs,
          timestamp_ms: Date.now(),
        });
        if (this.recentMacros.length > 16) this.recentMacros.pop();
      }
    } else {
      this.pressedMask &= ~(1 << buttonIndex);
    }
  }

  private applyTargetVolume(
    target: AudioTarget,
    vol: number,
    explicit: Set<string>
  ) {
    if (target.kind === "master") {
      const s = this.sessions.get("__master__");
      if (s) s.volume = vol;
    } else if (target.kind === "system_sounds") {
      const s = this.sessions.get("__system__");
      if (s) s.volume = vol;
    } else if (target.kind === "current_app") {
      const s = this.sessions.get("rocketleague.exe");
      if (s) s.volume = vol;
    } else if (target.kind === "app") {
      const key = target.process_name.toLowerCase();
      const existing = this.sessions.get(key);
      if (existing) {
        existing.volume = vol;
      } else {
        this.sessions.set(key, {
          process_name: key,
          display_name: target.display_name,
          volume: vol,
          muted: false,
          active: true,
          pid: 10200,
          phase: 1.5,
        });
      }
    } else if (target.kind === "unmapped_apps") {
      for (const [k, s] of this.sessions.entries()) {
        if (k !== "__master__" && k !== "__system__" && !explicit.has(k)) {
          s.volume = vol;
        }
      }
    }
  }

  private syncSliderTargetsToSessions() {
    const prof = this.activeProfile();
    const explicit = this.explicitApps();
    for (let i = 0; i < this.config.hardware.slider_count; i++) {
      const ch = prof.sliders[i];
      if (!ch) continue;
      for (const t of ch.targets) {
        this.applyTargetVolume(t, this.effectiveVolumes[i], explicit);
        if (t.kind === "master") {
          const s = this.sessions.get("__master__");
          if (s) s.muted = ch.muted;
        } else if (t.kind === "app") {
          const s = this.sessions.get(t.process_name.toLowerCase());
          if (s) s.muted = ch.muted;
        }
      }
    }
  }

  private computePeak(s: {
    active: boolean;
    muted: boolean;
    volume: number;
    phase: number;
  }): number {
    if (!s.active || s.muted || s.volume <= 0.005) return 0;
    const t = (performance.now() - this.startedAt) / 1000;
    const wave =
      (Math.sin(t * 5.2 + s.phase) * 0.5 + 0.5) * 0.54 +
      (Math.cos(t * 11.4 + s.phase * 1.8) * 0.5 + 0.5) * 0.31 +
      0.12;
    return Math.min(1, Math.max(0, wave * s.volume));
  }

  snapshot(): RuntimeSnapshot {
    const prof = this.activeProfile();
    const explicit = this.explicitApps();
    const spec = DEVICE_MODEL_SPECS[this.config.hardware.model];

    const sessionsList: AudioSessionInfo[] = Array.from(this.sessions.values())
      .map((s) => ({
        process_name: s.process_name,
        display_name: s.display_name,
        volume: s.volume,
        muted: s.muted,
        peak: this.computePeak(s),
        active: s.active,
        pid: s.pid,
      }))
      .sort((a, b) => a.display_name.localeCompare(b.display_name));

    const sliders = [0, 1, 2, 3, 4, 5].map((idx) => {
      const ch = prof.sliders[idx];
      let peak = 0;
      if (ch && !ch.muted) {
        for (const t of ch.targets) {
          if (t.kind === "master") {
            const s = sessionsList.find((x) => x.process_name === "__master__");
            if (s) peak = Math.max(peak, s.peak);
          } else if (t.kind === "system_sounds") {
            const s = sessionsList.find((x) => x.process_name === "__system__");
            if (s) peak = Math.max(peak, s.peak);
          } else if (t.kind === "current_app") {
            const s = sessionsList.find(
              (x) => x.process_name === "rocketleague.exe"
            );
            if (s) peak = Math.max(peak, s.peak);
          } else if (t.kind === "app") {
            const s = sessionsList.find(
              (x) => x.process_name === t.process_name.toLowerCase()
            );
            if (s) peak = Math.max(peak, s.peak);
          } else if (t.kind === "unmapped_apps") {
            for (const s of sessionsList) {
              if (
                s.process_name !== "__master__" &&
                s.process_name !== "__system__" &&
                !explicit.has(s.process_name)
              ) {
                peak = Math.max(peak, s.peak);
              }
            }
          }
        }
      }
      return {
        index: idx,
        raw_01: this.rawSliders[idx],
        volume_01: this.effectiveVolumes[idx],
        peak_01: peak,
        muted: ch?.muted ?? false,
      };
    });

    return {
      status: {
        connected: false,
        mode: "simulator",
        device_name: `CTRLdeck ${this.config.hardware.model} Pro Micro (Live Simulator)`,
        detected_model: this.config.hardware.model,
        detected_sliders: spec.sliders,
        detected_buttons: spec.buttons,
        audio_backend: "Windows WASAPI (Cached COM)",
        hid_rate_hz: 1000,
        last_latency_us: this.lastLatencyUs,
        avg_latency_us: Math.round((this.lastLatencyUs + 132) / 2),
        packets_received: this.packets,
        mic_muted: this.micMuted,
      },
      sliders,
      pressed_button_mask: this.pressedMask,
      sessions: sessionsList,
      recent_macros: this.recentMacros,
      active_profile_id: this.config.active_profile_id,
      now_playing: {
        active: false,
        playing: false,
        title: "",
        artist: "",
        album: "",
        source_app: "",
        position_ms: 0,
        duration_ms: 0,
      },
      discord: {
        running: false,
        in_voice: false,
        server_name: "",
        channel_name: "",
        screen_sharing: false,
      },
    };
  }

  private loadCustomSkins(): SkinDefinition[] {
    try {
      const raw = localStorage.getItem(CUSTOM_SKINS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as SkinDefinition[];
      }
    } catch {
      // ignore
    }
    return [];
  }

  private saveCustomSkins(customs: SkinDefinition[]) {
    try {
      localStorage.setItem(CUSTOM_SKINS_KEY, JSON.stringify(customs));
    } catch {
      // ignore
    }
  }

  listSkins(): SkinDefinition[] {
    const customs = this.loadCustomSkins().sort((a, b) =>
      a.name.toLowerCase().localeCompare(b.name.toLowerCase())
    );
    return [...structuredClone(BUILTIN_SKINS), ...customs];
  }

  saveSkin(skin: SkinDefinition): SkinDefinition {
    const clean = structuredClone(skin);
    const name = clean.name.trim();
    if (!name) throw new Error("Skin name cannot be empty");
    let id = sanitizeSkinId(clean.id || name);
    if (isBuiltinSkinId(id)) id = `${id}-custom`;
    clean.id = id;
    clean.name = name.slice(0, 40);
    clean.author = (clean.author || "").trim().slice(0, 32);
    clean.builtin = false;
    clean.background_opacity = Math.max(
      0.05,
      Math.min(1.0, clean.background_opacity ?? 0.75)
    );
    clean.panel_opacity = Math.max(
      0.0,
      Math.min(1.0, clean.panel_opacity ?? 0.52)
    );
    const customs = this.loadCustomSkins().filter((s) => s.id !== clean.id);
    customs.push(clean);
    this.saveCustomSkins(customs);
    return clean;
  }

  deleteSkin(skinId: string): void {
    const cleanId = sanitizeSkinId(skinId);
    if (isBuiltinSkinId(cleanId)) {
      throw new Error("Built-in skins cannot be deleted");
    }
    const customs = this.loadCustomSkins().filter((s) => s.id !== cleanId);
    this.saveCustomSkins(customs);
    if (this.config.active_skin_id === cleanId) {
      this.config.active_skin_id = DEFAULT_SKIN_ID;
      this.saveConfig();
    }
  }
}

const mockBackend = new BrowserMockBackend();

export const backend = {
  async getConfig(): Promise<AppConfig> {
    if (isTauriRuntime()) {
      return invoke<AppConfig>("get_config");
    }
    return mockBackend.getConfig();
  },

  async updateConfig(config: AppConfig): Promise<AppConfig> {
    if (isTauriRuntime()) {
      return invoke<AppConfig>("update_config", { config });
    }
    return mockBackend.updateConfig(config);
  },

  async simulateConnectModel(model: DeviceModel): Promise<AppConfig> {
    if (isTauriRuntime()) {
      return invoke<AppConfig>("simulate_connect_model", { model });
    }
    return mockBackend.simulateConnectModel(model);
  },

  async setActiveProfile(profileId: string): Promise<AppConfig> {
    if (isTauriRuntime()) {
      return invoke<AppConfig>("set_active_profile", { profileId });
    }
    return mockBackend.setActiveProfile(profileId);
  },

  async toggleSliderMute(sliderIndex: number): Promise<AppConfig> {
    if (isTauriRuntime()) {
      return invoke<AppConfig>("toggle_slider_mute", { sliderIndex });
    }
    return mockBackend.toggleSliderMute(sliderIndex);
  },

  async getSnapshot(): Promise<RuntimeSnapshot> {
    if (isTauriRuntime()) {
      return invoke<RuntimeSnapshot>("get_snapshot");
    }
    return mockBackend.snapshot();
  },

  async refreshSessions(): Promise<AudioSessionInfo[]> {
    if (isTauriRuntime()) {
      return invoke<AudioSessionInfo[]>("refresh_sessions");
    }
    return mockBackend.snapshot().sessions;
  },

  async simulateSliderMove(sliderIndex: number, value01: number): Promise<void> {
    if (isTauriRuntime()) {
      await invoke("simulate_slider_move", { sliderIndex, value01 });
      return;
    }
    mockBackend.simulateSlider(sliderIndex, value01);
  },

  async triggerButton(buttonIndex: number, pressed: boolean): Promise<void> {
    if (isTauriRuntime()) {
      await invoke("trigger_button", { buttonIndex, pressed });
      return;
    }
    mockBackend.triggerButton(buttonIndex, pressed);
  },

  async mediaTransport(
    action: "play_pause" | "next" | "prev"
  ): Promise<void> {
    if (isTauriRuntime()) {
      await invoke("media_transport", { action });
    }
  },

  async listSkins(): Promise<SkinDefinition[]> {
    if (isTauriRuntime()) {
      return invoke<SkinDefinition[]>("list_skins");
    }
    return mockBackend.listSkins();
  },

  async saveSkin(skin: SkinDefinition): Promise<SkinDefinition> {
    if (isTauriRuntime()) {
      return invoke<SkinDefinition>("save_skin", { skin });
    }
    return mockBackend.saveSkin(skin);
  },

  async deleteSkin(skinId: string): Promise<void> {
    if (isTauriRuntime()) {
      await invoke("delete_skin", { skinId });
      return;
    }
    mockBackend.deleteSkin(skinId);
  },
};
