//! OAuth plumbing shared by the three platforms: PKCE and a one-shot loopback listener.
//!
//! The app opens the platform's consent page in the system browser and listens on
//! `127.0.0.1:<port>` for the redirect, as desktop apps are expected to do. The password
//! is typed on the platform's own page and never passes through the Studio.

use crate::{Error, Result};
use base64::Engine;
use rand::Rng;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio_util::sync::CancellationToken;

#[derive(Debug, Clone)]
pub struct Pkce {
    pub verifier: String,
    /// `base64url(sha256(verifier))` – what Google expects.
    pub challenge_b64: String,
    /// `hex(sha256(verifier))` – what TikTok's desktop flow expects.
    pub challenge_hex: String,
}

/// A fresh verifier (64 characters from the unreserved set) with both challenge encodings.
pub fn pkce() -> Pkce {
    const CHARS: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
    let mut rng = rand::rng();
    let verifier: String = (0..64).map(|_| CHARS[rng.random_range(0..CHARS.len())] as char).collect();
    let digest = Sha256::digest(verifier.as_bytes());
    Pkce { challenge_b64: base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(digest), challenge_hex: hex::encode(digest), verifier }
}

pub fn random_state() -> String {
    crate::util::random_hex(16)
}

#[derive(Debug, Clone, PartialEq)]
pub struct Callback {
    pub code: String,
    pub params: BTreeMap<String, String>,
}

/// Listens for the OAuth redirect.
pub struct Loopback {
    listeners: Vec<TcpListener>,
    pub port: u16,
}

impl Loopback {
    /// Bind `127.0.0.1:<port>` (and `[::1]` when available, since browsers may resolve
    /// `localhost` to either). Port 0 picks a free port.
    pub async fn bind(port: u16) -> Result<Self> {
        let v4 = TcpListener::bind(("127.0.0.1", port)).await.map_err(|e| {
            Error::msg(format!(
                "Port {port} on this computer is in use ({e}). Close the program using it or choose another port for this connection."
            ))
        })?;
        let port = v4.local_addr()?.port();
        let mut listeners = vec![v4];
        if let Ok(v6) = TcpListener::bind(("::1", port)).await {
            listeners.push(v6);
        }
        Ok(Self { listeners, port })
    }

    async fn accept(&self) -> std::io::Result<TcpStream> {
        if self.listeners.len() == 2 {
            tokio::select! {
                a = self.listeners[0].accept() => a.map(|(s, _)| s),
                b = self.listeners[1].accept() => b.map(|(s, _)| s),
            }
        } else {
            self.listeners[0].accept().await.map(|(s, _)| s)
        }
    }

    /// Wait for `GET /callback?...` with the expected `state`.
    pub async fn wait(self, expected_state: &str, timeout: Duration, cancel: &CancellationToken) -> Result<Callback> {
        let deadline = tokio::time::sleep(timeout);
        tokio::pin!(deadline);
        loop {
            let mut stream = tokio::select! {
                s = self.accept() => s?,
                _ = &mut deadline => return Err(Error::msg("No answer from the browser after five minutes. Start the connection again.")),
                _ = cancel.cancelled() => return Err(Error::Cancelled),
            };
            let Some(target) = read_request_target(&mut stream).await else { continue };
            let (path, query) = target.split_once('?').unwrap_or((target.as_str(), ""));
            if path.trim_end_matches('/') != "/callback" {
                respond(&mut stream, 404, "Not found", "Nothing here.").await;
                continue;
            }
            let params: BTreeMap<String, String> =
                url::form_urlencoded::parse(query.as_bytes()).map(|(k, v)| (k.into_owned(), v.into_owned())).collect();
            if let Some(err) = params.get("error") {
                let detail = params.get("error_description").or(params.get("error_reason")).cloned().unwrap_or_default();
                respond(&mut stream, 200, "Not connected", "The connection was declined. You can close this tab.").await;
                return Err(Error::msg(format!("The platform declined the connection: {err} {detail}").trim().to_string()));
            }
            if params.get("state").map(String::as_str) != Some(expected_state) {
                // Not ours (stale tab, or something probing the port): ignore and keep waiting.
                respond(&mut stream, 400, "Expired", "This sign-in link is no longer valid. Start again from Reelwright.").await;
                continue;
            }
            let Some(code) = params.get("code").filter(|c| !c.is_empty()).cloned() else {
                respond(&mut stream, 400, "Missing code", "The platform did not send a code.").await;
                return Err(Error::msg("The platform redirected back without an authorization code."));
            };
            respond(&mut stream, 200, "Connected", "You can close this tab and return to Reelwright.").await;
            return Ok(Callback { code, params });
        }
    }
}

