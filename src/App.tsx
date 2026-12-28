import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Cpu,
  Mic,
  MicOff,
  Plus,
  Sliders,
  Volume2,
} from "lucide-react";
import { backend, createDefaultConfig } from "./bridge";
import { AudioMixerView } from "./components/AudioMixerView";
import { DeckVisualizer, type SelectedItem } from "./components/DeckVisualizer";
import { HardwareView } from "./components/HardwareView";
import { MacroInspector } from "./components/MacroInspector";
import { SliderInspector } from "./components/SliderInspector";
import {
  DEVICE_MODEL_SPECS,
  type AppConfig,
  type AudioTarget,
  type DeviceModel,
  type HardwareConfig,
  type MacroButtonConfig,
  type Profile,
  type RuntimeSnapshot,
  type SliderChannelConfig,
  type ThemePreset,
} from "./types";

type ActiveTab = "deck" | "mixer" | "hardware";

const THEME_OPTIONS: Array<{ id: ThemePreset; title: string; hex: string }> = [
  { id: "logitech", title: "Logitech G Cyan", hex: "#00B8FC" },
  { id: "razer", title: "Razer Venom Green", hex: "#44D62C" },
  { id: "redragon", title: "Redragon Crimson", hex: "#E62429" },
];

const MODEL_OPTIONS: DeviceModel[] = ["2x4", "4x6", "4x12", "6x12"];

