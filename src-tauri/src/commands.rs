//! IPC commands. Each one is a thin wrapper over `reelwright-core`.
//!
//! Argument names are snake_case here and camelCase in JavaScript (Tauri converts them).

use crate::state::{AppState, RenderJob};
use reelwright_core::claude::{ClaudeClient, Completion, ModelInfo};
use reelwright_core::project::{Asset, Brief, PostDetails, PostRecord, Project, ProjectSummary, RenderRecord, Script};
use reelwright_core::render::{self, AudioInput, Encoder, FfmpegInfo, RenderOptions};
use reelwright_core::settings::{Account, KeyProfile};
use reelwright_core::skills::catalog::{Catalog, CatalogPage, CatalogQuery, CatalogSource};
use reelwright_core::skills::github::{RepoSkill, RepoSpec};
use reelwright_core::skills::package::{Choice, Incoming};
use reelwright_core::skills::SkillInfo;
use reelwright_core::social::{Platform, ProgressFn, PublishRequest, PublishResult, TiktokCreator};
use reelwright_core::util::now_secs;
use reelwright_core::voice::{self, Narration, NarrationRequest, Provider, ProviderStatus, SpeakRequest, Voice};
use reelwright_core::{generate, Error, Result};
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

// ------------------------------------------------------------------ session

#[derive(Serialize)]
pub struct BootInfo {
    token: String,
    version: &'static str,
    data_dir: String,
    platform: &'static str,
    /// True when a debug build was started with REELWRIGHT_SELFTEST=1.
    selftest: bool,
    /// True when that self-test should also export a whole sample (REELWRIGHT_SELFTEST_VIDEO=<file>).
    selftest_video: bool,
}

/// First call from the Studio page: hands out the session token, once per page load.
#[tauri::command]
pub fn boot(state: State<'_, AppState>) -> Result<BootInfo> {
    let mut session = state.session.lock().unwrap();
    if session.is_some() {
        return Err(Error::msg("The session has already started."));
    }
    let token = reelwright_core::util::random_hex(24);
    *session = Some(token.clone());
    Ok(BootInfo {
        token,
        version: env!("CARGO_PKG_VERSION"),
        data_dir: state.dirs.root().to_string_lossy().to_string(),
        platform: std::env::consts::OS,
        selftest: cfg!(debug_assertions) && std::env::var_os("REELWRIGHT_SELFTEST").is_some(),
        selftest_video: cfg!(debug_assertions) && std::env::var_os("REELWRIGHT_SELFTEST_VIDEO").is_some(),
    })
}

/// Developer smoke test only: print the report and quit. Does nothing in release builds.
#[tauri::command]
pub fn dev_report(app: AppHandle, state: State<'_, AppState>, report: String, ok: bool, video: Option<String>) -> Result<()> {
    if !(cfg!(debug_assertions) && std::env::var_os("REELWRIGHT_SELFTEST").is_some()) {
        return Err(Error::msg("not available"));
    }
    // Keep a copy of the exported sample where the person who ran the test asked for it.
    if let (Some(video), Some(dest)) = (video, std::env::var_os("REELWRIGHT_SELFTEST_VIDEO")) {
        let from = std::path::PathBuf::from(video);
        if from.starts_with(state.dirs.root()) {
            match std::fs::copy(&from, &dest) {
                Ok(bytes) => println!("SELFTEST-VIDEO {bytes} bytes -> {}", std::path::Path::new(&dest).display()),
                Err(e) => println!("SELFTEST-VIDEO failed: {e}"),
            }
        }
    }
    println!("SELFTEST-REPORT-BEGIN\n{report}\nSELFTEST-REPORT-END");
    app.exit(if ok { 0 } else { 1 });
    Ok(())
}

// ------------------------------------------------------------------ settings and keys

