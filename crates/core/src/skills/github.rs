//! Install skills straight from GitHub.
//!
//! The Studio downloads the repository archive once, lists every folder that contains a
//! `SKILL.md`, and unpacks only the folders the user picks. Nothing in the archive is
//! executed. Links, absolute paths and `..` segments are skipped while unpacking.

use super::{parse_skill_md, safe_join, SkillInfo, SkillLibrary, SkillSource};
use crate::paths::DataDirs;
use crate::{Error, Result};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::io::Read;
use std::path::{Path, PathBuf};
use tokio::io::AsyncWriteExt;
use tokio_util::sync::CancellationToken;

const MAX_ARCHIVE: u64 = 600 * 1024 * 1024;
const MAX_SKILL_BYTES: u64 = 150 * 1024 * 1024;
const MAX_SKILL_FILES: usize = 3000;

/// `owner/repo`, optionally narrowed to a folder and pinned to a branch, tag or commit.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RepoSpec {
    pub owner: String,
    pub repo: String,
    /// Folder inside the repository, without leading or trailing slash. Empty = whole repo.
    pub path: String,
    /// Branch, tag or commit. `None` = the default branch.
    pub reference: Option<String>,
}

fn valid_name(s: &str) -> bool {
    !s.is_empty() && s.len() <= 100 && s != "." && s != ".." && s.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

fn clean_path(p: &str) -> Result<String> {
    let mut parts = Vec::new();
    for part in p.replace('\\', "/").split('/') {
        match part {
            "" | "." => {}
            ".." => return Err(Error::msg("The path cannot contain '..'.")),
            x => parts.push(x.to_string()),
        }
    }
    Ok(parts.join("/"))
}

impl RepoSpec {
    /// Accepts `owner/repo`, `owner/repo/some/folder`, `owner/repo@ref`,
    /// `https://github.com/owner/repo`, and `https://github.com/owner/repo/tree/<ref>/<folder>`.
    pub fn parse(input: &str) -> Result<Self> {
        let mut s = input.trim().trim_end_matches('/').to_string();
        if s.is_empty() {
            return Err(Error::msg("Enter a GitHub repository, like owner/repo."));
        }
        for prefix in ["https://github.com/", "http://github.com/", "github.com/", "git@github.com:"] {
            if let Some(rest) = s.strip_prefix(prefix) {
                s = rest.to_string();
                break;
            }
        }
        if s.contains("://") {
            return Err(Error::msg("Only github.com repositories are supported."));
        }
        let (mut s, mut reference) = match s.rsplit_once('@') {
            Some((a, r)) if !r.is_empty() && !r.contains('/') => (a.to_string(), Some(r.to_string())),
            _ => (s, None),
        };
        if let Some(i) = s.find('#') {
            s.truncate(i);
        }
        let mut parts = s.split('/').filter(|p| !p.is_empty());
        let owner = parts.next().unwrap_or_default().to_string();
        let repo = parts.next().unwrap_or_default().trim_end_matches(".git").to_string();
        if !valid_name(&owner) || !valid_name(&repo) {
            return Err(Error::msg("That is not a GitHub repository. Use the form owner/repo."));
        }
        let mut rest: Vec<&str> = parts.collect();
        if rest.len() >= 2 && (rest[0] == "tree" || rest[0] == "blob") {
            reference = Some(rest[1].to_string());
            rest.drain(..2);
        }
        if rest.last().is_some_and(|l| l.eq_ignore_ascii_case("SKILL.md")) {
            rest.pop();
        }
        if let Some(r) = &reference {
            if !r.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | '/')) || r.contains("..") {
                return Err(Error::msg("That branch or tag name is not valid."));
            }
        }
        Ok(RepoSpec { owner, repo, path: clean_path(&rest.join("/"))?, reference })
    }

    pub fn slug(&self) -> String {
        format!("{}/{}", self.owner, self.repo)
    }

    fn reference_or_head(&self) -> &str {
        self.reference.as_deref().unwrap_or("HEAD")
    }
}

/// A skill found inside a repository archive.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct RepoSkill {
    /// Folder inside the repository ("" when SKILL.md sits at the root).
    pub path: String,
    pub name: String,
    pub description: String,
    pub license: Option<String>,
    pub files: usize,
    pub bytes: u64,
}

