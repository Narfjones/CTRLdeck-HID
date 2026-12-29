# CTRLdeck

**Tactile physical volume mixing, programmable macros, and Winamp-inspired skins — plug in and go, with zero extra software.**

[![Latest Release](https://img.shields.io/github/v/release/Narfjones/CTRLdeck-HID?include_prereleases&label=Release&color=f5a623)](https://github.com/Narfjones/CTRLdeck-HID/releases)
[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11%20%7C%20macOS-1b1f29)](https://github.com/Narfjones/CTRLdeck-HID/releases)
[![Status](https://img.shields.io/badge/Status-v0.5%20Beta-39d353)](https://github.com/Narfjones/CTRLdeck-HID/releases)

CTRLdeck is the desktop companion app for your CTRLdeck hardware mixer and macro pad. Control individual apps like Discord, Spotify, games, and your browser with physical faders, trigger custom macros with a single tap, glance at what's playing or whether you're screen-sharing in Discord, and restyle the entire interface with custom Winamp-style skins.

---

## Download & Quick Start

1. **Download the latest installer** from the [**Releases**](https://github.com/Narfjones/CTRLdeck-HID/releases) page:
   - **Windows:** `CTRLdeck_x.x.x_x64-setup.exe`
   - **macOS:** `CTRLdeck_x.x.x_aarch64.dmg`
2. **Install & launch CTRLdeck.**
   > **Beta Note (Windows):** Because beta builds are not yet code-signed, Windows SmartScreen may show *"Windows protected your PC."* Click **More info → Run anyway** to continue installation.
3. **Plug in your CTRLdeck via USB.** Your deck layout (`2×6`, `4×6`, `4×12`, or `6×12`) is detected automatically — no drivers, COM ports, or third-party audio software required.
4. **Click any fader or macro key** to assign apps, audio devices, or custom actions in the slide-out drawer.

---

## Key Features

### Instant Per-App Volume Mixing
Assign each physical fader to exactly what you want to control — directly through native system audio with zero virtual cables:
- **Individual Apps or Groups** (e.g., Discord on CH 2, Spotify on CH 3, Games on CH 4)
- **Master Output** & **Microphone Input**
- **Active Window** (automatically controls whichever app is currently focused)
- **System Sounds** & **Other / Unmapped Apps**
- **One-Tap Mute** per channel with live peak VU meters and studio-tapered fader response

### Programmable Macro Keys & Profiles
Turn your macro grid into a daily command center and switch setups in one click (*Gaming*, *Streaming*, *Work & Focus*, or your own custom profiles):
- **Key Combos & Multi-Step Sequences** (push-to-mute, clip capture, OBS scenes, shortcuts)
- **Media Controls** (Play/Pause, Next, Previous, Stop)
- **Audio Actions** (Mic Mute, Channel Mute, Instant Volume Presets)
- **App Launchers, Text Snippets & Profile Cycling**

### Winamp-Inspired Skins & Live Skin Studio
Make CTRLdeck match your desk setup — or build and trade skins like classic Winamp:
- **14 Built-in Skins** spanning classic dark racks, retro CRT phosphor, walnut hi-fi, and crisp light hardware (*Hi-Fi Amber, Winamp 2.91 Classic, Cyber Deck 2099, Field Lab Light, 1978 Walnut Hi-Fi, DMG Pocket '89, Vapor Cassette, Nordic Studio, Field Radio OD, Blueprint CAD*, and more).
- **Live Skin Studio:** Customize all colors, 7 surface finishes (*Brushed, Matte, CRT, Carbon, Grid, Walnut, Bead*), 4 fader cap styles, bevel depth, corners, typography, and phosphor LCD glow with instant live preview.
- **Classic Winamp Picture Skins:** Drop in your own PNG, JPG, or WebP artwork for the **Deck Faceplate** (with Fill/Fit/Tile/Stretch and adjustable Panel Tint), **Title Bar Banner**, **Custom Fader Knob Sprites**, **Macro Key Textures**, and **Bottom Ticker**.
- **One-File Sharing:** Export any custom skin as a single `.ctrldeck-skin.json` file (artwork embedded) and load shared skins in one click.

### Live Now Playing & Discord Ticker
A compact Winamp-style LCD bar docked at the bottom of the deck:
- **Now Playing Marquee:** Automatically displays the current track, artist, source app, and transport controls from Spotify, Chrome, YouTube, Apple Music, VLC, and more.
- **Discord Voice & Screen-Share Lamp:** Shows your active Discord server & voice channel and lights up a red **SCREEN SHARE** indicator whenever you're sharing your screen — with **no Discord login, bot, or API keys required**.

### Quiet System Tray Companion
Closing the CTRLdeck window hides it cleanly to your system tray so your physical faders and macros keep working in the background with minimal CPU and memory overhead.

---

## Supported CTRLdeck Hardware

Plug in any CTRLdeck model and the interface automatically adapts to match your board:

| Model | Physical Faders | Macro Keys | 3D-Printable Enclosure | Wiring Diagram |
| :--- | :---: | :---: | :--- | :--- |
| **CTRLdeck 2×6** | 2 | 6 | [`STLs/2x6/`](STLs/2x6/) | [PNG](docs/wiring/ctrldeck-2x6-wiring.png) · [SVG](docs/wiring/ctrldeck-2x6-wiring.svg) |
| **CTRLdeck 4×6** | 4 | 6 | [`STLs/4x6/`](STLs/4x6/) | [PNG](docs/wiring/ctrldeck-4x6-wiring.png) · [SVG](docs/wiring/ctrldeck-4x6-wiring.svg) |
| **CTRLdeck 4×12** | 4 | 12 | [`STLs/4x12/`](STLs/4x12/) | [PNG](docs/wiring/ctrldeck-4x12-wiring.png) · [SVG](docs/wiring/ctrldeck-4x12-wiring.svg) |
| **CTRLdeck 6×12** | 6 | 12 | — | — |

---

## FAQ & Beta Feedback

- **Do I need to keep the window open for my sliders and keys to work?**
  No — closing the window minimizes CTRLdeck to the system tray. Right-click the tray icon to reopen or quit.
- **Do I need to sign in to Discord or Spotify?**
  No. CTRLdeck reads media and Discord voice status locally on your machine with zero logins or cloud accounts.
- **Where are my custom skins saved?**
  Saved automatically in your CTRLdeck configuration folder under `skins/`, and exportable anytime as `.ctrldeck-skin.json` files to share with friends.
- **Found a bug or have an idea during the v0.5 Beta?**
  Open an issue on the [Issues](https://github.com/Narfjones/CTRLdeck-HID/issues) tab with your OS, CTRLdeck model, and a quick description or screenshot.

---

<details>
<summary><strong>For Developers &amp; DIY Builders (Source Build &amp; Firmware)</strong></summary>

### Architecture
CTRLdeck is built with **Rust** (`core/` + `src-tauri/`), **Tauri v2**, and **React + TypeScript** (`src/`), communicating with an **Arduino Pro Micro (ATmega32U4)** over 64-byte Raw USB HID (`0xFFC0` / `0x0C00`) and native Windows WASAPI / GSMTC / UI Automation.

### Building from Source (Windows)
Requirements: [Node.js 20+](https://nodejs.org/), [Rust MSVC toolchain](https://rustup.rs/), and Visual Studio C++ Build Tools.

```bat
npm install
npm run tauri build
```

- **Windows Installer:** `src-tauri\target\release\bundle\nsis\CTRLdeck_0.5.4_x64-setup.exe`
- **Portable Executable:** `src-tauri\target\release\pulsedeck-app.exe`

### Arduino Pro Micro Firmware & Wiring
Firmware source lives in [`firmware/pulsedeck_promicro/pulsedeck_promicro.ino`](firmware/pulsedeck_promicro/pulsedeck_promicro.ino), and wiring schematics for `2×6`, `4×6`, and `4×12` live in [`docs/wiring/`](docs/wiring/). Flash using Arduino IDE 2.x with the **HID-Project** (NicoHood) and **Keypad** libraries installed.

### Running Core Unit Tests
```bash
cargo test --manifest-path core/Cargo.toml
```

</details>
