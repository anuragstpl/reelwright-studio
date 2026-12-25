//! Skills that arrive as a package or as a folder of several skills.
//!
//! * A `.skill` file is a zipped skill folder (the format Claude's apps export and install).
//!   A plain `.zip` of a skill folder is read the same way.
//! * A folder may hold one skill (SKILL.md at its top), several skills in sub-folders, or
//!   `.skill` / `.zip` packages next to other files. All of them are found.
//!
//! Importing unpacks files and runs nothing. Only regular files are written; links, paths
//! that leave the skill folder and oversized packages are refused or skipped.

use super::*;
use std::io::Read;

const MAX_PACKAGE: u64 = 300 * 1024 * 1024;
const MAX_ENTRIES: usize = 20_000;
const MAX_FILES: usize = 3000;
const MAX_BYTES: u64 = 200 * 1024 * 1024;
const MAX_SKILLS: usize = 200;

/// The explainer-video style guides, carried inside the app as one package. It is made by
/// tools/import_explainer_video.py, and every skill in it has an id that starts with the prefix.
const COLLECTION: &[u8] = include_bytes!("../../../../packs/explainer-video.zip");
const COLLECTION_PREFIX: &str = "xv-";
const COLLECTION_MARK: &str = "explainer-video.added";

/// How much of the bundled collection is in the library.
#[derive(Debug, Clone, Serialize)]
pub struct CollectionStatus {
    pub total: usize,
    pub installed: usize,
}
const NOT_A_SKILL: &str = "No skill was found there. A skill is a folder with a SKILL.md file, or a .skill or .zip package of one.";

fn skipped(rel: &str) -> bool {
    rel.split('/').any(|part| matches!(part, "__MACOSX" | ".git" | "node_modules" | ".DS_Store" | "Thumbs.db") || part == SOURCE_FILE)
}

fn is_package(path: &Path) -> bool {
    path.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case("skill") || e.eq_ignore_ascii_case("zip"))
}

struct Entry {
    index: usize,
    /// Path inside the package with `/`, already checked to stay inside it.
    rel: String,
}

/// An opened package: its usable files and the folders in it that are skills.
struct Package {
    zip: zip::ZipArchive<std::io::BufReader<std::fs::File>>,
    entries: Vec<Entry>,
    /// `""` for a skill at the top of the package, otherwise `folder/`.
    roots: Vec<String>,
}

fn not_a_package() -> Error {
    Error::msg("That file is not a .skill or .zip package.")
}

fn open_package(file: &Path) -> Result<Package> {
    if std::fs::metadata(file)?.len() > MAX_PACKAGE {
        return Err(Error::msg("That package is larger than 300 MB."));
    }
    let mut zip = zip::ZipArchive::new(std::io::BufReader::new(std::fs::File::open(file)?)).map_err(|_| not_a_package())?;
    if zip.len() > MAX_ENTRIES {
        return Err(Error::msg("That package holds too many files to be a skill."));
    }
    let mut entries = Vec::new();
    for index in 0..zip.len() {
        let Ok(entry) = zip.by_index(index) else { continue };
        if !entry.is_file() {
            continue; // folders and links
        }
        let Some(path) = entry.enclosed_name() else { continue };
        let parts: Vec<String> = path
            .components()
            .filter_map(|c| match c {
                std::path::Component::Normal(p) => Some(p.to_string_lossy().to_string()),
                _ => None,
            })
            .collect();
        let rel = parts.join("/");
        if !rel.is_empty() && !skipped(&rel) {
            entries.push(Entry { index, rel });
        }
    }
    // A skill's root is wherever a SKILL.md sits; one inside another skill is part of it.
    let mut found: Vec<String> = entries
        .iter()
        .filter(|e| e.rel == "SKILL.md" || e.rel.ends_with("/SKILL.md"))
        .map(|e| e.rel[..e.rel.len() - "SKILL.md".len()].to_string())
        .collect();
    found.sort_by_key(String::len);
    let mut roots: Vec<String> = Vec::new();
    for root in found {
        if !roots.iter().any(|t| root.starts_with(t.as_str())) {
            roots.push(root);
        }
    }
    if roots.is_empty() {
        return Err(Error::msg("That package has no SKILL.md file, so it is not a skill."));
    }
    if roots.len() > MAX_SKILLS {
        return Err(Error::msg("That package holds more than 50 skills. Unpack it and add the ones you want."));
    }
    Ok(Package { zip, entries, roots })
}

