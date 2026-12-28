import React, { useCallback, useEffect, useState } from "react";
import { Mic, MicOff, Plus } from "lucide-react";
import { backend, createDefaultConfig } from "./bridge";
import { DeckVisualizer, type SelectedItem } from "./components/DeckVisualizer";
import { MacroInspector } from "./components/MacroInspector";
import { SliderInspector } from "./components/SliderInspector";
import {
  DEVICE_MODEL_SPECS,
  type AppConfig,
  type AudioTarget,
  type MacroButtonConfig,
  type Profile,
  type RuntimeSnapshot,
  type SliderChannelConfig,
  type ThemePreset,
} from "./types";

const THEME_OPTIONS: Array<{ id: ThemePreset; title: string; hex: string }> = [
  { id: "logitech", title: "Slate Blue", hex: "#5B9BD5" },
  { id: "razer", title: "Sage Green", hex: "#4CAF6E" },
  { id: "redragon", title: "Crimson", hex: "#D64545" },
];

export const App: React.FC = () => {
  const [config, setConfig] = useState<AppConfig>(createDefaultConfig);
  const [snapshot, setSnapshot] = useState<RuntimeSnapshot | null>(null);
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

  // Poll UI snapshot sequentially so IPC calls never pile up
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
    clone.name = `Profile ${idx}`;
    clone.description = "Custom fader and key layout";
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

  const handleToggleMute = async (sliderIndex: number) => {
    const updated = await backend.toggleSliderMute(sliderIndex);
    setConfig(updated);
  };

  const handleDragSlider = (sliderIndex: number, raw01: number) => {
    void backend.simulateSliderMove(sliderIndex, raw01);
  };

  const handleTriggerButton = (buttonIndex: number, pressed: boolean) => {
    void backend.triggerButton(buttonIndex, pressed);
  };

  const handleQuickAssignSliderTarget = (
    sliderIndex: number,
    target: AudioTarget
  ) => {
    const ch = activeProfile.sliders[sliderIndex];
    if (!ch) return;
    const labelFor = (t: AudioTarget): string => {
      switch (t.kind) {
        case "master":
          return "Master";
        case "microphone":
          return "Mic";
        case "system_sounds":
          return "System";
        case "unmapped_apps":
          return "Other Apps";
        case "current_app":
          return "Active App";
        case "device":
          return t.device_name.slice(0, 14);
        case "app":
          return t.display_name.slice(0, 14);
      }
    };
    handleUpdateSlider({
      ...ch,
      label: labelFor(target),
      targets: [target],
    });
  };

  const safeSlider =
    activeProfile.sliders[
      Math.min(selected.index, activeProfile.sliders.length - 1)
    ];
  const safeButton =
    activeProfile.buttons[
      Math.min(selected.index, activeProfile.buttons.length - 1)
    ];

  const isConnected = Boolean(snapshot?.status.connected);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <rect x="2" y="4" width="3.5" height="16" rx="1" fill="currentColor" />
                <rect x="7.5" y="10" width="3.5" height="10" rx="1" fill="currentColor" opacity="0.5" />
                <rect x="13" y="12" width="3.5" height="8" rx="1" fill="currentColor" />
                <rect x="18.5" y="7" width="3.5" height="13" rx="1" fill="currentColor" opacity="0.5" />
              </svg>
            </div>
            <h1 className="brand-title">CTRLdeck</h1>
          </div>

          <div
            className={`connection-status ${isConnected ? "connected" : ""}`}
            title={isConnected ? "Controller connected" : "Waiting for controller"}
          >
            <span className="connection-dot" />
            <span>{isConnected ? "Connected" : "Disconnected"}</span>
          </div>
        </div>

        <div className="topbar-right">
          {snapshot && (
            <div
              className={`mic-indicator ${snapshot.status.mic_muted ? "muted" : ""}`}
              title={snapshot.status.mic_muted ? "Microphone is muted" : "Microphone is live"}
            >
              {snapshot.status.mic_muted ? <MicOff size={13} /> : <Mic size={13} />}
              <span>{snapshot.status.mic_muted ? "Mic muted" : "Mic live"}</span>
            </div>
          )}

          <div className="profile-bar">
            <select
              className="profile-select"
              value={activeProfile.id}
              onChange={(e) => void handleProfileSwitch(e.target.value)}
              aria-label="Active profile"
            >
              {config.profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-icon"
              onClick={handleCreateProfile}
              title="New profile"
              aria-label="New profile"
            >
              <Plus size={14} />
            </button>
          </div>

          <div className="theme-switcher" role="group" aria-label="Accent theme">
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
        {snapshot && (
          <>
            <div className="studio-stage">
              <div className="stage-header">
                <div className="stage-title-group">
                  <h2>{activeProfile.name}</h2>
                  <p>Select a fader or key to customize</p>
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
            </div>

            {selected.kind === "slider" ? (
              <SliderInspector
                channel={safeSlider}
                sessions={snapshot.sessions}
                onChange={handleUpdateSlider}
                onToggleMute={() => void handleToggleMute(safeSlider.index)}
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
      </main>
    </div>
  );
};
