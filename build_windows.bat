@echo off
setlocal
echo ============================================================
echo   CTRLdeck — Native Windows Builder (Tauri v2 + Rust)
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js not found. Install Node.js 20+ from https://nodejs.org/
    pause
    exit /b 1
)

where cargo >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Rust/Cargo not found. Install Rust MSVC toolchain from https://rustup.rs/
    pause
    exit /b 1
)

echo [1/2] Installing frontend dependencies...
call npm install
if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
)

echo.
echo [2/2] Building native Windows CTRLdeck executable and installer...
call npm run tauri build
if errorlevel 1 (
    echo [ERROR] Tauri build failed. Make sure Visual Studio C++ Build Tools and WebView2 are installed.
    pause
    exit /b 1
)

echo.
echo ============================================================
echo   BUILD COMPLETE!
echo   Installer: src-tauri\target\release\bundle\nsis\
echo   Portable : src-tauri\target\release\pulsedeck-app.exe
echo ============================================================
pause
