#!/usr/bin/env bash
set -euo pipefail

echo "============================================================"
echo "  CTRLdeck — Native macOS Builder (CoreAudio Process Taps)"
echo "============================================================"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js not found. Install Node.js 20+ via https://nodejs.org/ or 'brew install node'."
  exit 1
fi

if ! command -v cargo >/dev/null 2>&1; then
  echo "[ERROR] Rust/Cargo not found. Install via https://rustup.rs/."
  exit 1
fi

echo "[1/2] Installing frontend dependencies..."
npm install

echo ""
echo "[2/2] Building native macOS CTRLdeck .app and .dmg installer..."
npm run tauri build -- --bundles dmg,app

echo ""
echo "============================================================"
echo "  BUILD COMPLETE!"
echo "  DMG Installer : src-tauri/target/release/bundle/dmg/"
echo "  App Bundle    : src-tauri/target/release/bundle/macos/CTRLdeck.app"
echo ""
echo "  First-run permissions on macOS 14.2+:"
echo "   1. System Settings -> Privacy & Security -> Screen & System Audio Recording"
echo "      (for zero-driver per-app CoreAudio Process Taps)"
echo "   2. System Settings -> Privacy & Security -> Accessibility"
echo "      (for CGEvent macro keystrokes & shortcuts)"
echo "============================================================"
