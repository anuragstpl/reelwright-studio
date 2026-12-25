//! Instagram Reels through the Graph API with Facebook Login.
//!
//! This login type is used (instead of "Instagram Login") because it is the one that
//! accepts a **resumable upload of a local file**; the other only takes a public
//! `video_url`, which a desktop app does not have.
//!
//! Requirements on the account side: an Instagram professional (Business or Creator)
//! account linked to a Facebook Page. While the Meta app is in development mode it works
//! for accounts that have a role on the app.

use super::{file_body, read_json, Endpoints, Platform, ProgressFn, PublishProgress, PublishRequest, PublishResult, Social};
use crate::settings::{Account, Connection};
use crate::util::now_secs;
use crate::{Error, Result};
use serde_json::{json, Value};
use tokio_util::sync::CancellationToken;

const P: Platform = Platform::Instagram;
pub const GRAPH_VERSION: &str = "v25.0";
const SCOPES: &str = "instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement";

pub(crate) fn auth_url(ep: &Endpoints, app_id: &str, redirect: &str, state: &str) -> String {
    let mut url = url::Url::parse(&format!("{}/{GRAPH_VERSION}/dialog/oauth", ep.meta_dialog)).expect("valid auth url");
    url.query_pairs_mut()
        .append_pair("client_id", app_id)
        .append_pair("redirect_uri", redirect)
        .append_pair("state", state)
        .append_pair("response_type", "code")
        .append_pair("scope", SCOPES);
    url.into()
}

fn graph(s: &Social, path: &str) -> String {
    format!("{}/{GRAPH_VERSION}/{}", s.ep.meta_graph, path.trim_start_matches('/'))
}

pub(crate) async fn finish_connect(s: &Social, app_id: &str, secret: &str, redirect: &str, code: &str) -> Result<(Account, Option<u64>)> {
    // Code → short-lived user token → long-lived user token (about 60 days).
    let resp = s
        .http
        .get(graph(s, "oauth/access_token"))
        .query(&[("client_id", app_id), ("redirect_uri", redirect), ("client_secret", secret), ("code", code)])
        .send()
        .await?;
    let short = read_json(P, resp).await?;
    let short = short["access_token"].as_str().ok_or_else(|| Error::platform("Instagram", "no access token in the reply"))?;
    let resp = s
        .http
        .get(graph(s, "oauth/access_token"))
        .query(&[("grant_type", "fb_exchange_token"), ("client_id", app_id), ("client_secret", secret), ("fb_exchange_token", short)])
        .send()
        .await?;
    let long = read_json(P, resp).await?;
    let user_token = long["access_token"].as_str().unwrap_or(short).to_string();
    let expires_at = long["expires_in"].as_u64().map(|e| now_secs() + e);

    // Find the Instagram professional account behind one of the user's Pages.
    let resp = s
        .http
        .get(graph(s, "me/accounts"))
        .query(&[("fields", "id,name,access_token,instagram_business_account{id,username}"), ("limit", "100")])
        .bearer_auth(&user_token)
        .send()
        .await?;
    let pages = read_json(P, resp).await?;
    let page = pages["data"]
        .as_array()
        .and_then(|list| list.iter().find(|p| p["instagram_business_account"]["id"].is_string()))
        .ok_or_else(|| {
            Error::platform(
                "Instagram",
                "No Instagram professional account was found. Switch the Instagram account to Business or Creator, link it to a Facebook Page you manage, and tick that Page on the Facebook consent screen.",
            )
        })?;
    let ig = &page["instagram_business_account"];
    let username = ig["username"].as_str().unwrap_or_default();
    s.set_token(P, "access", &user_token)?;
    if let Some(page_token) = page["access_token"].as_str() {
        s.set_token(P, "page", page_token)?;
    }
    let account = Account {
        id: ig["id"].as_str().unwrap_or_default().to_string(),
        name: if username.is_empty() { page["name"].as_str().unwrap_or("Instagram account").to_string() } else { username.to_string() },
        handle: Some(username).filter(|u| !u.is_empty()).map(|u| format!("@{u}")),
        connected_at: 0,
    };
    Ok((account, expires_at))
}

fn is_auth_error(e: &Error) -> bool {
    matches!(e, Error::Platform { message, .. } if message.contains("(190,") || message.contains("OAuth") || message.contains("(10,") || message.contains("(200,"))
}

