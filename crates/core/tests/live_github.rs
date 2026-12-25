//! Talks to the real GitHub. Not part of the normal test run:
//!
//!     cargo test -p reelwright-core --test live_github -- --ignored --nocapture

use reelwright_core::paths::DataDirs;
use reelwright_core::skills::github::{GithubInstaller, RepoSpec};
use reelwright_core::skills::{SkillLibrary, SkillSource};
use reelwright_core::CancellationToken;

#[tokio::test]
#[ignore = "needs network access to github.com"]
async fn scans_and_installs_from_real_repositories() {
    let dir = tempfile::tempdir().unwrap();
    let dirs = DataDirs::new(dir.path()).unwrap();
    let library = SkillLibrary::new(dirs.clone());
    let github = GithubInstaller::new(dirs).unwrap();
    let cancel = CancellationToken::new();

    // A whole repository.
    let spec = RepoSpec::parse("vyralcontent/content-skills").unwrap();
    let found = github.scan(&spec, &cancel).await.unwrap();
    println!("{}: {} skills", spec.slug(), found.len());
    for s in &found {
        println!("  {:40} {:3} files  {}", s.path, s.files, s.name);
    }
    let hooks = found.iter().find(|s| s.name == "viral-hooks").expect("viral-hooks in the repository");
    let installed = github.install(&spec, std::slice::from_ref(&hooks.path), &library, &cancel).await.unwrap();
    assert_eq!(installed[0].id, "viral-hooks");
    assert!(matches!(&installed[0].source, SkillSource::Github { repo, .. } if repo == "vyralcontent/content-skills"));
    let block = library.prompt_block(&["viral-hooks".to_string()]).unwrap();
    assert!(block.contains("<skill name=\"viral-hooks\">") && block.len() > 500);
    println!("installed {} ({} files, {} chars in prompt)", installed[0].id, installed[0].files.len(), block.len());

    // A folder link with a branch, as pasted from the browser.
    let folder = RepoSpec::parse("https://github.com/remotion-dev/skills/tree/main/skills/remotion-best-practices").unwrap();
    let one = github.scan(&folder, &cancel).await.unwrap();
    assert_eq!(one.len(), 1, "only the linked folder is listed");
    let got = github.install(&folder, &[one[0].path.clone()], &library, &cancel).await.unwrap();
    println!("installed {} needs {:?}", got[0].id, got[0].needs);
    assert!(got[0].needs.contains(&"node".to_string()), "a Remotion skill is flagged as written for Node");

    // A repository that does not exist.
    let missing = github.scan(&RepoSpec::parse("reelwright-no-such-owner/no-such-repo").unwrap(), &cancel).await;
    assert!(missing.is_err());
}