#[derive(Serialize)]
pub struct SettingsView {
    keys: Vec<KeyProfile>,
    active_key: Option<String>,
    default_model: Option<String>,
    ffmpeg_path: Option<String>,
    output_dir: Option<String>,
    fallback_model: &'static str,
    /// Region of the Azure Speech resource (the keys of the voice services are not sent to the page).
    azure_region: String,
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> SettingsView {
    let s = state.settings();
    SettingsView {
        keys: s.keys,
        active_key: s.active_key,
        default_model: s.default_model,
        ffmpeg_path: s.ffmpeg_path,
        output_dir: s.output_dir,
        fallback_model: reelwright_core::claude::FALLBACK_MODEL,
        azure_region: s.azure_region,
    }
}

#[tauri::command]
pub fn save_prefs(state: State<'_, AppState>, default_model: Option<String>, ffmpeg_path: Option<String>, output_dir: Option<String>) -> Result<()> {
    let tidy = |v: Option<String>| v.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    state.update_settings(|s| {
        s.default_model = tidy(default_model);
        s.ffmpeg_path = tidy(ffmpeg_path);
        s.output_dir = tidy(output_dir);
        Ok(())
    })
}

#[tauri::command]
pub fn add_key(state: State<'_, AppState>, label: String, key: String) -> Result<KeyProfile> {
    let secrets = state.secrets.clone();
    state.update_settings(|s| s.add_key(&secrets, &label, &key))
}

#[tauri::command]
pub fn remove_key(state: State<'_, AppState>, id: String) -> Result<()> {
    let secrets = state.secrets.clone();
    state.update_settings(|s| s.remove_key(&secrets, &id))
}

#[tauri::command]
pub fn set_active_key(state: State<'_, AppState>, id: String) -> Result<()> {
    state.update_settings(|s| s.set_active_key(&id))
}

fn claude(state: &AppState, key_id: Option<&str>) -> Result<ClaudeClient> {
    let key = state.settings().key_secret(&state.secrets, key_id)?;
    ClaudeClient::new(key)
}

/// Models the key can use. Doubles as the "test this key" action.
#[tauri::command]
pub async fn list_models(state: State<'_, AppState>, key_id: Option<String>) -> Result<Vec<ModelInfo>> {
    claude(&state, key_id.as_deref())?.list_models().await
}

#[tauri::command]
pub async fn pick_folder(app: AppHandle) -> Result<Option<String>> {
    let picked =
        tauri::async_runtime::spawn_blocking(move || app.dialog().file().blocking_pick_folder()).await.map_err(|e| Error::msg(e.to_string()))?;
    Ok(picked.and_then(|p| p.into_path().ok()).map(|p| p.to_string_lossy().to_string()))
}

// ------------------------------------------------------------------ skills

#[tauri::command]
pub fn list_skills(state: State<'_, AppState>) -> Result<Vec<SkillInfo>> {
    state.skills.list()
}

#[tauri::command]
pub fn read_skill(state: State<'_, AppState>, id: String, file: Option<String>) -> Result<String> {
    state.skills.read_file(&id, file.as_deref())
}

#[tauri::command]
pub fn set_skill_enabled(state: State<'_, AppState>, id: String, enabled: bool) -> Result<()> {
    state.skills.set_enabled(&id, enabled)
}

#[tauri::command]
pub fn remove_skill(state: State<'_, AppState>, id: String) -> Result<()> {
    state.skills.remove(&id)
}

#[derive(Serialize)]
pub struct PickedSkills {
    /// Names this selection; `import_picked_skills` takes it back. Paths stay on this side.
    token: String,
    items: Vec<Incoming>,
}

/// Ask for skill packages (`from` = "file") or a folder ("folder") and list the skills
/// found there, without installing anything. Each one says whether a skill of the same
/// name is already installed, so the page can ask what to do with it.
#[tauri::command]
pub async fn pick_skills(app: AppHandle, state: State<'_, AppState>, from: String) -> Result<Option<PickedSkills>> {
    let folder = from == "folder";
    let paths: Vec<PathBuf> = tauri::async_runtime::spawn_blocking(move || {
        let dialog = app.dialog().file();
        if folder {
            dialog
                .set_title("Choose a skill folder, or a folder that holds skills")
                .blocking_pick_folder()
                .into_iter()
                .filter_map(|p| p.into_path().ok())
                .collect()
        } else {
            let picked =
                dialog.set_title("Choose skill packages").add_filter("Skill packages (.skill, .zip)", &["skill", "zip"]).blocking_pick_files();
            picked.unwrap_or_default().into_iter().filter_map(|p| p.into_path().ok()).collect()
        }
    })
    .await
    .map_err(|e| Error::msg(e.to_string()))?;
    if paths.is_empty() {
        return Ok(None);
    }
    let skills = state.skills.clone();
    let items = tauri::async_runtime::spawn_blocking(move || {
        let mut all: Vec<Incoming> = Vec::new();
        let mut problem = None;
        for path in &paths {
            match skills.find_skills(path) {
                Ok(found) => all.extend(found),
                Err(e) if problem.is_none() => {
                    let name = path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
                    problem = Some(if paths.len() > 1 { Error::msg(format!("{name}: {e}")) } else { e });
                }
                Err(_) => {}
            }
        }
        for (key, item) in all.iter_mut().enumerate() {
            item.key = key;
        }
        match (all.is_empty(), problem) {
            (true, Some(e)) => Err(e),
            _ => Ok(all),
        }
    })
    .await
    .map_err(|e| Error::msg(e.to_string()))??;
    let token = reelwright_core::util::random_hex(8);
    let mut pending = state.pending_skills.lock().unwrap();
    if pending.len() >= 4 {
        pending.clear(); // selections that were never answered
    }
    pending.insert(token.clone(), items.clone());
    Ok(Some(PickedSkills { token, items }))
}

/// Install the skills of a selection made with `pick_skills`. `choices` says what to do
/// with each skill whose name is taken: replace, rename (add under another name) or skip.
#[tauri::command]
pub async fn import_picked_skills(state: State<'_, AppState>, token: String, choices: Vec<Choice>) -> Result<Vec<SkillInfo>> {
    let items = state
        .pending_skills
        .lock()
        .unwrap()
        .remove(&token)
        .ok_or_else(|| Error::msg("That selection is no longer open. Choose the file or folder again."))?;
    let skills = state.skills.clone();
    tauri::async_runtime::spawn_blocking(move || skills.install_found(&items, &choices)).await.map_err(|e| Error::msg(e.to_string()))?
}

/// Built-in skills the user deleted (they can be brought back).
#[tauri::command]
pub fn removed_skills(state: State<'_, AppState>) -> Vec<SkillInfo> {
    state.skills.removed_builtins()
}

#[tauri::command]
pub fn restore_builtin_skills(state: State<'_, AppState>) -> Result<usize> {
    state.skills.restore_builtins()
}

#[tauri::command]
pub fn collection_status(state: State<'_, AppState>) -> Result<reelwright_core::skills::package::CollectionStatus> {
    state.skills.collection_status()
}

#[tauri::command]
pub fn collection_add(state: State<'_, AppState>) -> Result<reelwright_core::skills::package::CollectionStatus> {
    state.skills.collection_add()
}

#[tauri::command]
pub fn collection_remove(state: State<'_, AppState>) -> Result<usize> {
    state.skills.collection_remove()
}

#[tauri::command]
pub fn catalog_search(query: CatalogQuery) -> Result<CatalogPage> {
    Ok(Catalog::bundled()?.search(&query))
}

#[derive(Serialize)]
pub struct CatalogInfo {
    generated: String,
    total: usize,
    sources: Vec<CatalogSource>,
}

#[tauri::command]
pub fn catalog_info() -> Result<CatalogInfo> {
    let c = Catalog::bundled()?;
    Ok(CatalogInfo { generated: c.generated.clone(), total: c.skills.len(), sources: c.sources.clone() })
}

#[derive(Serialize)]
pub struct ScanResult {
    repo: String,
    reference: Option<String>,
    path: String,
    skills: Vec<RepoSkill>,
}

/// List the skills in a GitHub repository (`owner/repo`, a URL, or a folder URL).
#[tauri::command]
pub async fn github_scan(state: State<'_, AppState>, spec: String, job: String) -> Result<ScanResult> {
    let spec = RepoSpec::parse(&spec)?;
    let guard = state.job(&job);
    let skills = state.github.scan(&spec, &guard.token).await?;
    Ok(ScanResult { repo: spec.slug(), reference: spec.reference.clone(), path: spec.path.clone(), skills })
}

#[tauri::command]
pub async fn github_install(
    state: State<'_, AppState>,
    repo: String,
    reference: Option<String>,
    paths: Vec<String>,
    job: String,
) -> Result<Vec<SkillInfo>> {
    let mut spec = RepoSpec::parse(&repo)?;
    spec.reference = reference.filter(|r| !r.is_empty() && r != "HEAD");
    spec.path = String::new();
    let guard = state.job(&job);
    state.github.install(&spec, &paths, &state.skills, &guard.token).await
}

// ------------------------------------------------------------------ projects

#[derive(Serialize)]
pub struct ProjectBundle {
    project: Project,
    scene: Option<String>,
    assets: Vec<Asset>,
}

#[tauri::command]
pub fn list_projects(state: State<'_, AppState>) -> Result<Vec<ProjectSummary>> {
    state.projects.list()
}

#[tauri::command]
pub fn create_project(state: State<'_, AppState>, name: String, brief: Option<Brief>, style: Option<String>) -> Result<Project> {
    let mut p = state.projects.create(&name, brief.unwrap_or_default())?;
    if style.is_some() {
        p.style = style;
        state.projects.save(&mut p)?;
    }
    Ok(p)
}

#[tauri::command]
pub fn get_project(state: State<'_, AppState>, id: String) -> Result<ProjectBundle> {
    Ok(ProjectBundle { project: state.projects.load(&id)?, scene: state.projects.scene(&id)?, assets: state.projects.assets(&id)? })
}

/// Save what the user edits directly: name, brief, style, skills, model, script, post
/// details and audio tracks. Render and post history is kept from disk.
#[tauri::command]
pub fn save_project(state: State<'_, AppState>, project: Project) -> Result<Project> {
    let mut current = state.projects.load(&project.id)?;
    current.name = if project.name.trim().is_empty() { current.name } else { project.name.trim().to_string() };
    current.brief = project.brief;
    current.style = project.style;
    current.skills = project.skills;
    current.model = project.model.filter(|m| !m.trim().is_empty());
    current.script = project.script.map(|mut s| {
        s.normalize();
        s
    });
    current.details = project.details;
    current.audio = project.audio;
    // The voice-over is made by `voice_generate`; the page may only turn it up or down.
    if let (Some(mine), Some(theirs)) = (current.voice.as_mut(), project.voice.as_ref()) {
        mine.volume = theirs.volume.clamp(0.0, 2.0);
    }
    state.projects.save(&mut current)?;
    Ok(current)
}

#[tauri::command]
pub fn delete_project(state: State<'_, AppState>, id: String) -> Result<()> {
    state.projects.delete(&id)
}

#[tauri::command]
pub fn save_scene(state: State<'_, AppState>, id: String, code: String) -> Result<()> {
    state.projects.save_scene(&id, &code)
}

#[tauri::command]
pub fn undo_scene(state: State<'_, AppState>, id: String) -> Result<String> {
    state.projects.undo_scene(&id)
}

/// Pick image or audio files and copy them into the project.
#[tauri::command]
pub async fn import_assets(app: AppHandle, state: State<'_, AppState>, id: String) -> Result<Vec<Asset>> {
    state.projects.dir(&id)?;
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_title("Add images or audio")
            .add_filter("Images and audio", &["png", "jpg", "jpeg", "webp", "gif", "mp3", "wav", "m4a", "aac", "ogg", "flac"])
            .blocking_pick_files()
    })
    .await
    .map_err(|e| Error::msg(e.to_string()))?;
    for file in picked.unwrap_or_default() {
        if let Ok(path) = file.into_path() {
            state.projects.import_asset(&id, &path)?;
        }
    }
    state.projects.assets(&id)
}