impl Package {
    fn skill_md(&mut self, root: &str) -> String {
        let wanted = format!("{root}SKILL.md");
        let Some(index) = self.entries.iter().find(|e| e.rel == wanted).map(|e| e.index) else { return String::new() };
        let mut text = String::new();
        if let Ok(entry) = self.zip.by_index(index) {
            let _ = entry.take(2 * 1024 * 1024).read_to_string(&mut text);
        }
        text
    }

    /// Unpack one skill of the package into `into`.
    fn extract(&mut self, root: &str, into: &Path, budget: &mut CopyBudget) -> Result<()> {
        for entry in self.entries.iter().filter(|e| e.rel.starts_with(root)) {
            budget.files += 1;
            if budget.files > MAX_FILES {
                return Err(Error::msg("That package is too large to be a skill (over 3,000 files)."));
            }
            let target = safe_join(into, &entry.rel[root.len()..])?;
            if let Some(parent) = target.parent() {
                std::fs::create_dir_all(parent)?;
            }
            let mut source = self.zip.by_index(entry.index).map_err(|_| not_a_package())?;
            // Count what is really unpacked: the size a package declares can lie.
            let room = MAX_BYTES - budget.bytes;
            let mut out = std::fs::File::create(&target)?;
            let written = std::io::copy(&mut (&mut source).take(room + 1), &mut out)?;
            budget.bytes += written;
            if written > room {
                return Err(Error::msg("That package is too large to be a skill (over 200 MB unpacked)."));
            }
        }
        Ok(())
    }
}

#[derive(Debug, Clone)]
enum Origin {
    Folder(PathBuf),
    Package { file: PathBuf, root: String },
}

/// The installed skill that already goes by an incoming skill's name.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Existing {
    pub id: String,
    pub title: String,
    /// Built-in skills cannot be replaced, only joined by a copy under another name.
    pub builtin: bool,
}

/// A skill found at a path the user picked, before anything is installed.
#[derive(Debug, Clone, Serialize)]
pub struct Incoming {
    /// Position in the list; the answer for this skill refers to it.
    pub key: usize,
    pub name: String,
    pub title: String,
    pub description: String,
    /// The file or folder it was found in.
    pub from: String,
    pub existing: Option<Existing>,
    /// A name that is still free, offered when the skill is added next to the existing one.
    pub suggestion: String,
    #[serde(skip)]
    origin: Origin,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Action {
    /// Install a skill whose name is free.
    Add,
    /// Put it in the place of the installed skill with the same name.
    Replace,
    /// Install it next to the existing one, under `name`.
    Rename,
    Skip,
}

/// What to do with one incoming skill.
#[derive(Debug, Clone, Deserialize)]
pub struct Choice {
    pub key: usize,
    pub action: Action,
    #[serde(default)]
    pub name: Option<String>,
}

impl SkillLibrary {
    /// List the skills a path holds without installing anything: a package file, a skill
    /// folder, or a folder with skills or packages inside it (three levels deep at most).
    /// Each one says whether a skill of the same name is already installed.
    pub fn find_skills(&self, path: &Path) -> Result<Vec<Incoming>> {
        let label = |p: &Path| p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
        let mut raw: Vec<(Origin, String, String)> = Vec::new(); // origin, SKILL.md text, where it was found
        let mut problem: Option<Error> = None;
        if std::fs::metadata(path)?.is_file() {
            let mut package = open_package(path)?;
            for root in package.roots.clone() {
                raw.push((Origin::Package { file: path.to_path_buf(), root: root.clone() }, package.skill_md(&root), label(path)));
            }
        } else if path.join("SKILL.md").is_file() {
            raw.push((Origin::Folder(path.to_path_buf()), std::fs::read_to_string(path.join("SKILL.md")).unwrap_or_default(), label(path)));
        } else {
            find_inside(path, 0, &mut raw, &mut problem);
        }
        if raw.is_empty() {
            return Err(problem.unwrap_or_else(|| Error::msg(NOT_A_SKILL)));
        }

        let installed = self.list()?;
        let mut taken: Vec<String> = installed.iter().flat_map(|s| [s.id.clone(), slugify(&s.title)]).collect();
        let mut out = Vec::new();
        for (key, (origin, text, from)) in raw.into_iter().enumerate() {
            let parsed = parse_skill_md(&text);
            let fallback = match &origin {
                Origin::Folder(dir) => label(dir),
                Origin::Package { file, root } => {
                    let folder = root.trim_end_matches('/').rsplit('/').next().unwrap_or("").to_string();
                    if folder.is_empty() {
                        file.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default()
                    } else {
                        folder
                    }
                }
            };
            let name = [parsed.name.as_str(), fallback.as_str(), "skill"].into_iter().find(|n| !slugify(n).is_empty()).unwrap_or("skill").to_string();
            let described = Self::info_from(&slugify(&name), &text, SkillSource::Local, Vec::new(), true);
            let title = if parsed.name.is_empty() && !parsed.metadata.contains_key("studio-title") { humanize(&name) } else { described.title };
            let id = slugify(&name);
            let existing = installed
                .iter()
                .find(|s| s.id == id || s.name.eq_ignore_ascii_case(&name) || s.title.eq_ignore_ascii_case(&title))
                .map(|s| Existing { id: s.id.clone(), title: s.title.clone(), builtin: matches!(s.source, SkillSource::Builtin) });
            let mut n = 2;
            let mut suggestion = format!("{title} {n}");
            while taken.contains(&slugify(&suggestion)) {
                n += 1;
                suggestion = format!("{title} {n}");
            }
            taken.push(slugify(&suggestion));
            out.push(Incoming { key, name, title, description: described.description, from, existing, suggestion, origin });
        }
        Ok(out)
    }

