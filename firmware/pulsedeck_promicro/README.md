# PulseDeck Pro Micro Firmware (ATmega32U4 — Protocol v2)

Ultra-low-latency USB **Raw HID** firmware for SparkFun Pro Micro / Arduino Micro / Leonardo boards supporting dynamic auto-detection across all four hardware models:

| Model | Sliders | Macro Keys | Slider Analog Pins | Macro Wiring (Matrix) | Wiring Diagram |
| --- | --- | --- | --- | --- | --- |
| **`2x6`** | 2 | 6 | `A0, A1` | 3×2 Matrix: Rows `D9, D8, D7` × Cols `D2, D3` | [PNG](../../docs/wiring/ctrldeck-2x6-wiring.png) · [SVG](../../docs/wiring/ctrldeck-2x6-wiring.svg) |
| **`4x6`** | 4 | 6 | `A0, A1, A2, A3` | 3×2 Matrix: Rows `D9, D8, D7` × Cols `D2, D3` | [PNG](../../docs/wiring/ctrldeck-4x6-wiring.png) · [SVG](../../docs/wiring/ctrldeck-4x6-wiring.svg) |
| **`4x12`** | 4 | 12 | `A0, A1, A2, A3` | 3×4 Matrix: Rows `D9, D8, D7` × Cols `D2, D3, D4, D5` | [PNG](../../docs/wiring/ctrldeck-4x12-wiring.png) · [SVG](../../docs/wiring/ctrldeck-4x12-wiring.svg) |
| **`6x12`** | 6 | 12 | `A0, A1, A2, A3, A7 (D6), A10 (D10)` | 3×4 Matrix: Rows `D9, D8, D7` × Cols `D2, D3, D4, D5` | — |

## Dynamic Hardware Auto-Detection
Every 64-byte Raw HID report announces `SLIDER_COUNT` and `BUTTON_COUNT` to the CTRLdeck desktop app, which **automatically morphs the UI and mixer channels on plug-in** with zero manual setup.

### Optional Universal Firmware (Hardware ID Pins)
Set `#define USE_HARDWARE_ID_PINS 1` and jumper `D14` / `D15` to GND on your PCB so **one single compiled binary** works across all four models:
- `D14 = Open`, `D15 = Open` → **`2x6`**
- `D14 = GND`, `D15 = Open` → **`4x6`**
- `D14 = Open`, `D15 = GND` → **`4x12`**
- `D14 = GND`, `D15 = GND` → **`6x12`**