/// Raw bytes of a project asset (the page turns them into an image or an audio element).
#[tauri::command]
pub fn read_asset(state: State<'_, AppState>, id: String, name: String) -> Result<tauri::ipc::Response> {
    let path = state.projects.asset_path(&id, &name)?;
    Ok(tauri::ipc::Response::new(std::fs::read(path)?))
}

/// Add a file to a project from bytes (the pictures that come with a sample). The file
/// name travels in the `x-rw-name` header and the project id in `x-rw-project`.
#[tauri::command]
pub fn add_asset(request: tauri::ipc::Request<'_>, state: State<'_, AppState>) -> Result<Asset> {
    let header = |name: &str| request.headers().get(name).and_then(|v| v.to_str().ok()).map(str::to_string);
    let id = header("x-rw-project").ok_or_else(|| Error::msg("missing project id"))?;
    let name = header("x-rw-name").ok_or_else(|| Error::msg("missing file name"))?;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err(Error::msg("the file must be sent as raw bytes"));
    };
    state.projects.write_asset(&id, &name, bytes)
}

#[tauri::command]
pub fn remove_asset(state: State<'_, AppState>, id: String, name: String) -> Result<Vec<Asset>> {
    state.projects.remove_asset(&id, &name)?;
    state.projects.assets(&id)
}

