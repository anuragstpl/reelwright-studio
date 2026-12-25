//! YouTube: OAuth for installed apps (loopback redirect + PKCE) and `videos.insert`
//! with the resumable upload protocol.
//!
//! There is no separate Shorts endpoint: YouTube classifies a vertical or square video of
//! up to three minutes as a Short on its own.

use super::oauth::Pkce;
use super::{file_body, read_json, Endpoints, Platform, ProgressFn, PublishProgress, PublishRequest, PublishResult, Social};
use crate::settings::{Account, Connection};
use crate::util::now_secs;
use crate::{Error, Result};
use serde_json::json;
use tokio_util::sync::CancellationToken;

const P: Platform = Platform::Youtube;
const SCOPES: &str = "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly";

pub(crate) fn auth_url(ep: &Endpoints, client_id: &str, redirect: &str, state: &str, pkce: &Pkce) -> String {
    let mut url = url::Url::parse(&ep.google_auth).expect("valid auth url");
    url.query_pairs_mut()
        .append_pair("client_id", client_id)
        .append_pair("redirect_uri", redirect)
        .append_pair("response_type", "code")
        .append_pair("scope", SCOPES)
        .append_pair("state", state)
        .append_pair("code_challenge", &pkce.challenge_b64)
        .append_pair("code_challenge_method", "S256")
        // offline + consent: Google only returns a refresh token on a consent screen.
        .append_pair("access_type", "offline")
        .append_pair("prompt", "consent");
    url.into()
}

pub(crate) async fn finish_connect(
    s: &Social,
    client_id: &str,
    secret: &str,
    redirect: &str,
    code: &str,
    pkce: &Pkce,
) -> Result<(Account, Option<u64>)> {
    let resp = s
        .http
        .post(&s.ep.google_token)
        .form(&[
            ("code", code),
            ("client_id", client_id),
            ("client_secret", secret),
            ("redirect_uri", redirect),
            ("grant_type", "authorization_code"),
            ("code_verifier", &pkce.verifier),
        ])
        .send()
        .await?;
    let v = read_json(P, resp).await?;
    let access = v["access_token"].as_str().ok_or_else(|| Error::platform("YouTube", "no access token in the reply"))?;
    let refresh = v["refresh_token"].as_str().ok_or_else(|| {
        Error::platform(
            "YouTube",
            "Google did not return a refresh token. Remove Reelwright under myaccount.google.com → Security → Third-party access, then connect again.",
        )
    })?;
    s.set_token(P, "refresh", refresh)?;
    s.set_token(P, "access", access)?;
    let expires_at = now_secs() + v["expires_in"].as_u64().unwrap_or(3600);

    let resp =
        s.http.get(format!("{}/channels", s.ep.youtube_api)).query(&[("part", "snippet"), ("mine", "true")]).bearer_auth(access).send().await?;
    let ch = read_json(P, resp).await?;
    let item = ch["items"]
        .get(0)
        .ok_or_else(|| Error::platform("YouTube", "This Google account has no YouTube channel. Create one at youtube.com, then connect again."))?;
    let account = Account {
        id: item["id"].as_str().unwrap_or_default().to_string(),
        name: item["snippet"]["title"].as_str().unwrap_or("YouTube channel").to_string(),
        handle: item["snippet"]["customUrl"].as_str().map(str::to_string),
        connected_at: 0,
    };
    Ok((account, Some(expires_at)))
}

