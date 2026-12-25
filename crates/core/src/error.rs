use serde::{Serialize, Serializer};

pub type Result<T> = std::result::Result<T, Error>;

#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("{0}")]
    Msg(String),
    #[error("file error: {0}")]
    Io(#[from] std::io::Error),
    #[error("network error: {0}")]
    Http(#[from] reqwest::Error),
    #[error("unexpected data: {0}")]
    Json(#[from] serde_json::Error),
    /// The Claude API answered with an error object.
    #[error("Claude API ({status} {kind}): {message}")]
    Api { status: u16, kind: String, message: String },
    /// YouTube, TikTok or Instagram refused a request.
    #[error("{platform}: {message}")]
    Platform { platform: &'static str, message: String },
    #[error("not found: {0}")]
    NotFound(String),
    #[error("cancelled")]
    Cancelled,
    #[error("secure storage: {0}")]
    Secret(String),
}

impl Error {
    pub fn msg(s: impl Into<String>) -> Self {
        Error::Msg(s.into())
    }
    pub fn platform(platform: &'static str, message: impl Into<String>) -> Self {
        Error::Platform { platform, message: message.into() }
    }
}

/// Errors cross the IPC boundary as plain strings.
impl Serialize for Error {
    fn serialize<S: Serializer>(&self, s: S) -> std::result::Result<S::Ok, S::Error> {
        s.serialize_str(&self.to_string())
    }
}
