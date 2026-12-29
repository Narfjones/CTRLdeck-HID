import React, { useRef } from "react";
import { Play, Volume2, VolumeX } from "lucide-react";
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
  selected: SelectedItem | null;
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
    const desiredPos01 = Math.max(0, Math.min(1, 1 - ratioFromTop));
    const rawForBackend = channel.dsp.inverted ? 1 - desiredPos01 : desiredPos01;
    onDrag(rawForBackend);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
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
      (s) =>
        s.process_name.toLowerCase() === singleTarget.process_name.toLowerCase()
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
  const pos01 = Math.max(
    0,
    Math.min(1, channel.dsp.inverted ? 1 - raw01 : raw01)
  );
  const capBottom = `calc(11px + (100% - 22px) * ${pos01})`;
  const fillHeight = pos01 <= 0.002 ? "0px" : capBottom;
  const vuPct = channel.muted
    ? 0
    : Math.round(Math.max(0, Math.min(1, peak01)) * 100);

  return (
    <div
      className={`fader-strip ${selected ? "selected" : ""} ${
        channel.muted ? "muted" : ""
      }`}
      onClick={onSelect}
      role="group"
      aria-label={`Fader ${channel.index + 1} ${channel.label}`}
      title="Click to edit fader"
    >
      <div className="fader-head">
        <div className="fader-ch-name">{channel.label}</div>
        <div className="lcd-readout">
          {channel.muted ? "MUTE" : `${pct}%`}
        </div>
      </div>

      <div className="fader-mechanics">
        <div
          ref={trackRef}
          className="fader-track-wrap"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <div className="fader-ticks" aria-hidden="true">
            {Array.from({ length: 11 }).map((_, idx) => (
              <span key={idx} className="fader-tick" />
            ))}
          </div>

          <div className="fader-slot">
            <div className="fader-slot-fill" style={{ height: fillHeight }} />
          </div>

          <div className="fader-cap" style={{ bottom: capBottom }}>
            <span className="fader-cap-groove" />
            <span className="fader-cap-slit" />
            <span className="fader-cap-groove" />
          </div>
        </div>

        {/* Classic Winamp Stepped LED Ladder Meter */}
        <div className="vu-meter" aria-hidden="true">
          <div className="vu-track-gradient" />
          <div
            className="vu-unlit-cover"
            style={{ height: `${100 - vuPct}%` }}
          />
          <div className="vu-segments-mask" />
        </div>
      </div>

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
          aria-label={`Assign audio to Fader ${channel.index + 1}`}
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
          <optgroup label="System">
            <option value="sys:master">Master</option>
            <option value="sys:current_app">Active App</option>
            <option value="sys:microphone">Mic Input</option>
            <option value="sys:system_sounds">System Sounds</option>
            <option value="sys:unmapped_apps">Other Apps</option>
          </optgroup>
          {appSessions.length > 0 && (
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
          )}
          <option value="__browse__">Browse app...</option>
          <option value="__edit__">Multiple / Custom...</option>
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
        <span>{channel.muted ? "MUTED" : "MUTE"}</span>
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
  const hasAction = button.action.type !== "none";
  return (
    <div
      role="button"
      tabIndex={0}
      className={`macro-keycap ${selected ? "selected" : ""} ${
        pressed ? "pressed" : ""
      } ${hasAction ? "assigned" : ""}`}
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
      title="Click to edit key · Double-click to test"
    >
      <div className="keycap-top">
        <span className="keycap-index">
          {String(button.index + 1).padStart(2, "0")}
        </span>
        <div className="keycap-top-right">
          <button
            type="button"
            className="keycap-fire-btn"
            aria-label={`Test Key ${button.index + 1}`}
            title="Test key"
            onClick={(e) => {
              e.stopPropagation();
              onPress(true);
              window.setTimeout(() => onPress(false), 120);
            }}
          >
            <Play size={8} fill="currentColor" />
          </button>
          <span
            className={`keycap-pip ${
              pressed ? "lit-live" : selected ? "lit-selected" : hasAction ? "lit-ready" : ""
            }`}
          />
        </div>
      </div>
      <div className="keycap-body">
        <div className="keycap-label">{button.label}</div>
        <div className="keycap-sub">{button.subtitle}</div>
      </div>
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

  const macroCols = buttonCount <= 6 ? "cols-2" : "cols-4";
  const layoutClass = `layout-${model}`;

  return (
    <section className="deck-chassis" aria-label="Controller Deck">
      <div className={`chassis-layout ${layoutClass}`}>
        <div className="chassis-bay">
          <div className={`macro-grid ${macroCols}`}>
            {activeButtons.map((btn) => {
              const isPressed =
                (snapshot.pressed_button_mask & (1 << btn.index)) !== 0;
              return (
                <MacroKeycap
                  key={btn.index}
                  button={btn}
                  selected={
                    selected?.kind === "button" && selected.index === btn.index
                  }
                  pressed={isPressed}
                  onSelect={() => onSelect({ kind: "button", index: btn.index })}
                  onPress={(p) => onTriggerButton(btn.index, p)}
                />
              );
            })}
          </div>
        </div>

        <div className="chassis-bay faders-bay">
          <div className={`faders-grid cols-${sliderCount}`}>
            {activeSliders.map((ch) => {
              const rt = snapshot.sliders[ch.index] ?? {
                raw_01: 0.25,
                volume_01: 0.75,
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
                    selected?.kind === "slider" && selected.index === ch.index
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
