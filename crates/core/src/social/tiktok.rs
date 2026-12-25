//! TikTok: Login Kit for Desktop and the Content Posting API.
//!
//! Two ways to send a video:
//! * **Direct Post** (`video.publish`): the video is posted to the profile.
//! * **Upload** (`video.upload`): the video lands in the creator's TikTok inbox as a draft
//!   that they finish in the app.
//!
//! Until TikTok has audited the developer app, direct posts are restricted to private
//! viewing and the account must be private at the time of posting.

use super::oauth::Pkce;
use super::{read_json, Endpoints, Platform, ProgressFn, PublishProgress, PublishRequest, PublishResult, Social, TiktokCreator};
use crate::settings::{Account, Connection};
use crate::util::now_secs;
use crate::{Error, Result};
use serde_json::{json, Value};
use tokio::io::{AsyncReadExt, AsyncSeekExt};
use tokio_util::sync::CancellationToken;

const P: Platform = Platform::Tiktok;
const SCOPES: &str = "user.info.basic,video.publish,video.upload";
const MIB: u64 = 1024 * 1024;

pub(crate) fn auth_url(ep: &Endpoints, client_key: &str, redirect: &str, state: &str, pkce: &Pkce) -> String {
    let mut url = url::Url::parse(&ep.tiktok_auth).expect("valid auth url");
    url.query_pairs_mut()
        .append_pair("client_key", client_key)
        .append_pair("scope", SCOPES)
        .append_pair("response_type", "code")
        .append_pair("redirect_uri", redirect)
        .append_pair("state", state)
        // TikTok's desktop flow wants the SHA-256 of the verifier hex-encoded, not base64url.
        .append_pair("code_challenge", &pkce.challenge_hex)
        .append_pair("code_challenge_method", "S256");
    url.into()
}

/// TikTok answers HTTP 200 with an `error` field for some failures, so check both.
fn check(v: Value) -> Result<Value> {
    let code = v["error"]["code"].as_str().unwrap_or("ok");
    if let Some(e) = v["error"].as_str() {
        let d = v["error_description"].as_str().unwrap_or("");
        return Err(Error::platform("TikTok", format!("{d} ({e})").trim().to_string()));
    }
    if code != "ok" && !code.is_empty() {
        let msg = v["error"]["message"].as_str().unwrap_or("");
        return Err(Error::platform("TikTok", explain(code, msg)));
    }
    Ok(v)
}

fn explain(code: &str, message: &str) -> String {
    let hint = match code {
        "unaudited_client_can_only_post_to_private_accounts" => {
            " Your TikTok developer app has not been audited yet: set the TikTok account to private and post with \"Only me\", or send the video as a draft instead."
        }
        "privacy_level_option_mismatch" => " Pick one of the privacy options this account allows.",
        "spam_risk_too_many_posts" => " This account reached TikTok's daily limit for posts made through apps.",
        "reached_active_user_cap" => " The developer app reached its daily user limit; try again tomorrow.",
        "scope_not_authorized" => " Reconnect TikTok and approve the posting permissions.",
        "access_token_invalid" => " Reconnect the TikTok account.",
        _ => "",
    };
    format!("{message} ({code}).{hint}").trim().to_string()
}

async fn token_request(s: &Social, form: &[(&str, &str)]) -> Result<Value> {
    let resp = s.http.post(format!("{}/v2/oauth/token/", s.ep.tiktok_api)).form(form).send().await?;
    check(read_json(P, resp).await?)
}

fn store_tokens(s: &Social, v: &Value) -> Result<u64> {
    let access = v["access_token"].as_str().ok_or_else(|| Error::platform("TikTok", "no access token in the reply"))?;
    s.set_token(P, "access", access)?;
    if let Some(r) = v["refresh_token"].as_str() {
        s.set_token(P, "refresh", r)?;
    }
    Ok(now_secs() + v["expires_in"].as_u64().unwrap_or(86400))
}