// ------------------------------------------------------------------ generation

#[derive(Clone, Serialize)]
struct Delta<'a> {
    job: &'a str,
    text: &'a str,
}

#[derive(Serialize)]
pub struct Usage {
    model: String,
    input_tokens: u64,
    output_tokens: u64,
    cache_read_tokens: u64,
}

#[derive(Serialize, Default)]
pub struct Generated {
    script: Option<Script>,
    scene: Option<String>,
    details: Option<PostDetails>,
    usage: Option<Usage>,
}

/// Run one generation step and save its result into the project.
///
/// `stage` is `script`, `scene`, `revise` or `details`. While Claude writes, text arrives
/// as `gen:delta` events tagged with `job`.
#[tauri::command]
pub async fn generate(
    app: AppHandle,
    state: State<'_, AppState>,
    project_id: String,
    stage: String,
    instruction: Option<String>,
    error: Option<String>,
    job: String,
) -> Result<Generated> {
    let mut project = state.projects.load(&project_id)?;
    let assets = state.projects.assets(&project_id)?;
    let model = state.model_for(project.model.as_deref());
    let request = match stage.as_str() {
        "script" => generate::script_request(&project, &assets, &state.skills, &model)?,
        "scene" => generate::scene_request(&project, &assets, &state.skills, &model)?,
        "revise" => {
            let current = state.projects.scene(&project_id)?.ok_or_else(|| Error::msg("There is no scene to change yet."))?;
            generate::revise_request(&project, &assets, &state.skills, &model, &current, instruction.as_deref().unwrap_or(""), error.as_deref())?
        }
        "details" => generate::details_request(&project, &state.skills, &model)?,
        other => return Err(Error::msg(format!("unknown step: {other}"))),
    };
    let client = claude(&state, None)?;
    let guard = state.job(&job);
    let emitter = app.clone();
    let job_id = job.clone();
    let on_text = move |text: &str| {
        let _ = emitter.emit("gen:delta", Delta { job: &job_id, text });
    };
    // A long scene can reach the reply's length limit before it is finished; stream_scene asks
    // Claude to carry on from where it stopped and returns the pieces as one reply.
    let done: Completion = if matches!(stage.as_str(), "scene" | "revise") {
        generate::stream_scene(&client, &request, &guard.token, on_text).await?
    } else {
        client.stream(&request, &guard.token, on_text).await?
    };

    let mut out = Generated {
        usage: Some(Usage {
            model: done.model.clone(),
            input_tokens: done.input_tokens,
            output_tokens: done.output_tokens,
            cache_read_tokens: done.cache_read_tokens,
        }),
        ..Default::default()
    };
    match stage.as_str() {
        "script" => {
            let script = generate::parse_script(&done.text)?;
            // The project may have been edited while Claude was writing; reload before saving.
            project = state.projects.load(&project_id)?;
            if project.name == "Untitled short" && !script.title.trim().is_empty() {
                project.name = reelwright_core::util::truncate_chars(script.title.trim(), 120);
            }
            project.script = Some(script.clone());
            state.projects.save(&mut project)?;
            out.script = Some(script);
        }
        "scene" | "revise" => {
            let code = generate::parse_scene(&done.text, done.truncated())?;
            state.projects.save_scene(&project_id, &code)?;
            out.scene = Some(code);
        }
        _ => {
            let details = generate::parse_details(&done.text)?;
            project = state.projects.load(&project_id)?;
            project.details = Some(details.clone());
            state.projects.save(&mut project)?;
            out.details = Some(details);
        }
    }
    Ok(out)
}

