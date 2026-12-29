import React, { useEffect, useState } from "react";
import { Play, Plus, Trash2, X } from "lucide-react";
import type {
  KeyStep,
  MacroAction,
  MacroButtonConfig,
  MediaCommand,
  Profile,
} from "../types";

interface MacroInspectorProps {
  button: MacroButtonConfig;
  sliderCount: number;
  profiles: Profile[];
  onChange: (updated: MacroButtonConfig) => void;
  onTestFire: () => void;
  onClose: () => void;
}

function formatKeyEvent(e: KeyboardEvent): string[] {
  const keys: string[] = [];
  if (e.ctrlKey) keys.push("Ctrl");
  if (e.shiftKey) keys.push("Shift");
  if (e.altKey) keys.push("Alt");
  if (e.metaKey) keys.push("Win");

  const ignore = ["Control", "Shift", "Alt", "Meta"];
  if (!ignore.includes(e.key)) {
    let name = e.key;
    if (name === " ") name = "Space";
    else if (name.length === 1) name = name.toUpperCase();
    keys.push(name);
  }
  return keys;
}

function defaultActionForType(type: MacroAction["type"]): MacroAction {
  switch (type) {
    case "none":
      return { type: "none" };
    case "key_combo":
      return { type: "key_combo", keys: ["Ctrl", "Shift", "M"] };
    case "key_sequence":
      return {
        type: "key_sequence",
        steps: [
          { keys: ["Ctrl", "C"], delay_ms: 40 },
          { keys: ["Ctrl", "V"], delay_ms: 0 },
        ],
      };
    case "type_text":
      return { type: "type_text", text: "" };
    case "media":
      return { type: "media", command: "play_pause" };
    case "toggle_slider_mute":
      return { type: "toggle_slider_mute", slider_index: 0 };
    case "toggle_mic_mute":
      return { type: "toggle_mic_mute" };
    case "set_channel_volume":
      return { type: "set_channel_volume", slider_index: 0, percent: 50 };
    case "launch_app":
      return { type: "launch_app", path: "", args: [] };
    case "run_command":
      return { type: "run_command", command: "" };
    case "switch_profile":
      return { type: "switch_profile", profile_id: null };
  }
}

function autoSubtitle(action: MacroAction): string {
  switch (action.type) {
    case "none":
      return "Unassigned";
    case "key_combo":
      return action.keys.join("+") || "Set shortcut";
    case "key_sequence":
      return `${action.steps.length} steps`;
    case "type_text":
      return "Type text";
    case "media":
      return action.command.replace("_", " ");
    case "toggle_slider_mute":
      return `Mute Fader ${action.slider_index + 1}`;
    case "toggle_mic_mute":
      return "Mute Mic";
    case "set_channel_volume":
      return `Fader ${action.slider_index + 1} · ${action.percent}%`;
    case "launch_app":
      return "Open App";
    case "run_command":
      return "Run Command";
    case "switch_profile":
      return action.profile_id ? "Switch Profile" : "Next Profile";
  }
}

