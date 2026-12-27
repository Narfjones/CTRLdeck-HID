import React, { useRef } from "react";
import { Play, Volume2, VolumeX, Zap } from "lucide-react";
import type {
  AudioSessionInfo,
  AudioTarget,
  DeviceModel,
  MacroButtonConfig,
  Profile,
  RuntimeSnapshot,
  SliderChannelConfig,
} from "../types";

export type SelectedItem =
  | { kind: "slider"; index: number }
  | { kind: "button"; index: number };

interface DeckVisualizerProps {
  profile: Profile;
  model: DeviceModel;
  sliderCount: number;
  buttonCount: number;
  snapshot: RuntimeSnapshot;
  selected: SelectedItem;
  onSelect: (item: SelectedItem) => void;
  onDragSlider: (index: number, raw01: number) => void;
  onQuickAssignTarget: (index: number, target: AudioTarget) => void;
  onToggleMute: (index: number) => void;
  onTriggerButton: (index: number, pressed: boolean) => void;
}

function encodeTargetValue(target: AudioTarget): string {
  switch (target.kind) {
    case "master":
      return "sys:master";
    case "microphone":
      return "sys:microphone";
    case "system_sounds":
      return "sys:system_sounds";
    case "unmapped_apps":
      return "sys:unmapped_apps";
    case "current_app":
      return "sys:current_app";
    case "device":
      return `dev:${target.device_name}`;
    case "app":
      return `app:${target.process_name.toLowerCase()}`;
  }
}

function targetDisplayLabel(target: AudioTarget): string {
  switch (target.kind) {
    case "master":
      return "Master";
    case "microphone":
      return "Mic Input";
    case "system_sounds":
      return "System";
    case "unmapped_apps":
      return "Other Apps";
    case "current_app":
      return "Active App";
    case "device":
      return target.device_name;
    case "app":
      return target.display_name;
  }
}

function analogPinSummary(sliderCount: number): string {
  if (sliderCount <= 2) return "A0–A1";
  if (sliderCount <= 4) return "A0–A3";
  return "A0–A3, A9–A10";
}

interface FaderUnitProps {
  channel: SliderChannelConfig;
  sessions: AudioSessionInfo[];
  raw01: number;
  volume01: number;
  peak01: number;
  selected: boolean;
  onSelect: () => void;
  onDrag: (raw01: number) => void;
  onQuickAssign: (target: AudioTarget) => void;
  onToggleMute: () => void;
}

