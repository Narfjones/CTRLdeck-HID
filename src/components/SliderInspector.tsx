import React, { useState } from "react";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import type {
  AudioSessionInfo,
  AudioTarget,
  ResponseCurve,
  SliderChannelConfig,
} from "../types";

interface SliderInspectorProps {
  channel: SliderChannelConfig;
  sessions: AudioSessionInfo[];
  onChange: (updated: SliderChannelConfig) => void;
  onRefreshSessions: () => void;
}

const ACCENT_PALETTE = [
  "#00B8FC",
  "#44D62C",
  "#E62429",
  "#38BDF8",
  "#22C55E",
  "#F59E0B",
  "#F97316",
  "#06B6D4",
  "#94A3B8",
];

const SLIDER_PIN_LABELS = ["A0", "A1", "A2", "A3", "A9 (D9)", "A10 (D10)"];

function targetKey(t: AudioTarget): string {
  if (t.kind === "app") return `app:${t.process_name.toLowerCase()}`;
  if (t.kind === "device") return `device:${t.device_name.toLowerCase()}`;
  return t.kind;
}

function targetTitle(t: AudioTarget): { title: string; sub: string } {
  switch (t.kind) {
    case "master":
      return { title: "Master Output", sub: "Default Windows Render Endpoint" };
    case "microphone":
      return { title: "Microphone Input", sub: "Default Capture Endpoint" };
    case "system_sounds":
      return { title: "System Sounds", sub: "OS Notifications & Alerts" };
    case "unmapped_apps":
      return {
        title: "All Unmapped Apps",
        sub: "Every app not bound to another slider",
      };
    case "current_app":
      return {
        title: "Active Window App",
        sub: "Controls whichever app is currently focused",
      };
    case "device":
      return {
        title: t.device_name,
        sub: "Named Windows Output / Input Device",
      };
    case "app":
      return { title: t.display_name, sub: t.process_name };
  }
}

function buildCurvePath(curve: ResponseCurve): string {
  const pts: string[] = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const y =
      curve === "linear"
        ? t
        : curve === "logarithmic"
          ? t * t
          : Math.pow(t, 1.45);
    const px = 6 + t * 88;
    const py = 54 - y * 48;
    pts.push(`${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`);
  }
  return pts.join(" ");
}