/// The request target of an HTTP request (`/callback?code=...`), or `None` when the
/// connection sent something else.
async fn read_request_target(stream: &mut TcpStream) -> Option<String> {
    let mut buf = Vec::with_capacity(2048);
    let mut chunk = [0u8; 1024];
    let read = async {
        loop {
            let n = stream.read(&mut chunk).await.ok()?;
            if n == 0 {
                break;
            }
            buf.extend_from_slice(&chunk[..n]);
            if buf.windows(4).any(|w| w == b"\r\n\r\n") || buf.len() > 16 * 1024 {
                break;
            }
        }
        Some(())
    };
    tokio::time::timeout(Duration::from_secs(5), read).await.ok()??;
    let text = String::from_utf8_lossy(&buf);
    let mut parts = text.lines().next()?.split_whitespace();
    (parts.next()? == "GET").then_some(())?;
    Some(parts.next()?.to_string())
}

async fn respond(stream: &mut TcpStream, status: u16, title: &str, message: &str) {
    let body = format!(
        "<!doctype html><meta charset=utf-8><title>Reelwright</title>\
         <body style=\"margin:0;display:grid;place-items:center;height:100vh;background:#0e0f13;color:#f3efe6;font:16px system-ui\">\
         <div style=\"text-align:center\"><h1 style=\"font-size:28px;margin:0 0 8px\">{title}</h1><p style=\"opacity:.7\">{message}</p></div>"
    );
    let reason = if status == 200 { "OK" } else { "Error" };
    let head = format!(
        "HTTP/1.1 {status} {reason}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(head.as_bytes()).await;
    let _ = stream.write_all(body.as_bytes()).await;
    let _ = stream.shutdown().await;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pkce_values_match_the_spec() {
        let p = pkce();
        assert_eq!(p.verifier.len(), 64);
        assert!(p.verifier.chars().all(|c| c.is_ascii_alphanumeric() || "-._~".contains(c)));
        assert_eq!(p.challenge_hex.len(), 64);
        assert_eq!(p.challenge_b64.len(), 43);
        assert!(!p.challenge_b64.contains(['+', '/', '=']));
        assert_ne!(pkce().verifier, p.verifier);
        // RFC 7636 appendix B test vector.
        let digest = Sha256::digest(b"dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk");
        assert_eq!(base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(digest), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    }

    async fn get(port: u16, target: &str) -> String {
        let mut s = TcpStream::connect(("127.0.0.1", port)).await.unwrap();
        s.write_all(format!("GET {target} HTTP/1.1\r\nHost: localhost\r\n\r\n").as_bytes()).await.unwrap();
        let mut out = String::new();
        s.read_to_string(&mut out).await.unwrap();
        out
    }

    #[tokio::test]
    async fn loopback_returns_the_code_for_the_right_state_only() {
        let lb = Loopback::bind(0).await.unwrap();
        let port = lb.port;
        let cancel = CancellationToken::new();
        let waiter = tokio::spawn(async move { lb.wait("good", Duration::from_secs(10), &cancel).await });

        assert!(get(port, "/favicon.ico").await.starts_with("HTTP/1.1 404"));
        assert!(get(port, "/callback?code=stolen&state=wrong").await.starts_with("HTTP/1.1 400"));
        let ok = get(port, "/callback/?code=abc%2F123&state=good&scopes=video.publish").await;
        assert!(ok.starts_with("HTTP/1.1 200") && ok.contains("Connected"));

        let cb = waiter.await.unwrap().unwrap();
        assert_eq!(cb.code, "abc/123");
        assert_eq!(cb.params.get("scopes").map(String::as_str), Some("video.publish"));
    }

    #[tokio::test]
    async fn loopback_reports_denial_timeout_and_cancel() {
        let lb = Loopback::bind(0).await.unwrap();
        let port = lb.port;
        let cancel = CancellationToken::new();
        let waiter = tokio::spawn(async move { lb.wait("s", Duration::from_secs(10), &cancel).await });
        get(port, "/callback?error=access_denied&error_description=User+said+no&state=s").await;
        let err = waiter.await.unwrap().unwrap_err().to_string();
        assert!(err.contains("access_denied") && err.contains("User said no"), "{err}");

        let lb = Loopback::bind(0).await.unwrap();
        assert!(lb.wait("s", Duration::from_millis(50), &CancellationToken::new()).await.unwrap_err().to_string().contains("No answer"));

        let lb = Loopback::bind(0).await.unwrap();
        let cancel = CancellationToken::new();
        cancel.cancel();
        assert!(matches!(lb.wait("s", Duration::from_secs(5), &cancel).await, Err(Error::Cancelled)));

        // A port that is taken gives a readable message.
        let held = Loopback::bind(0).await.unwrap();
        assert!(Loopback::bind(held.port).await.err().unwrap().to_string().contains("in use"));
    }
}