    /// Install found skills. A skill whose name is taken needs a choice: replace the
    /// installed one, add it under another name, or skip it.
    pub fn install_found(&self, found: &[Incoming], choices: &[Choice]) -> Result<Vec<SkillInfo>> {
        // Refuse the whole request before touching anything when an answer is missing.
        for item in found {
            let action = choices.iter().find(|c| c.key == item.key).map(|c| c.action);
            match (&item.existing, action) {
                (Some(_), None | Some(Action::Add)) => {
                    return Err(Error::msg(format!(
                        "\"{}\" is already in your skills. Choose to replace it or to add it under another name.",
                        item.title
                    )));
                }
                (Some(existing), Some(Action::Replace)) if existing.builtin => {
                    return Err(Error::msg(format!(
                        "\"{}\" is built into the Studio and cannot be replaced. Add the new one under another name.",
                        existing.title
                    )));
                }
                (None, Some(Action::Replace)) => return Err(Error::msg(format!("There is no \"{}\" to replace.", item.title))),
                _ => {}
            }
        }
        let mut budget = CopyBudget { files: 0, bytes: 0 };
        let mut added = Vec::new();
        for item in found {
            let choice = choices.iter().find(|c| c.key == item.key);
            let (id, title) = match choice.map(|c| c.action).unwrap_or(Action::Add) {
                Action::Skip => continue,
                Action::Replace => (item.existing.as_ref().map(|e| e.id.clone()).unwrap_or_default(), None),
                Action::Rename => {
                    let typed = choice.and_then(|c| c.name.as_deref()).map(str::trim).filter(|n| !n.is_empty()).unwrap_or(&item.suggestion);
                    let title = crate::util::truncate_chars(typed, 80);
                    if slugify(&title).is_empty() {
                        return Err(Error::msg("Give the skill a name with letters or digits in it."));
                    }
                    (self.fresh_id(&title, None), Some(title))
                }
                Action::Add => (self.fresh_id(&item.name, None), None),
            };
            self.place(&item.origin, &id, &mut budget)?;
            let mut state = self.state();
            match title {
                Some(t) => state.titles.insert(id.clone(), t),
                None => state.titles.remove(&id),
            };
            self.save_state(&state)?;
            added.push(self.get(&id)?);
        }
        Ok(added)
    }

