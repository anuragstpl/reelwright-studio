//! Projects on disk.
//!
//! ```text
//! <data>/projects/<id>/
//!   project.json      brief, script, post details, audio tracks, history
//!   scene.js          the composition the player renders
//!   scene.prev.js     the version before the last change (one-step undo)
//!   assets/           images and audio the user added
//!   renders/          finished MP4 files
//! ```

use crate::paths::DataDirs;
use crate::util::{new_id, now_secs, write_atomic};
use crate::{Error, Result};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

fn default_duration() -> u32 {
    30
}
fn default_language() -> String {
    "English".into()
}
fn one() -> f32 {
    1.0
}

/// What the user wants the short to be about.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Brief {
    #[serde(default)]
    pub topic: String,
    #[serde(default)]
    pub audience: String,
    #[serde(default)]
    pub tone: String,
    #[serde(default = "default_language")]
    pub language: String,
    /// Target length in seconds.
    #[serde(default = "default_duration")]
    pub duration: u32,
    #[serde(default)]
    pub notes: String,
}

impl Default for Brief {
    fn default() -> Self {
        Self {
            topic: String::new(),
            audience: String::new(),
            tone: String::new(),
            language: default_language(),
            duration: default_duration(),
            notes: String::new(),
        }
    }
}

/// One stretch of the short: what is said, what is written on screen, what moves.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct Beat {
    #[serde(default)]
    pub start: f32,
    #[serde(default)]
    pub end: f32,
    /// `hook`, `setup`, `point`, `turn`, `payoff` or `cta`.
    #[serde(default)]
    pub role: String,
    /// Narration for this beat.
    #[serde(default)]
    pub voice: String,
    /// Words shown on screen.
    #[serde(default)]
    pub screen: String,
    /// What the viewer sees.
    #[serde(default)]
    pub visual: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct Script {
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub logline: String,
    #[serde(default)]
    pub beats: Vec<Beat>,
    #[serde(default)]
    pub cta: String,
}

impl Script {
    pub fn duration(&self) -> f32 {
        self.beats.last().map(|b| b.end).unwrap_or(0.0)
    }

