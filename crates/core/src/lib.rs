//! Reelwright core: everything the Studio does that is not UI.
//!
//! * [`skills`]   – the skill library (SKILL.md folders), GitHub installer and catalog
//! * [`claude`]   – Claude API client (key profiles, model list, streaming messages)
//! * [`generate`] – prompt assembly and output parsing for script, scene and post details
//! * [`project`]  – projects on disk
//! * [`render`]   – ffmpeg encoder fed with frames from the Studio player
//! * [`social`]   – YouTube, TikTok and Instagram connections and uploads
//! * [`voice`]    – voice-over: voices by language, listening samples, narration per beat
//!
//! The crate has no GUI dependency so it can be compiled, tested and reused on its own.

pub mod claude;
pub mod error;
pub mod generate;
pub mod paths;
pub mod project;
pub mod render;
pub mod secrets;
pub mod settings;
pub mod skills;
pub mod social;
pub mod util;
pub mod voice;

pub use error::{Error, Result};
pub use tokio_util::sync::CancellationToken;
