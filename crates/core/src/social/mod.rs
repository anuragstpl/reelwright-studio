//! YouTube, TikTok and Instagram: connect an account and upload a finished short.
//!
//! Each platform needs a developer app that the user creates once (the Connections screen
//! walks through it). The app's client id is kept in settings; its secret and all tokens
//! are kept in the OS credential store.
//!
//! The request shapes follow the platforms' current documentation:
//! * YouTube Data API v3 `videos.insert`, resumable upload
//! * TikTok Content Posting API (Direct Post and Upload-to-inbox), Login Kit for Desktop
//! * Instagram Graph API with Facebook Login, resumable Reels upload

pub mod instagram;
pub mod oauth;
pub mod tiktok;
pub mod youtube;

use crate::secrets::Secrets;
use crate::settings::{Account, Connection};
use crate::{Error, Result};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncSeekExt};
use tokio_util::sync::CancellationToken;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Platform {
    Youtube,
    Tiktok,
    Instagram,
}

impl Platform {
    pub const ALL: [Platform; 3] = [Platform::Youtube, Platform::Tiktok, Platform::Instagram];

    pub fn id(self) -> &'static str {
        match self {
            Platform::Youtube => "youtube",
            Platform::Tiktok => "tiktok",
            Platform::Instagram => "instagram",
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Platform::Youtube => "YouTube",
            Platform::Tiktok => "TikTok",
            Platform::Instagram => "Instagram",
        }
    }
    pub fn parse(s: &str) -> Result<Self> {
        Self::ALL.into_iter().find(|p| p.id() == s).ok_or_else(|| Error::msg(format!("unknown platform: {s}")))
    }
    /// Port used for the OAuth redirect unless the user picks another.
    pub fn default_port(self) -> u16 {
        match self {
            Platform::Youtube => 53682,
            Platform::Tiktok => 53683,
            Platform::Instagram => 53684,
        }
    }
    /// The redirect URI to register in the platform's developer console.
    pub fn redirect_uri(self, port: u16) -> String {
        match self {
            Platform::Youtube => format!("http://127.0.0.1:{port}/callback"),
            // TikTok's desktop rules: localhost or 127.0.0.1, a port, a static path.
            Platform::Tiktok => format!("http://127.0.0.1:{port}/callback/"),
            // Meta accepts plain-http redirects only on `localhost`, and only for apps in development mode.
            Platform::Instagram => format!("http://localhost:{port}/callback"),
        }
    }
    fn secret_key(self, what: &str) -> String {
        format!("social:{}:{what}", self.id())
    }
}

/// Base URLs, replaceable so tests can run against a local server.
#[derive(Debug, Clone)]
pub struct Endpoints {
    pub google_auth: String,
    pub google_token: String,
    pub youtube_api: String,
    pub youtube_upload: String,
    pub tiktok_auth: String,
    pub tiktok_api: String,
    pub meta_dialog: String,
    pub meta_graph: String,
}

impl Default for Endpoints {
    fn default() -> Self {
        Self {
            google_auth: "https://accounts.google.com/o/oauth2/v2/auth".into(),
            google_token: "https://oauth2.googleapis.com/token".into(),
            youtube_api: "https://www.googleapis.com/youtube/v3".into(),
            youtube_upload: "https://www.googleapis.com/upload/youtube/v3".into(),
            tiktok_auth: "https://www.tiktok.com/v2/auth/authorize/".into(),
            tiktok_api: "https://open.tiktokapis.com".into(),
            meta_dialog: "https://www.facebook.com".into(),
            meta_graph: "https://graph.facebook.com".into(),
        }
    }
}

impl Endpoints {
    /// Point every endpoint at one local server (tests).
    pub fn local(base: &str) -> Self {
        let b = base.trim_end_matches('/');
        Self {
            google_auth: format!("{b}/google/auth"),
            google_token: format!("{b}/google/token"),
            youtube_api: format!("{b}/youtube/v3"),
            youtube_upload: format!("{b}/upload/youtube/v3"),
            tiktok_auth: format!("{b}/tiktok/auth/"),
            tiktok_api: format!("{b}/tiktok"),
            meta_dialog: format!("{b}/meta"),
            meta_graph: format!("{b}/graph"),
        }
    }
}

