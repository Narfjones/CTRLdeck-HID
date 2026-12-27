import React, { useMemo, useState } from "react";
import { Check, Copy, Cpu, Download, Usb } from "lucide-react";
import { generateProMicroSketch } from "../firmwareTemplate";
import {
  DEVICE_MODEL_SPECS,
  type DeviceModel,
  type HardwareConfig,
  type NoiseReduction,
} from "../types";

interface HardwareViewProps {
  hardware: HardwareConfig;
  deviceName: string;
  audioBackend: string;
  onChangeHardware: (next: HardwareConfig) => void;
  onSimulateHotPlug: (model: DeviceModel) => void;
}

const MODEL_LIST: DeviceModel[] = ["2x4", "4x6", "4x12", "6x12"];
const SLIDER_PINS = ["A0", "A1", "A2", "A3", "A9 (D9)", "A10 (D10)"];

export const HardwareView: React.FC<HardwareViewProps> = ({
  hardware,
  deviceName,
  audioBackend,
  onChangeHardware,
  onSimulateHotPlug,
}) => {
  const [useIdPins, setUseIdPins] = useState(false);
  const [copied, setCopied] = useState(false);

  const spec = DEVICE_MODEL_SPECS[hardware.model];
  const sketch = useMemo(
    () => generateProMicroSketch(hardware.model, useIdPins),
    [hardware.model, useIdPins]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sketch);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownload = () => {
    const blob = new Blob([sketch], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `CTRLdeck_${hardware.model}_ProMicro.ino`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleNoiseChange = (noise_reduction: NoiseReduction) => {
    onChangeHardware({ ...hardware, noise_reduction });
  };

  const matrixDescription =
    hardware.model === "2x4"
      ? "Rows D6, D7 / Cols D2, D3 (2x2)"
      : hardware.model === "4x6"
        ? "Rows D6, D7, D8 / Cols D2, D3 (3x2 · CTRLDeck-6x4)"
        : "Rows D6, D7, D8 / Cols D2, D3, D4, D5 (3x4 · CTRLDeck-12x4)";

  return (
    <div className="page-scroll">
      <div className="stage-header">
        <div className="stage-title-group">
          <h2>CTRLdeck Hardware &amp; Pro Micro Firmware</h2>
          <p>
            Drop-in pinout match for your existing <strong>CTRLDeck-6x4</strong>{" "}
            &amp; <strong>CTRLDeck-12x4</strong> boards, upgraded to 1000Hz
            Raw HID with automatic <strong>2x4 / 4x6 / 4x12 / 6x12</strong>{" "}
            detection — zero external apps required.
          </p>
        </div>
      </div>

      <div className="hardware-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="card-panel">
            <div className="section-label">
              <span>Controller Model (Dynamic Auto-Detect)</span>
              <Cpu size={13} color="var(--accent)" />
            </div>

            <div className="field-col">
              <span className="field-caption">
                <span>Active / Simulated Hardware SKU</span>
                <span className="mono" style={{ color: "var(--accent)" }}>
                  {spec.subtitle}
                </span>
              </span>
              <div className="segmented">
                {MODEL_LIST.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={hardware.model === m ? "active" : ""}
                    onClick={() => onSimulateHotPlug(m)}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-col">
              <span className="field-caption">
                Potentiometer Noise Reduction
              </span>
              <div className="segmented">
                {(
                  [
                    ["low", "Low (0ms)"],
                    ["default", "Default"],
                    ["high", "High (Noisy)"],
                  ] as const
                ).map(([nr, label]) => (
                  <button
                    key={nr}
                    type="button"
                    className={hardware.noise_reduction === nr ? "active" : ""}
                    onClick={() => handleNoiseChange(nr)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="toggle-row">
              <div>
                <div style={{ fontWeight: 600, fontSize: 12 }}>
                  Auto-Detect Layout on USB Plug-In
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  Morphs deck automatically when any 2x4 / 4x6 / 4x12 / 6x12
                  connects
                </div>
              </div>
              <button
                type="button"
                className={`toggle ${hardware.auto_detect_layout ? "on" : ""}`}
                onClick={() =>
                  onChangeHardware({
                    ...hardware,
                    auto_detect_layout: !hardware.auto_detect_layout,
                  })
                }
              />
            </div>

            <div className="toggle-row">
              <div>
                <div style={{ fontWeight: 600, fontSize: 12 }}>
                  High-Priority HID &amp; WASAPI Thread
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  Elevates Windows worker thread for sub-millisecond jitter
                </div>
              </div>
              <button
                type="button"
                className={`toggle ${hardware.high_priority_thread ? "on" : ""}`}
                onClick={() =>
                  onChangeHardware({
                    ...hardware,
                    high_priority_thread: !hardware.high_priority_thread,
                  })
                }
              />
            </div>

            <div className="toggle-row">
              <div>
                <div style={{ fontWeight: 600, fontSize: 12 }}>
                  Universal PCB Auto-ID Pins (D14 / D15)
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  One firmware binary auto-identifies 2x4–6x12 via solder
                  jumpers
                </div>
              </div>
              <button
                type="button"
                className={`toggle ${useIdPins ? "on" : ""}`}
                onClick={() => setUseIdPins((v) => !v)}
              />
            </div>
          </div>

          <div className="card-panel">
            <div className="section-label">
              <span>CTRLdeck Pro Micro Pinout ({hardware.model})</span>
              <span className="mono" style={{ color: "var(--accent)" }}>
                Drop-In Match
              </span>
            </div>
            <table className="pinout-table">
              <thead>
                <tr>
                  <th>Control</th>
                  <th>Pro Micro Pins</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Sliders (1–{spec.sliders})</td>
                  <td>{SLIDER_PINS.slice(0, spec.sliders).join(", ")}</td>
                </tr>
                <tr>
                  <td>Macro Matrix</td>
                  <td>{matrixDescription}</td>
                </tr>
                <tr>
                  <td>Auto-ID Jumpers</td>
                  <td>
                    {useIdPins
                      ? "D14 (ID0), D15 (ID1) -> GND"
                      : "Compiled into sketch (D14/D15 free)"}
                  </td>
                </tr>
                <tr>
                  <td>USB Interface</td>
                  <td>Raw HID v2 (Usage Page 0xFF00 · 1000 Hz)</td>
                </tr>
                <tr>
                  <td>Detected Device</td>
                  <td>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <Usb size={11} color="var(--accent)" /> {deviceName}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td>Audio Engine</td>
                  <td>{audioBackend}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="card-panel">
          <div className="section-label">
            <span>
              CTRLdeck_{hardware.model}_ProMicro.ino ({spec.sliders} Sliders /{" "}
              {spec.buttons} Keys)
            </span>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={handleCopy}>
                {copied ? <Check size={12} /> : <Copy size={12} />}
                {copied ? "Copied" : "Copy Sketch"}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleDownload}
              >
                <Download size={12} /> Download .ino
              </button>
            </div>
          </div>
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            Replaces 9600-baud Serial + <code>delay()</code> with 1000Hz Raw HID
            v2 + AVR ADC Prescaler 32 (~26 µs/read), keeping your exact{" "}
            <code>A0–A3</code> and <code>D2–D8</code> wiring intact (and adding
            sliders 5 &amp; 6 on <code>A9/A10</code>).
          </div>
          <pre className="code-viewer">{sketch}</pre>
        </div>
      </div>
    </div>
  );
};