    /// Make the beats contiguous from zero, each at least 0.6 s long. Beats without
    /// usable timings get a length from their word count (about 2.6 words a second).
    pub fn normalize(&mut self) {
        self.beats.retain(|b| !(b.voice.trim().is_empty() && b.screen.trim().is_empty() && b.visual.trim().is_empty()));
        let mut t = 0.0f32;
        for b in &mut self.beats {
            let mut len = b.end - b.start;
            if !len.is_finite() || len < 0.6 {
                let words = b.voice.split_whitespace().count().max(b.screen.split_whitespace().count());
                len = (words as f32 / 2.6).clamp(1.2, 12.0);
            }
            b.start = (t * 100.0).round() / 100.0;
            t += len;
            b.end = (t * 100.0).round() / 100.0;
            b.role = b.role.trim().to_lowercase();
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct YoutubeDetails {
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub tags: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct CaptionDetails {
    #[serde(default)]
    pub caption: String,
}

/// Titles, captions and tags for each platform. Written by Claude or typed by the user.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct PostDetails {
    #[serde(default)]
    pub youtube: YoutubeDetails,
    #[serde(default)]
    pub tiktok: CaptionDetails,
    #[serde(default)]
    pub instagram: CaptionDetails,
}

impl PostDetails {
    /// Trim everything to the limits the platforms enforce, so an upload is not refused
    /// for length: YouTube title 100 characters, description 5,000, tags 500 in total;
    /// TikTok and Instagram captions 2,200 characters, Instagram at most 30 hashtags.
    pub fn enforce_limits(&mut self) {
        let cut = crate::util::truncate_chars;
        self.youtube.title = cut(self.youtube.title.replace(['<', '>'], "").trim(), 100);
        self.youtube.description = cut(self.youtube.description.replace(['<', '>'], "").trim(), 5000);
        let mut used = 0usize;
        let mut tags = Vec::new();
        for tag in &self.youtube.tags {
            let tag = tag.trim().trim_start_matches('#').replace([',', '<', '>'], " ");
            let tag = tag.trim().to_string();
            // A tag with a space counts as wrapped in quotes; each tag also costs a separator.
            let cost = tag.chars().count() + if tag.contains(' ') { 2 } else { 0 } + 1;
            if tag.is_empty() || tags.contains(&tag) || used + cost > 500 {
                continue;
            }
            used += cost;
            tags.push(tag);
        }
        self.youtube.tags = tags;
        self.tiktok.caption = cut(self.tiktok.caption.trim(), 2200);
        let mut seen = 0;
        let limited: Vec<String> = self
            .instagram
            .caption
            .split_inclusive(char::is_whitespace)
            .filter(|w| {
                if w.trim_start().starts_with('#') {
                    seen += 1;
                    seen <= 30
                } else {
                    true
                }
            })
            .map(str::to_string)
            .collect();
        self.instagram.caption = cut(limited.concat().trim(), 2200);
    }
}

/// An audio file from the project's assets, mixed into the export.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AudioTrack {
    /// File name inside `assets/`.
    pub file: String,
    #[serde(default = "one")]
    pub volume: f32,
    /// Seconds into the video where the track starts.
    #[serde(default)]
    pub start: f32,
    #[serde(default)]
    pub fade_in: f32,
    #[serde(default)]
    pub fade_out: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct RenderRecord {
    pub file: String,
    pub created_at: u64,
    pub width: u32,
    pub height: u32,
    pub fps: u32,
    pub duration: f32,
    pub bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PostRecord {
    pub platform: String,
    pub id: String,
    #[serde(default)]
    pub url: Option<String>,
    pub status: String,
    pub at: u64,
}

/// One spoken line of the voice-over: a WAV file in `assets/` that belongs to a beat.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct VoiceClip {
    /// Index of the beat in the script.
    pub beat: usize,
    /// File name inside `assets/`.
    pub file: String,
    /// Seconds into the video where the line starts (when it was made).
    #[serde(default)]
    pub start: f32,
    /// Length of the spoken line.
    pub seconds: f32,
    /// The words that were spoken, to notice when the script has changed since.
    #[serde(default)]
    pub text: String,
}

/// The generated narration of a short and the voice it was made with.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct VoiceOver {
    /// `system`, `elevenlabs` or `azure`.
    pub provider: String,
    pub voice_id: String,
    #[serde(default)]
    pub voice_name: String,
    /// Language tag the voice was asked to speak, such as `hi-IN` or `en`.
    #[serde(default)]
    pub language: String,
    #[serde(default = "one")]
    pub pace: f32,
    #[serde(default = "one")]
    pub volume: f32,
    #[serde(default)]
    pub clips: Vec<VoiceClip>,
}

impl VoiceOver {
    /// Each line's file and the moment it starts, following the script as it is now.
    pub fn tracks(&self, script: Option<&Script>) -> Vec<(String, f32)> {
        self.clips
            .iter()
            .map(|c| {
                let start = script.and_then(|s| s.beats.get(c.beat)).map(|b| b.start + crate::voice::LEAD).unwrap_or(c.start);
                (c.file.clone(), start)
            })
            .collect()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Project {
    pub id: String,
    pub name: String,
    pub created_at: u64,
    pub updated_at: u64,
    #[serde(default)]
    pub brief: Brief,
    /// Id of the style skill.
    #[serde(default)]
    pub style: Option<String>,
    /// Ids of the other skills used for this project.
    #[serde(default)]
    pub skills: Vec<String>,
    #[serde(default)]
    pub model: Option<String>,
    #[serde(default)]
    pub script: Option<Script>,
    #[serde(default)]
    pub details: Option<PostDetails>,
    #[serde(default)]
    pub audio: Vec<AudioTrack>,
    /// Generated narration, if any.
    #[serde(default)]
    pub voice: Option<VoiceOver>,
    #[serde(default)]
    pub renders: Vec<RenderRecord>,
    #[serde(default)]
    pub posts: Vec<PostRecord>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct ProjectSummary {
    pub id: String,
    pub name: String,
    pub updated_at: u64,
    pub style: Option<String>,
    pub topic: String,
    pub has_script: bool,
    pub has_scene: bool,
    pub renders: usize,
    pub posts: usize,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Asset {
    pub name: String,
    pub bytes: u64,
    /// `image`, `audio` or `other`.
    pub kind: String,
}

fn asset_kind(name: &str) -> &'static str {
    let ext = name.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    match ext.as_str() {
        "png" | "jpg" | "jpeg" | "webp" | "gif" | "avif" | "bmp" => "image",
        "mp3" | "wav" | "m4a" | "aac" | "ogg" | "flac" | "opus" => "audio",
        _ => "other",
    }
}

/// Keep asset names simple so they are safe in paths, in ffmpeg arguments and in code.
fn clean_asset_name(name: &str) -> String {
    let name = name.rsplit(['/', '\\']).next().unwrap_or(name);
    let (stem, ext) = match name.rsplit_once('.') {
        Some((s, e)) if !s.is_empty() && e.len() <= 5 && e.chars().all(|c| c.is_ascii_alphanumeric()) => (s, format!(".{}", e.to_ascii_lowercase())),
        _ => (name, String::new()),
    };
    let stem = crate::util::slugify(stem);
    format!("{stem}{ext}")
}

#[derive(Clone)]
pub struct ProjectStore {
    dirs: DataDirs,
}

impl ProjectStore {
    pub fn new(dirs: DataDirs) -> Self {
        Self { dirs }
    }

    /// Folder of a project. Ids are generated by the app; anything else is refused so an
    /// id can never be used to reach outside the projects folder.
    pub fn dir(&self, id: &str) -> Result<PathBuf> {
        let ok = id.strip_prefix("prj_").is_some_and(|h| h.len() == 10 && h.chars().all(|c| c.is_ascii_hexdigit()));
        if !ok {
            return Err(Error::msg(format!("invalid project id: {id}")));
        }
        Ok(self.dirs.projects().join(id))
    }

    pub fn create(&self, name: &str, brief: Brief) -> Result<Project> {
        let now = now_secs();
        let name = name.trim();
        let mut project = Project {
            id: new_id("prj"),
            name: if name.is_empty() { "Untitled short".into() } else { crate::util::truncate_chars(name, 120) },
            created_at: now,
            updated_at: now,
            brief,
            style: None,
            skills: Vec::new(),
            model: None,
            script: None,
            details: None,
            audio: Vec::new(),
            voice: None,
            renders: Vec::new(),
            posts: Vec::new(),
        };
        let dir = self.dir(&project.id)?;
        std::fs::create_dir_all(dir.join("assets"))?;
        std::fs::create_dir_all(dir.join("renders"))?;
        self.save(&mut project)?;
        Ok(project)
    }

    pub fn load(&self, id: &str) -> Result<Project> {
        let path = self.dir(id)?.join("project.json");
        let bytes = std::fs::read(&path).map_err(|_| Error::NotFound(format!("project {id}")))?;
        Ok(serde_json::from_slice(&bytes)?)
    }

    pub fn save(&self, project: &mut Project) -> Result<()> {
        project.updated_at = now_secs();
        let path = self.dir(&project.id)?.join("project.json");
        write_atomic(&path, &serde_json::to_vec_pretty(project)?)
    }

    pub fn delete(&self, id: &str) -> Result<()> {
        let dir = self.dir(id)?;
        if !dir.join("project.json").is_file() {
            return Err(Error::NotFound(format!("project {id}")));
        }
        std::fs::remove_dir_all(dir)?;
        Ok(())
    }

    /// Newest first.
    pub fn list(&self) -> Result<Vec<ProjectSummary>> {
        let mut out = Vec::new();
        for entry in std::fs::read_dir(self.dirs.projects())? {
            let entry = entry?;
            let id = entry.file_name().to_string_lossy().to_string();
            let Ok(p) = self.load(&id) else { continue };
            out.push(ProjectSummary {
                has_scene: entry.path().join("scene.js").is_file(),
                has_script: p.script.as_ref().is_some_and(|s| !s.beats.is_empty()),
                renders: p.renders.len(),
                posts: p.posts.len(),
                topic: crate::util::truncate_chars(&p.brief.topic, 160),
                id: p.id,
                name: p.name,
                updated_at: p.updated_at,
                style: p.style,
            });
        }
        out.sort_by(|a, b| b.updated_at.cmp(&a.updated_at).then(b.id.cmp(&a.id)));
        Ok(out)
    }

    pub fn scene(&self, id: &str) -> Result<Option<String>> {
        match std::fs::read_to_string(self.dir(id)?.join("scene.js")) {
            Ok(s) => Ok(Some(s)),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e.into()),
        }
    }

    /// Save a new scene, keeping the one it replaces for [`Self::undo_scene`].
    pub fn save_scene(&self, id: &str, code: &str) -> Result<()> {
        let dir = self.dir(id)?;
        let current = dir.join("scene.js");
        if let Ok(old) = std::fs::read_to_string(&current) {
            if old != code {
                write_atomic(&dir.join("scene.prev.js"), old.as_bytes())?;
            }
        }
        write_atomic(&current, code.as_bytes())?;
        if let Ok(mut p) = self.load(id) {
            self.save(&mut p)?; // bump updated_at
        }
        Ok(())
    }

    /// Swap the scene with the previous version. Returns the scene now in place.
    pub fn undo_scene(&self, id: &str) -> Result<String> {
        let dir = self.dir(id)?;
        let prev = std::fs::read_to_string(dir.join("scene.prev.js")).map_err(|_| Error::msg("There is no earlier version of this scene."))?;
        let current = std::fs::read_to_string(dir.join("scene.js")).unwrap_or_default();
        write_atomic(&dir.join("scene.js"), prev.as_bytes())?;
        write_atomic(&dir.join("scene.prev.js"), current.as_bytes())?;
        Ok(prev)
    }

    pub fn renders_dir(&self, id: &str) -> Result<PathBuf> {
        let d = self.dir(id)?.join("renders");
        std::fs::create_dir_all(&d)?;
        Ok(d)
    }

    pub fn assets(&self, id: &str) -> Result<Vec<Asset>> {
        let dir = self.dir(id)?.join("assets");
        std::fs::create_dir_all(&dir)?;
        let mut out = Vec::new();
        for e in std::fs::read_dir(dir)? {
            let e = e?;
            if e.file_type()?.is_file() {
                let name = e.file_name().to_string_lossy().to_string();
                out.push(Asset { kind: asset_kind(&name).into(), bytes: e.metadata()?.len(), name });
            }
        }
        out.sort_by(|a, b| a.name.cmp(&b.name));
        Ok(out)
    }

    pub fn asset_path(&self, id: &str, name: &str) -> Result<PathBuf> {
        if name.is_empty() || clean_asset_name(name) != name {
            return Err(Error::msg(format!("invalid asset name: {name}")));
        }
        Ok(self.dir(id)?.join("assets").join(name))
    }

    /// Copy a file from anywhere on disk into the project's assets.
    pub fn import_asset(&self, id: &str, source: &std::path::Path) -> Result<Asset> {
        let meta = std::fs::metadata(source)?;
        if !meta.is_file() {
            return Err(Error::msg("Pick a file, not a folder."));
        }
        if meta.len() > 300 * 1024 * 1024 {
            return Err(Error::msg("That file is larger than 300 MB."));
        }
        let wanted = clean_asset_name(&source.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default());
        let dir = self.dir(id)?.join("assets");
        std::fs::create_dir_all(&dir)?;
        let (stem, ext) = wanted.rsplit_once('.').map(|(s, e)| (s.to_string(), format!(".{e}"))).unwrap_or((wanted.clone(), String::new()));
        let mut name = wanted.clone();
        let mut n = 2;
        while dir.join(&name).exists() {
            name = format!("{stem}-{n}{ext}");
            n += 1;
        }
        std::fs::copy(source, dir.join(&name))?;
        Ok(Asset { kind: asset_kind(&name).into(), bytes: meta.len(), name })
    }

    /// Store bytes as a project asset (used for the pictures that come with a sample).
    pub fn write_asset(&self, id: &str, name: &str, bytes: &[u8]) -> Result<Asset> {
        let name = clean_asset_name(name);
        if bytes.len() > 300 * 1024 * 1024 {
            return Err(Error::msg("That file is larger than 300 MB."));
        }
        let path = self.asset_path(id, &name)?;
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        write_atomic(&path, bytes)?;
        Ok(Asset { kind: asset_kind(&name).into(), bytes: bytes.len() as u64, name })
    }

    pub fn remove_asset(&self, id: &str, name: &str) -> Result<()> {
        std::fs::remove_file(self.asset_path(id, name)?)?;
        if let Ok(mut p) = self.load(id) {
            let before = p.audio.len();
            p.audio.retain(|a| a.file != name);
            if p.audio.len() != before {
                self.save(&mut p)?;
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store() -> (tempfile::TempDir, ProjectStore) {
        let dir = tempfile::tempdir().unwrap();
        let dirs = DataDirs::new(dir.path()).unwrap();
        (dir, ProjectStore::new(dirs))
    }

    #[test]
    fn create_save_list_delete() {
        let (_d, store) = store();
        let mut a = store.create("  How fridges began ", Brief { topic: "The refrigerator".into(), ..Default::default() }).unwrap();
        let b = store.create("", Brief::default()).unwrap();
        assert_eq!(a.name, "How fridges began");
        assert_eq!(b.name, "Untitled short");
        assert_eq!(a.brief.duration, 30);

        a.style = Some("style-explainer".into());
        a.script = Some(Script { beats: vec![Beat { end: 3.0, voice: "x".into(), ..Default::default() }], ..Default::default() });
        store.save(&mut a).unwrap();
        assert_eq!(store.load(&a.id).unwrap(), a);

        let list = store.list().unwrap();
        assert_eq!(list.len(), 2);
        let sa = list.iter().find(|s| s.id == a.id).unwrap();
        assert!(sa.has_script && !sa.has_scene);
        assert_eq!(sa.topic, "The refrigerator");

        store.delete(&b.id).unwrap();
        assert!(store.load(&b.id).is_err());
        assert!(store.delete(&b.id).is_err());
        for bad in ["../x", "prj_zzzzzzzzzz", "prj_123", "", "prj_0123456789/.."] {
            assert!(store.dir(bad).is_err(), "{bad:?}");
        }
    }

    #[test]
    fn scene_versions_and_undo() {
        let (_d, store) = store();
        let p = store.create("s", Brief::default()).unwrap();
        assert_eq!(store.scene(&p.id).unwrap(), None);
        assert!(store.undo_scene(&p.id).is_err());
        store.save_scene(&p.id, "v1").unwrap();
        store.save_scene(&p.id, "v2").unwrap();
        store.save_scene(&p.id, "v2").unwrap(); // saving the same text keeps the undo step
        assert_eq!(store.undo_scene(&p.id).unwrap(), "v1");
        assert_eq!(store.scene(&p.id).unwrap().as_deref(), Some("v1"));
        assert_eq!(store.undo_scene(&p.id).unwrap(), "v2");
        assert!(store.list().unwrap()[0].has_scene);
    }

    #[test]
    fn assets_get_safe_names() {
        let (d, store) = store();
        let p = store.create("a", Brief::default()).unwrap();
        let src = d.path().join("My Fridge (final) #2.PNG");
        std::fs::write(&src, b"png").unwrap();
        let music = d.path().join("bed.mp3");
        std::fs::write(&music, b"mp3").unwrap();

        let a1 = store.import_asset(&p.id, &src).unwrap();
        let a2 = store.import_asset(&p.id, &src).unwrap();
        let m = store.import_asset(&p.id, &music).unwrap();
        assert_eq!((a1.name.as_str(), a1.kind.as_str()), ("my-fridge-final-2.png", "image"));
        assert_eq!(a2.name, "my-fridge-final-2-2.png");
        assert_eq!(m.kind, "audio");
        assert_eq!(store.assets(&p.id).unwrap().len(), 3);
        assert!(store.asset_path(&p.id, "../project.json").is_err());
        assert!(store.asset_path(&p.id, "a/b.png").is_err());
        assert!(store.import_asset(&p.id, d.path()).is_err());
        let w = store.write_asset(&p.id, "../Hill Dawn.JPG", b"jpg").unwrap();
        assert_eq!((w.name.as_str(), w.kind.as_str(), w.bytes), ("hill-dawn.jpg", "image", 3));
        assert_eq!(std::fs::read(store.asset_path(&p.id, "hill-dawn.jpg").unwrap()).unwrap(), b"jpg");
        store.remove_asset(&p.id, "hill-dawn.jpg").unwrap();

        let mut proj = store.load(&p.id).unwrap();
        proj.audio.push(AudioTrack { file: m.name.clone(), volume: 0.5, start: 0.0, fade_in: 0.0, fade_out: 1.0 });
        store.save(&mut proj).unwrap();
        store.remove_asset(&p.id, &m.name).unwrap();
        assert!(store.load(&p.id).unwrap().audio.is_empty(), "removing a file drops the track that used it");
    }

    #[test]
    fn script_normalize_makes_beats_contiguous() {
        let mut s = Script {
            beats: vec![
                Beat { start: 0.0, end: 2.5, voice: "Hook".into(), role: " Hook ".into(), ..Default::default() },
                Beat { start: 9.0, end: 12.0, voice: "Gap before me".into(), ..Default::default() },
                Beat { voice: "no timing here but thirteen words are spoken in this beat so it runs long".into(), ..Default::default() },
                Beat::default(),
            ],
            ..Default::default()
        };
        s.normalize();
        assert_eq!(s.beats.len(), 3);
        assert_eq!((s.beats[0].start, s.beats[0].end), (0.0, 2.5));
        assert_eq!((s.beats[1].start, s.beats[1].end), (2.5, 5.5));
        assert!(s.beats[2].end - s.beats[2].start > 4.0);
        assert_eq!(s.beats[0].role, "hook");
        assert_eq!(s.duration(), s.beats[2].end);
    }

    #[test]
    fn post_details_respect_platform_limits() {
        let mut d = PostDetails {
            youtube: YoutubeDetails {
                title: "T".repeat(140) + "<b>",
                description: "D".repeat(6000),
                tags: (0..80).map(|i| format!("#tag number {i}")).chain(["dup".into(), "dup".into()]).collect(),
            },
            tiktok: CaptionDetails { caption: "c".repeat(3000) },
            instagram: CaptionDetails { caption: format!("Caption {}", (0..40).map(|i| format!("#h{i}")).collect::<Vec<_>>().join(" ")) },
        };
        d.enforce_limits();
        assert_eq!(d.youtube.title.chars().count(), 100);
        assert_eq!(d.youtube.description.chars().count(), 5000);
        let total: usize = d.youtube.tags.iter().map(|t| t.chars().count() + if t.contains(' ') { 3 } else { 1 }).sum();
        assert!(total <= 500 && !d.youtube.tags.is_empty());
        assert!(d.youtube.tags.iter().all(|t| !t.starts_with('#')));
        assert_eq!(d.tiktok.caption.chars().count(), 2200);
        assert_eq!(d.instagram.caption.matches('#').count(), 30);
        assert!(d.instagram.caption.starts_with("Caption #h0"));
    }
}
