//! The skill library.
//!
//! A skill is a folder with a `SKILL.md` file: YAML frontmatter (`name`, `description`,
//! optional `license` and `metadata`) followed by instructions in Markdown. That is the
//! open Agent Skills layout, so folders written for Claude Code and other agents can be
//! dropped in unchanged.
//!
//! The Studio reads two optional `metadata` keys:
//!
//! * `studio-kind`   – `style`, `script`, `design`, `social` or `knowledge`
//! * `studio-engine` – `canvas` for skills written for the Studio's own renderer
//!
//! Built-in skills are compiled into the binary; user skills live in `<data>/skills/<id>/`.

pub mod catalog;
pub mod github;
pub mod package;

use crate::paths::DataDirs;
use crate::util::{slugify, write_atomic};
use crate::{Error, Result};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

macro_rules! builtin {
    ($id:literal) => {
        ($id, include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../skills/", $id, "/SKILL.md")))
    };
}

/// Skills that ship with the Studio. `studio-runtime` is always sent to Claude when a
/// scene is written; the rest can be switched on and off like any other skill.
pub const BUILTIN: &[(&str, &str)] = &[
    builtin!("studio-runtime"),
    builtin!("style-kinetic-type"),
    builtin!("style-explainer"),
    builtin!("style-story-captions"),
    builtin!("style-countdown-list"),
    builtin!("style-stat-reveal"),
    builtin!("style-quote-minimal"),
    builtin!("style-news-flash"),
    builtin!("style-paper-cutout"),
    builtin!("style-photo-story"),
    builtin!("style-chat-story"),
    builtin!("style-quiz-challenge"),
    builtin!("style-versus"),
    builtin!("style-timeline"),
    builtin!("style-how-to-steps"),
    builtin!("style-whiteboard"),
    builtin!("style-code-terminal"),
    builtin!("style-product-promo"),
    builtin!("style-ranking-bars"),
    builtin!("style-myth-or-fact"),
    builtin!("style-podcast-clip"),
    builtin!("style-map-journey"),
    builtin!("style-before-after"),
    builtin!("style-flashcards"),
    builtin!("style-comic-panels"),
    builtin!("style-cartoon-story"),
    builtin!("style-stick-figure"),
    builtin!("style-clay-story"),
    builtin!("style-blocky-world"),
    builtin!("style-pixel-arcade"),
    builtin!("style-satisfying-loop"),
    builtin!("style-avatar-story"),
    builtin!("craft-short-script"),
    builtin!("craft-post-details"),
];

macro_rules! sample {
    ($id:literal) => {
        ($id, include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../ui/samples/", $id, ".js")))
    };
}

/// One hand-written composition per built-in style (the same files the Studio opens as
/// samples). The one for the chosen style is shown to Claude as a worked example.
const SAMPLES: &[(&str, &str)] = &[
    sample!("style-kinetic-type"),
    sample!("style-explainer"),
    sample!("style-story-captions"),
    sample!("style-countdown-list"),
    sample!("style-stat-reveal"),
    sample!("style-quote-minimal"),
    sample!("style-news-flash"),
    sample!("style-paper-cutout"),
    sample!("style-photo-story"),
    sample!("style-chat-story"),
    sample!("style-quiz-challenge"),
    sample!("style-versus"),
    sample!("style-timeline"),
    sample!("style-how-to-steps"),
    sample!("style-whiteboard"),
    sample!("style-code-terminal"),
    sample!("style-product-promo"),
    sample!("style-ranking-bars"),
    sample!("style-myth-or-fact"),
    sample!("style-podcast-clip"),
    sample!("style-map-journey"),
    sample!("style-before-after"),
    sample!("style-flashcards"),
    sample!("style-comic-panels"),
    sample!("style-cartoon-story"),
    sample!("style-stick-figure"),
    sample!("style-clay-story"),
    sample!("style-blocky-world"),
    sample!("style-pixel-arcade"),
    sample!("style-satisfying-loop"),
    sample!("style-avatar-story"),
];

/// The sample composition of a built-in style, if it has one.
pub fn builtin_sample(style_id: &str) -> Option<&'static str> {
    SAMPLES.iter().find(|(id, _)| *id == style_id).map(|(_, code)| *code)
}

pub const RUNTIME_SKILL: &str = "studio-runtime";
const SOURCE_FILE: &str = ".studio-source.json";
/// Text budget for one skill inside a prompt (characters).
pub const SKILL_BUDGET: usize = 24_000;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum SkillKind {
    /// The renderer contract. Always on.
    Core,
    /// A visual style for the Studio renderer.
    Style,
    Script,
    Design,
    Social,
    Knowledge,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum SkillSource {
    Builtin,
    /// Imported from a folder on this computer.
    Local,
    Github {
        repo: String,
        path: String,
        #[serde(rename = "ref")]
        reference: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SkillInfo {
    pub id: String,
    /// The `name` from SKILL.md (what Claude sees).
    pub name: String,
    /// A friendlier label for lists: `metadata.studio-title`, or the name tidied up.
    pub title: String,
    pub description: String,
    pub kind: SkillKind,
    pub source: SkillSource,
    pub license: Option<String>,
    pub enabled: bool,
    /// Files in the skill folder, relative paths with `/`.
    pub files: Vec<String>,
    /// Size of SKILL.md in characters.
    pub chars: usize,
    /// Other tools the instructions lean on (`node`, `python`, `ffmpeg`, `api-key`).
    /// The Studio still uses such a skill as guidance; it cannot run those tools.
    pub needs: Vec<String>,
    /// True when the skill was written for the Studio's canvas renderer.
    pub native: bool,
}

/// What a SKILL.md contains.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct ParsedSkill {
    pub name: String,
    pub description: String,
    pub license: Option<String>,
    pub metadata: BTreeMap<String, String>,
    pub body: String,
}

/// Parse SKILL.md. Tolerant by design: community skills vary a lot, so anything that is
/// not understood is ignored instead of rejected.
pub fn parse_skill_md(text: &str) -> ParsedSkill {
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    let mut out = ParsedSkill::default();
    let mut body = text;

    if let Some(rest) = text.strip_prefix("---") {
        if let Some(end) = find_frontmatter_end(rest) {
            let (front, after) = rest.split_at(end);
            body = after.trim_start_matches('-').trim_start_matches(['\r', '\n']);
            for (k, v) in parse_frontmatter(front) {
                match k.as_str() {
                    "name" => out.name = v,
                    "description" => out.description = v,
                    "license" => out.license = Some(v).filter(|s| !s.is_empty()),
                    _ => {
                        if let Some(mk) = k.strip_prefix("metadata.") {
                            out.metadata.insert(mk.to_string(), v);
                        }
                    }
                }
            }
        }
    }
    out.body = body.trim().to_string();

    if out.name.is_empty() {
        out.name = out.body.lines().find_map(|l| l.strip_prefix("# ")).map(|s| s.trim().to_string()).unwrap_or_default();
    }
    if out.description.is_empty() {
        out.description =
            out.body.lines().map(str::trim).find(|l| !l.is_empty() && !l.starts_with('#') && !l.starts_with("```")).unwrap_or("").to_string();
    }
    out.description = crate::util::truncate_chars(&out.description, 1024);
    out
}

/// Byte offset (in `rest`, the text after the opening `---`) of the closing `---` line.
fn find_frontmatter_end(rest: &str) -> Option<usize> {
    let mut offset = 0;
    for line in rest.split_inclusive('\n') {
        if offset > 0 && line.trim_end() == "---" {
            return Some(offset);
        }
        offset += line.len();
    }
    None
}

fn unquote(v: &str) -> String {
    let v = v.trim();
    let b = v.as_bytes();
    if v.len() >= 2 && (b[0] == b'"' || b[0] == b'\'') && b[v.len() - 1] == b[0] {
        let inner = &v[1..v.len() - 1];
        return if b[0] == b'"' { inner.replace("\\\"", "\"").replace("\\n", " ") } else { inner.replace("''", "'") };
    }
    v.to_string()
}

/// Minimal YAML reader for frontmatter: top-level scalars, block scalars, and one level
/// of nesting (returned as `parent.child`).
fn parse_frontmatter(front: &str) -> Vec<(String, String)> {
    fn key_value(line: &str) -> Option<(&str, &str)> {
        let (k, v) = line.split_once(':')?;
        let k = k.trim();
        if k.is_empty() || !k.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-') {
            return None;
        }
        if !v.is_empty() && !v.starts_with([' ', '\t']) {
            return None; // "http://..." style colons are not keys
        }
        Some((k, v.trim()))
    }

    let mut out: Vec<(String, String)> = Vec::new();
    let mut parent: Option<String> = None;
    let mut current: Option<usize> = None; // index in `out` receiving continuation lines
    for raw in front.lines() {
        let line = raw.trim_end();
        if line.trim().is_empty() || line.trim_start().starts_with('#') {
            continue;
        }
        let indented = line.starts_with([' ', '\t']);
        if !indented {
            parent = None;
            current = None;
            if let Some((k, v)) = key_value(line) {
                if v.is_empty() {
                    parent = Some(k.to_string());
                    out.push((k.to_string(), String::new()));
                    current = Some(out.len() - 1);
                } else if matches!(v, "|" | ">" | "|-" | ">-" | "|+" | ">+") {
                    out.push((k.to_string(), String::new()));
                    current = Some(out.len() - 1);
                } else {
                    out.push((k.to_string(), unquote(v)));
                    current = Some(out.len() - 1);
                }
            }
            continue;
        }
        // Indented line: nested key under `parent`, or continuation of a scalar.
        if let Some(p) = &parent {
            if let Some((k, v)) = key_value(line.trim_start()) {
                out.push((format!("{p}.{k}"), unquote(v)));
                current = None;
                continue;
            }
        }
        if let Some(i) = current {
            let piece = line.trim();
            if !out[i].1.is_empty() {
                out[i].1.push(' ');
            }
            out[i].1.push_str(piece);
        }
    }
    for (_, v) in out.iter_mut() {
        *v = unquote(v);
    }
    out
}

fn infer_kind(p: &ParsedSkill, builtin_id: Option<&str>) -> SkillKind {
    if builtin_id == Some(RUNTIME_SKILL) {
        return SkillKind::Core;
    }
    match p.metadata.get("studio-kind").map(|s| s.to_ascii_lowercase()).as_deref() {
        Some("style") => return SkillKind::Style,
        Some("script") => return SkillKind::Script,
        Some("design") => return SkillKind::Design,
        Some("social") => return SkillKind::Social,
        Some("knowledge") => return SkillKind::Knowledge,
        _ => {}
    }
    let hay = format!("{} {}", p.name, p.description).to_lowercase();
    let has = |words: &[&str]| words.iter().any(|w| hay.contains(w));
    if has(&["hook", "script", "copywrit", "storytell", "caption", "viral", "ideation", "narrat"]) {
        SkillKind::Script
    } else if has(&["typograph", "design", "brand", "color", "colour", "aesthetic", "taste", "motion"]) {
        SkillKind::Design
    } else if has(&["youtube", "tiktok", "instagram", "social", "hashtag", "seo", "posting"]) {
        SkillKind::Social
    } else {
        SkillKind::Knowledge
    }
}

/// `viral-hooks_v2` -> `Viral hooks v2`.
fn humanize(name: &str) -> String {
    let spaced = name.replace(['-', '_'], " ");
    let spaced = spaced.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut chars = spaced.chars();
    match chars.next() {
        Some(first) if spaced.chars().all(|c| !c.is_uppercase()) => first.to_uppercase().collect::<String>() + chars.as_str(),
        _ => spaced,
    }
}

/// Tools a skill's own instructions lean on, judged from command-like phrases so that a
/// passing mention ("unlike Python...") does not count.
fn detect_needs(text: &str) -> Vec<String> {
    let t = text.to_lowercase();
    let mut needs = Vec::new();
    let mut add = |name: &str, signals: &[&str]| {
        if signals.iter().any(|w| t.contains(w)) {
            needs.push(name.to_string());
        }
    };
    add("node", &["remotion", "hyperframes", "npx ", "npm install", "npm run", "npm i ", "bun run", "bun add", "pnpm "]);
    add("python", &["manim", "pip install", "python3 ", "python scripts/", "uv run", "pipx "]);
    add("ffmpeg", &["ffmpeg"]);
    add("api-key", &["api key", "api_key", "apikey", "access token"]);
    needs
}

#[derive(Debug, Default, Serialize, Deserialize)]
struct LibraryState {
    #[serde(default)]
    disabled: BTreeSet<String>,
    /// Built-in skills the user deleted. They are part of the app, so "deleted" means hidden
    /// until the built-in skills are restored.
    #[serde(default)]
    removed: BTreeSet<String>,
    /// Names the user gave to skills added next to one of the same name, by skill id.
    #[serde(default)]
    titles: BTreeMap<String, String>,
}

#[derive(Clone)]
pub struct SkillLibrary {
    dirs: DataDirs,
}

impl SkillLibrary {
    pub fn new(dirs: DataDirs) -> Self {
        Self { dirs }
    }

    fn state(&self) -> LibraryState {
        std::fs::read(self.dirs.skill_state_file()).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
    }

    fn user_dir(&self, id: &str) -> Result<PathBuf> {
        if id.is_empty() || slugify(id) != id {
            return Err(Error::msg(format!("invalid skill id: {id}")));
        }
        Ok(self.dirs.skills().join(id))
    }

    fn builtin(id: &str) -> Option<&'static str> {
        BUILTIN.iter().find(|(bid, _)| *bid == id).map(|(_, text)| *text)
    }

    fn info_from(id: &str, text: &str, source: SkillSource, files: Vec<String>, enabled: bool) -> SkillInfo {
        let parsed = parse_skill_md(text);
        let is_builtin = matches!(source, SkillSource::Builtin);
        let kind = infer_kind(&parsed, is_builtin.then_some(id));
        let native = parsed.metadata.get("studio-engine").map(String::as_str) == Some("canvas");
        let name = if parsed.name.is_empty() { id.to_string() } else { parsed.name.clone() };
        let title = parsed.metadata.get("studio-title").cloned().unwrap_or_else(|| humanize(&name));
        SkillInfo {
            id: id.to_string(),
            name,
            title,
            description: parsed.description.clone(),
            kind,
            source,
            license: parsed.license.clone(),
            enabled: enabled || kind == SkillKind::Core,
            files,
            chars: text.chars().count(),
            needs: if native { Vec::new() } else { detect_needs(text) },
            native,
        }
    }

    /// Every skill: built-in first, then user skills by name.
    pub fn list(&self) -> Result<Vec<SkillInfo>> {
        let state = self.state();
        let mut out: Vec<SkillInfo> = BUILTIN
            .iter()
            .filter(|(id, _)| *id == RUNTIME_SKILL || !state.removed.contains(*id))
            .map(|(id, text)| Self::info_from(id, text, SkillSource::Builtin, vec!["SKILL.md".into()], !state.disabled.contains(*id)))
            .collect();

        let mut user = Vec::new();
        for entry in std::fs::read_dir(self.dirs.skills())? {
            let entry = entry?;
            let path = entry.path();
            if !path.is_dir() || !path.join("SKILL.md").is_file() {
                continue;
            }
            let id = entry.file_name().to_string_lossy().to_string();
            if Self::builtin(&id).is_some() || id.starts_with('.') {
                continue; // a user folder never shadows a built-in skill; dot folders are work in progress
            }
            let text = std::fs::read_to_string(path.join("SKILL.md")).unwrap_or_default();
            let source =
                std::fs::read(path.join(SOURCE_FILE)).ok().and_then(|b| serde_json::from_slice::<SkillSource>(&b).ok()).unwrap_or(SkillSource::Local);
            let mut info = Self::info_from(&id, &text, source, list_files(&path), !state.disabled.contains(&id));
            if let Some(title) = state.titles.get(&id) {
                info.title = title.clone();
            }
            user.push(info);
        }
        user.sort_by_key(|s| s.name.to_lowercase());
        out.extend(user);
        Ok(out)
    }

    pub fn get(&self, id: &str) -> Result<SkillInfo> {
        self.list()?.into_iter().find(|s| s.id == id).ok_or_else(|| Error::NotFound(format!("skill {id}")))
    }

    /// Text of one file in a skill (`SKILL.md` by default).
    pub fn read_file(&self, id: &str, rel: Option<&str>) -> Result<String> {
        let rel = rel.unwrap_or("SKILL.md");
        if let Some(text) = Self::builtin(id) {
            return if rel == "SKILL.md" { Ok(text.to_string()) } else { Err(Error::NotFound(rel.into())) };
        }
        let dir = self.user_dir(id)?;
        let path = safe_join(&dir, rel)?;
        Ok(std::fs::read_to_string(path)?)
    }

    pub fn set_enabled(&self, id: &str, enabled: bool) -> Result<()> {
        if id == RUNTIME_SKILL {
            return Err(Error::msg("The Studio runtime skill is always on."));
        }
        self.get(id)?;
        let mut state = self.state();
        if enabled {
            state.disabled.remove(id);
        } else {
            state.disabled.insert(id.to_string());
        }
        self.save_state(&state)
    }

    fn save_state(&self, state: &LibraryState) -> Result<()> {
        write_atomic(&self.dirs.skill_state_file(), &serde_json::to_vec_pretty(state)?)
    }

    /// Delete a skill. A skill the user added is deleted from disk. A built-in skill is part
    /// of the app, so it is hidden instead and comes back with [`Self::restore_builtins`].
    pub fn remove(&self, id: &str) -> Result<()> {
        if id == RUNTIME_SKILL {
            return Err(Error::msg("The Studio needs this skill to build scenes, so it stays."));
        }
        let mut state = self.state();
        if Self::builtin(id).is_some() {
            if !state.removed.insert(id.to_string()) {
                return Err(Error::NotFound(format!("skill {id}")));
            }
        } else {
            let dir = self.user_dir(id)?;
            if !dir.join("SKILL.md").is_file() {
                return Err(Error::NotFound(format!("skill {id}")));
            }
            std::fs::remove_dir_all(dir)?;
        }
        state.disabled.remove(id);
        state.titles.remove(id);
        self.save_state(&state)
    }

    /// The built-in skills the user deleted.
    pub fn removed_builtins(&self) -> Vec<SkillInfo> {
        let state = self.state();
        BUILTIN
            .iter()
            .filter(|(id, _)| *id != RUNTIME_SKILL && state.removed.contains(*id))
            .map(|(id, text)| Self::info_from(id, text, SkillSource::Builtin, vec!["SKILL.md".into()], true))
            .collect()
    }

    /// Bring every deleted built-in skill back. Returns how many came back.
    pub fn restore_builtins(&self) -> Result<usize> {
        let mut state = self.state();
        let count = self.removed_builtins().len();
        state.removed.clear();
        self.save_state(&state)?;
        Ok(count)
    }

    /// Pick a folder name for a new skill that does not collide with another skill.
    pub(crate) fn fresh_id(&self, wanted: &str, same_source: Option<&SkillSource>) -> String {
        let base = slugify(wanted);
        let mut id = base.clone();
        let mut n = 2;
        loop {
            let dir = self.dirs.skills().join(&id);
            let taken_builtin = Self::builtin(&id).is_some();
            let same = same_source.is_some()
                && std::fs::read(dir.join(SOURCE_FILE)).ok().and_then(|b| serde_json::from_slice::<SkillSource>(&b).ok()).as_ref() == same_source;
            if !taken_builtin && (!dir.exists() || same) {
                return id;
            }
            id = format!("{base}-{n}");
            n += 1;
        }
    }

    pub(crate) fn write_source(&self, id: &str, source: &SkillSource) -> Result<()> {
        write_atomic(&self.dirs.skills().join(id).join(SOURCE_FILE), &serde_json::to_vec_pretty(source)?)
    }

    pub(crate) fn skills_dir(&self) -> PathBuf {
        self.dirs.skills()
    }

    /// Copy a folder that contains SKILL.md into the library.
    pub fn import_folder(&self, folder: &Path) -> Result<SkillInfo> {
        let main = folder.join("SKILL.md");
        if !main.is_file() {
            return Err(Error::msg("That folder has no SKILL.md file."));
        }
        let parsed = parse_skill_md(&std::fs::read_to_string(&main)?);
        let fallback = folder.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
        let id = self.fresh_id(if parsed.name.is_empty() { &fallback } else { &parsed.name }, None);
        let dest = self.dirs.skills().join(&id);
        let mut budget = CopyBudget { files: 0, bytes: 0 };
        copy_tree(folder, &dest, 0, &mut budget)?;
        self.write_source(&id, &SkillSource::Local)?;
        self.get(&id)
    }

    /// The text sent to Claude for a set of skills: each SKILL.md body plus its Markdown
    /// reference files, capped at [`SKILL_BUDGET`] characters per skill.
    pub fn prompt_block(&self, ids: &[String]) -> Result<String> {
        let mut out = String::new();
        let mut seen = BTreeSet::new();
        for id in ids {
            if !seen.insert(id.clone()) {
                continue;
            }
            let Ok(info) = self.get(id) else { continue };
            let main = self.read_file(id, None)?;
            let parsed = parse_skill_md(&main);
            let mut text = parsed.body.clone();
            let mut left_out = Vec::new();
            for rel in info.files.iter().filter(|f| f.as_str() != "SKILL.md") {
                let is_text = rel.ends_with(".md") || rel.ends_with(".txt");
                if !is_text {
                    continue;
                }
                let Ok(extra) = self.read_file(id, Some(rel)) else { continue };
                if text.chars().count() + extra.chars().count() > SKILL_BUDGET {
                    left_out.push(rel.clone());
                    continue;
                }
                text.push_str(&format!("\n\n--- {rel} ---\n{}", extra.trim()));
            }
            if text.chars().count() > SKILL_BUDGET {
                text = crate::util::truncate_chars(&text, SKILL_BUDGET);
                text.push_str("\n[skill text cut here to fit]");
            }
            out.push_str(&format!("<skill name=\"{}\">\n{}\n", info.name.replace('"', "'"), text.trim()));
            if !left_out.is_empty() {
                out.push_str(&format!("[not included: {}]\n", left_out.join(", ")));
            }
            out.push_str("</skill>\n\n");
        }
        Ok(out)
    }
}

/// Join `rel` under `base`, refusing anything that would leave `base`.
pub(crate) fn safe_join(base: &Path, rel: &str) -> Result<PathBuf> {
    let mut out = base.to_path_buf();
    let rel = rel.replace('\\', "/");
    for part in rel.split('/') {
        match part {
            "" | "." => continue,
            ".." => return Err(Error::msg("path leaves the skill folder")),
            p if p.contains(':') => return Err(Error::msg("invalid path")),
            p => out.push(p),
        }
    }
    if out == base {
        return Err(Error::msg("empty path"));
    }
    Ok(out)
}

fn list_files(dir: &Path) -> Vec<String> {
    fn walk(base: &Path, dir: &Path, depth: usize, out: &mut Vec<String>) {
        if depth > 6 || out.len() >= 2000 {
            return;
        }
        let Ok(rd) = std::fs::read_dir(dir) else { return };
        for e in rd.flatten() {
            let p = e.path();
            let name = e.file_name().to_string_lossy().to_string();
            if name == SOURCE_FILE || name == ".git" {
                continue;
            }
            let Ok(ft) = e.file_type() else { continue };
            if ft.is_dir() {
                walk(base, &p, depth + 1, out);
            } else if ft.is_file() {
                if let Ok(rel) = p.strip_prefix(base) {
                    out.push(rel.to_string_lossy().replace('\\', "/"));
                }
            }
        }
    }
    let mut out = Vec::new();
    walk(dir, dir, 0, &mut out);
    out.sort_by(|a, b| (a != "SKILL.md").cmp(&(b != "SKILL.md")).then(a.cmp(b)));
    out
}

struct CopyBudget {
    files: usize,
    bytes: u64,
}

/// Copy regular files only (no links), with limits so a wrong folder pick cannot fill the disk.
fn copy_tree(from: &Path, to: &Path, depth: usize, budget: &mut CopyBudget) -> Result<()> {
    if depth > 8 {
        return Ok(());
    }
    std::fs::create_dir_all(to)?;
    for e in std::fs::read_dir(from)? {
        let e = e?;
        let name = e.file_name();
        let lossy = name.to_string_lossy();
        if lossy == ".git" || lossy == "node_modules" || lossy == SOURCE_FILE {
            continue;
        }
        let ft = e.file_type()?;
        if ft.is_dir() {
            copy_tree(&e.path(), &to.join(&name), depth + 1, budget)?;
        } else if ft.is_file() {
            budget.files += 1;
            budget.bytes += e.metadata()?.len();
            if budget.files > 2000 || budget.bytes > 200 * 1024 * 1024 {
                return Err(Error::msg("That folder is too large to be a skill (over 2,000 files or 200 MB)."));
            }
            std::fs::copy(e.path(), to.join(&name))?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn lib() -> (tempfile::TempDir, SkillLibrary) {
        let dir = tempfile::tempdir().unwrap();
        let dirs = DataDirs::new(dir.path()).unwrap();
        (dir, SkillLibrary::new(dirs))
    }

    #[test]
    fn parses_common_frontmatter_shapes() {
        let p = parse_skill_md(
            "---\nname: viral-hooks\ndescription: >\n  Write hooks for\n  short videos.\nlicense: MIT\nmetadata:\n  studio-kind: script\n  author: \"someone\"\nallowed-tools: Read, Write\n---\n\n# Hooks\n\nBody text.\n",
        );
        assert_eq!(p.name, "viral-hooks");
        assert_eq!(p.description, "Write hooks for short videos.");
        assert_eq!(p.license.as_deref(), Some("MIT"));
        assert_eq!(p.metadata.get("studio-kind").map(String::as_str), Some("script"));
        assert_eq!(p.metadata.get("author").map(String::as_str), Some("someone"));
        assert!(p.body.starts_with("# Hooks"));

        let q = parse_skill_md("---\nname: \"x: y\"\ndescription: 'It''s fine: really'\n---\nBody");
        assert_eq!(q.name, "x: y");
        assert_eq!(q.description, "It's fine: really");

        let long = parse_skill_md("---\nname: a\ndescription: first line\n  second line\n---\nB");
        assert_eq!(long.description, "first line second line");

        let crlf = parse_skill_md("---\r\nname: win\r\ndescription: crlf file\r\n---\r\n# T\r\n");
        assert_eq!((crlf.name.as_str(), crlf.description.as_str()), ("win", "crlf file"));
    }

    #[test]
    fn falls_back_when_frontmatter_is_missing_or_broken() {
        let p = parse_skill_md("# Motion Rules\n\nKeep it snappy.\n\nMore.");
        assert_eq!(p.name, "Motion Rules");
        assert_eq!(p.description, "Keep it snappy.");
        let unterminated = parse_skill_md("---\nname: x\nno end marker");
        assert!(unterminated.body.contains("no end marker"));
        assert_eq!(parse_skill_md(""), ParsedSkill::default());
    }

    #[test]
    fn builtins_are_wellformed() {
        let (_d, lib) = lib();
        let list = lib.list().unwrap();
        assert_eq!(list.len(), BUILTIN.len());
        for s in &list {
            assert!(!s.name.is_empty() && s.description.len() > 20, "{} needs a name and description", s.id);
            assert_eq!(s.source, SkillSource::Builtin);
            assert!(s.enabled);
            assert!(s.native, "{} should declare studio-engine: canvas", s.id);
            assert!(s.needs.is_empty());
        }
        assert_eq!(lib.get(RUNTIME_SKILL).unwrap().kind, SkillKind::Core);
        let styles: Vec<_> = list.iter().filter(|s| s.kind == SkillKind::Style).collect();
        assert_eq!(styles.len(), 31);
        for s in &styles {
            let sample = builtin_sample(&s.id).unwrap_or_else(|| panic!("{} has no sample", s.id));
            assert!(sample.contains("defineComposition(") && sample.contains("render(ctx, t, api"), "{} sample", s.id);
        }
        assert!(builtin_sample("craft-short-script").is_none());
        assert!(lib.set_enabled(RUNTIME_SKILL, false).is_err());
        assert!(lib.remove(RUNTIME_SKILL).is_err());
    }

    #[test]
    fn import_enable_prompt_and_remove() {
        let (dir, lib) = lib();
        let src = dir.path().join("incoming/My Skill");
        std::fs::create_dir_all(src.join("references")).unwrap();
        std::fs::create_dir_all(src.join(".git")).unwrap();
        std::fs::write(src.join(".git/config"), "x").unwrap();
        std::fs::write(
            src.join("SKILL.md"),
            "---\nname: Hook Doctor\ndescription: Fix weak hooks for short videos using Remotion and npx.\n---\nAlways open on a question.",
        )
        .unwrap();
        std::fs::write(src.join("references/patterns.md"), "Pattern A").unwrap();
        std::fs::write(src.join("references/big.md"), "x".repeat(SKILL_BUDGET)).unwrap();
        std::fs::write(src.join("tool.py"), "print(1)").unwrap();

        let info = lib.import_folder(&src).unwrap();
        assert_eq!(info.id, "hook-doctor");
        assert_eq!((info.name.as_str(), info.title.as_str()), ("Hook Doctor", "Hook Doctor"));
        assert_eq!(humanize("viral-hooks_v2"), "Viral hooks v2");
        assert_eq!(lib.get("style-kinetic-type").unwrap().title, "Kinetic type");
        assert_eq!(info.kind, SkillKind::Script);
        assert_eq!(info.source, SkillSource::Local);
        assert_eq!(info.files[0], "SKILL.md");
        assert!(info.files.contains(&"references/patterns.md".to_string()));
        assert!(!info.files.iter().any(|f| f.contains(".git")));
        assert!(info.needs.contains(&"node".to_string()));
        assert!(!info.native);

        // Importing the same folder again gets its own id instead of overwriting.
        assert_eq!(lib.import_folder(&src).unwrap().id, "hook-doctor-2");

        let block = lib.prompt_block(&["hook-doctor".into(), "hook-doctor".into(), "missing".into()]).unwrap();
        assert_eq!(block.matches("<skill name=").count(), 1);
        assert!(block.contains("Always open on a question.") && block.contains("Pattern A"));
        assert!(block.contains("[not included: references/big.md]"));
        assert!(!block.contains("print(1)"), "only Markdown and text files go into prompts");
        assert!(!block.contains("description:"), "frontmatter stays out of the prompt");

        lib.set_enabled("hook-doctor", false).unwrap();
        assert!(!lib.get("hook-doctor").unwrap().enabled);
        lib.set_enabled("hook-doctor", true).unwrap();
        assert!(lib.get("hook-doctor").unwrap().enabled);

        assert!(lib.read_file("hook-doctor", Some("../../settings.json")).is_err());
        assert!(lib.read_file("hook-doctor", Some("references/patterns.md")).is_ok());
        lib.remove("hook-doctor").unwrap();
        assert!(lib.get("hook-doctor").is_err());
        assert!(lib.remove("../x").is_err());
    }

    #[test]
    fn safe_join_rejects_escapes() {
        let base = Path::new("/tmp/base");
        assert!(safe_join(base, "a/b.md").unwrap().ends_with("a/b.md"));
        assert!(safe_join(base, "a/../../b").is_err());
        assert!(safe_join(base, "..\\x").is_err());
        assert!(safe_join(base, "C:/x").is_err());
        assert!(safe_join(base, "").is_err());
    }
}
