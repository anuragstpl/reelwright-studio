//! The interface and the app's configuration have to agree on a few things that no compiler
//! checks. These tests read both and compare.

use base64::Engine;
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};

fn root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

/// The preview frame starts from one inline script, `ui/player/boot.js`. The content
/// security policy allows inline script only by hash, so the hash in `tauri.conf.json` must
/// be the hash of that file (trimmed, exactly as `ui/js/player.js` writes it into the frame).
#[test]
fn the_player_start_up_script_matches_the_hash_in_the_content_security_policy() {
    let boot = std::fs::read_to_string(root().join("ui/player/boot.js")).unwrap();
    let boot = boot.trim();
    assert!(!boot.contains('\n'), "boot.js must stay on one line, so that line endings cannot change its hash");
    assert!(!boot.contains("</") && !boot.contains("<!--"), "boot.js is written into a <script> element as it is");

    let hash = base64::engine::general_purpose::STANDARD.encode(Sha256::digest(boot.as_bytes()));
    let conf: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(root().join("src-tauri/tauri.conf.json")).unwrap()).unwrap();
    let csp = conf["app"]["security"]["csp"].as_str().expect("app.security.csp");
    let script_src = csp.split(';').map(str::trim).find(|d| d.starts_with("script-src")).expect("a script-src directive");

    assert!(script_src.contains(&format!("'sha256-{hash}'")), "boot.js changed: put 'sha256-{hash}' into script-src in src-tauri/tauri.conf.json");
    assert!(!script_src.contains("'unsafe-inline'"), "inline script must stay limited to the hashed start-up script");
}
