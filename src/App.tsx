import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Mic,
  MicOff,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { backend, createDefaultConfig } from "./bridge";
import { DeckVisualizer, type SelectedItem } from "./components/DeckVisualizer";
import { MacroInspector } from "./components/MacroInspector";
import { NowPlayingTicker } from "./components/NowPlayingTicker";
import { SkinDrawer } from "./components/SkinDrawer";
import { SliderInspector } from "./components/SliderInspector";
import {
  BUILTIN_SKINS,
  DEFAULT_SKIN_ID,
  applySkinToDocument,
} from "./skins";
import {
  DEFAULT_PROFILE_ID,
  DEVICE_MODEL_SPECS,
  type AppConfig,
  type AudioTarget,
  type MacroButtonConfig,
  type Profile,
  type RuntimeSnapshot,
  type SkinDefinition,
  type SliderChannelConfig,
} from "./types";

type DrawerMode = "inspector" | "skins";
type ProfileAction = "idle" | "creating" | "renaming" | "confirm_delete";

export const App: React.FC = () => {
  const [config, setConfig] = useState<AppConfig>(createDefaultConfig);
  const [snapshot, setSnapshot] = useState<RuntimeSnapshot | null>(null);
  const [skins, setSkins] = useState<SkinDefinition[]>(BUILTIN_SKINS);
  const [previewSkin, setPreviewSkin] = useState<SkinDefinition | null>(null);
  const [selected, setSelected] = useState<SelectedItem>({
    kind: "slider",
    index: 0,
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<DrawerMode>("inspector");
  const [profileAction, setProfileAction] = useState<ProfileAction>("idle");
  const [profileNameDraft, setProfileNameDraft] = useState("");
  const profileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (profileAction === "creating" || profileAction === "renaming") {
      window.requestAnimationFrame(() => {
        profileInputRef.current?.focus();
        profileInputRef.current?.select();
      });
    }
  }, [profileAction]);

  useEffect(() => {
    let mounted = true;
    backend.getConfig().then((cfg) => {
      if (mounted) setConfig(cfg);
    });
    backend.getSnapshot().then((snap) => {
      if (mounted) setSnapshot(snap);
    });
    backend.listSkins().then((list) => {
      if (mounted && list.length > 0) setSkins(list);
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

  // Close drawer on Escape (when not typing inside an input/textarea)
  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      setPreviewSkin(null);
      setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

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

  const activeSkinId = useMemo(() => {
    if (config.active_skin_id) return config.active_skin_id;
    if (config.theme === "razer") return "obsidian-green";
    if (config.theme === "redragon") return "studio-crimson";
    return DEFAULT_SKIN_ID;
  }, [config.active_skin_id, config.theme]);

  const activeSkin = useMemo(() => {
    return (
      skins.find((s) => s.id === activeSkinId) ??
      skins[0] ??
      BUILTIN_SKINS[0]
    );
  }, [skins, activeSkinId]);

  useEffect(() => {
    applySkinToDocument(previewSkin ?? activeSkin);
  }, [previewSkin, activeSkin]);

  const activeProfile: Profile =
    config.profiles.find((p) => p.id === config.active_profile_id) ??
    config.profiles[0];

  const persistConfig = useCallback(async (next: AppConfig) => {
    setConfig(next);
    const saved = await backend.updateConfig(next);
    setConfig(saved);
  }, []);

  const handleSelectSkin = (skinId: string) => {
    setPreviewSkin(null);
    void persistConfig({ ...config, active_skin_id: skinId });
  };

  const handleSaveSkin = async (
    skin: SkinDefinition
  ): Promise<SkinDefinition> => {
    const saved = await backend.saveSkin(skin);
    const updatedList = await backend.listSkins();
    setSkins(updatedList);
    setPreviewSkin(null);
    await persistConfig({ ...config, active_skin_id: saved.id });
    return saved;
  };

  const handleDeleteSkin = async (skinId: string): Promise<void> => {
    await backend.deleteSkin(skinId);
    const updatedList = await backend.listSkins();
    setSkins(updatedList);
    if (activeSkinId === skinId) {
      const fresh = await backend.getConfig();
      setConfig(fresh);
    }
  };

  const handleToggleSkinsDrawer = () => {
    if (drawerOpen && drawerMode === "skins") {
      setPreviewSkin(null);
      setDrawerOpen(false);
    } else {
      setDrawerMode("skins");
      setDrawerOpen(true);
    }
  };

  const handleToggleInspectorDrawer = () => {
    if (drawerOpen) {
      setPreviewSkin(null);
      setDrawerOpen(false);
    } else {
      setDrawerMode("inspector");
      setDrawerOpen(true);
    }
  };

  const isDefaultProfile = activeProfile.id === DEFAULT_PROFILE_ID;

  const handleProfileSwitch = async (profileId: string) => {
    setProfileAction("idle");
    const updated = await backend.setActiveProfile(profileId);
    setConfig(updated);
  };

  const handleStartCreateProfile = () => {
    const idx = config.profiles.length + 1;
    setProfileNameDraft(`Profile ${idx}`);
    setProfileAction("creating");
  };

  const handleStartRenameProfile = () => {
    setProfileNameDraft(activeProfile.name);
    setProfileAction("renaming");
  };

  const handleConfirmProfileName = () => {
    const trimmed = profileNameDraft.trim().slice(0, 32);
    if (!trimmed) return;

    if (profileAction === "creating") {
      const clone: Profile = structuredClone(activeProfile);
      clone.id = `profile-${Date.now()}`;
      clone.name = trimmed;
      clone.description = "Custom fader and key layout";
      setProfileAction("idle");
      void persistConfig({
        ...config,
        active_profile_id: clone.id,
        profiles: [...config.profiles, clone],
      });
    } else if (profileAction === "renaming") {
      const profiles = config.profiles.map((p) =>
        p.id === activeProfile.id ? { ...p, name: trimmed } : p
      );
      setProfileAction("idle");
      void persistConfig({ ...config, profiles });
    }
  };

  const handleConfirmDeleteProfile = () => {
    if (activeProfile.id === DEFAULT_PROFILE_ID) {
      setProfileAction("idle");
      return;
    }
    const deletedId = activeProfile.id;
    const remaining = config.profiles
      .filter((p) => p.id !== deletedId)
      .map((p) => ({
        ...p,
        buttons: p.buttons.map((b) =>
          b.action.type === "switch_profile" && b.action.profile_id === deletedId
            ? {
                ...b,
                action: { type: "switch_profile" as const, profile_id: null },
              }
            : b
        ),
      }));
    const nextActiveId =
      remaining.find((p) => p.id === DEFAULT_PROFILE_ID)?.id ??
      remaining[0]?.id ??
      DEFAULT_PROFILE_ID;
    setProfileAction("idle");
    void persistConfig({
      ...config,
      active_profile_id: nextActiveId,
      profiles: remaining,
    });
  };

  const handleSelectItem = (item: SelectedItem, openDrawer = true) => {
    setSelected(item);
    if (openDrawer) {
      setPreviewSkin(null);
      setDrawerMode("inspector");
      setDrawerOpen(true);
    }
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
      <div className="winamp-window">
        {/* Ultra-slim Winamp Windowshade Top Bar */}
        <header className="windowshade-bar">
          <div className="windowshade-left">
            <h1 className="brand-wordmark">CTRLDECK</h1>
            <div
              className={`ws-status ${isConnected ? "connected" : ""}`}
              title={
                isConnected ? "Controller connected" : "Waiting for controller"
              }
            >
              <span className="ws-led" />
              <span>{isConnected ? "CONNECTED" : "OFFLINE"}</span>
            </div>
          </div>

          <div className="windowshade-grooves" aria-hidden="true" />

          <div className="windowshade-right">
            <div className="profile-bar">
              {profileAction === "creating" || profileAction === "renaming" ? (
                <>
                  <input
                    ref={profileInputRef}
                    type="text"
                    className="ws-profile-input"
                    value={profileNameDraft}
                    maxLength={32}
                    placeholder={
                      profileAction === "creating"
                        ? "New profile name"
                        : "Profile name"
                    }
                    aria-label={
                      profileAction === "creating"
                        ? "New profile name"
                        : "Rename profile"
                    }
                    onChange={(e) => setProfileNameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleConfirmProfileName();
                      } else if (e.key === "Escape") {
                        e.preventDefault();
                        setProfileAction("idle");
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="ws-icon-btn confirm"
                    onClick={handleConfirmProfileName}
                    disabled={!profileNameDraft.trim()}
                    title={
                      profileAction === "creating"
                        ? "Create profile"
                        : "Save profile name"
                    }
                    aria-label={
                      profileAction === "creating"
                        ? "Create profile"
                        : "Save profile name"
                    }
                  >
                    <Check size={13} />
                  </button>
                  <button
                    type="button"
                    className="ws-icon-btn"
                    onClick={() => setProfileAction("idle")}
                    title="Cancel"
                    aria-label="Cancel"
                  >
                    <X size={13} />
                  </button>
                </>
              ) : profileAction === "confirm_delete" ? (
                <>
                  <span
                    className="ws-confirm-label"
                    title={`Delete profile "${activeProfile.name}"?`}
                  >
                    Delete &ldquo;{activeProfile.name}&rdquo;?
                  </span>
                  <button
                    type="button"
                    className="ws-icon-btn danger"
                    onClick={handleConfirmDeleteProfile}
                    title={`Confirm delete "${activeProfile.name}"`}
                    aria-label="Confirm delete profile"
                  >
                    <Check size={13} />
                  </button>
                  <button
                    type="button"
                    className="ws-icon-btn"
                    onClick={() => setProfileAction("idle")}
                    title="Cancel delete"
                    aria-label="Cancel delete"
                  >
                    <X size={13} />
                  </button>
                </>
              ) : (
                <>
                  <select
                    className="ws-select"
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
                    className="ws-icon-btn"
                    onClick={handleStartCreateProfile}
                    title="New profile"
                    aria-label="New profile"
                  >
                    <Plus size={13} />
                  </button>
                  <button
                    type="button"
                    className="ws-icon-btn"
                    onClick={handleStartRenameProfile}
                    title="Rename profile"
                    aria-label="Rename profile"
                  >
                    <Pencil size={12} />
                  </button>
                  <button
                    type="button"
                    className="ws-icon-btn danger-hover"
                    onClick={() => setProfileAction("confirm_delete")}
                    disabled={isDefaultProfile}
                    title={
                      isDefaultProfile
                        ? "Default profile cannot be deleted"
                        : `Delete "${activeProfile.name}"`
                    }
                    aria-label={
                      isDefaultProfile
                        ? "Default profile cannot be deleted"
                        : `Delete "${activeProfile.name}"`
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </>
              )}
            </div>

            {snapshot && (
              <div
                className={`ws-mic-pill ${snapshot.status.mic_muted ? "muted" : ""}`}
                title={
                  snapshot.status.mic_muted
                    ? "Microphone muted"
                    : "Microphone live"
                }
              >
                {snapshot.status.mic_muted ? (
                  <MicOff size={11} />
                ) : (
                  <Mic size={11} />
                )}
                <span>
                  {snapshot.status.mic_muted ? "MIC MUTED" : "MIC LIVE"}
                </span>
              </div>
            )}

            <button
              type="button"
              className={`ws-skins-btn ${
                drawerOpen && drawerMode === "skins" ? "active" : ""
              }`}
              onClick={handleToggleSkinsDrawer}
              title={`Skins (${activeSkin.name})`}
              aria-label="Open Winamp Skins"
            >
              <Palette size={12} />
              <span>Skins</span>
            </button>

            <button
              type="button"
              className={`ws-icon-btn ${
                drawerOpen && drawerMode === "inspector" ? "active" : ""
              }`}
              onClick={handleToggleInspectorDrawer}
              title={drawerOpen ? "Close drawer" : "Open editor drawer"}
              aria-label={drawerOpen ? "Close drawer" : "Open editor drawer"}
            >
              {drawerOpen ? (
                <PanelRightClose size={14} />
              ) : (
                <PanelRightOpen size={14} />
              )}
            </button>
          </div>
        </header>

        {/* Main Compact Rack + Collapsible Right Docked Drawer */}
        <main className={`rack-workspace ${drawerOpen ? "drawer-open" : ""}`}>
          {snapshot && (
            <>
              <div className="rack-stage">
                <DeckVisualizer
                  profile={activeProfile}
                  model={config.hardware.model}
                  sliderCount={config.hardware.slider_count}
                  buttonCount={config.hardware.button_count}
                  snapshot={snapshot}
                  selected={
                    drawerOpen && drawerMode === "inspector" ? selected : null
                  }
                  onSelect={(item) => handleSelectItem(item, true)}
                  onDragSlider={handleDragSlider}
                  onQuickAssignTarget={handleQuickAssignSliderTarget}
                  onToggleMute={(idx) => void handleToggleMute(idx)}
                  onTriggerButton={handleTriggerButton}
                />
              </div>

              {drawerOpen && (
                <div className="docked-drawer">
                  {drawerMode === "skins" ? (
                    <SkinDrawer
                      skins={skins}
                      activeSkinId={activeSkin.id}
                      onSelectSkin={handleSelectSkin}
                      onPreviewSkin={setPreviewSkin}
                      onSaveSkin={handleSaveSkin}
                      onDeleteSkin={handleDeleteSkin}
                      onClose={() => {
                        setPreviewSkin(null);
                        setDrawerOpen(false);
                      }}
                    />
                  ) : selected.kind === "slider" ? (
                    <SliderInspector
                      channel={safeSlider}
                      sessions={snapshot.sessions}
                      onChange={handleUpdateSlider}
                      onToggleMute={() => void handleToggleMute(safeSlider.index)}
                      onRefreshSessions={() => void backend.refreshSessions()}
                      onClose={() => setDrawerOpen(false)}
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
                      onClose={() => setDrawerOpen(false)}
                    />
                  )}
                </div>
              )}
            </>
          )}
        </main>

        {snapshot && (
          <NowPlayingTicker
            nowPlaying={snapshot.now_playing}
            discord={snapshot.discord}
            onTransport={(action) => void backend.mediaTransport(action)}
          />
        )}
      </div>
    </div>
  );
};