pub(crate) async fn publish(
    s: &Social,
    conn: &Connection,
    req: &PublishRequest,
    size: u64,
    progress: ProgressFn,
    cancel: &CancellationToken,
) -> Result<PublishResult> {
    let ig_id =
        conn.account.as_ref().map(|a| a.id.clone()).filter(|id| !id.is_empty()).ok_or_else(|| Error::msg("Connect the Instagram account again."))?;
    if conn.token_expires_at.is_some_and(|t| t <= now_secs()) {
        return Err(Error::msg("The Instagram sign-in has expired (Meta tokens last about 60 days). Connect the account again."));
    }
    // Meta documents the Page token for these calls; the user token also works for many
    // accounts, so it is tried when the Page token is refused.
    let mut tokens: Vec<String> = Vec::new();
    for what in ["page", "access"] {
        if let Some(t) = s.token(P, what)? {
            tokens.push(t);
        }
    }
    if tokens.is_empty() {
        return Err(Error::msg("Connect the Instagram account again."));
    }

    // Step 1: create the media container for a resumable upload.
    let body = json!({
        "media_type": "REELS",
        "upload_type": "resumable",
        "caption": crate::util::truncate_chars(req.text.trim(), 2200),
        "share_to_feed": req.share_to_feed
    });
    let mut token = tokens[0].clone();
    let mut container: Option<Value> = None;
    let mut last_err = None;
    for t in &tokens {
        let resp = s.http.post(graph(s, &format!("{ig_id}/media"))).bearer_auth(t).json(&body).send().await?;
        match read_json(P, resp).await {
            Ok(v) => {
                token = t.clone();
                container = Some(v);
                break;
            }
            Err(e) if is_auth_error(&e) => last_err = Some(e),
            Err(e) => return Err(e),
        }
    }
    let container = match container {
        Some(c) => c,
        None => return Err(last_err.unwrap_or_else(|| Error::platform("Instagram", "could not create the reel"))),
    };
    let container_id = container["id"].as_str().ok_or_else(|| Error::platform("Instagram", "no container id in the reply"))?.to_string();
    let upload_uri = container["uri"].as_str().ok_or_else(|| Error::platform("Instagram", "no upload address in the reply"))?.to_string();

    // Step 2: upload the file to the address Meta returned (on rupload.facebook.com).
    let file = file_body(&req.video, 0, size, P, 0, size, progress.clone()).await?;
    let send = s
        .http
        .post(&upload_uri)
        .header(reqwest::header::AUTHORIZATION, format!("OAuth {token}"))
        .header("offset", "0")
        .header("file_size", size.to_string())
        .header(reqwest::header::CONTENT_LENGTH, size)
        .body(file)
        .send();
    let resp = tokio::select! {
        r = send => r?,
        _ = cancel.cancelled() => return Err(Error::Cancelled),
    };
    let up = read_json(P, resp).await?;
    if up["success"].as_bool() == Some(false) {
        return Err(Error::platform("Instagram", format!("upload failed: {}", up["message"].as_str().unwrap_or("unknown"))));
    }

    // Step 3: wait until Meta has processed the video.
    progress(PublishProgress { platform: P, stage: "processing".into(), sent: size, total: size });
    let mut ready = false;
    for _ in 0..60 {
        tokio::select! {
            _ = tokio::time::sleep(s.poll) => {}
            _ = cancel.cancelled() => return Err(Error::Cancelled),
        }
        let resp = s.http.get(graph(s, &container_id)).query(&[("fields", "status_code,status")]).bearer_auth(&token).send().await?;
        let v = read_json(P, resp).await?;
        match v["status_code"].as_str().unwrap_or("") {
            "FINISHED" => {
                ready = true;
                break;
            }
            "ERROR" | "EXPIRED" => {
                let why = v["status"].as_str().unwrap_or("Instagram could not process the video");
                return Err(Error::platform(
                    "Instagram",
                    format!("{why}. Reels need an MP4 with H.264 video and AAC audio in a vertical 9:16 frame."),
                ));
            }
            _ => {}
        }
    }
    if !ready {
        return Err(Error::platform(
            "Instagram",
            "Instagram is still processing the video after five minutes. It was not published; try again later.",
        ));
    }

    // Step 4: publish, then look up the link.
    progress(PublishProgress { platform: P, stage: "publishing".into(), sent: size, total: size });
    let resp =
        s.http.post(graph(s, &format!("{ig_id}/media_publish"))).bearer_auth(&token).json(&json!({ "creation_id": container_id })).send().await?;
    let published = read_json(P, resp).await?;
    let media_id = published["id"].as_str().ok_or_else(|| Error::platform("Instagram", "published, but no media id came back"))?.to_string();
    let permalink = match s.http.get(graph(s, &media_id)).query(&[("fields", "permalink")]).bearer_auth(&token).send().await {
        Ok(resp) => read_json(P, resp).await.ok().and_then(|v| v["permalink"].as_str().map(str::to_string)),
        Err(_) => None,
    };
    Ok(PublishResult { platform: P, id: media_id, url: permalink, status: "PUBLISHED".into(), note: None })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::secrets::Secrets;
    use std::sync::Arc;
    use std::time::Duration;
    use wiremock::matchers::{header, method, path, query_param};
    use wiremock::{Mock, MockServer, ResponseTemplate};

    #[test]
    fn consent_url_asks_for_publishing_scopes() {
        let url = auth_url(&Endpoints::default(), "1234", "http://localhost:53684/callback", "st");
        assert!(url.starts_with("https://www.facebook.com/v25.0/dialog/oauth?"));
        let q: std::collections::HashMap<_, _> = url::Url::parse(&url).unwrap().query_pairs().into_owned().collect();
        assert_eq!(q["redirect_uri"], "http://localhost:53684/callback");
        assert!(q["scope"].contains("instagram_content_publish") && q["scope"].contains("pages_show_list"));
        assert_eq!(q["response_type"], "code");
    }

    #[tokio::test]
    async fn connects_through_a_page_and_publishes_a_reel() {
        let server = MockServer::start().await;
        let g = "/graph/v25.0";
        Mock::given(method("GET"))
            .and(path(format!("{g}/oauth/access_token")))
            .and(query_param("code", "c0de"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"access_token": "short", "token_type": "bearer", "expires_in": 5000})))
            .expect(1)
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path(format!("{g}/oauth/access_token")))
            .and(query_param("grant_type", "fb_exchange_token"))
            .and(query_param("fb_exchange_token", "short"))
            .respond_with(
                ResponseTemplate::new(200).set_body_json(json!({"access_token": "long-user", "token_type": "bearer", "expires_in": 5183944})),
            )
            .expect(1)
            .mount(&server)
            .await;
        Mock::given(method("GET")).and(path(format!("{g}/me/accounts"))).and(header("authorization", "Bearer long-user"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"data": [
                {"id": "p0", "name": "Page without IG", "access_token": "pt0"},
                {"id": "p1", "name": "My Page", "access_token": "page-token", "instagram_business_account": {"id": "1789", "username": "howitstarted"}}
            ]})))
            .mount(&server).await;

        let s = Social::with_endpoints(Secrets::memory(), Endpoints::local(&server.uri())).unwrap().with_poll_interval(Duration::from_millis(5));
        let (account, exp) = finish_connect(&s, "app", "secret", "http://localhost:1/callback", "c0de").await.unwrap();
        assert_eq!((account.id.as_str(), account.name.as_str(), account.handle.as_deref()), ("1789", "howitstarted", Some("@howitstarted")));
        assert!(exp.unwrap() > now_secs() + 5_000_000);
        assert_eq!(s.token(P, "page").unwrap().as_deref(), Some("page-token"));
        assert_eq!(s.token(P, "access").unwrap().as_deref(), Some("long-user"));

        // Publishing: the Page token is refused, the user token is accepted.
        Mock::given(method("POST"))
            .and(path(format!("{g}/1789/media")))
            .and(header("authorization", "Bearer page-token"))
            .respond_with(
                ResponseTemplate::new(400)
                    .set_body_json(json!({"error": {"message": "Invalid OAuth access token.", "type": "OAuthException", "code": 190}})),
            )
            .expect(1)
            .mount(&server)
            .await;
        Mock::given(method("POST"))
            .and(path(format!("{g}/1789/media")))
            .and(header("authorization", "Bearer long-user"))
            .respond_with(
                ResponseTemplate::new(200)
                    .set_body_json(json!({"id": "cont1", "uri": format!("{}/rupload/ig-api-upload/v25.0/cont1", server.uri())})),
            )
            .expect(1)
            .mount(&server)
            .await;
        Mock::given(method("POST"))
            .and(path("/rupload/ig-api-upload/v25.0/cont1"))
            .and(header("authorization", "OAuth long-user"))
            .and(header("offset", "0"))
            .and(header("file_size", "4000"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"success": true, "message": "Upload successful."})))
            .expect(1)
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path(format!("{g}/cont1")))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"status_code": "IN_PROGRESS", "id": "cont1"})))
            .up_to_n_times(2)
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path(format!("{g}/cont1")))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"status_code": "FINISHED", "id": "cont1"})))
            .mount(&server)
            .await;
        Mock::given(method("POST"))
            .and(path(format!("{g}/1789/media_publish")))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"id": "media9"})))
            .expect(1)
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path(format!("{g}/media9")))
            .and(query_param("fields", "permalink"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"permalink": "https://www.instagram.com/reel/Cxyz/", "id": "media9"})))
            .mount(&server)
            .await;

        let dir = tempfile::tempdir().unwrap();
        let video = dir.path().join("v.mp4");
        std::fs::write(&video, vec![3u8; 4000]).unwrap();
        let conn = Connection { client_id: "app".into(), account: Some(account), token_expires_at: exp, ..Default::default() };
        let req: PublishRequest = serde_json::from_value(json!({"video": video, "text": "Before fridges… #history"})).unwrap();
        let stages = Arc::new(std::sync::Mutex::new(Vec::new()));
        let st = stages.clone();
        let progress: ProgressFn = Arc::new(move |p| {
            let mut s = st.lock().unwrap();
            if s.last() != Some(&p.stage) {
                s.push(p.stage);
            }
        });
        let out = publish(&s, &conn, &req, 4000, progress, &CancellationToken::new()).await.unwrap();
        assert_eq!((out.id.as_str(), out.status.as_str()), ("media9", "PUBLISHED"));
        assert_eq!(out.url.as_deref(), Some("https://www.instagram.com/reel/Cxyz/"));
        assert_eq!(*stages.lock().unwrap(), vec!["uploading", "processing", "publishing"]);

        let reqs = server.received_requests().await.unwrap();
        let create = reqs.iter().rfind(|r| r.url.path().ends_with("/1789/media")).unwrap();
        let body: Value = serde_json::from_slice(&create.body).unwrap();
        assert_eq!(body, json!({"media_type": "REELS", "upload_type": "resumable", "caption": "Before fridges… #history", "share_to_feed": true}));
        let upload = reqs.iter().find(|r| r.url.path().contains("/rupload/")).unwrap();
        assert_eq!(upload.body, vec![3u8; 4000]);
        let publish_call: Value = serde_json::from_slice(&reqs.iter().find(|r| r.url.path().ends_with("/media_publish")).unwrap().body).unwrap();
        assert_eq!(publish_call, json!({"creation_id": "cont1"}));
    }

    #[tokio::test]
    async fn explains_missing_professional_account_processing_errors_and_expiry() {
        let server = MockServer::start().await;
        let g = "/graph/v25.0";
        Mock::given(method("GET"))
            .and(path(format!("{g}/oauth/access_token")))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"access_token": "t", "expires_in": 100})))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path(format!("{g}/me/accounts")))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"data": [{"id": "p0", "name": "Page", "access_token": "pt"}]})))
            .mount(&server)
            .await;
        let s = Social::with_endpoints(Secrets::memory(), Endpoints::local(&server.uri())).unwrap().with_poll_interval(Duration::from_millis(5));
        let err = finish_connect(&s, "app", "secret", "r", "c").await.unwrap_err().to_string();
        assert!(err.contains("Business or Creator"), "{err}");

        s.set_token(P, "access", "t").unwrap();
        Mock::given(method("POST"))
            .and(path(format!("{g}/55/media")))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"id": "c2", "uri": format!("{}/rupload/c2", server.uri())})))
            .mount(&server)
            .await;
        Mock::given(method("POST"))
            .and(path("/rupload/c2"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"success": true})))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path(format!("{g}/c2")))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({"status_code": "ERROR", "status": "Error: Unsupported aspect ratio"})))
            .mount(&server)
            .await;
        let dir = tempfile::tempdir().unwrap();
        let video = dir.path().join("v.mp4");
        std::fs::write(&video, b"1234").unwrap();
        let account = Account { id: "55".into(), ..Default::default() };
        let conn = Connection { account: Some(account.clone()), token_expires_at: Some(now_secs() + 1000), ..Default::default() };
        let req: PublishRequest = serde_json::from_value(json!({"video": video})).unwrap();
        let err = publish(&s, &conn, &req, 4, Arc::new(|_| {}), &CancellationToken::new()).await.unwrap_err().to_string();
        assert!(err.contains("Unsupported aspect ratio") && err.contains("9:16"), "{err}");

        let expired = Connection { account: Some(account), token_expires_at: Some(5), ..Default::default() };
        let err = publish(&s, &expired, &req, 4, Arc::new(|_| {}), &CancellationToken::new()).await.unwrap_err().to_string();
        assert!(err.contains("expired"), "{err}");
    }
}