pub(crate) async fn finish_connect(
    s: &Social,
    client_key: &str,
    secret: &str,
    redirect: &str,
    code: &str,
    pkce: &Pkce,
) -> Result<(Account, Option<u64>)> {
    let v = token_request(
        s,
        &[
            ("client_key", client_key),
            ("client_secret", secret),
            ("code", code),
            ("grant_type", "authorization_code"),
            ("redirect_uri", redirect),
            ("code_verifier", &pkce.verifier),
        ],
    )
    .await?;
    let expires_at = store_tokens(s, &v)?;
    let open_id = v["open_id"].as_str().unwrap_or_default().to_string();
    let access = v["access_token"].as_str().unwrap_or_default().to_string();
    // The creator endpoint gives the name to show; fall back to the open id if it is not allowed yet.
    let creator = creator_info(s, &access).await.unwrap_or_default();
    let account = Account {
        id: open_id,
        name: if creator.nickname.is_empty() { "TikTok account".into() } else { creator.nickname },
        handle: Some(creator.username).filter(|u| !u.is_empty()).map(|u| format!("@{u}")),
        connected_at: 0,
    };
    Ok((account, Some(expires_at)))
}

/// TikTok access tokens last a day; refresh tokens about a year.
pub(crate) async fn access_token(s: &Social, conn: &Connection) -> Result<String> {
    if conn.account.is_none() {
        return Err(Error::msg("Connect a TikTok account first."));
    }
    if conn.token_expires_at.is_some_and(|t| t > now_secs() + 120) {
        if let Some(t) = s.token(P, "access")? {
            return Ok(t);
        }
    }
    let refresh = s.token(P, "refresh")?.ok_or_else(|| Error::msg("Connect the TikTok account again."))?;
    let secret = s.client_secret(P)?;
    let v = token_request(
        s,
        &[
            ("client_key", conn.client_id.trim()),
            ("client_secret", secret.as_str()),
            ("grant_type", "refresh_token"),
            ("refresh_token", refresh.as_str()),
        ],
    )
    .await?;
    store_tokens(s, &v)?;
    Ok(v["access_token"].as_str().unwrap_or_default().to_string())
}

async fn api(s: &Social, token: &str, path: &str, body: Value) -> Result<Value> {
    let resp = s
        .http
        .post(format!("{}{}", s.ep.tiktok_api, path))
        .bearer_auth(token)
        .header(reqwest::header::CONTENT_TYPE, "application/json; charset=UTF-8")
        .body(body.to_string())
        .send()
        .await?;
    let status = resp.status();
    let text = resp.text().await.unwrap_or_default();
    let v: Value = serde_json::from_str(&text).unwrap_or(Value::Null);
    // Prefer TikTok's own error code over the bare HTTP status.
    if v["error"]["code"].as_str().is_some_and(|c| c != "ok") {
        return check(v);
    }
    if !status.is_success() {
        return Err(Error::platform("TikTok", super::describe_error(status.as_u16(), &v, &text)));
    }
    Ok(v)
}

pub(crate) async fn creator_info(s: &Social, token: &str) -> Result<TiktokCreator> {
    let v = api(s, token, "/v2/post/publish/creator_info/query/", json!({})).await?;
    let d = &v["data"];
    Ok(TiktokCreator {
        username: d["creator_username"].as_str().unwrap_or_default().to_string(),
        nickname: d["creator_nickname"].as_str().unwrap_or_default().to_string(),
        privacy_options: d["privacy_level_options"]
            .as_array()
            .map(|a| a.iter().filter_map(|x| x.as_str().map(str::to_string)).collect())
            .unwrap_or_default(),
        comment_disabled: d["comment_disabled"].as_bool().unwrap_or(false),
        duet_disabled: d["duet_disabled"].as_bool().unwrap_or(false),
        stitch_disabled: d["stitch_disabled"].as_bool().unwrap_or(false),
        max_duration: d["max_video_post_duration_sec"].as_u64().unwrap_or(0),
    })
}

/// `(chunk_size, total_chunk_count)` under TikTok's rules: chunks of 5–64 MB sent in
/// order, the count is `floor(size / chunk_size)`, and the last chunk takes the leftover
/// bytes (up to 128 MB). Files of 64 MB or less go in one piece.
pub fn chunk_plan(size: u64) -> (u64, u64) {
    const SINGLE_MAX: u64 = 64 * MIB;
    const CHUNK: u64 = 16 * MIB;
    if size <= SINGLE_MAX {
        (size, 1)
    } else {
        (CHUNK, size / CHUNK)
    }
}