    /// Put a skill's files at `skills/<id>`, replacing what is there. The new files are
    /// complete on disk before the old ones go, so a failure leaves the old skill intact.
    fn place(&self, origin: &Origin, id: &str, budget: &mut CopyBudget) -> Result<()> {
        let staging = self.dirs.skills().join(format!(".incoming-{}", crate::util::random_hex(4)));
        let filled = match origin {
            Origin::Folder(dir) => copy_tree(dir, &staging, 0, budget),
            Origin::Package { file, root } => open_package(file).and_then(|mut package| package.extract(root, &staging, budget)),
        };
        let filled =
            filled
                .and_then(|()| if staging.join("SKILL.md").is_file() { Ok(()) } else { Err(Error::msg("The skill's SKILL.md could not be read.")) });
        if let Err(e) = filled {
            let _ = std::fs::remove_dir_all(&staging);
            return Err(e);
        }
        let dest = self.user_dir(id)?;
        if dest.exists() {
            let old = self.dirs.skills().join(format!(".old-{}", crate::util::random_hex(4)));
            std::fs::rename(&dest, &old)?;
            if let Err(e) = std::fs::rename(&staging, &dest) {
                let _ = std::fs::rename(&old, &dest);
                let _ = std::fs::remove_dir_all(&staging);
                return Err(e.into());
            }
            let _ = std::fs::remove_dir_all(&old);
        } else {
            std::fs::rename(&staging, &dest)?;
        }
        self.write_source(id, &SkillSource::Local)
    }

    /// Install every skill a path holds, each under a free name (no questions asked).
    pub fn import_path(&self, path: &Path) -> Result<Vec<SkillInfo>> {
        let mut found = self.find_skills(path)?;
        for item in &mut found {
            item.existing = None; // a taken name simply gets a number added
        }
        self.install_found(&found, &[])
    }

    /// Install every skill found in a `.skill` or `.zip` package, each under a free name.
    pub fn import_archive(&self, file: &Path) -> Result<Vec<SkillInfo>> {
        if !std::fs::metadata(file)?.is_file() {
            return Err(not_a_package());
        }
        self.import_path(file)
    }
}

impl SkillLibrary {
    /// Unpack the bundled collection next to the library for as long as `work` needs the file.
    fn with_collection<T>(&self, work: impl FnOnce(&Path) -> Result<T>) -> Result<T> {
        let file = self.dirs.root().join(".explainer-video.zip");
        std::fs::write(&file, COLLECTION)?;
        let out = work(&file);
        let _ = std::fs::remove_file(&file);
        out
    }

    pub fn collection_status(&self) -> Result<CollectionStatus> {
        let found = self.with_collection(|file| self.find_skills(file))?;
        Ok(CollectionStatus { total: found.len(), installed: found.iter().filter(|i| i.existing.is_some()).count() })
    }

    /// Add every skill of the collection that is not in the library yet.
    pub fn collection_add(&self) -> Result<CollectionStatus> {
        self.with_collection(|file| {
            let missing: Vec<Incoming> = self.find_skills(file)?.into_iter().filter(|i| i.existing.is_none()).collect();
            self.install_found(&missing, &[]).map(|_| ())
        })?;
        self.collection_status()
    }

    /// Remove every skill that came from the collection. Returns how many went.
    pub fn collection_remove(&self) -> Result<usize> {
        let mut gone = 0;
        for skill in self.list()? {
            if skill.id.starts_with(COLLECTION_PREFIX) && self.remove(&skill.id).is_ok() {
                gone += 1;
            }
        }
        Ok(gone)
    }