/// Stop a running job (generation, upload, sign-in or repository download).
#[tauri::command]
pub fn cancel(state: State<'_, AppState>, job: String) {
    state.cancel(&job);
}

// ------------------------------------------------------------------ voice-over

#[derive(Serialize)]
pub struct VoiceServices {
    services: Vec<ProviderStatus>,
    azure_region: String,
    /// Where this operating system adds more voices.
    more_voices: &'static str,
}

#[tauri::command]
pub async fn voice_services(state: State<'_, AppState>) -> Result<VoiceServices> {
    let region = state.settings().azure_region;
    let engine = state.voice.clone();
    let for_status = region.clone();
    // Looking for a system voice can start a program, so it runs off the main thread.
    let services = tauri::async_runtime::spawn_blocking(move || engine.status(&for_status)).await.map_err(|e| Error::msg(e.to_string()))?;
    Ok(VoiceServices { services, azure_region: region, more_voices: voice::system::more_voices_hint() })
}

/// Store a voice service's key (in the credential store) and, for Azure, its region.
/// `key: None` leaves the stored key alone; an empty key removes it.
#[tauri::command]
pub fn save_voice_service(state: State<'_, AppState>, provider: String, key: Option<String>, region: Option<String>) -> Result<()> {
    let provider = Provider::parse(&provider)?;
    if let Some(key) = key {
        state.voice.set_key(provider, &key)?;
    }
    if let (Provider::Azure, Some(region)) = (provider, region) {
        let region = region.trim().to_lowercase();
        if !region.is_empty() {
            voice::azure::host(&region)?;
        }
        state.update_settings(|s| {
            s.azure_region = region;
            Ok(())
        })?;
    }
    Ok(())
}