const FaderUnit: React.FC<FaderUnitProps> = ({
  channel,
  sessions,
  raw01,
  volume01,
  peak01,
  selected,
  onSelect,
  onDrag,
  onQuickAssign,
  onToggleMute,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 11;
    const usable = Math.max(1, rect.height - pad * 2);
    const ratioFromTop = (clientY - rect.top - pad) / usable;
    const next01 = Math.max(0, Math.min(1, 1 - ratioFromTop));
    onDrag(next01);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    onSelect();
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientY(e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromClientY(e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const appSessions = sessions.filter(
    (s) => s.process_name !== "__master__" && s.process_name !== "__system__"
  );

  // Determine current dropdown value
  const isMulti = channel.targets.length > 1;
  const singleTarget = channel.targets.length === 1 ? channel.targets[0] : null;
  const currentSelectValue = isMulti
    ? "__multi__"
    : singleTarget
      ? encodeTargetValue(singleTarget)
      : "__none__";

  const customSingleApp =
    singleTarget &&
    singleTarget.kind === "app" &&
    !appSessions.some(
      (s) => s.process_name.toLowerCase() === singleTarget.process_name.toLowerCase()
    )
      ? singleTarget
      : null;

  const customSingleDevice =
    singleTarget && singleTarget.kind === "device" ? singleTarget : null;

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (val === "__browse__") {
      fileInputRef.current?.click();
      return;
    }
    if (val === "__edit__" || val === "__multi__" || val === "__none__") {
      onSelect();
      return;
    }
    if (val === "sys:master") {
      onQuickAssign({ kind: "master" });
    } else if (val === "sys:microphone") {
      onQuickAssign({ kind: "microphone" });
    } else if (val === "sys:current_app") {
      onQuickAssign({ kind: "current_app" });
    } else if (val === "sys:system_sounds") {
      onQuickAssign({ kind: "system_sounds" });
    } else if (val === "sys:unmapped_apps") {
      onQuickAssign({ kind: "unmapped_apps" });
    } else if (val.startsWith("app:")) {
      const proc = val.slice(4);
      const found = appSessions.find(
        (s) => s.process_name.toLowerCase() === proc
      );
      onQuickAssign({
        kind: "app",
        process_name: proc,
        display_name: found?.display_name ?? proc.replace(/\.exe$/i, ""),
      });
    }
  };

  const handleBrowseExe = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const exeName = file.name.toLowerCase();
    const pretty = file.name.replace(/\.exe$/i, "");
    onQuickAssign({
      kind: "app",
      process_name: exeName,
      display_name: pretty.charAt(0).toUpperCase() + pretty.slice(1),
    });
    e.target.value = "";
  };

  const pct = Math.round(volume01 * 100);
  const visualPosPct = (channel.dsp.inverted ? 1 - raw01 : raw01) * 100;
  const vuPct = Math.round(Math.max(0, Math.min(1, peak01)) * 100);

  return (
    <div
      className={`fader-strip ${selected ? "selected" : ""} ${
        channel.muted ? "muted" : ""
      }`}
      onClick={onSelect}
      role="group"
      aria-label={`Slider ${channel.index + 1} ${channel.label}`}
    >
      <div className="fader-head">
        <div className="fader-ch-name">{channel.label}</div>
        <div className="fader-pct">{channel.muted ? "MUTE" : `${pct}%`}</div>
      </div>

      <div className="fader-mechanics">
        <div className="vu-meter" title={`Peak level ${vuPct}%`}>
          <div
            className="vu-fill"
            style={{
              height: `${vuPct}%`,
              background:
                vuPct > 86
                  ? "linear-gradient(180deg, #ef4444, #f59e0b 45%, #22c55e)"
                  : `linear-gradient(180deg, ${channel.accent_hex}, #22c55e)`,
            }}
          />
        </div>

        <div
          ref={trackRef}
          className="fader-track-wrap"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          title="Drag to test physical fader movement"
        >
          <div className="fader-ticks" aria-hidden="true">
            {Array.from({ length: 11 }).map((_, idx) => (
              <span key={idx} className="fader-tick" />
            ))}
          </div>

          <div className="fader-slot">
            <div
              className="fader-slot-fill"
              style={{
                height: `${pct}%`,
                background: channel.muted ? "#ef4444" : channel.accent_hex,
              }}
            />
          </div>

          <div
            className="fader-cap"
            style={{
              bottom: `calc(${visualPosPct}% * 0.88 + 11px)`,
            }}
          >
            <span
              className="fader-cap-slit"
              style={{
                background: channel.muted ? "#ef4444" : channel.accent_hex,
                color: channel.muted ? "#ef4444" : channel.accent_hex,
              }}
            />
          </div>
        </div>
      </div>

      {/* Direct App / Target Dropdown directly under each slider */}
      <div
        className="fader-dropdown-wrap"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".exe,.app"
          style={{ display: "none" }}
          onChange={handleBrowseExe}
        />
        <select
          className="fader-app-select"
          value={currentSelectValue}
          onChange={handleSelectChange}
          aria-label={`Assign application to Slider ${channel.index + 1}`}
          title="Choose application, browse .exe, or pick a system target"
        >
          {isMulti && (
            <option value="__multi__">
              {targetDisplayLabel(channel.targets[0])} (+
              {channel.targets.length - 1})
            </option>
          )}
          {!isMulti && !singleTarget && (
            <option value="__none__">Unassigned</option>
          )}
          {customSingleApp && (
            <option value={encodeTargetValue(customSingleApp)}>
              {customSingleApp.display_name}
            </option>
          )}
          {customSingleDevice && (
            <option value={encodeTargetValue(customSingleDevice)}>
              {customSingleDevice.device_name}
            </option>
          )}
          <optgroup label="System Targets">
            <option value="sys:master">Master</option>
            <option value="sys:current_app">Active App</option>
            <option value="sys:microphone">Mic Input</option>
            <option value="sys:system_sounds">System</option>
            <option value="sys:unmapped_apps">Other Apps</option>
          </optgroup>
          <optgroup label="Running Apps">
            {appSessions.map((s) => (
              <option
                key={s.process_name}
                value={`app:${s.process_name.toLowerCase()}`}
              >
                {s.display_name}
              </option>
            ))}
          </optgroup>
          <option value="__browse__">Browse .exe file...</option>
          <option value="__edit__">+ Multi / Custom...</option>
        </select>
      </div>

      <button
        type="button"
        className={`mute-pill ${channel.muted ? "is-muted" : ""}`}
        onClick={(e) => {
          e.stopPropagation();
          onToggleMute();
        }}
      >
        {channel.muted ? <VolumeX size={11} /> : <Volume2 size={11} />}
        {channel.muted ? "Muted" : "Live"}
      </button>
    </div>
  );
};

interface MacroKeycapProps {
  button: MacroButtonConfig;
  selected: boolean;
  pressed: boolean;
  onSelect: () => void;
  onPress: (pressed: boolean) => void;
}

const MacroKeycap: React.FC<MacroKeycapProps> = ({
  button,
  selected,
  pressed,
  onSelect,
  onPress,
}) => {
  const fKeyId = `F${13 + button.index}`;
  return (
    <div
      role="button"
      tabIndex={0}
      className={`macro-keycap ${selected ? "selected" : ""} ${
        pressed ? "pressed" : ""
      }`}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      onDoubleClick={() => {
        onPress(true);
        window.setTimeout(() => onPress(false), 120);
      }}
      title={`${fKeyId} · Click to program button command · Click ▶ or double-click to test fire`}
    >
      <div className="keycap-top">
        <span className="keycap-index">{fKeyId}</span>
        <div className="keycap-top-right">
          <span
            className="keycap-led"
            style={{
              background: button.color_hex,
              boxShadow: `0 0 8px ${button.color_hex}`,
            }}
          />
          <button
            type="button"
            className="keycap-fire-btn"
            aria-label={`Test fire ${fKeyId}`}
            title="Test fire macro"
            onClick={(e) => {
              e.stopPropagation();
              onPress(true);
              window.setTimeout(() => onPress(false), 120);
            }}
          >
            <Play size={9} fill="currentColor" />
          </button>
        </div>
      </div>
      <div className="keycap-label">{button.label}</div>
      <div className="keycap-sub">{button.subtitle}</div>
    </div>
  );
};

export const DeckVisualizer: React.FC<DeckVisualizerProps> = ({
  profile,
  model,
  sliderCount,
  buttonCount,
  snapshot,
  selected,
  onSelect,
  onDragSlider,
  onQuickAssignTarget,
  onToggleMute,
  onTriggerButton,
}) => {
  const activeSliders = profile.sliders.slice(0, sliderCount);
  const activeButtons = profile.buttons.slice(0, buttonCount);

  // Match real CTRLdeck physical matrices:
  // 2x4 (4 keys) -> 2x2 | 4x6 (6 keys, CTRLDeck-6x4) -> 2x3 | 4x12 & 6x12 (12 keys, CTRLDeck-12x4) -> 4x3!
  const macroCols = buttonCount <= 6 ? "cols-2" : "cols-4";
  const layoutClass = `layout-${model}`;

  return (
    <section className="deck-chassis" aria-label="Physical Controller Deck">
      <span className="chassis-screw tl" aria-hidden="true" />
      <span className="chassis-screw tr" aria-hidden="true" />
      <span className="chassis-screw bl" aria-hidden="true" />
      <span className="chassis-screw br" aria-hidden="true" />

      <div className="chassis-top-strip">
        <div className="chassis-hardware-id">
          <span className="chassis-led-bar" />
          <span>ATmega32U4 · RAW HID v2</span>
          <span>·</span>
          <span style={{ color: "var(--accent)", fontWeight: 700 }}>
            CTRLdeck {model.toUpperCase()}
          </span>
          <span>
            ({buttonCount} KEYS · {sliderCount} SLIDERS)
          </span>
        </div>
        <div className="chassis-hardware-id">
          <Zap size={12} color="var(--accent)" />
          <span>
            {snapshot.status.connected
              ? "AUTO-DETECTED HARDWARE LINK"
              : "SIMULATOR · PICK APPS UNDER FADERS · CLICK KEYS TO PROGRAM"}
          </span>
        </div>
      </div>

      {/* Physical Hardware Layout: Macro Pad on LEFT, Sliders on RIGHT */}
      <div className={`chassis-layout ${layoutClass}`}>
        <div className="chassis-bay">
          <div className="bay-label">
            <span>Macro Pad ({buttonCount})</span>
            <span>F13–F{12 + buttonCount}</span>
          </div>
          <div className={`macro-grid ${macroCols}`}>
            {activeButtons.map((btn) => {
              const isPressed =
                (snapshot.pressed_button_mask & (1 << btn.index)) !== 0;
              return (
                <MacroKeycap
                  key={btn.index}
                  button={btn}
                  selected={
                    selected.kind === "button" && selected.index === btn.index
                  }
                  pressed={isPressed}
                  onSelect={() => onSelect({ kind: "button", index: btn.index })}
                  onPress={(p) => onTriggerButton(btn.index, p)}
                />
              );
            })}
          </div>
        </div>

        <div className="chassis-bay">
          <div className="bay-label">
            <span>Audio Sliders ({analogPinSummary(sliderCount)})</span>
            <span>10-Bit Fast ADC</span>
          </div>
          <div className={`faders-grid cols-${sliderCount}`}>
            {activeSliders.map((ch) => {
              const rt = snapshot.sliders[ch.index] ?? {
                raw_01: 0.5,
                volume_01: 0.5,
                peak_01: 0,
              };
              return (
                <FaderUnit
                  key={ch.index}
                  channel={ch}
                  sessions={snapshot.sessions}
                  raw01={rt.raw_01}
                  volume01={rt.volume_01}
                  peak01={rt.peak_01}
                  selected={
                    selected.kind === "slider" && selected.index === ch.index
                  }
                  onSelect={() => onSelect({ kind: "slider", index: ch.index })}
                  onDrag={(v) => onDragSlider(ch.index, v)}
                  onQuickAssign={(target) => onQuickAssignTarget(ch.index, target)}
                  onToggleMute={() => onToggleMute(ch.index)}
                />
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
