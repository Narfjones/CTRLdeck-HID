# PulseDeck Pro Micro Firmware (ATmega32U4 — Protocol v2)

Ultra-low-latency USB **Raw HID** firmware for SparkFun Pro Micro / Arduino Micro / Leonardo boards supporting dynamic auto-detection across all four hardware models:

| Model | Sliders | Macro Keys | Slider Analog Pins | Macro Wiring (3×4 Matrix) |
| --- | --- | --- | --- | --- |
| **`2x4`** | 2 | 4 | `A0, A1` | Row `D2` × Cols `D7–D10` (or Direct `D2, D3, D5, D7`) |
| **`4x6`** | 4 | 6 | `A0, A1, A2, A3` | Rows `D2, D3` × Cols `D7–D9` (or Direct `D2, D3, D5, D7, D8, D9`) |
| **`4x12`** | 4 | 12 | `A0, A1, A2, A3` | Rows `D2, D3, D5` × Cols `D7, D8, D9, D10` |
| **`6x12`** | 6 | 12 | `A0, A1, A2, A3, A6 (D4), A7 (D6)` | Rows `D2, D3, D5` × Cols `D7, D8, D9, D10` |

## Dynamic Hardware Auto-Detection
Every 64-byte Raw HID report announces `SLIDER_COUNT` and `BUTTON_COUNT` to the PulseDeck desktop app, which **automatically morphs the UI and mixer channels on plug-in** with zero manual setup.

### Optional Universal Firmware (Hardware ID Pins)
Set `#define USE_HARDWARE_ID_PINS 1` and jumper `D14` / `D15` to GND on your PCB so **one single compiled binary** works across all four models:
- `D14 = Open`, `D15 = Open` → **`2x4`**
- `D14 = GND`, `D15 = Open` → **`4x6`**
- `D14 = Open`, `D15 = GND` → **`4x12`**
- `D14 = GND`, `D15 = GND` → **`6x12`**