#[tauri::command]
pub async fn list_voices(state: State<'_, AppState>, provider: String) -> Result<Vec<Voice>> {
    let region = state.settings().azure_region;
    state.voice.voices(Provider::parse(&provider)?, &region).await
}

/// A few seconds of a voice to listen to: the service's ready-made sample when `url` is
/// given, otherwise `text` spoken by the voice. Returns the audio bytes (MP3 or WAV).
#[tauri::command]
pub async fn voice_sample(
    state: State<'_, AppState>,
    provider: String,
    voice_id: String,
    language: Option<String>,
    text: Option<String>,
    pace: Option<f32>,
    url: Option<String>,
) -> Result<tauri::ipc::Response> {
    if let Some(url) = url.filter(|u| !u.is_empty()) {
        return Ok(tauri::ipc::Response::new(state.voice.sample(&url).await?));
    }
    let region = state.settings().azure_region;
    let text = reelwright_core::util::truncate_chars(text.as_deref().unwrap_or("").trim(), 220);
    let req = SpeakRequest {
        voice_id: &voice_id,
        text: &text,
        language: language.as_deref().unwrap_or(""),
        pace: pace.unwrap_or(1.0).clamp(0.7, 1.3),
        before: None,
        after: None,
    };
    let clip = state.voice.speak(Provider::parse(&provider)?, &region, &req).await?;
    Ok(tauri::ipc::Response::new(clip.wav))
}

#[derive(Serialize, Clone)]
struct VoiceProgress<'a> {
    job: &'a str,
    done: usize,
    total: usize,
}

/// Speak the script beat by beat and store the clips in the project. Progress arrives as
/// `voice:progress` events tagged with `job`.
#[tauri::command]
pub async fn voice_generate(
    app: AppHandle,
    state: State<'_, AppState>,
    project_id: String,
    request: NarrationRequest,
    job: String,
) -> Result<Narration> {
    let region = state.settings().azure_region;
    let guard = state.job(&job);
    let job_id = job.clone();
    voice::narrate(&state.voice, &state.projects, &project_id, &region, &request, &guard.token, move |done, total| {
        let _ = app.emit("voice:progress", VoiceProgress { job: &job_id, done, total });
    })
    .await
}

#[tauri::command]
pub fn voice_clear(state: State<'_, AppState>, project_id: String) -> Result<Project> {
    voice::clear(&state.projects, &project_id)
}

// ------------------------------------------------------------------ export

#[tauri::command]
pub async fn ffmpeg_status(state: State<'_, AppState>) -> Result<FfmpegInfo> {
    render::locate_ffmpeg(state.settings().ffmpeg_path.as_deref()).await
}

#[derive(Serialize)]
pub struct RenderStarted {
    job: String,
    output: String,
    frames: u32,
}

