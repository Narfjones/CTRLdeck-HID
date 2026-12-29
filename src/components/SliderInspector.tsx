import React, { useState } from "react";
import { Check, Plus, RefreshCw, Volume2, VolumeX, X } from "lucide-react";
import type {
  AudioSessionInfo,
  AudioTarget,
  SliderChannelConfig,
} from "../types";

interface SliderInspectorProps {
  channel: SliderChannelConfig;
  sessions: AudioSessionInfo[];
  onChange: (updated: SliderChannelConfig) => void;
  onToggleMute: () => void;
  onRefreshSessions: () => void;
  onClose: () => void;
}

function targetKey(t: AudioTarget): string {
  if (t.kind === "app") return `app:${t.process_name.toLowerCase()}`;
  if (t.kind === "device") return `device:${t.device_name.toLowerCase()}`;
  return t.kind;
}

function targetTitle(t: AudioTarget): { title: string; sub?: string } {
  switch (t.kind) {
    case "master":
      return { title: "Master Volume" };
    case "microphone":
      return { title: "Microphone Input" };
    case "system_sounds":
      return { title: "System Sounds" };
    case "unmapped_apps":
      return { title: "Other Unassigned Apps" };
    case "current_app":
      return { title: "Active Window App" };
    case "device":
      return { title: t.device_name, sub: "Audio device" };
    case "app":
      return { title: t.display_name, sub: t.process_name };
  }
}

export const SliderInspector: React.FC<SliderInspectorProps> = ({
  channel,
  sessions,
  onChange,
  onToggleMute,
  onRefreshSessions,
  onClose,
}) => {
  const [customExe, setCustomExe] = useState("");

  const assignedKeys = new Set(channel.targets.map(targetKey));

  const toggleTarget = (target: AudioTarget) => {
    const k = targetKey(target);
    if (assignedKeys.has(k)) {
      onChange({
        ...channel,
        targets: channel.targets.filter((t) => targetKey(t) !== k),
      });
    } else {
      onChange({
        ...channel,
        targets: [...channel.targets, target],
      });
    }
  };

  const removeTarget = (index: number) => {
    onChange({
      ...channel,
      targets: channel.targets.filter((_, i) => i !== index),
    });
  };

  const handleAddCustomExe = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customExe.trim();
    if (!trimmed) return;
    const proc = trimmed.toLowerCase().endsWith(".exe")
      ? trimmed.toLowerCase()
      : `${trimmed.toLowerCase()}.exe`;
    const display = trimmed.replace(/\.exe$/i, "");
    const pretty = display.charAt(0).toUpperCase() + display.slice(1);
    const next: AudioTarget = {
      kind: "app",
      process_name: proc,
      display_name: pretty,
    };
    if (!assignedKeys.has(targetKey(next))) {
      onChange({ ...channel, targets: [...channel.targets, next] });
    }
    setCustomExe("");
  };

  const systemTargets: Array<{ label: string; target: AudioTarget }> = [
    { label: "Master", target: { kind: "master" } },
    { label: "Active App", target: { kind: "current_app" } },
    { label: "Mic Input", target: { kind: "microphone" } },
    { label: "System Sounds", target: { kind: "system_sounds" } },
    { label: "Other Apps", target: { kind: "unmapped_apps" } },
  ];

  const appSessions = sessions.filter(
    (s) => s.process_name !== "__master__" && s.process_name !== "__system__"
  );

  return (
    <aside className="inspector-pane" aria-label="Fader Settings">
      <div className="inspector-header">
        <h3 className="inspector-title">
          FADER {channel.index + 1} · {channel.label.toUpperCase()}
        </h3>
        <div className="inspector-header-actions">
          <button
            type="button"
            className={`btn btn-sm ${channel.muted ? "btn-danger" : ""}`}
            onClick={onToggleMute}
            title={channel.muted ? "Unmute fader" : "Mute fader"}
          >
            {channel.muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
            <span>{channel.muted ? "Muted" : "Mute"}</span>
          </button>
          <button
            type="button"
            className="drawer-close-btn"
            onClick={onClose}
            aria-label="Close drawer"
            title="Close drawer (Esc)"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="inspector-scroll">
        <div className="panel-section">
          <div className="field-col">
            <label className="section-label" htmlFor="fader-label-input">
              Label
            </label>
            <input
              id="fader-label-input"
              className="input"
              value={channel.label}
              maxLength={18}
              onChange={(e) => onChange({ ...channel, label: e.target.value })}
            />
          </div>
        </div>

        <div className="panel-section">
          <div className="section-label">
            <span>Running Apps</span>
            <button
              type="button"
              className="btn-ghost"
              onClick={onRefreshSessions}
              title="Refresh running apps"
            >
              <RefreshCw size={11} /> Refresh
            </button>
          </div>

          {appSessions.length === 0 ? (
            <div className="empty-hint">
              No active audio apps yet. Play audio in an app and click Refresh.
            </div>
          ) : (
            <div className="app-picker-grid">
              {appSessions.map((s) => {
                const target: AudioTarget = {
                  kind: "app",
                  process_name: s.process_name,
                  display_name: s.display_name,
                };
                const isSelected = assignedKeys.has(targetKey(target));
                return (
                  <button
                    key={s.process_name}
                    type="button"
                    className={`app-pill ${isSelected ? "selected" : ""}`}
                    onClick={() => toggleTarget(target)}
                  >
                    <span
                      className={`pill-led ${
                        isSelected ? "on" : s.active ? "active" : ""
                      }`}
                    />
                    <span>{s.display_name}</span>
                  </button>
                );
              })}
            </div>
          )}

          <form className="field-row" onSubmit={handleAddCustomExe}>
            <input
              className="input"
              placeholder="Add app (e.g. discord.exe)"
              value={customExe}
              onChange={(e) => setCustomExe(e.target.value)}
            />
            <button type="submit" className="btn btn-sm">
              <Plus size={12} /> Add
            </button>
          </form>
        </div>

        <div className="panel-section">
          <div className="section-label">
            <span>System Targets</span>
          </div>
          <div className="app-picker-grid">
            {systemTargets.map((item) => {
              const isSelected = assignedKeys.has(targetKey(item.target));
              return (
                <button
                  key={item.label}
                  type="button"
                  className={`app-pill ${isSelected ? "selected" : ""}`}
                  onClick={() => toggleTarget(item.target)}
                >
                  {isSelected && <Check size={11} />}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="panel-section">
          <div className="section-label">
            <span>Assigned Audio</span>
          </div>
          <div className="target-list">
            {channel.targets.length === 0 ? (
              <div className="empty-hint">Nothing assigned to this fader.</div>
            ) : (
              channel.targets.map((target, idx) => {
                const info = targetTitle(target);
                return (
                  <div key={idx} className="target-row">
                    <div className="target-row-main">
                      <span className="target-row-title">{info.title}</span>
                      {info.sub && (
                        <span className="target-row-sub">{info.sub}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="icon-remove-btn"
                      onClick={() => removeTarget(idx)}
                      aria-label={`Remove ${info.title}`}
                    >
                      <X size={13} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="panel-section">
          <div className="toggle-row">
            <div>
              <div className="toggle-title">Invert Fader</div>
              <div className="toggle-desc">Flip top and bottom of travel</div>
            </div>
            <button
              type="button"
              className={`toggle ${channel.dsp.inverted ? "on" : ""}`}
              onClick={() =>
                onChange({
                  ...channel,
                  dsp: { ...channel.dsp, inverted: !channel.dsp.inverted },
                })
              }
              aria-pressed={channel.dsp.inverted}
            />
          </div>
        </div>
      </div>
    </aside>
  );
};