/// Inclusive byte range of chunk `index`.
fn chunk_range(size: u64, chunk: u64, count: u64, index: u64) -> (u64, u64) {
    let first = index * chunk;
    let last = if index + 1 == count { size - 1 } else { first + chunk - 1 };
    (first, last)
}

pub(crate) async fn publish(
    s: &Social,
    conn: &Connection,
    req: &PublishRequest,
    size: u64,
    progress: ProgressFn,
    cancel: &CancellationToken,
) -> Result<PublishResult> {
    if size > 4 * 1024 * MIB {
        return Err(Error::msg("TikTok accepts files up to 4 GB."));
    }
    let token = access_token(s, conn).await?;
    let (chunk, count) = chunk_plan(size);
    let source = json!({ "source": "FILE_UPLOAD", "video_size": size, "chunk_size": chunk, "total_chunk_count": count });

    let init = if req.tiktok_draft {
        api(s, &token, "/v2/post/publish/inbox/video/init/", json!({ "source_info": source })).await?
    } else {
        // Posting requires choosing a privacy level the creator allows.
        let creator = creator_info(s, &token).await?;
        if !creator.privacy_options.iter().any(|o| o == &req.privacy) {
            return Err(Error::platform(
                "TikTok",
                format!("Choose who can view the post. This account allows: {}.", creator.privacy_options.join(", ")),
            ));
        }
        let post = json!({
            "title": crate::util::truncate_chars(req.text.trim(), 2200),
            "privacy_level": req.privacy,
            "disable_comment": !req.allow_comments || creator.comment_disabled,
            "disable_duet": !req.allow_duet || creator.duet_disabled,
            "disable_stitch": !req.allow_stitch || creator.stitch_disabled,
            "video_cover_timestamp_ms": 1000,
            "brand_content_toggle": false,
            "brand_organic_toggle": false,
            "is_aigc": req.ai_generated
        });
        api(s, &token, "/v2/post/publish/video/init/", json!({ "post_info": post, "source_info": source })).await?
    };
    let publish_id = init["data"]["publish_id"].as_str().ok_or_else(|| Error::platform("TikTok", "no publish id in the reply"))?.to_string();
    let upload_url = init["data"]["upload_url"].as_str().ok_or_else(|| Error::platform("TikTok", "no upload address in the reply"))?.to_string();

    // Chunks go one after another; each is at most 128 MB, so holding one in memory is fine.
    let mut file = tokio::fs::File::open(&req.video).await?;
    for index in 0..count {
        if cancel.is_cancelled() {
            return Err(Error::Cancelled);
        }
        let (first, last) = chunk_range(size, chunk, count, index);
        let len = (last - first + 1) as usize;
        let mut buf = vec![0u8; len];
        file.seek(std::io::SeekFrom::Start(first)).await?;
        file.read_exact(&mut buf).await?;
        let resp = s
            .http
            .put(&upload_url)
            .header(reqwest::header::CONTENT_TYPE, "video/mp4")
            .header(reqwest::header::CONTENT_RANGE, format!("bytes {first}-{last}/{size}"))
            .body(buf)
            .send()
            .await?;
        let code = resp.status().as_u16();
        if code != 201 && code != 206 && code != 200 {
            let text = resp.text().await.unwrap_or_default();
            return Err(Error::platform(
                "TikTok",
                format!("upload of part {} of {count} failed (HTTP {code}) {}", index + 1, crate::util::truncate_chars(&text, 200)),
            ));
        }
        progress(PublishProgress { platform: P, stage: "uploading".into(), sent: last + 1, total: size });
    }

    // TikTok processes the file after the last chunk; ask a few times how it went.
    progress(PublishProgress { platform: P, stage: "processing".into(), sent: size, total: size });
    let mut status = "PROCESSING_UPLOAD".to_string();
    let mut post_id: Option<String> = None;
    for _ in 0..24 {
        tokio::select! {
            _ = tokio::time::sleep(s.poll) => {}
            _ = cancel.cancelled() => return Err(Error::Cancelled),
        }
        let v = api(s, &token, "/v2/post/publish/status/fetch/", json!({ "publish_id": publish_id })).await?;
        let d = &v["data"];
        status = d["status"].as_str().unwrap_or("UNKNOWN").to_string();
        // The field name is misspelled in TikTok's API; accept both spellings.
        post_id = ["publicaly_available_post_id", "publicly_available_post_id"]
            .iter()
            .find_map(|k| d[*k].as_array().and_then(|a| a.first()).map(|id| id.to_string().trim_matches('"').to_string()));
        match status.as_str() {
            "FAILED" => {
                let reason = d["fail_reason"].as_str().unwrap_or("no reason given");
                return Err(Error::platform("TikTok", format!("TikTok could not process the video: {reason}.")));
            }
            "PUBLISH_COMPLETE" | "SEND_TO_USER_INBOX" => break,
            _ => {}
        }
    }
    let handle = conn.account.as_ref().and_then(|a| a.handle.clone());
    let url = match (&post_id, &handle) {
        (Some(id), Some(h)) => Some(format!("https://www.tiktok.com/{h}/video/{id}")),
        _ => None,
    };
    let note = match status.as_str() {
        "SEND_TO_USER_INBOX" => Some("Sent to your TikTok inbox. Open the TikTok app to finish and post it.".to_string()),
        "PUBLISH_COMPLETE" if post_id.is_none() => Some("Posted. It may take a moment to appear on the profile.".to_string()),
        "PUBLISH_COMPLETE" => None,
        _ => Some("Uploaded; TikTok is still processing it. Check the profile in a few minutes.".to_string()),
    };
    Ok(PublishResult { platform: P, id: post_id.unwrap_or(publish_id), url, status, note })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::secrets::Secrets;
    use crate::social::oauth;
    use std::sync::Arc;
    use std::time::Duration;
    use wiremock::matchers::{body_string_contains, header, method, path};
    use wiremock::{Mock, MockServer, ResponseTemplate};

    #[test]
    fn consent_url_uses_hex_challenge_and_desktop_redirect() {
        let pk = oauth::pkce();
        let url = auth_url(&Endpoints::default(), "awx123", "http://127.0.0.1:53683/callback/", "st", &pk);
        let u = url::Url::parse(&url).unwrap();
        let q: std::collections::HashMap<_, _> = u.query_pairs().into_owned().collect();
        assert!(url.starts_with("https://www.tiktok.com/v2/auth/authorize/?"));
        assert_eq!(q["client_key"], "awx123");
        assert_eq!(q["code_challenge"], pk.challenge_hex);
        assert_eq!(q["code_challenge"].len(), 64);
        assert_eq!(q["scope"], "user.info.basic,video.publish,video.upload");
        assert_eq!(q["redirect_uri"], "http://127.0.0.1:53683/callback/");
    }

    #[test]
    fn chunk_plans_obey_tiktoks_rules() {
        for size in [1, 4 * MIB, 5 * MIB, 64 * MIB, 64 * MIB + 1, 100 * MIB, 250 * MIB + 12345, 4000 * MIB] {
            let (chunk, count) = chunk_plan(size);
            assert!((1..=1000).contains(&count), "{size}: count {count}");
            assert_eq!(count, size / chunk, "{size}: count must be floor(size / chunk)");
            if count > 1 {
                assert!((5 * MIB..=64 * MIB).contains(&chunk), "{size}: chunk {chunk}");
            } else {
                assert_eq!(chunk, size, "single upload sends the whole file");
            }
            // Ranges tile the file exactly and the final chunk stays under 128 MB.
            let mut next = 0;
            for i in 0..count {
                let (a, b) = chunk_range(size, chunk, count, i);
                assert_eq!(a, next);
                assert!(b >= a && b - a < 128 * MIB);
                next = b + 1;
            }
            assert_eq!(next, size);
        }
    }

    async fn social(server: &MockServer) -> (Social, Connection) {
        let s = Social::with_endpoints(Secrets::memory(), Endpoints::local(&server.uri())).unwrap().with_poll_interval(Duration::from_millis(5));
        s.set_client_secret(P, "shh").unwrap();
        s.set_token(P, "access", "act.1").unwrap();
        let conn = Connection {
            client_id: "awx".into(),
            account: Some(Account { id: "open-1".into(), name: "Me".into(), handle: Some("@me".into()), connected_at: 0 }),
            token_expires_at: Some(now_secs() + 3600),
            ..Default::default()
        };
        (s, conn)
    }

    fn creator_mock() -> Mock {
        Mock::given(method("POST")).and(path("/tiktok/v2/post/publish/creator_info/query/")).respond_with(ResponseTemplate::new(200).set_body_json(
            json!({
                "data": {"creator_username": "me", "creator_nickname": "Me", "privacy_level_options": ["PUBLIC_TO_EVERYONE", "SELF_ONLY"],
                         "comment_disabled": false, "duet_disabled": true, "stitch_disabled": false, "max_video_post_duration_sec": 300},
                "error": {"code": "ok", "message": "", "log_id": "x"}
            }),
        ))
    }

    #[tokio::test]
    async fn connects_with_code_and_verifier() {
        let server = MockServer::start().await;
        Mock::given(method("POST")).and(path("/tiktok/v2/oauth/token/"))
            .and(body_string_contains("grant_type=authorization_code")).and(body_string_contains("client_key=awx")).and(body_string_contains("code_verifier="))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"access_token": "act.9", "expires_in": 86400, "open_id": "open-9", "refresh_token": "rft.9", "refresh_expires_in": 31536000, "scope": SCOPES, "token_type": "Bearer"})))
            .expect(1).mount(&server).await;
        creator_mock().mount(&server).await;
        let (s, _) = social(&server).await;
        let (account, exp) = finish_connect(&s, "awx", "shh", "http://127.0.0.1:1/callback/", "c0de", &oauth::pkce()).await.unwrap();
        assert_eq!((account.id.as_str(), account.name.as_str(), account.handle.as_deref()), ("open-9", "Me", Some("@me")));
        assert!(exp.unwrap() > now_secs() + 80000);
        assert_eq!(s.token(P, "refresh").unwrap().as_deref(), Some("rft.9"));

        // Token errors come back as HTTP 200 with an error field.
        let bad = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/tiktok/v2/oauth/token/"))
            .respond_with(
                ResponseTemplate::new(200)
                    .set_body_json(json!({"error": "invalid_grant", "error_description": "Authorization code is expired.", "log_id": "y"})),
            )
            .mount(&bad)
            .await;
        let (s2, _) = social(&bad).await;
        let err = finish_connect(&s2, "awx", "shh", "r", "old", &oauth::pkce()).await.unwrap_err().to_string();
        assert!(err.contains("Authorization code is expired"), "{err}");
    }

    #[tokio::test]
    async fn direct_post_uploads_and_waits_for_completion() {
        let server = MockServer::start().await;
        creator_mock().expect(2).mount(&server).await;
        Mock::given(method("POST")).and(path("/tiktok/v2/post/publish/video/init/")).and(header("authorization", "Bearer act.1"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"data": {"publish_id": "v_pub_file~1", "upload_url": format!("{}/tt-upload?upload_id=1", server.uri())}, "error": {"code": "ok", "message": "", "log_id": "x"}})))
            .expect(1).mount(&server).await;
        Mock::given(method("PUT"))
            .and(path("/tt-upload"))
            .and(header("content-range", "bytes 0-2999/3000"))
            .and(header("content-type", "video/mp4"))
            .respond_with(ResponseTemplate::new(201))
            .expect(1)
            .mount(&server)
            .await;
        // First poll: still processing. Second: done.
        Mock::given(method("POST"))
            .and(path("/tiktok/v2/post/publish/status/fetch/"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"data": {"status": "PROCESSING_UPLOAD"}, "error": {"code": "ok"}})))
            .up_to_n_times(1)
            .mount(&server)
            .await;
        Mock::given(method("POST"))
            .and(path("/tiktok/v2/post/publish/status/fetch/"))
            .respond_with(ResponseTemplate::new(200).set_body_json(
                json!({"data": {"status": "PUBLISH_COMPLETE", "publicaly_available_post_id": [7412345678901234567u64]}, "error": {"code": "ok"}}),
            ))
            .mount(&server)
            .await;

        let (s, conn) = social(&server).await;
        let dir = tempfile::tempdir().unwrap();
        let video = dir.path().join("v.mp4");
        std::fs::write(&video, vec![1u8; 3000]).unwrap();
        let req: PublishRequest =
            serde_json::from_value(json!({"video": video, "text": "How fridges began #history", "privacy": "SELF_ONLY", "ai_generated": true}))
                .unwrap();
        let out = publish(&s, &conn, &req, 3000, Arc::new(|_| {}), &CancellationToken::new()).await.unwrap();
        assert_eq!(out.status, "PUBLISH_COMPLETE");
        assert_eq!(out.id, "7412345678901234567");
        assert_eq!(out.url.as_deref(), Some("https://www.tiktok.com/@me/video/7412345678901234567"));

        let reqs = server.received_requests().await.unwrap();
        let init: Value = serde_json::from_slice(&reqs.iter().find(|r| r.url.path().ends_with("/video/init/")).unwrap().body).unwrap();
        assert_eq!(init["source_info"], json!({"source": "FILE_UPLOAD", "video_size": 3000, "chunk_size": 3000, "total_chunk_count": 1}));
        assert_eq!(init["post_info"]["privacy_level"], "SELF_ONLY");
        assert_eq!(init["post_info"]["title"], "How fridges began #history");
        assert_eq!(init["post_info"]["disable_duet"], true, "duet is off for this creator");
        assert_eq!(init["post_info"]["disable_comment"], false);
        assert_eq!(init["post_info"]["is_aigc"], true);
        assert_eq!(init["post_info"]["brand_content_toggle"], false);

        // A privacy level the creator does not offer is refused before anything is uploaded.
        let wrong: PublishRequest = serde_json::from_value(json!({"video": req.video, "privacy": "FOLLOWER_OF_CREATOR"})).unwrap();
        let err = publish(&s, &conn, &wrong, 3000, Arc::new(|_| {}), &CancellationToken::new()).await.unwrap_err().to_string();
        assert!(err.contains("PUBLIC_TO_EVERYONE, SELF_ONLY"), "{err}");
    }

    #[tokio::test]
    async fn draft_upload_and_unaudited_error() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/tiktok/v2/post/publish/inbox/video/init/"))
            .respond_with(ResponseTemplate::new(200).set_body_json(
                json!({"data": {"publish_id": "v_inbox_file~2", "upload_url": format!("{}/tt-upload", server.uri())}, "error": {"code": "ok"}}),
            ))
            .expect(1)
            .mount(&server)
            .await;
        Mock::given(method("PUT")).and(path("/tt-upload")).respond_with(ResponseTemplate::new(201)).mount(&server).await;
        Mock::given(method("POST"))
            .and(path("/tiktok/v2/post/publish/status/fetch/"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"data": {"status": "SEND_TO_USER_INBOX"}, "error": {"code": "ok"}})))
            .mount(&server)
            .await;
        creator_mock().mount(&server).await;
        Mock::given(method("POST")).and(path("/tiktok/v2/post/publish/video/init/"))
            .respond_with(ResponseTemplate::new(403).set_body_json(json!({"data": {}, "error": {"code": "unaudited_client_can_only_post_to_private_accounts", "message": "Please review our integration guidelines", "log_id": "z"}})))
            .mount(&server).await;

        let (s, conn) = social(&server).await;
        let dir = tempfile::tempdir().unwrap();
        let video = dir.path().join("v.mp4");
        std::fs::write(&video, vec![1u8; 10]).unwrap();
        let draft: PublishRequest = serde_json::from_value(json!({"video": video, "tiktok_draft": true})).unwrap();
        let out = publish(&s, &conn, &draft, 10, Arc::new(|_| {}), &CancellationToken::new()).await.unwrap();
        assert_eq!((out.status.as_str(), out.id.as_str(), out.url), ("SEND_TO_USER_INBOX", "v_inbox_file~2", None));
        assert!(out.note.unwrap().contains("inbox"));

        let direct: PublishRequest = serde_json::from_value(json!({"video": draft.video, "privacy": "PUBLIC_TO_EVERYONE"})).unwrap();
        let err = publish(&s, &conn, &direct, 10, Arc::new(|_| {}), &CancellationToken::new()).await.unwrap_err().to_string();
        assert!(err.contains("has not been audited") && err.contains("draft"), "{err}");
    }
}