pub struct GithubInstaller {
    http: reqwest::Client,
    dirs: DataDirs,
    /// Archive host; overridden in tests.
    archive_base: String,
}

impl GithubInstaller {
    pub fn new(dirs: DataDirs) -> Result<Self> {
        let http = reqwest::Client::builder()
            .user_agent(concat!("reelwright/", env!("CARGO_PKG_VERSION")))
            .connect_timeout(std::time::Duration::from_secs(20))
            .build()?;
        Ok(Self { http, dirs, archive_base: "https://codeload.github.com".into() })
    }

    pub fn with_archive_base(mut self, base: &str) -> Self {
        self.archive_base = base.trim_end_matches('/').to_string();
        self
    }

    fn cache_file(&self, spec: &RepoSpec) -> PathBuf {
        let r = spec.reference_or_head().replace('/', "_");
        self.dirs.cache().join(format!("gh-{}-{}-{}.tar.gz", spec.owner, spec.repo, r))
    }

    /// Download the repository archive (reused for an hour so scan + install fetch once).
    pub async fn fetch(&self, spec: &RepoSpec, cancel: &CancellationToken) -> Result<PathBuf> {
        let dest = self.cache_file(spec);
        if let Ok(meta) = std::fs::metadata(&dest) {
            let fresh = meta.modified().ok().and_then(|m| m.elapsed().ok()).is_some_and(|age| age.as_secs() < 3600);
            if fresh && meta.len() > 0 {
                return Ok(dest);
            }
        }
        let url = format!("{}/{}/{}/tar.gz/{}", self.archive_base, spec.owner, spec.repo, spec.reference_or_head());
        let resp = self.http.get(&url).send().await?;
        match resp.status().as_u16() {
            200 => {}
            404 => return Err(Error::msg(format!("GitHub has no public repository {} at '{}'.", spec.slug(), spec.reference_or_head()))),
            code => return Err(Error::msg(format!("GitHub answered {code} for {}.", spec.slug()))),
        }
        let tmp = dest.with_extension("part");
        let mut file = tokio::fs::File::create(&tmp).await?;
        let mut stream = resp.bytes_stream();
        let mut total: u64 = 0;
        while let Some(chunk) = stream.next().await {
            if cancel.is_cancelled() {
                drop(file);
                let _ = tokio::fs::remove_file(&tmp).await;
                return Err(Error::Cancelled);
            }
            let chunk = chunk?;
            total += chunk.len() as u64;
            if total > MAX_ARCHIVE {
                drop(file);
                let _ = tokio::fs::remove_file(&tmp).await;
                return Err(Error::msg("That repository is larger than 600 MB; download the skill folder by hand and use Import folder."));
            }
            file.write_all(&chunk).await?;
        }
        file.flush().await?;
        drop(file);
        tokio::fs::rename(&tmp, &dest).await?;
        Ok(dest)
    }

    /// Every skill in the repository (under `spec.path` when one is given).
    pub async fn scan(&self, spec: &RepoSpec, cancel: &CancellationToken) -> Result<Vec<RepoSkill>> {
        let archive = self.fetch(spec, cancel).await?;
        let prefix = spec.path.clone();
        let found = tokio::task::spawn_blocking(move || scan_archive(&archive, &prefix)).await.map_err(|e| Error::msg(e.to_string()))??;
        if found.is_empty() {
            return Err(Error::msg(if spec.path.is_empty() {
                format!("{} has no SKILL.md files.", spec.slug())
            } else {
                format!("No SKILL.md under '{}' in {}.", spec.path, spec.slug())
            }));
        }
        Ok(found)
    }