export const MacroInspector: React.FC<MacroInspectorProps> = ({
  button,
  sliderCount,
  profiles,
  onChange,
  onTestFire,
  onClose,
}) => {
  const [recording, setRecording] = useState(false);

  useEffect(() => {
    setRecording(false);
  }, [button.index, button.action.type]);

  useEffect(() => {
    if (!recording) return;
    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const keys = formatKeyEvent(e);
      if (keys.length === 0) return;
      const onlyMod = keys.every((k) =>
        ["Ctrl", "Shift", "Alt", "Win"].includes(k)
      );
      const nextAction: MacroAction = { type: "key_combo", keys };
      onChange({
        ...button,
        action: nextAction,
        subtitle: autoSubtitle(nextAction),
      });
      if (!onlyMod) {
        setRecording(false);
      }
    };
    window.addEventListener("keydown", handler, { capture: true });
    return () =>
      window.removeEventListener("keydown", handler, { capture: true });
  }, [recording, button, onChange]);

  const setAction = (action: MacroAction) => {
    onChange({
      ...button,
      action,
      subtitle: autoSubtitle(action),
    });
  };

  return (
    <aside className="inspector-pane" aria-label="Macro Key Settings">
      <div className="inspector-header">
        <h3 className="inspector-title">
          KEY {String(button.index + 1).padStart(2, "0")} ·{" "}
          {button.label.toUpperCase()}
        </h3>
        <div className="inspector-header-actions">
          <button type="button" className="btn btn-sm" onClick={onTestFire}>
            <Play size={11} /> Test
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
          <div className="field-row">
            <div className="field-col">
              <label className="field-caption" htmlFor="key-label-input">
                Label
              </label>
              <input
                id="key-label-input"
                className="input"
                value={button.label}
                maxLength={16}
                onChange={(e) => onChange({ ...button, label: e.target.value })}
              />
            </div>
            <div className="field-col">
              <label className="field-caption" htmlFor="key-sub-input">
                Subtitle
              </label>
              <input
                id="key-sub-input"
                className="input"
                value={button.subtitle}
                maxLength={22}
                onChange={(e) =>
                  onChange({ ...button, subtitle: e.target.value })
                }
              />
            </div>
          </div>
        </div>

        <div className="panel-section">
          <div className="section-label">
            <span>Action</span>
          </div>
          <div className="field-col">
            <select
              className="select"
              value={button.action.type}
              aria-label="Action type"
              onChange={(e) =>
                setAction(
                  defaultActionForType(e.target.value as MacroAction["type"])
                )
              }
            >
              <option value="key_combo">Keyboard Shortcut</option>
              <option value="key_sequence">Key Sequence</option>
              <option value="type_text">Type Text</option>
              <option value="media">Media Control</option>
              <option value="toggle_mic_mute">Mute Microphone</option>
              <option value="toggle_slider_mute">Mute Fader</option>
              <option value="set_channel_volume">Set Fader Volume</option>
              <option value="launch_app">Open App or URL</option>
              <option value="run_command">Run Command</option>
              <option value="switch_profile">Switch Profile</option>
              <option value="none">None</option>
            </select>
          </div>

          {button.action.type === "key_combo" && (
            <div className="field-col" style={{ gap: 8 }}>
              <div
                className={`recorder-box ${recording ? "recording" : ""}`}
                onClick={() => setRecording((r) => !r)}
                role="button"
                tabIndex={0}
              >
                <div className="kbd-list">
                  {button.action.keys.length > 0 ? (
                    button.action.keys.map((k, i) => (
                      <span key={i} className="kbd">
                        {k}
                      </span>
                    ))
                  ) : (
                    <span className="kbd">None</span>
                  )}
                </div>
                <div className="recorder-hint">
                  {recording
                    ? "Press your key combination..."
                    : "Click to record shortcut"}
                </div>
              </div>
              <input
                className="input mono"
                value={button.action.keys.join("+")}
                placeholder="Ctrl+Shift+M"
                onChange={(e) => {
                  const keys = e.target.value
                    .split("+")
                    .map((s) => s.trim())
                    .filter(Boolean);
                  setAction({ type: "key_combo", keys });
                }}
              />
            </div>
          )}

          {button.action.type === "key_sequence" && (
            <div className="field-col" style={{ gap: 8 }}>
              {button.action.steps.map((step: KeyStep, idx: number) => (
                <div key={idx} className="field-row">
                  <input
                    className="input mono"
                    value={step.keys.join("+")}
                    placeholder="Ctrl+C"
                    onChange={(e) => {
                      const steps = [
                        ...(
                          button.action as {
                            type: "key_sequence";
                            steps: KeyStep[];
                          }
                        ).steps,
                      ];
                      steps[idx] = {
                        ...step,
                        keys: e.target.value
                          .split("+")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      };
                      setAction({ type: "key_sequence", steps });
                    }}
                  />
                  <input
                    className="input mono"
                    style={{ width: 74 }}
                    type="number"
                    min={0}
                    max={5000}
                    value={step.delay_ms}
                    title="Delay (ms)"
                    onChange={(e) => {
                      const steps = [
                        ...(
                          button.action as {
                            type: "key_sequence";
                            steps: KeyStep[];
                          }
                        ).steps,
                      ];
                      steps[idx] = {
                        ...step,
                        delay_ms: Number(e.target.value),
                      };
                      setAction({ type: "key_sequence", steps });
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-icon btn-danger"
                    onClick={() => {
                      const steps = (
                        button.action as {
                          type: "key_sequence";
                          steps: KeyStep[];
                        }
                      ).steps.filter((_, i) => i !== idx);
                      setAction({ type: "key_sequence", steps });
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  const steps = [
                    ...(
                      button.action as {
                        type: "key_sequence";
                        steps: KeyStep[];
                      }
                    ).steps,
                    { keys: ["Enter"], delay_ms: 25 },
                  ];
                  setAction({ type: "key_sequence", steps });
                }}
              >
                <Plus size={12} /> Add Step
              </button>
            </div>
          )}

          {button.action.type === "type_text" && (
            <div className="field-col">
              <span className="field-caption">Text to type</span>
              <textarea
                className="textarea"
                rows={3}
                value={button.action.text}
                placeholder="Enter text..."
                onChange={(e) =>
                  setAction({ type: "type_text", text: e.target.value })
                }
              />
            </div>
          )}

          {button.action.type === "media" && (
            <div className="field-col">
              <span className="field-caption">Command</span>
              <select
                className="select"
                value={button.action.command}
                onChange={(e) =>
                  setAction({
                    type: "media",
                    command: e.target.value as MediaCommand,
                  })
                }
              >
                <option value="play_pause">Play / Pause</option>
                <option value="next_track">Next Track</option>
                <option value="prev_track">Previous Track</option>
                <option value="stop">Stop</option>
                <option value="volume_mute">System Mute</option>
                <option value="volume_up">Volume Up</option>
                <option value="volume_down">Volume Down</option>
              </select>
            </div>
          )}

          {button.action.type === "toggle_slider_mute" && (
            <div className="field-col">
              <span className="field-caption">Fader</span>
              <select
                className="select"
                value={button.action.slider_index}
                onChange={(e) =>
                  setAction({
                    type: "toggle_slider_mute",
                    slider_index: Number(e.target.value),
                  })
                }
              >
                {Array.from({ length: sliderCount }).map((_, i) => (
                  <option key={i} value={i}>
                    Fader {i + 1}
                  </option>
                ))}
              </select>
            </div>
          )}

          {button.action.type === "set_channel_volume" &&
            (() => {
              const currentSlider = button.action.slider_index;
              const currentPercent = button.action.percent;
              return (
                <>
                  <div className="field-col">
                    <span className="field-caption">Fader</span>
                    <select
                      className="select"
                      value={currentSlider}
                      onChange={(e) =>
                        setAction({
                          type: "set_channel_volume",
                          slider_index: Number(e.target.value),
                          percent: currentPercent,
                        })
                      }
                    >
                      {Array.from({ length: sliderCount }).map((_, i) => (
                        <option key={i} value={i}>
                          Fader {i + 1}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field-col">
                    <div className="field-caption">
                      <span>Volume</span>
                      <span className="mono">{currentPercent}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={currentPercent}
                      onChange={(e) =>
                        setAction({
                          type: "set_channel_volume",
                          slider_index: currentSlider,
                          percent: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                </>
              );
            })()}

          {button.action.type === "launch_app" && (
            <div className="field-col">
              <span className="field-caption">App path or URL</span>
              <input
                className="input mono"
                placeholder="C:\Program Files\...\app.exe or https://..."
                value={button.action.path}
                onChange={(e) =>
                  setAction({
                    type: "launch_app",
                    path: e.target.value,
                    args:
                      button.action.type === "launch_app"
                        ? button.action.args
                        : [],
                  })
                }
              />
            </div>
          )}

          {button.action.type === "run_command" && (
            <div className="field-col">
              <span className="field-caption">Command</span>
              <input
                className="input mono"
                placeholder="Enter command..."
                value={button.action.command}
                onChange={(e) =>
                  setAction({ type: "run_command", command: e.target.value })
                }
              />
            </div>
          )}

          {button.action.type === "switch_profile" && (
            <div className="field-col">
              <span className="field-caption">Profile</span>
              <select
                className="select"
                value={button.action.profile_id ?? "__cycle__"}
                onChange={(e) =>
                  setAction({
                    type: "switch_profile",
                    profile_id:
                      e.target.value === "__cycle__" ? null : e.target.value,
                  })
                }
              >
                <option value="__cycle__">Cycle to Next Profile</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
