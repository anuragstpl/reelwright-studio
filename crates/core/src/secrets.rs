//! Secrets (Claude API keys, OAuth client secrets, access and refresh tokens).
//!
//! They go to the operating system's credential store: Windows Credential Manager,
//! macOS Keychain, or the Secret Service on Linux. They are never written to
//! `settings.json`. Each value is stored as its own entry because Windows caps a
//! single credential at 2,560 bytes.

use crate::{Error, Result};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

pub trait SecretBackend: Send + Sync {
    fn get(&self, key: &str) -> Result<Option<String>>;
    fn set(&self, key: &str, value: &str) -> Result<()>;
    fn delete(&self, key: &str) -> Result<()>;
}

#[derive(Clone)]
pub struct Secrets(Arc<dyn SecretBackend>);

impl Secrets {
    /// OS credential store under the given service name.
    pub fn os(service: &str) -> Self {
        Secrets(Arc::new(KeyringBackend { service: service.to_string() }))
    }
    /// Volatile store, used by tests.
    pub fn memory() -> Self {
        Secrets(Arc::new(MemoryBackend::default()))
    }
    /// Plain JSON file. **Not secure** – only for development on machines without a
    /// credential store (enabled with `REELWRIGHT_INSECURE_FILE_SECRETS=1`).
    pub fn insecure_file(path: impl Into<PathBuf>) -> Self {
        Secrets(Arc::new(FileBackend { path: path.into(), lock: Mutex::new(()) }))
    }
    pub fn get(&self, key: &str) -> Result<Option<String>> {
        self.0.get(key)
    }
    pub fn require(&self, key: &str, what: &str) -> Result<String> {
        self.0.get(key)?.filter(|v| !v.is_empty()).ok_or_else(|| Error::msg(format!("{what} is not set")))
    }
    pub fn set(&self, key: &str, value: &str) -> Result<()> {
        self.0.set(key, value)
    }
    pub fn delete(&self, key: &str) -> Result<()> {
        self.0.delete(key)
    }
}

struct KeyringBackend {
    service: String,
}

impl KeyringBackend {
    fn entry(&self, key: &str) -> Result<keyring::Entry> {
        keyring::Entry::new(&self.service, key).map_err(|e| Error::Secret(e.to_string()))
    }
}

impl SecretBackend for KeyringBackend {
    fn get(&self, key: &str) -> Result<Option<String>> {
        match self.entry(key)?.get_password() {
            Ok(v) => Ok(Some(v)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(Error::Secret(e.to_string())),
        }
    }
    fn set(&self, key: &str, value: &str) -> Result<()> {
        self.entry(key)?.set_password(value).map_err(|e| Error::Secret(e.to_string()))
    }
    fn delete(&self, key: &str) -> Result<()> {
        match self.entry(key)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(Error::Secret(e.to_string())),
        }
    }
}

#[derive(Default)]
struct MemoryBackend(Mutex<HashMap<String, String>>);

impl SecretBackend for MemoryBackend {
    fn get(&self, key: &str) -> Result<Option<String>> {
        Ok(self.0.lock().unwrap().get(key).cloned())
    }
    fn set(&self, key: &str, value: &str) -> Result<()> {
        self.0.lock().unwrap().insert(key.into(), value.into());
        Ok(())
    }
    fn delete(&self, key: &str) -> Result<()> {
        self.0.lock().unwrap().remove(key);
        Ok(())
    }
}

struct FileBackend {
    path: PathBuf,
    lock: Mutex<()>,
}

impl FileBackend {
    fn load(&self) -> HashMap<String, String> {
        std::fs::read(&self.path).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
    }
    fn save(&self, map: &HashMap<String, String>) -> Result<()> {
        crate::util::write_atomic(&self.path, &serde_json::to_vec_pretty(map)?)
    }
}

impl SecretBackend for FileBackend {
    fn get(&self, key: &str) -> Result<Option<String>> {
        let _g = self.lock.lock().unwrap();
        Ok(self.load().get(key).cloned())
    }
    fn set(&self, key: &str, value: &str) -> Result<()> {
        let _g = self.lock.lock().unwrap();
        let mut m = self.load();
        m.insert(key.into(), value.into());
        self.save(&m)
    }
    fn delete(&self, key: &str) -> Result<()> {
        let _g = self.lock.lock().unwrap();
        let mut m = self.load();
        m.remove(key);
        self.save(&m)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn memory_and_file_backends_behave_the_same() {
        let dir = tempfile::tempdir().unwrap();
        for s in [Secrets::memory(), Secrets::insecure_file(dir.path().join("s.json"))] {
            assert_eq!(s.get("a").unwrap(), None);
            assert!(s.require("a", "the key").is_err());
            s.set("a", "1").unwrap();
            s.set("b", "2").unwrap();
            assert_eq!(s.get("a").unwrap().as_deref(), Some("1"));
            s.delete("a").unwrap();
            s.delete("a").unwrap();
            assert_eq!(s.get("a").unwrap(), None);
            assert_eq!(s.require("b", "b").unwrap(), "2");
        }
    }
}