    /// Unpack the chosen skill folders into the library.
    pub async fn install(&self, spec: &RepoSpec, paths: &[String], library: &SkillLibrary, cancel: &CancellationToken) -> Result<Vec<SkillInfo>> {
        let archive = self.fetch(spec, cancel).await?;
        let mut installed = Vec::new();
        for path in paths {
            let path = clean_path(path)?;
            let source = SkillSource::Github { repo: spec.slug(), path: path.clone(), reference: spec.reference_or_head().to_string() };
            let (archive2, path2, lib2, source2, repo_name) = (archive.clone(), path.clone(), library.clone(), source.clone(), spec.repo.clone());
            let id = tokio::task::spawn_blocking(move || -> Result<String> {
                // Name the folder after the skill itself, falling back to the folder or repo name.
                let meta = scan_archive(&archive2, &path2)?
                    .into_iter()
                    .find(|s| s.path == path2)
                    .ok_or_else(|| Error::NotFound(format!("SKILL.md in '{path2}'")))?;
                let fallback = path2.rsplit('/').next().filter(|s| !s.is_empty()).unwrap_or(&repo_name).to_string();
                let wanted = if meta.name.is_empty() { fallback } else { meta.name };
                let id = lib2.fresh_id(&wanted, Some(&source2));
                let dest = lib2.skills_dir().join(&id);
                let staging = lib2.skills_dir().join(format!(".incoming-{id}"));
                let _ = std::fs::remove_dir_all(&staging);
                match extract_skill(&archive2, &path2, &staging) {
                    Ok(_) => {
                        let _ = std::fs::remove_dir_all(&dest);
                        std::fs::rename(&staging, &dest)?;
                        lib2.write_source(&id, &source2)?;
                        Ok(id)
                    }
                    Err(e) => {
                        let _ = std::fs::remove_dir_all(&staging);
                        Err(e)
                    }
                }
            })
            .await
            .map_err(|e| Error::msg(e.to_string()))??;
            installed.push(library.get(&id)?);
        }
        Ok(installed)
    }
}

fn open_archive(path: &Path) -> Result<tar::Archive<flate2::read::GzDecoder<std::io::BufReader<std::fs::File>>>> {
    let file = std::io::BufReader::new(std::fs::File::open(path)?);
    Ok(tar::Archive::new(flate2::read::GzDecoder::new(file)))
}

/// Path of an archive entry relative to the repository root (GitHub wraps everything in
/// one top-level folder). `None` for anything unsafe or not a plain relative path.
fn repo_relative(entry_path: &Path) -> Option<String> {
    let mut parts = Vec::new();
    for c in entry_path.components() {
        match c {
            std::path::Component::Normal(p) => parts.push(p.to_str()?.to_string()),
            std::path::Component::CurDir => {}
            _ => return None,
        }
    }
    if parts.len() < 2 {
        return None;
    }
    Some(parts[1..].join("/"))
}

fn under(prefix: &str, rel: &str) -> bool {
    prefix.is_empty() || rel == prefix || rel.starts_with(&format!("{prefix}/"))
}

/// List the skills in a downloaded archive. Blocking.
pub fn scan_archive(archive: &Path, prefix: &str) -> Result<Vec<RepoSkill>> {
    let mut skills: BTreeMap<String, RepoSkill> = BTreeMap::new();
    let mut files: Vec<(String, u64)> = Vec::new();
    let mut ar = open_archive(archive)?;
    for entry in ar.entries()? {
        let mut entry = entry?;
        if !entry.header().entry_type().is_file() {
            continue;
        }
        let Some(rel) = repo_relative(&entry.path()?) else { continue };
        if !under(prefix, &rel) {
            continue;
        }
        let size = entry.header().size().unwrap_or(0);
        if rel == "SKILL.md" || rel.ends_with("/SKILL.md") {
            let mut text = String::new();
            entry.by_ref().take(512 * 1024).read_to_string(&mut text).ok();
            let parsed = parse_skill_md(&text);
            let dir = rel.strip_suffix("SKILL.md").unwrap_or("").trim_end_matches('/').to_string();
            let fallback = dir.rsplit('/').next().unwrap_or("").to_string();
            skills.insert(
                dir.clone(),
                RepoSkill {
                    path: dir,
                    name: if parsed.name.is_empty() { fallback } else { parsed.name },
                    description: crate::util::truncate_chars(&parsed.description, 400),
                    license: parsed.license,
                    files: 0,
                    bytes: 0,
                },
            );
        }
        files.push((rel, size));
    }
    // Attribute each file to the deepest skill folder that contains it.
    let dirs: Vec<String> = skills.keys().cloned().collect();
    for (rel, size) in files {
        let owner = dirs.iter().filter(|d| under(d, &rel)).max_by_key(|d| d.len());
        if let Some(d) = owner {
            let s = skills.get_mut(d).unwrap();
            s.files += 1;
            s.bytes += size;
        }
    }
    Ok(skills.into_values().collect())
}