/// Start an export. The page then sends every frame with `render_frame` and calls
/// `render_finish`.
#[tauri::command]
pub async fn render_start(
    state: State<'_, AppState>,
    project_id: String,
    width: u32,
    height: u32,
    fps: u32,
    duration: f32,
    format: Option<String>,
) -> Result<RenderStarted> {
    let project = state.projects.load(&project_id)?;
    let settings = state.settings();
    let ffmpeg = render::locate_ffmpeg(settings.ffmpeg_path.as_deref()).await?;
    let dir = match settings.output_dir.as_deref().filter(|d| !d.trim().is_empty()) {
        Some(d) => PathBuf::from(d),
        None => state.projects.renders_dir(&project_id)?,
    };
    let mut audio = Vec::new();
    for track in &project.audio {
        audio.push(AudioInput {
            path: state.projects.asset_path(&project_id, &track.file)?,
            volume: track.volume,
            start: track.start,
            fade_in: track.fade_in,
            fade_out: track.fade_out,
        });
    }
    if let Some(voice) = &project.voice {
        for (file, start) in voice.tracks(project.script.as_ref()) {
            let path = state.projects.asset_path(&project_id, &file)?;
            if path.is_file() && start < duration {
                audio.push(AudioInput { path, volume: voice.volume, start, fade_in: 0.0, fade_out: 0.0 });
            }
        }
    }
    let opts = RenderOptions {
        width,
        height,
        fps,
        duration,
        output: render::output_path(&dir, &project.name),
        crf: 18,
        frame_format: format.unwrap_or_else(|| "jpeg".into()),
        audio,
    };
    let encoder = Encoder::start(&ffmpeg.path, opts.clone()).await?;
    let job = reelwright_core::util::new_id("render");
    let started = RenderStarted { job: job.clone(), output: opts.output.to_string_lossy().to_string(), frames: encoder.expected_frames() };
    state.renders.lock().await.insert(job, RenderJob { encoder, project: project_id, opts });
    Ok(started)
}

/// One frame as the raw request body; the job id travels in the `x-rw-job` header.
#[tauri::command]
pub async fn render_frame(request: tauri::ipc::Request<'_>, state: State<'_, AppState>) -> Result<u32> {
    let job = request.headers().get("x-rw-job").and_then(|v| v.to_str().ok()).ok_or_else(|| Error::msg("missing job id"))?.to_string();
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err(Error::msg("the frame must be sent as raw bytes"));
    };
    let mut renders = state.renders.lock().await;
    let entry = renders.get_mut(&job).ok_or_else(|| Error::NotFound(format!("export {job}")))?;
    match entry.encoder.write_frame(bytes).await {
        Ok(n) => Ok(n),
        Err(e) => {
            if let Some(dead) = renders.remove(&job) {
                dead.encoder.abort().await;
            }
            Err(e)
        }
    }
}

#[tauri::command]
pub async fn render_finish(state: State<'_, AppState>, job: String) -> Result<RenderRecord> {
    let entry = state.renders.lock().await.remove(&job).ok_or_else(|| Error::NotFound(format!("export {job}")))?;
    let out = entry.encoder.finish().await?;
    let record = RenderRecord {
        file: out.path.to_string_lossy().to_string(),
        created_at: now_secs(),
        width: entry.opts.width,
        height: entry.opts.height,
        fps: entry.opts.fps,
        duration: entry.opts.duration,
        bytes: out.bytes,
    };
    let mut project = state.projects.load(&entry.project)?;
    project.renders.insert(0, record.clone());
    project.renders.truncate(20);
    state.projects.save(&mut project)?;
    Ok(record)
}

#[tauri::command]
pub async fn render_cancel(state: State<'_, AppState>, job: String) -> Result<()> {
    if let Some(entry) = state.renders.lock().await.remove(&job) {
        entry.encoder.abort().await;
    }
    Ok(())
}

/// Show a finished video in the file manager. Only files the Studio rendered can be shown.
#[tauri::command]
pub fn reveal(app: AppHandle, state: State<'_, AppState>, project_id: String, file: String) -> Result<()> {
    let project = state.projects.load(&project_id)?;
    if !project.renders.iter().any(|r| r.file == file) || !Path::new(&file).is_file() {
        return Err(Error::NotFound("that video file".into()));
    }
    app.opener().reveal_item_in_dir(&file).map_err(|e| Error::msg(e.to_string()))
}

/// Open a web page in the default browser. Links are limited to https.
#[tauri::command]
pub fn open_url(app: AppHandle, url: String) -> Result<()> {
    if !url.starts_with("https://") {
        return Err(Error::msg("Only https links can be opened."));
    }
    app.opener().open_url(url, None::<&str>).map_err(|e| Error::msg(e.to_string()))
}

// ------------------------------------------------------------------ connections and publishing

#[derive(Serialize)]
pub struct ConnectionView {
    platform: Platform,
    label: &'static str,
    client_id: String,
    has_secret: bool,
    redirect_port: u16,
    redirect_uri: String,
    account: Option<Account>,
    token_expires_at: Option<u64>,
}

