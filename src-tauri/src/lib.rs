//! Reelwright Studio – desktop shell.
//!
//! The window loads the static frontend in `ui/`. All work happens in `reelwright-core`;
//! this crate only wires it to IPC commands.
//!
//! ## Why every command carries a session token
//!
//! Compositions are JavaScript written by Claude and run inside a sandboxed iframe in the
//! Studio window. A sandboxed frame has no access to the page around it, but on some
//! platforms a webview exposes the IPC bridge to every frame. So the Studio page asks for a
//! random token when it starts (`boot`, answered once per page load) and sends it with
//! every command. Code inside the iframe never sees the token, and a command without it is
//! refused here, before any handler runs.

mod commands;
mod state;

use state::AppState;
use tauri::webview::PageLoadEvent;
use tauri::Manager;

const SESSION_HEADER: &str = "x-rw-session";

pub fn run() {
    let handler: Box<dyn Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool + Send + Sync> = Box::new(tauri::generate_handler![
        commands::boot,
        commands::dev_report,
        commands::get_settings,
        commands::save_prefs,
        commands::add_key,
        commands::remove_key,
        commands::set_active_key,
        commands::list_models,
        commands::pick_folder,
        commands::list_skills,
        commands::read_skill,
        commands::set_skill_enabled,
        commands::remove_skill,
        commands::pick_skills,
        commands::import_picked_skills,
        commands::removed_skills,
        commands::restore_builtin_skills,
        commands::collection_status,
        commands::collection_add,
        commands::collection_remove,
        commands::catalog_search,
        commands::catalog_info,
        commands::github_scan,
        commands::github_install,
        commands::list_projects,
        commands::create_project,
        commands::get_project,
        commands::save_project,
        commands::delete_project,
        commands::save_scene,
        commands::undo_scene,
        commands::import_assets,
        commands::read_asset,
        commands::add_asset,
        commands::remove_asset,
        commands::generate,
        commands::cancel,
        commands::voice_services,
        commands::save_voice_service,
        commands::list_voices,
        commands::voice_sample,
        commands::voice_generate,
        commands::voice_clear,
        commands::ffmpeg_status,
        commands::render_start,
        commands::render_frame,
        commands::render_finish,
        commands::render_cancel,
        commands::reveal,
        commands::open_url,
        commands::connections,
        commands::save_connection,
        commands::connect,
        commands::disconnect,
        commands::tiktok_creator,
        commands::publish,
    ]);

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            // REELWRIGHT_DATA_DIR overrides the data folder (handy for tests and portable installs).
            let root = match std::env::var_os("REELWRIGHT_DATA_DIR") {
                Some(dir) => std::path::PathBuf::from(dir),
                None => app.path().app_data_dir()?,
            };
            let state = AppState::new(root)?;
            // The bundled style collection joins the library once; a failure only means it can be added later.
            let _ = state.skills.collection_first_run();
            app.manage(state);
            Ok(())
        })
        .on_page_load(|webview, payload| {
            // A (re)load of the Studio page starts a new session; the old token stops working.
            // Only the Studio page itself counts, never a frame inside it.
            let path = payload.url().path();
            if payload.event() == PageLoadEvent::Started && (path == "/" || path == "/index.html") {
                if let Some(state) = webview.try_state::<AppState>() {
                    *state.session.lock().unwrap() = None;
                }
            }
        })
        .invoke_handler(move |invoke| {
            let command = invoke.message.command().to_string();
            if command != "boot" {
                let presented = invoke.message.headers().get(SESSION_HEADER).and_then(|v| v.to_str().ok()).map(str::to_string);
                let allowed =
                    invoke.message.webview_ref().try_state::<AppState>().is_some_and(|state| state.check_session(presented.as_deref()).is_ok());
                if !allowed {
                    invoke.resolver.reject("This request did not come from the Studio window.");
                    return true;
                }
            }
            handler(invoke)
        })
        .run(tauri::generate_context!())
        .expect("error while running Reelwright");
}
