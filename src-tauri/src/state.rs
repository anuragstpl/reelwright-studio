use reelwright_core::paths::DataDirs;
use reelwright_core::project::ProjectStore;
use reelwright_core::render::{Encoder, RenderOptions};
use reelwright_core::secrets::Secrets;
use reelwright_core::settings::Settings;
use reelwright_core::skills::github::GithubInstaller;
use reelwright_core::skills::package::Incoming;
use reelwright_core::skills::SkillLibrary;
use reelwright_core::social::Social;
use reelwright_core::voice::VoiceEngine;
use reelwright_core::{CancellationToken, Error, Result};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;

pub struct RenderJob {
    pub encoder: Encoder,
    pub project: String,
    pub opts: RenderOptions,
}

/// Everything the commands share. Locks are never held across an `.await`.
pub struct AppState {
    pub dirs: DataDirs,
    pub secrets: Secrets,
    pub settings: Mutex<Settings>,
    pub skills: SkillLibrary,
    pub projects: ProjectStore,
    pub github: GithubInstaller,
    pub social: Social,
    pub voice: VoiceEngine,
    /// Exports in progress, by job id.
    pub renders: tokio::sync::Mutex<HashMap<String, RenderJob>>,
    /// Cancel handles for long-running work (generation, uploads, sign-in), by job id.
    pub cancels: Mutex<HashMap<String, CancellationToken>>,
    /// Skills found by a file or folder pick that the page has not yet said what to do with.
    pub pending_skills: Mutex<HashMap<String, Vec<Incoming>>>,
    /// Token the Studio page must present with every command. See `lib.rs`.
    pub session: Mutex<Option<String>>,
}

impl AppState {
    pub fn new(data_root: PathBuf) -> Result<Self> {
        let dirs = DataDirs::new(data_root)?;
        // Development escape hatch for machines without a credential store.
        let secrets = if std::env::var_os("REELWRIGHT_INSECURE_FILE_SECRETS").is_some() {
            Secrets::insecure_file(dirs.root().join("secrets.dev.json"))
        } else {
            Secrets::os("Reelwright Studio")
        };
        Ok(Self {
            settings: Mutex::new(Settings::load(&dirs)),
            skills: SkillLibrary::new(dirs.clone()),
            projects: ProjectStore::new(dirs.clone()),
            github: GithubInstaller::new(dirs.clone())?,
            social: Social::new(secrets.clone())?,
            voice: VoiceEngine::new(secrets.clone())?,
            renders: tokio::sync::Mutex::new(HashMap::new()),
            cancels: Mutex::new(HashMap::new()),
            pending_skills: Mutex::new(HashMap::new()),
            session: Mutex::new(None),
            secrets,
            dirs,
        })
    }

    pub fn settings(&self) -> Settings {
        self.settings.lock().unwrap().clone()
    }

    /// Change settings and write them to disk in one step.
    pub fn update_settings<T>(&self, change: impl FnOnce(&mut Settings) -> Result<T>) -> Result<T> {
        let mut guard = self.settings.lock().unwrap();
        let mut next = guard.clone();
        let out = change(&mut next)?;
        next.save(&self.dirs)?;
        *guard = next;
        Ok(out)
    }

    /// Register a cancellable job. The guard removes it again when dropped.
    pub fn job(&self, id: &str) -> JobGuard<'_> {
        let token = CancellationToken::new();
        self.cancels.lock().unwrap().insert(id.to_string(), token.clone());
        JobGuard { state: self, id: id.to_string(), token }
    }

    pub fn cancel(&self, id: &str) {
        if let Some(t) = self.cancels.lock().unwrap().get(id) {
            t.cancel();
        }
    }

    /// The model to use: the project's choice, else the default from Settings, else a fallback.
    pub fn model_for(&self, project_model: Option<&str>) -> String {
        project_model
            .map(str::to_string)
            .filter(|m| !m.trim().is_empty())
            .or_else(|| self.settings().default_model.filter(|m| !m.trim().is_empty()))
            .unwrap_or_else(|| reelwright_core::claude::FALLBACK_MODEL.to_string())
    }

    pub fn check_session(&self, presented: Option<&str>) -> Result<()> {
        let guard = self.session.lock().unwrap();
        match (guard.as_deref(), presented) {
            (Some(expected), Some(got)) if expected == got => Ok(()),
            _ => Err(Error::msg("This request did not come from the Studio window.")),
        }
    }
}

pub struct JobGuard<'a> {
    state: &'a AppState,
    id: String,
    pub token: CancellationToken,
}

impl Drop for JobGuard<'_> {
    fn drop(&mut self) {
        self.state.cancels.lock().unwrap().remove(&self.id);
    }
}