/// A usable access token: the stored one while it is fresh, otherwise a refreshed one.
/// Google access tokens last an hour, so in practice every session refreshes once.
async fn access_token(s: &Social, conn: &Connection) -> Result<String> {
    let fresh = conn.token_expires_at.is_some_and(|t| t > now_secs() + 120);
    if fresh {
        if let Some(t) = s.token(P, "access")? {
            return Ok(t);
        }
    }
    let refresh = s.token(P, "refresh")?.ok_or_else(|| Error::msg("Connect the YouTube account again."))?;
    let secret = s.client_secret(P)?;
    let resp = s
        .http
        .post(&s.ep.google_token)
        .form(&[
            ("client_id", conn.client_id.trim()),
            ("client_secret", secret.as_str()),
            ("refresh_token", refresh.as_str()),
            ("grant_type", "refresh_token"),
        ])
        .send()
        .await?;
    let v = read_json(P, resp).await.map_err(|e| match e {
        // Refresh tokens of apps left in "Testing" on the consent screen expire after 7 days.
        Error::Platform { message, .. } if message.contains("invalid_grant") => Error::platform(
            "YouTube",
            "The saved sign-in has expired. Connect the YouTube account again. (Google expires it after 7 days while the OAuth app is in Testing.)",
        ),
        other => other,
    })?;
    let access = v["access_token"].as_str().ok_or_else(|| Error::platform("YouTube", "no access token in the reply"))?;
    s.set_token(P, "access", access)?;
    Ok(access.to_string())
}