/// What to post. Fields a platform does not use are ignored for that platform.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PublishRequest {
    pub video: PathBuf,
    /// YouTube title.
    #[serde(default)]
    pub title: String,
    /// YouTube description, or the TikTok / Instagram caption.
    #[serde(default)]
    pub text: String,
    /// YouTube tags.
    #[serde(default)]
    pub tags: Vec<String>,
    /// YouTube: `public`, `unlisted`, `private`. TikTok: one of the creator's
    /// `privacy_level_options`, for example `SELF_ONLY`.
    #[serde(default)]
    pub privacy: String,
    #[serde(default)]
    pub made_for_kids: bool,
    /// Label the post as AI-generated (YouTube `containsSyntheticMedia`, TikTok `is_aigc`).
    #[serde(default)]
    pub ai_generated: bool,
    /// TikTok: send to the creator's inbox as a draft instead of posting.
    #[serde(default)]
    pub tiktok_draft: bool,
    #[serde(default = "yes")]
    pub allow_comments: bool,
    #[serde(default = "yes")]
    pub allow_duet: bool,
    #[serde(default = "yes")]
    pub allow_stitch: bool,
    /// Instagram: also show the reel in the main feed.
    #[serde(default = "yes")]
    pub share_to_feed: bool,
}

fn yes() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct PublishProgress {
    pub platform: Platform,
    /// `starting`, `uploading`, `processing`, `publishing` or `done`.
    pub stage: String,
    pub sent: u64,
    pub total: u64,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct PublishResult {
    pub platform: Platform,
    pub id: String,
    pub url: Option<String>,
    pub status: String,
    /// Something the user should know, for example that TikTok is still processing.
    pub note: Option<String>,
}

pub type ProgressFn = Arc<dyn Fn(PublishProgress) + Send + Sync>;

/// What the TikTok account allows; the publish form is built from this.
#[derive(Debug, Clone, Serialize, PartialEq, Default)]
pub struct TiktokCreator {
    pub username: String,
    pub nickname: String,
    pub privacy_options: Vec<String>,
    pub comment_disabled: bool,
    pub duet_disabled: bool,
    pub stitch_disabled: bool,
    pub max_duration: u64,
}

#[derive(Clone)]
pub struct Social {
    pub(crate) http: reqwest::Client,
    pub(crate) ep: Endpoints,
    pub(crate) secrets: Secrets,
    /// How long to wait between status checks (shortened in tests).
    pub(crate) poll: Duration,
}

impl Social {
    pub fn new(secrets: Secrets) -> Result<Self> {
        Self::with_endpoints(secrets, Endpoints::default())
    }

    pub fn with_endpoints(secrets: Secrets, ep: Endpoints) -> Result<Self> {
        let http = reqwest::Client::builder()
            .user_agent(concat!("reelwright/", env!("CARGO_PKG_VERSION")))
            .connect_timeout(Duration::from_secs(20))
            .build()?;
        Ok(Self { http, ep, secrets, poll: Duration::from_secs(5) })
    }

    pub fn with_poll_interval(mut self, d: Duration) -> Self {
        self.poll = d;
        self
    }

    /// Store or clear the developer app's client secret.
    pub fn set_client_secret(&self, platform: Platform, secret: &str) -> Result<()> {
        let key = platform.secret_key("client-secret");
        if secret.trim().is_empty() {
            self.secrets.delete(&key)
        } else {
            self.secrets.set(&key, secret.trim())
        }
    }

    pub fn has_client_secret(&self, platform: Platform) -> bool {
        self.secrets.get(&platform.secret_key("client-secret")).ok().flatten().is_some_and(|s| !s.is_empty())
    }

    pub(crate) fn client_secret(&self, platform: Platform) -> Result<String> {
        self.secrets.require(&platform.secret_key("client-secret"), &format!("The {} app secret", platform.label()))
    }

    pub(crate) fn token(&self, platform: Platform, what: &str) -> Result<Option<String>> {
        self.secrets.get(&platform.secret_key(what))
    }

    pub(crate) fn set_token(&self, platform: Platform, what: &str, value: &str) -> Result<()> {
        self.secrets.set(&platform.secret_key(what), value)
    }

    /// Run the browser sign-in for a platform. `open` is called with the consent URL; the
    /// function returns once the platform redirects back, with the account that was
    /// connected and when its token expires (if it does). Tokens are stored as a side effect.
    pub async fn connect(
        &self,
        platform: Platform,
        conn: &Connection,
        open: impl FnOnce(&str) -> Result<()>,
        cancel: &CancellationToken,
    ) -> Result<(Account, Option<u64>)> {
        if conn.client_id.trim().is_empty() {
            return Err(Error::msg(format!("Enter the {} app's client ID first.", platform.label())));
        }
        let secret = self.client_secret(platform)?;
        let port = if conn.redirect_port == 0 { platform.default_port() } else { conn.redirect_port };
        let loopback = oauth::Loopback::bind(port).await?;
        let redirect = platform.redirect_uri(loopback.port);
        let pkce = oauth::pkce();
        let state = oauth::random_state();
        let url = match platform {
            Platform::Youtube => youtube::auth_url(&self.ep, conn.client_id.trim(), &redirect, &state, &pkce),
            Platform::Tiktok => tiktok::auth_url(&self.ep, conn.client_id.trim(), &redirect, &state, &pkce),
            Platform::Instagram => instagram::auth_url(&self.ep, conn.client_id.trim(), &redirect, &state),
        };
        open(&url)?;
        let callback = loopback.wait(&state, Duration::from_secs(300), cancel).await?;
        let (mut account, expires_at) = match platform {
            Platform::Youtube => youtube::finish_connect(self, conn.client_id.trim(), &secret, &redirect, &callback.code, &pkce).await?,
            Platform::Tiktok => tiktok::finish_connect(self, conn.client_id.trim(), &secret, &redirect, &callback.code, &pkce).await?,
            Platform::Instagram => instagram::finish_connect(self, conn.client_id.trim(), &secret, &redirect, &callback.code).await?,
        };
        account.connected_at = crate::util::now_secs();
        Ok((account, expires_at))
    }

    /// Forget the account's tokens (the developer app details are kept).
    pub fn disconnect(&self, platform: Platform) -> Result<()> {
        for what in ["access", "refresh", "page"] {
            self.secrets.delete(&platform.secret_key(what))?;
        }
        Ok(())
    }

    pub async fn tiktok_creator(&self, conn: &Connection) -> Result<TiktokCreator> {
        let token = tiktok::access_token(self, conn).await?;
        tiktok::creator_info(self, &token).await
    }

    /// Upload `req.video` to the platform.
    pub async fn publish(
        &self,
        platform: Platform,
        conn: &Connection,
        req: &PublishRequest,
        progress: ProgressFn,
        cancel: &CancellationToken,
    ) -> Result<PublishResult> {
        if conn.account.is_none() {
            return Err(Error::msg(format!("Connect a {} account first.", platform.label())));
        }
        let size = tokio::fs::metadata(&req.video).await.map_err(|_| Error::NotFound(format!("video file {}", req.video.display())))?.len();
        if size == 0 {
            return Err(Error::msg("The video file is empty."));
        }
        progress(PublishProgress { platform, stage: "starting".into(), sent: 0, total: size });
        let result = match platform {
            Platform::Youtube => youtube::publish(self, conn, req, size, progress.clone(), cancel).await,
            Platform::Tiktok => tiktok::publish(self, conn, req, size, progress.clone(), cancel).await,
            Platform::Instagram => instagram::publish(self, conn, req, size, progress.clone(), cancel).await,
        }?;
        progress(PublishProgress { platform, stage: "done".into(), sent: size, total: size });
        Ok(result)
    }
}

/// A request body that streams `len` bytes of a file starting at `offset`, reporting
/// progress as bytes leave the app. Files are never loaded whole into memory.
pub(crate) async fn file_body(
    path: &Path,
    offset: u64,
    len: u64,
    platform: Platform,
    base_sent: u64,
    total: u64,
    progress: ProgressFn,
) -> Result<reqwest::Body> {
    let mut file = tokio::fs::File::open(path).await?;
    if offset > 0 {
        file.seek(std::io::SeekFrom::Start(offset)).await?;
    }
    let mut sent = base_sent;
    let stream = tokio_util::io::ReaderStream::with_capacity(file.take(len), 256 * 1024).map(move |chunk| {
        if let Ok(bytes) = &chunk {
            sent += bytes.len() as u64;
            progress(PublishProgress { platform, stage: "uploading".into(), sent, total });
        }
        chunk
    });
    Ok(reqwest::Body::wrap_stream(stream))
}

/// Read a response as JSON, turning HTTP errors into a readable platform error.
pub(crate) async fn read_json(platform: Platform, resp: reqwest::Response) -> Result<Value> {
    let status = resp.status();
    let text = resp.text().await.unwrap_or_default();
    let value: Value = serde_json::from_str(&text).unwrap_or(Value::Null);
    if status.is_success() {
        return Ok(value);
    }
    Err(Error::platform(platform.label(), describe_error(status.as_u16(), &value, &text)))
}

/// Pull the human-readable part out of the three platforms' different error shapes.
pub(crate) fn describe_error(status: u16, v: &Value, raw: &str) -> String {
    let e = &v["error"];
    let message = e["message"]
        .as_str()
        .or_else(|| v["error_description"].as_str())
        .or_else(|| e.as_str())
        .or_else(|| v["message"].as_str())
        .map(str::to_string)
        .unwrap_or_else(|| crate::util::truncate_chars(raw.trim(), 240));
    let code = e["code"]
        .as_str()
        .map(str::to_string)
        .or_else(|| e["code"].as_i64().map(|c| c.to_string()))
        .or_else(|| e["status"].as_str().map(str::to_string))
        .or_else(|| e["errors"][0]["reason"].as_str().map(str::to_string))
        .or_else(|| e.as_str().map(str::to_string));
    match code {
        Some(c) if !message.contains(&c) => format!("{message} ({c}, HTTP {status})"),
        _ => format!("{message} (HTTP {status})"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn redirect_uris_follow_each_platforms_rules() {
        assert_eq!(Platform::Youtube.redirect_uri(53682), "http://127.0.0.1:53682/callback");
        assert_eq!(Platform::Tiktok.redirect_uri(53683), "http://127.0.0.1:53683/callback/");
        assert_eq!(Platform::Instagram.redirect_uri(53684), "http://localhost:53684/callback");
        assert_eq!(Platform::parse("tiktok").unwrap(), Platform::Tiktok);
        assert!(Platform::parse("myspace").is_err());
        assert_eq!(serde_json::to_string(&Platform::Youtube).unwrap(), "\"youtube\"");
    }

    #[test]
    fn describes_errors_from_all_three_platforms() {
        let google = json!({"error": {"code": 403, "message": "The request cannot be completed because you have exceeded your quota.", "errors": [{"reason": "quotaExceeded"}]}});
        assert_eq!(describe_error(403, &google, ""), "The request cannot be completed because you have exceeded your quota. (403, HTTP 403)");
        let tiktok = json!({"error": {"code": "unaudited_client_can_only_post_to_private_accounts", "message": "Please review our integration guidelines", "log_id": "x"}});
        assert!(describe_error(403, &tiktok, "").contains("unaudited_client_can_only_post_to_private_accounts"));
        let meta = json!({"error": {"message": "Invalid OAuth access token.", "type": "OAuthException", "code": 190}});
        assert_eq!(describe_error(400, &meta, ""), "Invalid OAuth access token. (190, HTTP 400)");
        let oauth = json!({"error": "invalid_grant", "error_description": "Bad Request"});
        assert_eq!(describe_error(400, &oauth, ""), "Bad Request (invalid_grant, HTTP 400)");
        assert_eq!(describe_error(502, &Value::Null, "<html>Bad gateway</html>"), "<html>Bad gateway</html> (HTTP 502)");
    }

    #[tokio::test]
    async fn publish_checks_account_and_file_first() {
        let social = Social::new(Secrets::memory()).unwrap();
        let noop: ProgressFn = Arc::new(|_| {});
        let req: PublishRequest = serde_json::from_value(json!({"video": "/definitely/missing.mp4"})).unwrap();
        assert!(req.allow_comments && req.share_to_feed && !req.tiktok_draft);
        let cancel = CancellationToken::new();
        let err = social.publish(Platform::Youtube, &Connection::default(), &req, noop.clone(), &cancel).await.unwrap_err();
        assert!(err.to_string().contains("Connect a YouTube account"));
        let conn = Connection { account: Some(Account::default()), ..Default::default() };
        let err = social.publish(Platform::Youtube, &conn, &req, noop, &cancel).await.unwrap_err();
        assert!(matches!(err, Error::NotFound(_)));

        assert!(!social.has_client_secret(Platform::Tiktok));
        social.set_client_secret(Platform::Tiktok, " s3cret ").unwrap();
        assert!(social.has_client_secret(Platform::Tiktok));
        assert_eq!(social.client_secret(Platform::Tiktok).unwrap(), "s3cret");
        social.set_client_secret(Platform::Tiktok, "").unwrap();
        assert!(social.client_secret(Platform::Tiktok).is_err());
    }
}
