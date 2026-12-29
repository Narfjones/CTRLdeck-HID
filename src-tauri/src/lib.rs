use pulsedeck_core::audio::AudioSessionInfo;
use pulsedeck_core::{
    AppConfig, DeviceModel, MediaTransportAction, PulseDeckEngine, RuntimeSnapshot, SkinDefinition,
};
use std::sync::Arc;
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Manager, State, WindowEvent,
};

struct AppState {
    engine: Arc<PulseDeckEngine>,
}

#[tauri::command]
async fn get_config(state: State<'_, AppState>) -> Result<AppConfig, String> {
    Ok(state.engine.get_config())
}

#[tauri::command]
async fn update_config(
    state: State<'_, AppState>,
    config: AppConfig,
) -> Result<AppConfig, String> {
    state.engine.update_config(config)
}

#[tauri::command]
async fn set_active_profile(
    state: State<'_, AppState>,
    profile_id: String,
) -> Result<AppConfig, String> {
    state.engine.set_active_profile(&profile_id)
}

#[tauri::command]
async fn toggle_slider_mute(
    state: State<'_, AppState>,
    slider_index: usize,
) -> Result<AppConfig, String> {
    state.engine.toggle_slider_mute(slider_index)
}

#[tauri::command]
async fn get_snapshot(state: State<'_, AppState>) -> Result<RuntimeSnapshot, String> {
    Ok(state.engine.snapshot())
}

#[tauri::command]
async fn refresh_sessions(state: State<'_, AppState>) -> Result<Vec<AudioSessionInfo>, String> {
    Ok(state.engine.refresh_audio_sessions())
}

#[tauri::command]
async fn simulate_connect_model(
    state: State<'_, AppState>,
    model: DeviceModel,
) -> Result<AppConfig, String> {
    Ok(state.engine.simulate_connect_model(model))
}

#[tauri::command]
async fn simulate_slider_move(
    state: State<'_, AppState>,
    slider_index: usize,
    value_01: f32,
) -> Result<(), String> {
    state.engine.simulate_slider_move(slider_index, value_01);
    Ok(())
}

#[tauri::command]
async fn trigger_button(
    state: State<'_, AppState>,
    button_index: usize,
    pressed: bool,
) -> Result<(), String> {
    state.engine.trigger_button(button_index, pressed);
    Ok(())
}

#[tauri::command]
async fn media_transport(state: State<'_, AppState>, action: String) -> Result<(), String> {
    let cmd = match action.as_str() {
        "play_pause" => MediaTransportAction::PlayPause,
        "next" => MediaTransportAction::Next,
        "prev" => MediaTransportAction::Prev,
        other => return Err(format!("Unknown media transport action: {other}")),
    };
    state.engine.media_transport(cmd);
    Ok(())
}

#[tauri::command]
async fn list_skins(state: State<'_, AppState>) -> Result<Vec<SkinDefinition>, String> {
    Ok(state.engine.list_skins())
}

#[tauri::command]
async fn save_skin(
    state: State<'_, AppState>,
    skin: SkinDefinition,
) -> Result<SkinDefinition, String> {
    state.engine.save_skin(skin)
}

#[tauri::command]
async fn delete_skin(state: State<'_, AppState>, skin_id: String) -> Result<(), String> {
    state.engine.delete_skin(&skin_id)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let engine = PulseDeckEngine::new(None, false);
    engine.start_hid_worker();

    tauri::Builder::default()
        .manage(AppState {
            engine: Arc::clone(&engine),
        })
        .setup(|app| {
            // Lightweight system tray so PulseDeck runs quietly in the background at <1% CPU
            let show_item = MenuItem::with_id(app, "show", "Open CTRLdeck", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit CTRLdeck", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("CTRLdeck — Ultra-Low-Latency HID Mixer");
            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _tray = tray_builder
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                    "quit" => {
                        app.state::<AppState>().engine.stop();
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            // Hide to tray when closing window so hardware sliders & macros keep running seamlessly
            if let WindowEvent::CloseRequested { api, .. } = event {
                let _ = window.hide();
                api.prevent_close();
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_config,
            update_config,
            set_active_profile,
            toggle_slider_mute,
            get_snapshot,
            refresh_sessions,
            simulate_connect_model,
            simulate_slider_move,
            trigger_button,
            media_transport,
            list_skins,
            save_skin,
            delete_skin,
        ])
        .run(tauri::generate_context!())
        .expect("error while running PulseDeck Tauri application");
}