pub(crate) async fn publish(
    s: &Social,
    conn: &Connection,
    req: &PublishRequest,
    size: u64,
    progress: ProgressFn,
    cancel: &CancellationToken,
) -> Result<PublishResult> {
    let title = req.title.trim();
    if title.is_empty() {
        return Err(Error::msg("YouTube needs a title."));
    }
    let privacy = match req.privacy.as_str() {
        "public" | "unlisted" | "private" => req.privacy.as_str(),
        _ => "private",
    };
    let token = access_token(s, conn).await?;

    // Step 1: open an upload session with the video's metadata.
    let meta = json!({
        "snippet": {
            "title": crate::util::truncate_chars(title, 100),
            "description": crate::util::truncate_chars(req.text.trim(), 5000),
            "tags": req.tags,
            "categoryId": "22"
        },
        "status": {
            "privacyStatus": privacy,
            "selfDeclaredMadeForKids": req.made_for_kids,
            "containsSyntheticMedia": req.ai_generated
        }
    });
    let resp = s
        .http
        .post(format!("{}/videos", s.ep.youtube_upload))
        .query(&[("uploadType", "resumable"), ("part", "snippet,status")])
        .bearer_auth(&token)
        .header("X-Upload-Content-Type", "video/mp4")
        .header("X-Upload-Content-Length", size.to_string())
        .json(&meta)
        .send()
        .await?;
    if !resp.status().is_success() {
        return Err(read_json(P, resp).await.err().unwrap_or_else(|| Error::platform("YouTube", "upload was refused")));
    }
    let session = resp
        .headers()
        .get(reqwest::header::LOCATION)
        .and_then(|v| v.to_str().ok())
        .map(str::to_string)
        .ok_or_else(|| Error::platform("YouTube", "no upload address in the reply"))?;

    // Step 2: send the file.
    let body = file_body(&req.video, 0, size, P, 0, size, progress.clone()).await?;
    let send = s
        .http
        .put(&session)
        .bearer_auth(&token)
        .header(reqwest::header::CONTENT_TYPE, "video/mp4")
        .header(reqwest::header::CONTENT_LENGTH, size)
        .body(body)
        .send();
    let resp = tokio::select! {
        r = send => r?,
        _ = cancel.cancelled() => return Err(Error::Cancelled),
    };
    progress(PublishProgress { platform: P, stage: "processing".into(), sent: size, total: size });
    let v = read_json(P, resp).await?;
    let id = v["id"].as_str().ok_or_else(|| Error::platform("YouTube", "the upload finished but no video id came back"))?;
    let actual = v["status"]["privacyStatus"].as_str().unwrap_or(privacy).to_string();
    Ok(PublishResult {
        platform: P,
        id: id.to_string(),
        url: Some(format!("https://www.youtube.com/shorts/{id}")),
        note: (actual != privacy).then(|| format!("YouTube set this video to {actual}.")),
        status: actual,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::secrets::Secrets;
    use crate::social::oauth;
    use std::sync::{Arc, Mutex};
    use wiremock::matchers::{body_string_contains, header, method, path, query_param};
    use wiremock::{Mock, MockServer, ResponseTemplate};

    #[test]
    fn consent_url_has_pkce_and_offline_access() {
        let url = auth_url(&Endpoints::default(), "cid.apps.googleusercontent.com", "http://127.0.0.1:53682/callback", "st8", &oauth::pkce());
        let u = url::Url::parse(&url).unwrap();
        let q: std::collections::HashMap<_, _> = u.query_pairs().into_owned().collect();
        assert_eq!(u.host_str(), Some("accounts.google.com"));
        assert_eq!(q["redirect_uri"], "http://127.0.0.1:53682/callback");
        assert_eq!(q["code_challenge_method"], "S256");
        assert_eq!(q["code_challenge"].len(), 43);
        assert_eq!((q["access_type"].as_str(), q["prompt"].as_str(), q["state"].as_str()), ("offline", "consent", "st8"));
        assert!(q["scope"].contains("youtube.upload"));
    }

    #[tokio::test]
    async fn connects_refreshes_and_uploads() {
        let server = MockServer::start().await;
        // Code exchange.
        Mock::given(method("POST"))
            .and(path("/google/token"))
            .and(body_string_contains("grant_type=authorization_code"))
            .and(body_string_contains("code_verifier="))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"access_token": "at-1", "refresh_token": "rt-1", "expires_in": 3599})))
            .expect(1)
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/youtube/v3/channels"))
            .and(query_param("mine", "true"))
            .and(header("authorization", "Bearer at-1"))
            .respond_with(
                ResponseTemplate::new(200)
                    .set_body_json(json!({"items": [{"id": "UC123", "snippet": {"title": "My Channel", "customUrl": "@mine"}}]})),
            )
            .mount(&server)
            .await;
        // Refresh (the stored token is treated as stale below).
        Mock::given(method("POST"))
            .and(path("/google/token"))
            .and(body_string_contains("grant_type=refresh_token"))
            .and(body_string_contains("refresh_token=rt-1"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"access_token": "at-2", "expires_in": 3599})))
            .expect(1)
            .mount(&server)
            .await;
        // Upload session, then the bytes.
        Mock::given(method("POST"))
            .and(path("/upload/youtube/v3/videos"))
            .and(query_param("uploadType", "resumable"))
            .and(header("authorization", "Bearer at-2"))
            .and(header("x-upload-content-length", "5000"))
            .and(header("x-upload-content-type", "video/mp4"))
            .respond_with(ResponseTemplate::new(200).insert_header("Location", format!("{}/session/abc", server.uri()).as_str()))
            .expect(1)
            .mount(&server)
            .await;
        Mock::given(method("PUT"))
            .and(path("/session/abc"))
            .and(header("content-type", "video/mp4"))
            .and(header("content-length", "5000"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"id": "vid42", "status": {"privacyStatus": "unlisted"}})))
            .expect(1)
            .mount(&server)
            .await;

        let social = Social::with_endpoints(Secrets::memory(), Endpoints::local(&server.uri())).unwrap();
        social.set_client_secret(P, "shh").unwrap();
        let (account, expires) = finish_connect(&social, "cid", "shh", "http://127.0.0.1:1/callback", "the-code", &oauth::pkce()).await.unwrap();
        assert_eq!((account.id.as_str(), account.name.as_str(), account.handle.as_deref()), ("UC123", "My Channel", Some("@mine")));
        assert!(expires.unwrap() > now_secs());
        assert_eq!(social.token(P, "refresh").unwrap().as_deref(), Some("rt-1"));

        let dir = tempfile::tempdir().unwrap();
        let video = dir.path().join("v.mp4");
        std::fs::write(&video, vec![7u8; 5000]).unwrap();
        let conn = Connection { client_id: "cid".into(), account: Some(account), token_expires_at: Some(1), ..Default::default() };
        let req = PublishRequest {
            video: video.clone(),
            title: "How fridges began".into(),
            text: "desc #Shorts".into(),
            tags: vec!["history".into()],
            privacy: "unlisted".into(),
            made_for_kids: false,
            ai_generated: true,
            tiktok_draft: false,
            allow_comments: true,
            allow_duet: true,
            allow_stitch: true,
            share_to_feed: true,
        };
        let seen = Arc::new(Mutex::new(Vec::new()));
        let seen2 = seen.clone();
        let progress: ProgressFn = Arc::new(move |p| seen2.lock().unwrap().push((p.stage, p.sent)));
        let out = publish(&social, &conn, &req, 5000, progress, &CancellationToken::new()).await.unwrap();
        assert_eq!(out.id, "vid42");
        assert_eq!(out.url.as_deref(), Some("https://www.youtube.com/shorts/vid42"));
        assert_eq!((out.status.as_str(), out.note), ("unlisted", None));
        {
            let seen = seen.lock().unwrap();
            assert!(seen.iter().any(|(stage, sent)| stage == "uploading" && *sent == 5000), "{seen:?}");
        }

        // The metadata and the bytes that were sent.
        let reqs = server.received_requests().await.unwrap();
        let init = reqs.iter().find(|r| r.url.path() == "/upload/youtube/v3/videos").unwrap();
        let meta: serde_json::Value = serde_json::from_slice(&init.body).unwrap();
        assert_eq!(meta["snippet"]["title"], "How fridges began");
        assert_eq!(meta["status"], json!({"privacyStatus": "unlisted", "selfDeclaredMadeForKids": false, "containsSyntheticMedia": true}));
        let put = reqs.iter().find(|r| r.url.path() == "/session/abc").unwrap();
        assert_eq!(put.body, vec![7u8; 5000]);

        let mut untitled = req.clone();
        untitled.title = " ".into();
        assert!(publish(&social, &conn, &untitled, 5000, Arc::new(|_| {}), &CancellationToken::new()).await.is_err());
    }

    #[tokio::test]
    async fn explains_expired_sign_in_and_quota_errors() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/google/token"))
            .respond_with(
                ResponseTemplate::new(400)
                    .set_body_json(json!({"error": "invalid_grant", "error_description": "Token has been expired or revoked."})),
            )
            .mount(&server)
            .await;
        let social = Social::with_endpoints(Secrets::memory(), Endpoints::local(&server.uri())).unwrap();
        social.set_client_secret(P, "shh").unwrap();
        social.set_token(P, "refresh", "old").unwrap();
        let conn = Connection { client_id: "cid".into(), account: Some(Account::default()), ..Default::default() };
        let err = access_token(&social, &conn).await.unwrap_err().to_string();
        assert!(err.contains("Connect the YouTube account again"), "{err}");

        // With a fresh stored token no refresh happens, and API errors surface readably.
        social.set_token(P, "access", "at").unwrap();
        let fresh = Connection { token_expires_at: Some(now_secs() + 3000), ..conn };
        Mock::given(method("POST")).and(path("/upload/youtube/v3/videos"))
            .respond_with(ResponseTemplate::new(403).set_body_json(json!({"error": {"code": 403, "message": "The user has exceeded the number of videos they may upload.", "errors": [{"reason": "uploadLimitExceeded"}]}})))
            .mount(&server).await;
        let dir = tempfile::tempdir().unwrap();
        let video = dir.path().join("v.mp4");
        std::fs::write(&video, b"x").unwrap();
        let req: PublishRequest = serde_json::from_value(json!({"video": video, "title": "t"})).unwrap();
        let err = publish(&social, &fresh, &req, 1, Arc::new(|_| {}), &CancellationToken::new()).await.unwrap_err().to_string();
        assert!(err.starts_with("YouTube: The user has exceeded the number of videos"), "{err}");
    }
}