export const SliderInspector: React.FC<SliderInspectorProps> = ({
  channel,
  sessions,
  onChange,
  onRefreshSessions,
}) => {
  const [customExe, setCustomExe] = useState("");
  const [customDevice, setCustomDevice] = useState("");

  const addTarget = (target: AudioTarget) => {
    const k = targetKey(target);
    if (channel.targets.some((t) => targetKey(t) === k)) return;
    onChange({ ...channel, targets: [...channel.targets, target] });
  };

  const removeTarget = (index: number) => {
    const next = channel.targets.filter((_, i) => i !== index);
    onChange({ ...channel, targets: next });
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
    addTarget({ kind: "app", process_name: proc, display_name: pretty });
    setCustomExe("");
  };

  const handleAddCustomDevice = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customDevice.trim();
    if (!trimmed) return;
    addTarget({ kind: "device", device_name: trimmed });
    setCustomDevice("");
  };

  const specialTargets: Array<{ label: string; target: AudioTarget }> = [
    { label: "Master Output", target: { kind: "master" } },
    { label: "Mic Input", target: { kind: "microphone" } },
    { label: "Active Window App", target: { kind: "current_app" } },
    { label: "System Sounds", target: { kind: "system_sounds" } },
    { label: "Other Unmapped Apps", target: { kind: "unmapped_apps" } },
  ];

  const appSessions = sessions.filter(
    (s) => s.process_name !== "__master__" && s.process_name !== "__system__"
  );

  return (
    <aside className="inspector-pane" aria-label="Slider Channel Inspector">
      <div className="inspector-header">
        <div>
          <h3 className="inspector-title">Slider {channel.index + 1} Channel</h3>
          <div className="inspector-sub">
            PIN {SLIDER_PIN_LABELS[channel.index] ?? `A${channel.index}`} ·{" "}
            {channel.targets.length} TARGET(S)
          </div>
        </div>
        <span
          className="swatch active"
          style={{ background: channel.accent_hex, cursor: "default" }}
        />
      </div>

      <div className="inspector-scroll">
        {/* Identity */}
        <div className="panel-section">
          <div className="section-label">Channel Identity</div>
          <div className="field-col">
            <span className="field-caption">Channel Name</span>
            <input
              className="input"
              value={channel.label}
              maxLength={18}
              onChange={(e) => onChange({ ...channel, label: e.target.value })}
            />
          </div>
          <div className="field-col">
            <span className="field-caption">LED &amp; Meter Accent</span>
            <div className="color-swatches">
              {ACCENT_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={`swatch ${channel.accent_hex === hex ? "active" : ""}`}
                  style={{ background: hex }}
                  onClick={() => onChange({ ...channel, accent_hex: hex })}
                  aria-label={`Color ${hex}`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Assigned Audio Targets */}
        <div className="panel-section">
          <div className="section-label">
            <span>Controlled Applications</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={onRefreshSessions}
              title="Rescan active Windows audio sessions"
            >
              <RefreshCw size={11} /> Rescan
            </button>
          </div>

          <div className="target-list">
            {channel.targets.length === 0 && (
              <div className="target-row">
                <div className="target-row-main">
                  <span className="target-row-title">No targets assigned</span>
                  <span className="target-row-sub">
                    Pick a running app or system target below
                  </span>
                </div>
              </div>
            )}
            {channel.targets.map((target, idx) => {
              const info = targetTitle(target);
              return (
                <div key={idx} className="target-row">
                  <div className="target-row-main">
                    <span className="target-row-title">{info.title}</span>
                    <span className="target-row-sub">{info.sub}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-icon btn-danger"
                    onClick={() => removeTarget(idx)}
                    aria-label={`Remove ${info.title}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="field-col">
            <span className="field-caption">Detected Audio Sessions</span>
            <div className="app-picker-grid">
              {appSessions.map((s) => (
                <button
                  key={s.process_name}
                  type="button"
                  className="app-pill"
                  onClick={() =>
                    addTarget({
                      kind: "app",
                      process_name: s.process_name,
                      display_name: s.display_name,
                    })
                  }
                >
                  {s.active && <span className="live-dot" />}
                  <span>+ {s.display_name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="field-col">
            <span className="field-caption">System &amp; Dynamic Targets</span>
            <div className="app-picker-grid">
              {specialTargets.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className="app-pill"
                  onClick={() => addTarget(item.target)}
                >
                  + {item.label}
                </button>
              ))}
            </div>
          </div>

          <form className="field-row" onSubmit={handleAddCustomExe}>
            <input
              className="input mono"
              placeholder="Custom app (e.g. cs2.exe)"
              value={customExe}
              onChange={(e) => setCustomExe(e.target.value)}
            />
            <button type="submit" className="btn btn-sm">
              <Plus size={12} /> App
            </button>
          </form>

          <form className="field-row" onSubmit={handleAddCustomDevice}>
            <input
              className="input mono"
              placeholder="Device (e.g. Speakers (Realtek...))"
              value={customDevice}
              onChange={(e) => setCustomDevice(e.target.value)}
            />
            <button type="submit" className="btn btn-sm">
              <Plus size={12} /> Dev
            </button>
          </form>
        </div>

        {/* Low-Latency DSP */}
        <div className="panel-section">
          <div className="section-label">
            <span>Response Curve &amp; Calibration</span>
            <span style={{ color: "var(--accent)" }}>0ms DSP</span>
          </div>

          <div className="segmented">
            {(
              [
                ["linear", "Linear"],
                ["studio_taper", "Studio"],
                ["logarithmic", "Log"],
              ] as const
            ).map(([curve, label]) => (
              <button
                key={curve}
                type="button"
                className={channel.dsp.curve === curve ? "active" : ""}
                onClick={() =>
                  onChange({ ...channel, dsp: { ...channel.dsp, curve } })
                }
              >
                {label}
              </button>
            ))}
          </div>

          <div className="curve-box">
            <svg width="100" height="60" viewBox="0 0 100 60">
              <line
                x1="6"
                y1="54"
                x2="94"
                y2="6"
                stroke="rgba(255,255,255,0.1)"
                strokeDasharray="3 3"
              />
              <path
                d={buildCurvePath(channel.dsp.curve)}
                fill="none"
                stroke={channel.accent_hex}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
            <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
              {channel.dsp.curve === "linear" &&
                "1:1 voltage-to-scalar mapping. Fastest, rawest response."}
              {channel.dsp.curve === "studio_taper" &&
                "Balanced x^1.45 taper. Smooth control across voice & game mixes."}
              {channel.dsp.curve === "logarithmic" &&
                "Perceptual x^2.0 fader. Ultra-fine quiet-end adjustment for music."}
            </div>
          </div>

          <div className="toggle-row">
            <div>
              <div style={{ fontWeight: 600, fontSize: 12 }}>
                Invert Fader Direction
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                Flip if slide potentiometer is wired top-to-bottom
              </div>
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

          <div className="field-col">
            <div className="field-caption">
              <span>Bottom / Top End-Stop Trim</span>
              <span className="mono">
                {Math.round(channel.dsp.min_trim * 100)}% –{" "}
                {Math.round(channel.dsp.max_trim * 100)}%
              </span>
            </div>
            <div className="field-row">
              <input
                type="range"
                min={0}
                max={0.12}
                step={0.005}
                value={channel.dsp.min_trim}
                onChange={(e) =>
                  onChange({
                    ...channel,
                    dsp: { ...channel.dsp, min_trim: Number(e.target.value) },
                  })
                }
              />
              <input
                type="range"
                min={0.88}
                max={1}
                step={0.005}
                value={channel.dsp.max_trim}
                onChange={(e) =>
                  onChange({
                    ...channel,
                    dsp: { ...channel.dsp, max_trim: Number(e.target.value) },
                  })
                }
              />
            </div>
          </div>

          <div className="field-col">
            <div className="field-caption">
              <span>Host Smoothing (1.00 = Zero Latency)</span>
              <span className="mono">
                {channel.dsp.smoothing_alpha >= 0.99
                  ? "INSTANT"
                  : channel.dsp.smoothing_alpha.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0.25}
              max={1}
              step={0.05}
              value={channel.dsp.smoothing_alpha}
              onChange={(e) =>
                onChange({
                  ...channel,
                  dsp: {
                    ...channel.dsp,
                    smoothing_alpha: Number(e.target.value),
                  },
                })
              }
            />
          </div>
        </div>
      </div>
    </aside>
  );
};