export const App: React.FC = () => {
  const [config, setConfig] = useState<AppConfig>(createDefaultConfig);
  const [snapshot, setSnapshot] = useState<RuntimeSnapshot | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("deck");
  const [selected, setSelected] = useState<SelectedItem>({
    kind: "slider",
    index: 0,
  });

  useEffect(() => {
    let mounted = true;
    backend.getConfig().then((cfg) => {
      if (mounted) setConfig(cfg);
    });
    backend.getSnapshot().then((snap) => {
      if (mounted) setSnapshot(snap);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Poll UI snapshot sequentially (decoupled from HID hot path) & sync dynamically auto-detected models!
  useEffect(() => {
    let cancelled = false;
    let timerId: number | undefined;

    const poll = async () => {
      try {
        const snap = await backend.getSnapshot();
        if (cancelled) return;
        setSnapshot(snap);
        setConfig((prev) => {
          const profileChanged =
            snap.active_profile_id &&
            prev.active_profile_id !== snap.active_profile_id;
          const modelChanged =
            prev.hardware.auto_detect_layout &&
            snap.status.detected_model &&
            prev.hardware.model !== snap.status.detected_model;

          if (!profileChanged && !modelChanged) return prev;
          const nextModel = modelChanged
            ? snap.status.detected_model
            : prev.hardware.model;
          const spec = DEVICE_MODEL_SPECS[nextModel];
          return {
            ...prev,
            active_profile_id: profileChanged
              ? snap.active_profile_id
              : prev.active_profile_id,
            hardware: {
              ...prev.hardware,
              model: nextModel,
              slider_count: spec.sliders,
              button_count: spec.buttons,
            },
          };
        });
      } catch {
        // ignore transient poll errors
      } finally {
        if (!cancelled) {
          timerId = window.setTimeout(poll, 50);
        }
      }
    };

    timerId = window.setTimeout(poll, 50);
    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, []);

  // Clamp inspector selection whenever a dynamically connected model has fewer sliders/buttons
  useEffect(() => {
    setSelected((sel) => {
      if (sel.kind === "slider" && sel.index >= config.hardware.slider_count) {
        return { kind: "slider", index: config.hardware.slider_count - 1 };
      }
      if (sel.kind === "button" && sel.index >= config.hardware.button_count) {
        return { kind: "button", index: config.hardware.button_count - 1 };
      }
      return sel;
    });
  }, [config.hardware.slider_count, config.hardware.button_count]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", config.theme);
  }, [config.theme]);

  const activeProfile: Profile =
    config.profiles.find((p) => p.id === config.active_profile_id) ??
    config.profiles[0];

  const persistConfig = useCallback(async (next: AppConfig) => {
    setConfig(next);
    const saved = await backend.updateConfig(next);
    setConfig(saved);
  }, []);

  const handleThemeChange = (theme: ThemePreset) => {
    void persistConfig({ ...config, theme });
  };

  const handleProfileSwitch = async (profileId: string) => {
    const updated = await backend.setActiveProfile(profileId);
    setConfig(updated);
  };

  const handleCreateProfile = () => {
    const idx = config.profiles.length + 1;
    const clone: Profile = structuredClone(activeProfile);
    clone.id = `profile-${Date.now()}`;
    clone.name = `Custom ${idx}`;
    clone.description = "Custom slider & macro configuration";
    void persistConfig({
      ...config,
      active_profile_id: clone.id,
      profiles: [...config.profiles, clone],
    });
  };

  const handleUpdateSlider = (updated: SliderChannelConfig) => {
    const profiles = config.profiles.map((p) => {
      if (p.id !== activeProfile.id) return p;
      const sliders = p.sliders.map((s) =>
        s.index === updated.index ? updated : s
      );
      return { ...p, sliders };
    });
    void persistConfig({ ...config, profiles });
  };

  const handleUpdateButton = (updated: MacroButtonConfig) => {
    const profiles = config.profiles.map((p) => {
      if (p.id !== activeProfile.id) return p;
      const buttons = p.buttons.map((b) =>
        b.index === updated.index ? updated : b
      );
      return { ...p, buttons };
    });
    void persistConfig({ ...config, profiles });
  };

  const handleUpdateHardware = (hardware: HardwareConfig) => {
    // Apply noise reduction preset across active profile sliders when changed
    let profiles = config.profiles;
    if (hardware.noise_reduction !== config.hardware.noise_reduction) {
      const deadband =
        hardware.noise_reduction === "low"
          ? 0.0015
          : hardware.noise_reduction === "high"
            ? 0.008
            : 0.0025;
      const smoothing_alpha = hardware.noise_reduction === "high" ? 0.55 : 1.0;
      profiles = config.profiles.map((p) => ({
        ...p,
        sliders: p.sliders.map((s) => ({
          ...s,
          dsp: { ...s.dsp, deadband, smoothing_alpha },
        })),
      }));
    }
    void persistConfig({ ...config, hardware, profiles });
  };

  const handleSimulateHotPlug = useCallback(async (model: DeviceModel) => {
    const updated = await backend.simulateConnectModel(model);
    setConfig(updated);
  }, []);

  const handleDragSlider = useCallback((index: number, raw01: number) => {
    void backend.simulateSliderMove(index, raw01);
  }, []);

  const handleToggleMute = useCallback(async (index: number) => {
    const updated = await backend.toggleSliderMute(index);
    setConfig(updated);
  }, []);

  const handleTriggerButton = useCallback((index: number, pressed: boolean) => {
    void backend.triggerButton(index, pressed);
  }, []);

  const handleQuickAssignSliderTarget = useCallback(
    (sliderIndex: number, target: AudioTarget) => {
      const ch = activeProfile.sliders[sliderIndex];
      if (!ch) return;
      const autoLabel =
        target.kind === "master"
          ? "MASTER"
          : target.kind === "microphone"
            ? "MIC"
            : target.kind === "current_app"
              ? "ACTIVE"
              : target.kind === "system_sounds"
                ? "SYSTEM"
                : target.kind === "unmapped_apps"
                  ? "OTHER"
                  : target.kind === "device"
                    ? target.device_name.slice(0, 16).toUpperCase()
                    : target.display_name.slice(0, 16).toUpperCase();
      handleUpdateSlider({
        ...ch,
        label: autoLabel,
        targets: [target],
      });
    },
    [activeProfile, handleUpdateSlider]
  );

  const handleAssignFromMixer = (sliderIndex: number, target: AudioTarget) => {
    const ch = activeProfile.sliders[sliderIndex];
    if (!ch) return;
    const keyOf = (t: AudioTarget) =>
      t.kind === "app"
        ? `app:${t.process_name.toLowerCase()}`
        : t.kind === "device"
          ? `device:${t.device_name.toLowerCase()}`
          : t.kind;
    const targetKey = keyOf(target);
    const exists = ch.targets.some((t) => keyOf(t) === targetKey);
    const nextTargets = exists
      ? ch.targets.filter((t) => keyOf(t) !== targetKey)
      : [...ch.targets, target];
    handleUpdateSlider({ ...ch, targets: nextTargets });
  };

  const latencyMs = snapshot
    ? (snapshot.status.last_latency_us / 1000).toFixed(2)
    : "0.14";

  const latestMacro = snapshot?.recent_macros[0];

  const safeSlider =
    activeProfile.sliders[
      Math.min(selected.index, activeProfile.sliders.length - 1)
    ];
  const safeButton =
    activeProfile.buttons[
      Math.min(selected.index, activeProfile.buttons.length - 1)
    ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <rect x="2" y="3" width="3.8" height="18" rx="1" fill="currentColor" />
                <rect x="7.4" y="10" width="3.8" height="11" rx="1" fill="currentColor" opacity="0.45" />
                <rect x="12.8" y="12" width="3.8" height="9" rx="1" fill="currentColor" />
                <rect x="18.2" y="7" width="3.8" height="14" rx="1" fill="currentColor" opacity="0.45" />
              </svg>
            </div>
            <h1 className="brand-title">CTRLdeck</h1>
          </div>

          <nav className="nav-tabs" aria-label="Primary sections">
            <button
              type="button"
              className={`nav-tab ${activeTab === "deck" ? "active" : ""}`}
              onClick={() => setActiveTab("deck")}
            >
              <Sliders size={13} /> Deck Studio
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === "mixer" ? "active" : ""}`}
              onClick={() => setActiveTab("mixer")}
            >
              <Volume2 size={13} /> Audio Mixer
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === "hardware" ? "active" : ""}`}
              onClick={() => setActiveTab("hardware")}
            >
              <Cpu size={13} /> Hardware &amp; Firmware
            </button>
          </nav>
        </div>

        <div className="topbar-right">
          <div
            className="telemetry-strip"
            title="Measured HID-to-Audio pipeline latency"
          >
            <div className="telemetry-item">
              <span
                className={`status-dot ${
                  snapshot?.status.connected ? "" : "sim"
                }`}
              />
              <span>
                {snapshot?.status.connected ? "HID LIVE" : "SIM"} ·{" "}
                <strong style={{ color: "var(--accent)" }}>
                  {config.hardware.model}
                </strong>
              </span>
            </div>
            <div className="telemetry-item">
              <Activity size={12} color="var(--accent)" />
              <span className="telemetry-value accent">{latencyMs} ms</span>
            </div>
            <div className="telemetry-item">
              <span>USB</span>
              <span className="telemetry-value">
                {snapshot?.status.hid_rate_hz ?? 1000} Hz
              </span>
            </div>
            <div className="telemetry-item">
              {snapshot?.status.mic_muted ? (
                <MicOff size={12} color="var(--danger)" />
              ) : (
                <Mic size={12} color="var(--success)" />
              )}
              <span
                className="telemetry-value"
                style={{
                  color: snapshot?.status.mic_muted
                    ? "var(--danger)"
                    : "var(--text-primary)",
                }}
              >
                {snapshot?.status.mic_muted ? "MIC MUTED" : "MIC ON"}
              </span>
            </div>
          </div>

          <div className="profile-bar">
            <select
              className="profile-select"
              value={activeProfile.id}
              onChange={(e) => void handleProfileSwitch(e.target.value)}
              aria-label="Active profile"
            >
              {config.profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  Profile: {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-icon"
              onClick={handleCreateProfile}
              title="Duplicate current profile"
              aria-label="New profile"
            >
              <Plus size={13} />
            </button>
          </div>

          <div className="theme-switcher" role="group" aria-label="Theme preset">
            {THEME_OPTIONS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`theme-btn ${config.theme === t.id ? "active" : ""}`}
                onClick={() => handleThemeChange(t.id)}
                title={t.title}
                aria-label={t.title}
              >
                <span className="theme-dot" style={{ background: t.hex }} />
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="workspace-body">
        {activeTab === "deck" && snapshot && (
          <>
            <div className="studio-stage">
              <div className="stage-header">
                <div className="stage-title-group">
                  <h2>{activeProfile.name} Layout</h2>
                  <p>{activeProfile.description}</p>
                </div>
                <div className="stage-quick-actions">
                  <span
                    className="mono"
                    style={{ fontSize: 10.5, color: "var(--text-muted)" }}
                  >
                    AUTO-DETECT SKU:
                  </span>
                  <div className="segmented" style={{ width: 224 }}>
                    {MODEL_OPTIONS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={config.hardware.model === m ? "active" : ""}
                        onClick={() => void handleSimulateHotPlug(m)}
                        title={`Simulate connecting PulseDeck ${m} hardware`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <DeckVisualizer
                profile={activeProfile}
                model={config.hardware.model}
                sliderCount={config.hardware.slider_count}
                buttonCount={config.hardware.button_count}
                snapshot={snapshot}
                selected={selected}
                onSelect={setSelected}
                onDragSlider={handleDragSlider}
                onQuickAssignTarget={handleQuickAssignSliderTarget}
                onToggleMute={(idx) => void handleToggleMute(idx)}
                onTriggerButton={handleTriggerButton}
              />

              <div className="activity-strip">
                <div className="activity-feed">
                  <span className="activity-badge">LAST EVENT</span>
                  {latestMacro ? (
                    <>
                      <strong style={{ color: "var(--text-primary)" }}>
                        [{latestMacro.label}]
                      </strong>
                      <span>{latestMacro.summary}</span>
                      <span style={{ color: "var(--accent)" }}>
                        · {(latestMacro.latency_us / 1000).toFixed(2)} ms
                      </span>
                    </>
                  ) : (
                    <span>
                      Drag any fader, double-click a macro keycap, or switch
                      between 2x4 / 4x6 / 4x12 / 6x12 models above.
                    </span>
                  )}
                </div>
                <div
                  className="mono"
                  style={{ fontSize: 11, color: "var(--text-muted)" }}
                >
                  PKTS RX: {snapshot.status.packets_received}
                </div>
              </div>
            </div>

            {selected.kind === "slider" ? (
              <SliderInspector
                channel={safeSlider}
                sessions={snapshot.sessions}
                onChange={handleUpdateSlider}
                onRefreshSessions={() => void backend.refreshSessions()}
              />
            ) : (
              <MacroInspector
                button={safeButton}
                sliderCount={config.hardware.slider_count}
                profiles={config.profiles}
                onChange={handleUpdateButton}
                onTestFire={() => {
                  handleTriggerButton(selected.index, true);
                  window.setTimeout(
                    () => handleTriggerButton(selected.index, false),
                    130
                  );
                }}
              />
            )}
          </>
        )}

        {activeTab === "mixer" && snapshot && (
          <AudioMixerView
            profile={activeProfile}
            sliderCount={config.hardware.slider_count}
            sessions={snapshot.sessions}
            onRefresh={() => void backend.refreshSessions()}
            onAssignToSlider={handleAssignFromMixer}
          />
        )}

        {activeTab === "hardware" && (
          <HardwareView
            hardware={config.hardware}
            deviceName={snapshot?.status.device_name ?? "Pro Micro ATmega32U4"}
            audioBackend={
              snapshot?.status.audio_backend ?? "Windows WASAPI (Cached COM)"
            }
            onChangeHardware={handleUpdateHardware}
            onSimulateHotPlug={(m) => void handleSimulateHotPlug(m)}
          />
        )}
      </main>
    </div>
  );
};