#[tauri::command]
pub fn connections(state: State<'_, AppState>) -> Vec<ConnectionView> {
    let settings = state.settings();
    Platform::ALL
        .into_iter()
        .map(|platform| {
            let c = settings.connection(platform.id());
            let port = if c.redirect_port == 0 { platform.default_port() } else { c.redirect_port };
            ConnectionView {
                platform,
                label: platform.label(),
                has_secret: state.social.has_client_secret(platform),
                redirect_uri: platform.redirect_uri(port),
                redirect_port: port,
                client_id: c.client_id,
                account: c.account,
                token_expires_at: c.token_expires_at,
            }
        })
        .collect()
}

/// Save the developer app details for a platform. An empty `client_secret` keeps the stored one.
#[tauri::command]
pub fn save_connection(
    state: State<'_, AppState>,
    platform: String,
    client_id: String,
    client_secret: Option<String>,
    redirect_port: Option<u16>,
) -> Result<()> {
    let p = Platform::parse(&platform)?;
    if let Some(secret) = client_secret.filter(|s| !s.trim().is_empty()) {
        state.social.set_client_secret(p, &secret)?;
    }
    state.update_settings(|s| {
        let entry = s.connections.entry(p.id().to_string()).or_default();
        entry.client_id = client_id.trim().to_string();
        entry.redirect_port = redirect_port.filter(|port| *port >= 1024).unwrap_or_else(|| p.default_port());
        Ok(())
    })
}

/// Sign in to a platform: opens the consent page in the browser and waits for the redirect.
#[tauri::command]
pub async fn connect(app: AppHandle, state: State<'_, AppState>, platform: String, job: String) -> Result<Account> {
    let p = Platform::parse(&platform)?;
    let conn = state.settings().connection(p.id());
    let guard = state.job(&job);
    let opener = app.clone();
    let (account, expires_at) = state
        .social
        .connect(
            p,
            &conn,
            move |url| opener.opener().open_url(url, None::<&str>).map_err(|e| Error::msg(format!("could not open the browser: {e}"))),
            &guard.token,
        )
        .await?;
    let saved = account.clone();
    state.update_settings(|s| {
        let entry = s.connections.entry(p.id().to_string()).or_default();
        entry.account = Some(saved);
        entry.token_expires_at = expires_at;
        Ok(())
    })?;
    Ok(account)
}

#[tauri::command]
pub fn disconnect(state: State<'_, AppState>, platform: String) -> Result<()> {
    let p = Platform::parse(&platform)?;
    state.social.disconnect(p)?;
    state.update_settings(|s| {
        if let Some(entry) = s.connections.get_mut(p.id()) {
            entry.account = None;
            entry.token_expires_at = None;
        }
        Ok(())
    })
}

/// What the connected TikTok account allows (privacy options, comments, duet, stitch).
#[tauri::command]
pub async fn tiktok_creator(state: State<'_, AppState>) -> Result<TiktokCreator> {
    let conn = state.settings().connection(Platform::Tiktok.id());
    state.social.tiktok_creator(&conn).await
}

/// Upload one of the project's rendered videos. Progress arrives as `publish:progress` events.
#[tauri::command]
pub async fn publish(
    app: AppHandle,
    state: State<'_, AppState>,
    project_id: String,
    platform: String,
    request: PublishRequest,
    job: String,
) -> Result<PublishResult> {
    let p = Platform::parse(&platform)?;
    let project = state.projects.load(&project_id)?;
    let video = request.video.to_string_lossy().to_string();
    if !project.renders.iter().any(|r| r.file == video) {
        return Err(Error::msg("Export the video first, then publish that export."));
    }
    let conn = state.settings().connection(p.id());
    let guard = state.job(&job);
    let emitter = app.clone();
    let job_id = job.clone();
    let progress: ProgressFn = Arc::new(move |pr| {
        let _ = emitter.emit(
            "publish:progress",
            serde_json::json!({ "job": job_id, "platform": pr.platform, "stage": pr.stage, "sent": pr.sent, "total": pr.total }),
        );
    });
    let result = state.social.publish(p, &conn, &request, progress, &guard.token).await?;

    let mut project = state.projects.load(&project_id)?;
    project.posts.insert(
        0,
        PostRecord { platform: p.id().to_string(), id: result.id.clone(), url: result.url.clone(), status: result.status.clone(), at: now_secs() },
    );
    project.posts.truncate(50);
    state.projects.save(&mut project)?;
    Ok(result)
}
