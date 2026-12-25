use crate::Result;
use std::path::{Path, PathBuf};

/// Where the Studio keeps its files. Everything lives under one root so the user can
/// back it up or move it.
#[derive(Debug, Clone)]
pub struct DataDirs {
    root: PathBuf,
}

impl DataDirs {
    pub fn new(root: impl Into<PathBuf>) -> Result<Self> {
        let dirs = Self { root: root.into() };
        for d in [dirs.skills(), dirs.projects(), dirs.cache()] {
            std::fs::create_dir_all(d)?;
        }
        Ok(dirs)
    }
    pub fn root(&self) -> &Path {
        &self.root
    }
    /// Skills the user installed or imported (built-in ones are compiled in).
    pub fn skills(&self) -> PathBuf {
        self.root.join("skills")
    }
    pub fn projects(&self) -> PathBuf {
        self.root.join("projects")
    }
    /// Downloaded repository archives; safe to delete at any time.
    pub fn cache(&self) -> PathBuf {
        self.root.join("cache")
    }
    pub fn settings_file(&self) -> PathBuf {
        self.root.join("settings.json")
    }
    pub fn skill_state_file(&self) -> PathBuf {
        self.root.join("skills").join("state.json")
    }
}
