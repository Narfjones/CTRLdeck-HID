# PulseDeck — Ultra-Low-Latency Arduino Pro Micro HID Audio Mixer & Macro Deck

A completely self-contained native **Rust + Tauri v2 + React** hardware companion suite (**zero external applications required**) engineered for **near-zero latency (~1.5–3 ms end-to-end)** between moving a physical slider on your **Arduino Pro Micro (ATmega32U4)** and changing individual application volumes on Windows (with a clean `AudioBackend` trait ready for macOS CoreAudio).

## Dynamic Hardware Auto-Detection (`2x4`, `4x6`, `4x12`, `6x12`)
PulseDeck dynamically detects the connected controller's exact slider & macro key count from every 64-byte Raw HID v2 report — plug in any supported board and the deck UI, mixer routing channels (`CH1–CH6`), and inspectors adapt automatically:

| Model | Sliders | Macro Keys | Assumed Slider Analog Pins | Macro Wiring |
| --- | --- | --- | --- | --- |
| **`2x4`** | 2 | 4 | `A0, A1` | Direct (`D2, D3, D5, D7`) or 3×4 Matrix |
| **`4x6`** | 4 | 6 | `A0, A1, A2, A3` | Direct (`D2, D3, D5, D7, D8, D9`) or 3×4 Matrix |
| **`4x12`** | 4 | 12 | `A0, A1, A2, A3` | 3×4 Matrix (`D2, D3, D5` × `D7–D10`) |
| **`6x12`** | 6 | 12 | `A0, A1, A2, A3, A6 (D4), A7 (D6)` | 3×4 Matrix (`D2, D3, D5` × `D7–D10`) |

> Optional universal 1-firmware mode: enable `#define USE_HARDWARE_ID_PINS 1` and jumper `D14` / `D15` to GND on your PCB so a single compiled firmware self-identifies all four models on boot.

## Native Windows Audio Targets (Zero External Apps)
Includes full native WASAPI support for every target from `deej`-style setups:
- **Individual Apps & App Groups** (e.g. `discord.exe`, `spotify.exe`, `[rocketleague.exe, pathofexile_x64.exe]`)
- **Master Output** (`IAudioEndpointVolume`) & **Microphone Input**
- **System Sounds** (`IsSystemSoundsSession`)
- **Unmapped Apps** (all apps not bound to another slider)
- **Active Window App (`CurrentApp`)** (`GetForegroundWindow` + `GetWindowThreadProcessId`)
- **Named Audio Devices** (any active Windows output or input endpoint by friendly name)
- **Noise Reduction Presets** (`Low`, `Default`, `High`) + per-slider response curves & end-stop trim

## Quick Start (Windows)
1. **Flash Pro Micro**: Open [`firmware/pulsedeck_promicro/pulsedeck_promicro.ino`](firmware/pulsedeck_promicro/pulsedeck_promicro.ino) in Arduino IDE 2.x, install **HID-Project** by NicoHood, select your `DEVICE_MODEL` (or enable `USE_HARDWARE_ID_PINS`), and upload.
2. **Run / Build Desktop App**:
   ```bash
   npm install
   npm run tauri dev    # live native Windows app
   npm run tauri build  # builds standalone .msi / .exe installer
   ```