/// Unpack one skill folder from the archive into `dest`. Returns the number of files written.
pub fn extract_skill(archive: &Path, skill_path: &str, dest: &Path) -> Result<usize> {
    std::fs::create_dir_all(dest)?;
    let mut ar = open_archive(archive)?;
    let (mut count, mut bytes, mut has_main) = (0usize, 0u64, false);
    for entry in ar.entries()? {
        let mut entry = entry?;
        if !entry.header().entry_type().is_file() {
            continue; // directories are created on demand; links are never unpacked
        }
        let Some(rel) = repo_relative(&entry.path()?) else { continue };
        if !under(skill_path, &rel) {
            continue;
        }
        let inner = if skill_path.is_empty() { rel.as_str() } else { rel[skill_path.len()..].trim_start_matches('/') };
        if inner.is_empty() || inner.starts_with(".git/") {
            continue;
        }
        let Ok(target) = safe_join(dest, inner) else { continue };
        count += 1;
        bytes += entry.header().size().unwrap_or(0);
        if count > MAX_SKILL_FILES || bytes > MAX_SKILL_BYTES {
            return Err(Error::msg("That skill folder is too large (over 3,000 files or 150 MB)."));
        }
        if let Some(parent) = target.parent() {
            std::fs::create_dir_all(parent)?;
        }
        // A file whose name this system cannot store (Windows forbids some characters) is
        // left out instead of failing the whole install, unless it is SKILL.md itself.
        let mut out = match std::fs::File::create(&target) {
            Ok(f) => f,
            Err(e) if inner == "SKILL.md" => return Err(e.into()),
            Err(_) => {
                count -= 1;
                continue;
            }
        };
        std::io::copy(&mut entry, &mut out)?;
        has_main |= inner == "SKILL.md";
    }
    if !has_main {
        return Err(Error::NotFound(format!("SKILL.md in '{skill_path}'")));
    }
    Ok(count)
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::write::GzEncoder;
    use flate2::Compression;

    #[test]
    fn parses_repo_specs() {
        let p = |s: &str| RepoSpec::parse(s).unwrap();
        assert_eq!(p("remotion-dev/skills"), RepoSpec { owner: "remotion-dev".into(), repo: "skills".into(), path: "".into(), reference: None });
        assert_eq!(p(" https://github.com/anthropics/skills/ ").slug(), "anthropics/skills");
        let t = p("https://github.com/anthropics/skills/tree/main/skills/algorithmic-art");
        assert_eq!((t.path.as_str(), t.reference.as_deref()), ("skills/algorithmic-art", Some("main")));
        let b = p("https://github.com/o/r/blob/v1.2/skills/x/SKILL.md");
        assert_eq!((b.path.as_str(), b.reference.as_deref()), ("skills/x", Some("v1.2")));
        let at = p("owner/repo/skills/hooks@dev");
        assert_eq!((at.path.as_str(), at.reference.as_deref()), ("skills/hooks", Some("dev")));
        assert_eq!(p("git@github.com:owner/repo.git").repo, "repo");
        for bad in ["", "justone", "https://gitlab.com/a/b", "a/b/../../c", "a b/c", "../x/y", "o/r@a..b"] {
            assert!(RepoSpec::parse(bad).is_err(), "{bad:?} should be rejected");
        }
    }

    /// Build an archive shaped like GitHub's, including entries an installer must ignore.
    fn fixture(dir: &Path) -> PathBuf {
        let path = dir.join("repo.tar.gz");
        let gz = GzEncoder::new(std::fs::File::create(&path).unwrap(), Compression::fast());
        let mut tar = tar::Builder::new(gz);
        let mut add = |name: &str, data: &[u8]| {
            let mut h = tar::Header::new_gnu();
            h.set_size(data.len() as u64);
            h.set_mode(0o644);
            h.set_cksum();
            tar.append_data(&mut h, name, data).unwrap();
        };
        add("repo-abc123/README.md", b"readme");
        add("repo-abc123/skills/hooks/SKILL.md", b"---\nname: Viral Hooks\ndescription: Hooks that stop the scroll.\nlicense: MIT\n---\nBody");
        add("repo-abc123/skills/hooks/references/list.md", b"100 hooks");
        add("repo-abc123/skills/hooks/scripts/run.py", b"print('never executed')");
        add("repo-abc123/skills/hooks/nested/SKILL.md", b"---\nname: nested\ndescription: A nested skill.\n---\nN");
        add("repo-abc123/skills/captions/SKILL.md", b"# Captions\n\nBurned-in captions.");
        add("repo-abc123/other/notes.txt", b"not a skill");
        // A link that points outside the skill: must never be unpacked.
        let mut link = tar::Header::new_gnu();
        link.set_entry_type(tar::EntryType::Symlink);
        link.set_size(0);
        tar.append_link(&mut link, "repo-abc123/skills/hooks/evil", "/etc/passwd").unwrap();
        tar.into_inner().unwrap().finish().unwrap();
        path
    }

    #[test]
    fn scans_and_extracts_only_what_is_safe() {
        let dir = tempfile::tempdir().unwrap();
        let archive = fixture(dir.path());

        let all = scan_archive(&archive, "").unwrap();
        let names: Vec<_> = all.iter().map(|s| (s.path.as_str(), s.name.as_str(), s.files)).collect();
        assert_eq!(names, vec![("skills/captions", "Captions", 1), ("skills/hooks", "Viral Hooks", 3), ("skills/hooks/nested", "nested", 1)]);
        assert_eq!(all[1].license.as_deref(), Some("MIT"));
        assert_eq!(scan_archive(&archive, "skills/captions").unwrap().len(), 1);
        assert!(scan_archive(&archive, "skills/cap").unwrap().is_empty(), "prefix must match whole folders");

        let dest = dir.path().join("out");
        let n = extract_skill(&archive, "skills/hooks", &dest).unwrap();
        assert_eq!(n, 4);
        assert!(dest.join("SKILL.md").is_file() && dest.join("references/list.md").is_file());
        assert!(!dest.join("evil").exists(), "links are skipped");
        assert!(!dir.path().join("out/../README.md").exists());
        assert!(extract_skill(&archive, "other", &dir.path().join("o2")).is_err(), "folder without SKILL.md");
    }

    #[tokio::test]
    async fn downloads_scans_and_installs_through_http() {
        use wiremock::matchers::{method, path};
        use wiremock::{Mock, MockServer, ResponseTemplate};

        let dir = tempfile::tempdir().unwrap();
        let archive = std::fs::read(fixture(dir.path())).unwrap();
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/owner/repo/tar.gz/HEAD"))
            .respond_with(ResponseTemplate::new(200).set_body_bytes(archive))
            .expect(1) // scan + install share one download
            .mount(&server)
            .await;
        Mock::given(method("GET")).and(path("/owner/missing/tar.gz/HEAD")).respond_with(ResponseTemplate::new(404)).mount(&server).await;

        let dirs = DataDirs::new(dir.path().join("data")).unwrap();
        let lib = SkillLibrary::new(dirs.clone());
        let gh = GithubInstaller::new(dirs).unwrap().with_archive_base(&server.uri());
        let cancel = CancellationToken::new();
        let spec = RepoSpec::parse("owner/repo").unwrap();

        let found = gh.scan(&spec, &cancel).await.unwrap();
        assert_eq!(found.len(), 3);
        let installed = gh.install(&spec, &["skills/hooks".into(), "skills/captions".into()], &lib, &cancel).await.unwrap();
        assert_eq!(installed.iter().map(|s| s.id.as_str()).collect::<Vec<_>>(), vec!["viral-hooks", "captions"]);
        assert_eq!(installed[0].source, SkillSource::Github { repo: "owner/repo".into(), path: "skills/hooks".into(), reference: "HEAD".into() });
        assert!(installed[0].files.contains(&"scripts/run.py".to_string()));
        assert!(!installed[0].files.iter().any(|f| f.contains("studio-source")));

        // Installing again updates in place instead of creating "viral-hooks-2".
        let again = gh.install(&spec, &["skills/hooks".into()], &lib, &cancel).await.unwrap();
        assert_eq!(again[0].id, "viral-hooks");
        assert_eq!(lib.list().unwrap().iter().filter(|s| s.source != SkillSource::Builtin).count(), 2);

        let err = gh.scan(&RepoSpec::parse("owner/missing").unwrap(), &cancel).await.unwrap_err();
        assert!(err.to_string().contains("no public repository"));
        assert!(gh.install(&spec, &["other".into()], &lib, &cancel).await.is_err());
    }
}