    /// The first time the app runs with a library, add the collection. After that the library
    /// is left as the person keeps it, so anything they delete stays deleted.
    pub fn collection_first_run(&self) -> Result<bool> {
        let mark = self.dirs.root().join(COLLECTION_MARK);
        if mark.exists() {
            return Ok(false);
        }
        self.collection_add()?;
        std::fs::write(mark, b"added")?;
        Ok(true)
    }
}

/// Look through a folder for skill folders and packages.
fn find_inside(dir: &Path, depth: usize, raw: &mut Vec<(Origin, String, String)>, problem: &mut Option<Error>) {
    let Ok(read) = std::fs::read_dir(dir) else { return };
    let mut entries: Vec<_> = read.flatten().collect();
    entries.sort_by_key(|e| e.file_name());
    for entry in entries {
        if raw.len() >= MAX_SKILLS {
            return;
        }
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        let Ok(kind) = entry.file_type() else { continue };
        if kind.is_dir() {
            if name.starts_with('.') || name == "node_modules" || name == "__MACOSX" {
                continue;
            }
            if path.join("SKILL.md").is_file() {
                raw.push((Origin::Folder(path.clone()), std::fs::read_to_string(path.join("SKILL.md")).unwrap_or_default(), name));
            } else if depth < 2 {
                find_inside(&path, depth + 1, raw, problem);
            }
        } else if kind.is_file() && is_package(&path) {
            match open_package(&path) {
                Ok(mut package) => {
                    for root in package.roots.clone() {
                        raw.push((Origin::Package { file: path.clone(), root: root.clone() }, package.skill_md(&root), name.clone()));
                    }
                }
                // An ordinary zip that is no skill is not worth reporting; a .skill that fails is.
                Err(e) if name.to_lowercase().ends_with(".skill") && problem.is_none() => *problem = Some(Error::msg(format!("{name}: {e}"))),
                Err(_) => {}
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn lib() -> (tempfile::TempDir, SkillLibrary) {
        let dir = tempfile::tempdir().unwrap();
        let dirs = DataDirs::new(dir.path()).unwrap();
        (dir, SkillLibrary::new(dirs))
    }

    #[test]
    fn the_bundled_collection_joins_the_library_once() {
        let (_dir, lib) = lib();
        let before = lib.collection_status().unwrap();
        assert_eq!((before.total, before.installed), (133, 0));
        assert!(lib.collection_first_run().unwrap());
        let list = lib.list().unwrap();
        let added: Vec<_> = list.iter().filter(|s| s.id.starts_with(COLLECTION_PREFIX)).collect();
        assert_eq!(added.len(), 133);
        assert_eq!(added.iter().filter(|s| s.kind == crate::skills::SkillKind::Style).count(), 132);
        assert!(added.iter().all(|s| !s.native && !s.title.is_empty() && s.description.len() > 20));
        assert_eq!(lib.collection_status().unwrap().installed, 133);
        // Removing them is respected: the first-run step does not bring them back.
        assert_eq!(lib.collection_remove().unwrap(), 133);
        assert!(!lib.collection_first_run().unwrap());
        assert_eq!(lib.collection_status().unwrap().installed, 0);
        assert_eq!(lib.collection_add().unwrap().installed, 133);
    }

    const SKILL: &str = "---\nname: blocky-story\ndescription: Story shorts with blocky characters, rendered with Remotion (npm run build).\n---\n\n# Blocky story\n\nBody.\n";

    /// A zip written by hand (stored, no compression) so the test needs no zip writer.
    fn zip_of(files: &[(&str, &[u8])]) -> Vec<u8> {
        fn crc32(data: &[u8]) -> u32 {
            let mut crc = !0u32;
            for &b in data {
                crc ^= b as u32;
                for _ in 0..8 {
                    crc = if crc & 1 != 0 { (crc >> 1) ^ 0xEDB8_8320 } else { crc >> 1 };
                }
            }
            !crc
        }
        let (mut out, mut central) = (Vec::new(), Vec::new());
        for (name, data) in files {
            let offset = out.len() as u32;
            let crc = crc32(data);
            let header = |sig: u32, extra: &[u8], buf: &mut Vec<u8>, tail: &[u8]| {
                buf.extend_from_slice(&sig.to_le_bytes());
                buf.extend_from_slice(extra);
                for v in [20u16, 0, 0, 0, 0x21] {
                    buf.extend_from_slice(&v.to_le_bytes()); // version, flags, method, time, date
                }
                buf.extend_from_slice(&crc.to_le_bytes());
                buf.extend_from_slice(&(data.len() as u32).to_le_bytes());
                buf.extend_from_slice(&(data.len() as u32).to_le_bytes());
                buf.extend_from_slice(&(name.len() as u16).to_le_bytes());
                buf.extend_from_slice(&0u16.to_le_bytes());
                buf.extend_from_slice(tail);
                buf.extend_from_slice(name.as_bytes());
            };
            header(0x0403_4b50, &[], &mut out, &[]);
            out.extend_from_slice(data);
            let mut tail = Vec::new();
            for v in [0u16, 0, 0] {
                tail.extend_from_slice(&v.to_le_bytes()); // comment length, disk, internal attributes
            }
            tail.extend_from_slice(&0u32.to_le_bytes());
            tail.extend_from_slice(&offset.to_le_bytes());
            header(0x0201_4b50, &20u16.to_le_bytes(), &mut central, &tail);
        }
        let start = out.len() as u32;
        out.extend_from_slice(&central);
        out.extend_from_slice(&0x0605_4b50u32.to_le_bytes());
        for v in [0u16, 0, files.len() as u16, files.len() as u16] {
            out.extend_from_slice(&v.to_le_bytes());
        }
        out.extend_from_slice(&(central.len() as u32).to_le_bytes());
        out.extend_from_slice(&start.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out
    }

    fn write(path: &Path, bytes: &[u8]) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::File::create(path).unwrap().write_all(bytes).unwrap();
    }

    #[test]
    fn installs_a_skill_package_with_its_folders_and_leaves_the_junk_out() {
        let (tmp, lib) = lib();
        let package = tmp.path().join("blocky-3d-story-video.skill");
        write(
            &package,
            &zip_of(&[
                ("blocky-story/SKILL.md", SKILL.as_bytes()),
                ("blocky-story/references/script-rules.md", b"# Rules\nOne idea per sentence."),
                ("blocky-story/template/sfx/pop.wav", b"RIFF....WAVE"),
                ("blocky-story/template/node_modules/x/index.js", b"junk"),
                ("__MACOSX/blocky-story/._SKILL.md", b"junk"),
                ("blocky-story/../../escape.txt", b"nope"),
                ("/absolute.txt", b"nope"),
            ]),
        );
        let added = lib.import_archive(&package).unwrap();
        assert_eq!(added.len(), 1);
        let skill = &added[0];
        assert_eq!((skill.id.as_str(), skill.name.as_str()), ("blocky-story", "blocky-story"));
        assert_eq!(skill.source, SkillSource::Local);
        assert_eq!(skill.files, ["SKILL.md", "references/script-rules.md", "template/sfx/pop.wav"]);
        assert_eq!(skill.needs, ["node"]);
        assert!(lib.prompt_block(&["blocky-story".into()]).unwrap().contains("One idea per sentence."));
        assert!(!tmp.path().join("escape.txt").exists() && !tmp.path().join("skills").join("escape.txt").exists());
        // Nothing is left half-unpacked, and a second import gets its own folder.
        assert!(std::fs::read_dir(tmp.path().join("skills")).unwrap().flatten().all(|e| !e.file_name().to_string_lossy().starts_with('.')));
        assert_eq!(lib.import_archive(&package).unwrap()[0].id, "blocky-story-2");
    }

    #[test]
    fn a_package_can_hold_one_bare_skill_or_several() {
        let (tmp, lib) = lib();
        let bare = tmp.path().join("My Hooks.zip");
        write(&bare, &zip_of(&[("SKILL.md", b"# Hooks\nNo frontmatter at all."), ("notes.md", b"x")]));
        // Without frontmatter the name comes from the first heading.
        assert_eq!(lib.import_archive(&bare).unwrap()[0].id, "hooks");

        let many = tmp.path().join("pack.zip");
        write(
            &many,
            &zip_of(&[
                ("pack/a/SKILL.md", b"---\nname: alpha\n---\nA"),
                ("pack/b/SKILL.md", b"---\nname: beta\n---\nB"),
                ("pack/b/examples/SKILL.md", b"an example inside beta"),
            ]),
        );
        let ids: Vec<String> = lib.import_archive(&many).unwrap().into_iter().map(|s| s.id).collect();
        assert_eq!(ids, ["alpha", "beta"]);
        assert!(lib.get("beta").unwrap().files.contains(&"examples/SKILL.md".to_string()));

        let none = tmp.path().join("photos.zip");
        write(&none, &zip_of(&[("a.txt", b"x")]));
        assert!(lib.import_archive(&none).unwrap_err().to_string().contains("no SKILL.md"));
        let junk = tmp.path().join("broken.skill");
        write(&junk, b"this is not a zip file");
        assert!(lib.import_archive(&junk).unwrap_err().to_string().contains("not a .skill or .zip"));
    }

    #[test]
    fn a_folder_is_searched_for_skills_and_packages() {
        let (tmp, lib) = lib();
        // The shape of a downloaded skill: the package next to a readme and extra files.
        let download = tmp.path().join("blocky-3d-story-video");
        write(&download.join("README.txt"), b"install the .skill file");
        write(&download.join("extra-sounds/rain.wav"), b"RIFF");
        write(&download.join("blocky-3d-story-video.skill"), &zip_of(&[("blocky-story/SKILL.md", SKILL.as_bytes())]));
        assert_eq!(lib.import_path(&download).unwrap()[0].id, "blocky-story");

        // A folder of skill folders, as in a cloned repository.
        let repo = tmp.path().join("repo");
        write(&repo.join("skills/one/SKILL.md"), b"---\nname: one\n---\n1");
        write(&repo.join("skills/two/SKILL.md"), b"---\nname: two\n---\n2");
        write(&repo.join("node_modules/pkg/SKILL.md"), b"---\nname: not-me\n---\n");
        write(&repo.join("a/b/c/d/SKILL.md"), b"---\nname: too-deep\n---\n");
        let ids: Vec<String> = lib.import_path(&repo).unwrap().into_iter().map(|s| s.id).collect();
        assert_eq!(ids, ["one", "two"]);

        // One skill folder, and a single package file, both through the same door.
        assert_eq!(lib.import_path(&repo.join("skills/one")).unwrap()[0].id, "one-2");
        assert_eq!(lib.import_path(&download.join("blocky-3d-story-video.skill")).unwrap()[0].id, "blocky-story-2");

        let empty = tmp.path().join("empty");
        write(&empty.join("notes.txt"), b"x");
        assert!(lib.import_path(&empty).unwrap_err().to_string().contains("No skill was found"));
        let bad = tmp.path().join("bad");
        write(&bad.join("broken.skill"), b"not a zip");
        assert!(lib.import_path(&bad).unwrap_err().to_string().starts_with("broken.skill:"));
    }

    /// Runs against a real package when `REELWRIGHT_TEST_PACKAGE` points at one.
    #[test]
    #[ignore]
    fn imports_a_real_package() {
        let Ok(path) = std::env::var("REELWRIGHT_TEST_PACKAGE") else { return };
        let (_tmp, lib) = lib();
        let found = lib.find_skills(Path::new(&path)).unwrap();
        for f in &found {
            println!("found: {} | {} | from {} | existing {:?}", f.name, f.title, f.from, f.existing);
        }
        let added = lib.install_found(&found, &[]).unwrap();
        for s in &added {
            println!("installed: id={} kind={:?} files={} needs={:?} chars={}", s.id, s.kind, s.files.len(), s.needs, s.chars);
            println!("  first files: {:?}", &s.files[..s.files.len().min(8)]);
            let block = lib.prompt_block(std::slice::from_ref(&s.id)).unwrap();
            println!("  text given to Claude: {} characters", block.chars().count());
        }
        assert!(!added.is_empty());
        let again = lib.find_skills(Path::new(&path)).unwrap();
        assert!(again.iter().all(|f| f.existing.is_some()), "a second look must report every skill as already installed");
    }

    #[test]
    fn a_taken_name_needs_an_answer_replace_rename_or_skip() {
        let (tmp, lib) = lib();
        let v1 = tmp.path().join("v1.skill");
        write(&v1, &zip_of(&[("blocky-story/SKILL.md", SKILL.as_bytes()), ("blocky-story/old-notes.md", b"old")]));
        let v2 = tmp.path().join("v2.skill");
        let newer = SKILL.replace("Body.", "Second edition.");
        write(&v2, &zip_of(&[("blocky-story/SKILL.md", newer.as_bytes()), ("blocky-story/new-notes.md", b"new")]));

        let first = lib.find_skills(&v1).unwrap();
        assert!(first[0].existing.is_none() && first[0].title == "Blocky story" && first[0].from == "v1.skill");
        lib.install_found(&first, &[]).unwrap();
        lib.set_enabled("blocky-story", false).unwrap();

        // The same name again: nothing happens without an answer.
        let again = lib.find_skills(&v2).unwrap();
        assert_eq!(again[0].existing, Some(Existing { id: "blocky-story".into(), title: "Blocky story".into(), builtin: false }));
        assert_eq!(again[0].suggestion, "Blocky story 2");
        let refused = lib.install_found(&again, &[]).unwrap_err().to_string();
        assert!(refused.contains("already in your skills"), "{refused}");
        assert_eq!(lib.get("blocky-story").unwrap().files, ["SKILL.md", "old-notes.md"]);

        // Skip leaves everything as it was.
        assert!(lib.install_found(&again, &[Choice { key: 0, action: Action::Skip, name: None }]).unwrap().is_empty());

        // Rename keeps both, under the name the user typed.
        let copy = lib.install_found(&again, &[Choice { key: 0, action: Action::Rename, name: Some("  Blocky story (new)  ".into()) }]).unwrap();
        assert_eq!((copy[0].id.as_str(), copy[0].title.as_str(), copy[0].name.as_str()), ("blocky-story-new", "Blocky story (new)", "blocky-story"));
        assert_eq!(lib.get("blocky-story").unwrap().files, ["SKILL.md", "old-notes.md"]);
        // Without a typed name the suggestion is used, and it moves on once taken.
        let auto = lib.install_found(&again, &[Choice { key: 0, action: Action::Rename, name: None }]).unwrap();
        assert_eq!(auto[0].title, "Blocky story 2");
        assert_eq!(lib.find_skills(&v2).unwrap()[0].suggestion, "Blocky story 3");

        // Replace swaps the files in place and keeps the skill's place and switch.
        let replaced = lib.install_found(&again, &[Choice { key: 0, action: Action::Replace, name: None }]).unwrap();
        assert_eq!(replaced[0].id, "blocky-story");
        assert_eq!(replaced[0].files, ["SKILL.md", "new-notes.md"]);
        assert!(!replaced[0].enabled, "replacing keeps the skill switched off");
        assert!(lib.read_file("blocky-story", None).unwrap().contains("Second edition."));
        assert!(std::fs::read_dir(tmp.path().join("skills")).unwrap().flatten().all(|e| !e.file_name().to_string_lossy().starts_with('.')));

        // A built-in skill cannot be replaced, only joined by a copy.
        let clash = tmp.path().join("clash.zip");
        write(&clash, &zip_of(&[("SKILL.md", b"---\nname: style-explainer\ndescription: Mine.\n---\nMy own explainer.")]));
        let found = lib.find_skills(&clash).unwrap();
        assert!(found[0].existing.as_ref().unwrap().builtin);
        assert!(lib
            .install_found(&found, &[Choice { key: 0, action: Action::Replace, name: None }])
            .unwrap_err()
            .to_string()
            .contains("cannot be replaced"));
        let mine = lib.install_found(&found, &[Choice { key: 0, action: Action::Rename, name: Some("My explainer".into()) }]).unwrap();
        assert_eq!((mine[0].id.as_str(), mine[0].title.as_str()), ("my-explainer", "My explainer"));
        assert_eq!(lib.get("style-explainer").unwrap().source, SkillSource::Builtin);

        // Deleting a renamed skill frees its name again.
        lib.remove("my-explainer").unwrap();
        assert!(lib.get("my-explainer").is_err());
        let back = lib
            .install_found(&lib.find_skills(&clash).unwrap(), &[Choice { key: 0, action: Action::Rename, name: Some("My explainer".into()) }])
            .unwrap();
        assert_eq!((back[0].id.as_str(), back[0].title.as_str()), ("my-explainer", "My explainer"));
    }

    #[test]
    fn any_skill_can_be_deleted_and_built_in_ones_come_back() {
        let (tmp, lib) = lib();
        let package = tmp.path().join("x.skill");
        write(&package, &zip_of(&[("x/SKILL.md", SKILL.as_bytes())]));
        lib.import_archive(&package).unwrap();
        lib.set_enabled("blocky-story", false).unwrap();
        lib.remove("blocky-story").unwrap();
        assert!(lib.get("blocky-story").is_err() && !tmp.path().join("skills/blocky-story").exists());
        assert!(matches!(lib.remove("blocky-story"), Err(Error::NotFound(_))));

        let before = lib.list().unwrap().len();
        lib.remove("style-news-flash").unwrap();
        lib.remove("craft-post-details").unwrap();
        assert_eq!(lib.list().unwrap().len(), before - 2);
        assert!(lib.get("style-news-flash").is_err());
        assert!(matches!(lib.remove("style-news-flash"), Err(Error::NotFound(_))));
        assert_eq!(lib.removed_builtins().iter().map(|s| s.id.as_str()).collect::<Vec<_>>(), ["style-news-flash", "craft-post-details"]);
        assert!(lib.remove(RUNTIME_SKILL).unwrap_err().to_string().contains("needs this skill"));

        assert_eq!(lib.restore_builtins().unwrap(), 2);
        assert_eq!(lib.list().unwrap().len(), before);
        assert!(lib.get("style-news-flash").unwrap().enabled && lib.removed_builtins().is_empty());
    }
}
