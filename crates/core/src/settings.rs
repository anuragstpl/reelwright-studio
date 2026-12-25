//! Non-secret settings, kept in `settings.json`. Secrets live in [`crate::secrets`].

use crate::paths::DataDirs;
use crate::secrets::Secrets;
use crate::util::{new_id, now_secs, write_atomic};
use crate::{Error, Result};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// A named Claude API key. The key itself is in the credential store under
/// `claude-key:<id>`; only a short hint is kept here so the UI can tell keys apart.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct KeyProfile {
    pub id: String,
    pub label: String,
    /// Last four characters of the key.
    pub hint: String,
    pub created_at: u64,
}

/// A social account the user connected.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct Account {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub handle: Option<String>,
    #[serde(default)]
    pub connected_at: u64,
}

/// Developer-app details and connection state for one platform.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct Connection {
    /// OAuth client id (TikTok calls it "client key", Meta "app id").
    #[serde(default)]
    pub client_id: String,
    /// Loopback port the app listens on for the OAuth redirect.
    #[serde(default)]
    pub redirect_port: u16,
    #[serde(default)]
    pub account: Option<Account>,
    /// When the stored access token stops working (Unix seconds), if known.
    #[serde(default)]
    pub token_expires_at: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct Settings {
    #[serde(default)]
    pub keys: Vec<KeyProfile>,
    #[serde(default)]
    pub active_key: Option<String>,
    #[serde(default)]
    pub default_model: Option<String>,
    /// Full path to ffmpeg when it is not on PATH.
    #[serde(default)]
    pub ffmpeg_path: Option<String>,
    /// Where finished videos are written. Defaults to each project's `renders` folder.
    #[serde(default)]
    pub output_dir: Option<String>,
    #[serde(default)]
    pub connections: BTreeMap<String, Connection>,
    /// Region of the Azure Speech resource, such as `southeastasia`. The keys of the voice
    /// services are secrets and live in the credential store.
    #[serde(default)]
    pub azure_region: String,
}

fn key_secret_name(id: &str) -> String {
    format!("claude-key:{id}")
}

impl Settings {
    pub fn load(dirs: &DataDirs) -> Self {
        std::fs::read(dirs.settings_file()).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
    }

    pub fn save(&self, dirs: &DataDirs) -> Result<()> {
        write_atomic(&dirs.settings_file(), &serde_json::to_vec_pretty(self)?)
    }

    /// Store a new Claude key. The first key added becomes the active one.
    pub fn add_key(&mut self, secrets: &Secrets, label: &str, key: &str) -> Result<KeyProfile> {
        let key = key.trim();
        if key.len() < 20 || key.chars().any(char::is_whitespace) {
            return Err(Error::msg("That does not look like a Claude API key."));
        }
        let hint: String = key.chars().rev().take(4).collect::<Vec<_>>().into_iter().rev().collect();
        let label = label.trim();
        let profile = KeyProfile {
            id: new_id("key"),
            label: if label.is_empty() { format!("Key ending {hint}") } else { label.to_string() },
            hint,
            created_at: now_secs(),
        };
        secrets.set(&key_secret_name(&profile.id), key)?;
        self.keys.push(profile.clone());
        if self.active_key.is_none() {
            self.active_key = Some(profile.id.clone());
        }
        Ok(profile)
    }

    pub fn remove_key(&mut self, secrets: &Secrets, id: &str) -> Result<()> {
        secrets.delete(&key_secret_name(id))?;
        self.keys.retain(|k| k.id != id);
        if self.active_key.as_deref() == Some(id) {
            self.active_key = self.keys.first().map(|k| k.id.clone());
        }
        Ok(())
    }

    pub fn set_active_key(&mut self, id: &str) -> Result<()> {
        if !self.keys.iter().any(|k| k.id == id) {
            return Err(Error::NotFound(format!("key {id}")));
        }
        self.active_key = Some(id.to_string());
        Ok(())
    }

    /// The secret for one key profile, or for the active profile when `id` is `None`.
    pub fn key_secret(&self, secrets: &Secrets, id: Option<&str>) -> Result<String> {
        let id = id.or(self.active_key.as_deref()).ok_or_else(|| Error::msg("Add a Claude API key in Settings first."))?;
        secrets.require(&key_secret_name(id), "The Claude API key")
    }

    pub fn connection(&self, platform: &str) -> Connection {
        self.connections.get(platform).cloned().unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn key_profiles_keep_the_secret_out_of_the_settings_file() {
        let dir = tempfile::tempdir().unwrap();
        let dirs = DataDirs::new(dir.path()).unwrap();
        let secrets = Secrets::memory();
        let mut s = Settings::load(&dirs);
        assert!(s.key_secret(&secrets, None).is_err());

        let a = s.add_key(&secrets, "Main", "sk-ant-api03-AAAAAAAAAAAAAAAAAAAA-wxyz").unwrap();
        let b = s.add_key(&secrets, "", "sk-ant-api03-BBBBBBBBBBBBBBBBBBBB-1234").unwrap();
        assert_eq!(a.hint, "wxyz");
        assert_eq!(b.label, "Key ending 1234");
        assert_eq!(s.active_key.as_deref(), Some(a.id.as_str()));
        s.save(&dirs).unwrap();

        let on_disk = std::fs::read_to_string(dirs.settings_file()).unwrap();
        assert!(!on_disk.contains("AAAAAAAA"), "secret leaked into settings.json");
        assert_eq!(Settings::load(&dirs), s);

        assert!(s.key_secret(&secrets, None).unwrap().ends_with("wxyz"));
        s.set_active_key(&b.id).unwrap();
        assert!(s.key_secret(&secrets, None).unwrap().ends_with("1234"));
        s.remove_key(&secrets, &b.id).unwrap();
        assert_eq!(s.active_key.as_deref(), Some(a.id.as_str()));
        assert!(s.key_secret(&secrets, Some(&b.id)).is_err());
        assert!(s.add_key(&secrets, "bad", "short").is_err());
        assert!(s.set_active_key("nope").is_err());
    }
}
