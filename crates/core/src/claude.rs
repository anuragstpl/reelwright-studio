//! Claude API client: model list and streaming Messages.
//!
//! Wire format follows <https://platform.claude.com/docs/en/api/overview> with API version
//! `2026-10-21`. That version rejects `temperature`, `top_p` and `top_k`, so no sampling
//! parameters are sent.

use crate::{Error, Result};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tokio_util::sync::CancellationToken;

pub const API_VERSION: &str = "2026-10-21";
pub const DEFAULT_BASE_URL: &str = "https://api.anthropic.com";
/// Used only when the model list cannot be fetched and nothing is chosen in Settings.
pub const FALLBACK_MODEL: &str = "claude-sonnet-5-6";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ModelInfo {
    pub id: String,
    #[serde(default)]
    pub display_name: String,
    #[serde(default)]
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ChatMessage {
    /// `user` or `assistant`.
    pub role: String,
    pub content: String,
}

impl ChatMessage {
    pub fn user(content: impl Into<String>) -> Self {
        Self { role: "user".into(), content: content.into() }
    }
    pub fn assistant(content: impl Into<String>) -> Self {
        Self { role: "assistant".into(), content: content.into() }
    }
}

#[derive(Debug, Clone)]
pub struct MessageRequest {
    pub model: String,
    pub max_tokens: u32,
    /// Sent as one cached block, so the skill text is not billed in full on every step.
    pub system: String,
    pub messages: Vec<ChatMessage>,
}

#[derive(Debug, Clone, Default, Serialize, PartialEq)]
pub struct Completion {
    pub text: String,
    pub stop_reason: Option<String>,
    pub model: String,
    pub input_tokens: u64,
    pub output_tokens: u64,
    pub cache_read_tokens: u64,
}

impl Completion {
    /// True when Claude ran out of output tokens before finishing.
    pub fn truncated(&self) -> bool {
        self.stop_reason.as_deref() == Some("max_tokens")
    }
}

#[derive(Clone)]
pub struct ClaudeClient {
    http: reqwest::Client,
    base_url: String,
    api_key: String,
}

impl ClaudeClient {
    pub fn new(api_key: impl Into<String>) -> Result<Self> {
        let http = reqwest::Client::builder()
            .user_agent(concat!("reelwright/", env!("CARGO_PKG_VERSION")))
            .connect_timeout(std::time::Duration::from_secs(20))
            .read_timeout(std::time::Duration::from_secs(120))
            .build()?;
        Ok(Self { http, base_url: DEFAULT_BASE_URL.into(), api_key: api_key.into() })
    }

    pub fn with_base_url(mut self, url: &str) -> Self {
        self.base_url = url.trim_end_matches('/').to_string();
        self
    }

    fn request(&self, method: reqwest::Method, path: &str) -> reqwest::RequestBuilder {
        self.http
            .request(method, format!("{}{}", self.base_url, path))
            .header("x-api-key", &self.api_key)
            .header("anthropic-version", API_VERSION)
            .header("content-type", "application/json")
    }

    /// Every model the key can use, newest first.
    pub async fn list_models(&self) -> Result<Vec<ModelInfo>> {
        #[derive(Deserialize)]
        struct Page {
            data: Vec<ModelInfo>,
            #[serde(default)]
            has_more: bool,
            #[serde(default)]
            last_id: Option<String>,
        }
        let mut out = Vec::new();
        let mut after: Option<String> = None;
        for _ in 0..10 {
            let mut req = self.request(reqwest::Method::GET, "/v1/models").query(&[("limit", "100")]);
            if let Some(a) = &after {
                req = req.query(&[("after_id", a.as_str())]);
            }
            let resp = req.send().await?;
            let status = resp.status();
            let body = resp.text().await?;
            if !status.is_success() {
                return Err(api_error(status.as_u16(), &body));
            }
            let page: Page = serde_json::from_str(&body)?;
            out.extend(page.data);
            match (page.has_more, page.last_id) {
                (true, Some(last)) => after = Some(last),
                _ => break,
            }
        }
        out.sort_by(|a, b| b.created_at.cmp(&a.created_at));
        Ok(out)
    }

    /// Send a message and stream the reply. `on_text` receives each piece of text as it
    /// arrives; the full text is also returned.
    pub async fn stream(&self, req: &MessageRequest, cancel: &CancellationToken, mut on_text: impl FnMut(&str) + Send) -> Result<Completion> {
        let body = json!({
            "model": req.model,
            "max_tokens": req.max_tokens,
            "stream": true,
            "system": [{ "type": "text", "text": req.system, "cache_control": { "type": "ephemeral" } }],
            "messages": req.messages,
        });
        let send = self.request(reqwest::Method::POST, "/v1/messages").json(&body).send();
        let resp = tokio::select! {
            r = send => r?,
            _ = cancel.cancelled() => return Err(Error::Cancelled),
        };
        let status = resp.status();
        if !status.is_success() {
            let text = resp.text().await.unwrap_or_default();
            return Err(api_error(status.as_u16(), &text));
        }

        let mut parser = SseParser::default();
        let mut done = Completion { model: req.model.clone(), ..Default::default() };
        let mut stream = resp.bytes_stream();
        loop {
            let chunk = tokio::select! {
                c = stream.next() => c,
                _ = cancel.cancelled() => return Err(Error::Cancelled),
            };
            let Some(chunk) = chunk else { break };
            for event in parser.push(&chunk?) {
                if apply_event(&event, &mut done, &mut on_text)? {
                    return Ok(done);
                }
            }
        }
        if done.stop_reason.is_none() && done.text.is_empty() {
            return Err(Error::msg("Claude closed the connection without answering. Try again."));
        }
        Ok(done)
    }
}

fn api_error(status: u16, body: &str) -> Error {
    let v: Value = serde_json::from_str(body).unwrap_or(Value::Null);
    let kind = v["error"]["type"].as_str().unwrap_or("error").to_string();
    let mut message = v["error"]["message"].as_str().unwrap_or("").to_string();
    if message.is_empty() {
        message = crate::util::truncate_chars(body.trim(), 300);
    }
    let hint = match status {
        401 => " Check the API key in Settings.",
        403 => " This key is not allowed to do that.",
        404 => " The model may not be available to this key; pick another in Settings.",
        429 => " The key hit its rate limit; wait a little and try again.",
        529 => " Claude is overloaded right now; try again shortly.",
        _ => "",
    };
    Error::Api { status, kind, message: format!("{message}{hint}") }
}

/// Fold one stream event into the completion. Returns `true` at `message_stop`.
fn apply_event(ev: &SseEvent, done: &mut Completion, on_text: &mut impl FnMut(&str)) -> Result<bool> {
    let Ok(v) = serde_json::from_str::<Value>(&ev.data) else { return Ok(false) };
    match v["type"].as_str().unwrap_or(ev.event.as_str()) {
        "message_start" => {
            let m = &v["message"];
            if let Some(model) = m["model"].as_str() {
                done.model = model.to_string();
            }
            done.input_tokens = m["usage"]["input_tokens"].as_u64().unwrap_or(0);
            done.cache_read_tokens = m["usage"]["cache_read_input_tokens"].as_u64().unwrap_or(0);
        }
        "content_block_delta" => {
            // Thinking and signature deltas are ignored; only answer text is collected.
            if v["delta"]["type"] == "text_delta" {
                if let Some(t) = v["delta"]["text"].as_str() {
                    done.text.push_str(t);
                    on_text(t);
                }
            }
        }
        "message_delta" => {
            if let Some(r) = v["delta"]["stop_reason"].as_str() {
                done.stop_reason = Some(r.to_string());
            }
            if let Some(n) = v["usage"]["output_tokens"].as_u64() {
                done.output_tokens = n;
            }
        }
        "message_stop" => return Ok(true),
        "error" => {
            let kind = v["error"]["type"].as_str().unwrap_or("error").to_string();
            let message = v["error"]["message"].as_str().unwrap_or("stream error").to_string();
            let status = if kind == "overloaded_error" { 529 } else { 500 };
            return Err(Error::Api { status, kind, message });
        }
        _ => {} // ping, content_block_start/stop and any event type added later
    }
    Ok(false)
}

#[derive(Debug, Clone, PartialEq, Default)]
pub struct SseEvent {
    pub event: String,
    pub data: String,
}

/// Incremental server-sent-events parser. Bytes may arrive split anywhere, including in
/// the middle of a UTF-8 character, so the buffer is kept as bytes until a full event is in.
#[derive(Default)]
pub struct SseParser {
    buf: Vec<u8>,
}

impl SseParser {
    pub fn push(&mut self, chunk: &[u8]) -> Vec<SseEvent> {
        self.buf.extend_from_slice(chunk);
        let mut events = Vec::new();
        loop {
            // An event ends at a blank line: "\n\n" or "\r\n\r\n".
            let lf = find(&self.buf, b"\n\n").map(|i| (i, 2));
            let crlf = find(&self.buf, b"\r\n\r\n").map(|i| (i, 4));
            let (pos, sep) = match (lf, crlf) {
                (Some(a), Some(b)) => {
                    if a.0 < b.0 {
                        a
                    } else {
                        b
                    }
                }
                (Some(a), None) => a,
                (None, Some(b)) => b,
                (None, None) => break,
            };
            let raw: Vec<u8> = self.buf.drain(..pos + sep).collect();
            let text = String::from_utf8_lossy(&raw[..pos]);
            let mut ev = SseEvent::default();
            for line in text.lines() {
                if let Some(v) = line.strip_prefix("event:") {
                    ev.event = v.trim().to_string();
                } else if let Some(v) = line.strip_prefix("data:") {
                    if !ev.data.is_empty() {
                        ev.data.push('\n');
                    }
                    ev.data.push_str(v.strip_prefix(' ').unwrap_or(v));
                }
            }
            if !ev.event.is_empty() || !ev.data.is_empty() {
                events.push(ev);
            }
        }
        events
    }
}

fn find(hay: &[u8], needle: &[u8]) -> Option<usize> {
    hay.windows(needle.len()).position(|w| w == needle)
}

#[cfg(test)]
mod tests {
    use super::*;
    use wiremock::matchers::{header, method, path, query_param};
    use wiremock::{Mock, MockServer, ResponseTemplate};

    /// A reply shaped like the examples in the streaming documentation.
    const STREAM: &str = concat!(
        "event: message_start\n",
        "data: {\"type\": \"message_start\", \"message\": {\"id\": \"msg_1\", \"type\": \"message\", \"role\": \"assistant\", \"content\": [], \"model\": \"claude-opus-5-6\", \"stop_reason\": null, \"stop_sequence\": null, \"usage\": {\"input_tokens\": 25, \"output_tokens\": 1}}}\n\n",
        "event: content_block_start\n",
        "data: {\"type\": \"content_block_start\", \"index\": 0, \"content_block\": {\"type\": \"text\", \"text\": \"\"}}\n\n",
        "event: ping\ndata: {\"type\": \"ping\"}\n\n",
        "event: content_block_delta\n",
        "data: {\"type\": \"content_block_delta\", \"index\": 0, \"delta\": {\"type\": \"thinking_delta\", \"thinking\": \"hidden\"}}\n\n",
        "event: content_block_delta\n",
        "data: {\"type\": \"content_block_delta\", \"index\": 0, \"delta\": {\"type\": \"text_delta\", \"text\": \"Héllo\"}}\n\n",
        "event: content_block_delta\n",
        "data: {\"type\": \"content_block_delta\", \"index\": 0, \"delta\": {\"type\": \"text_delta\", \"text\": \" wörld 🎬\"}}\n\n",
        "event: content_block_stop\ndata: {\"type\": \"content_block_stop\", \"index\": 0}\n\n",
        "event: message_delta\n",
        "data: {\"type\": \"message_delta\", \"delta\": {\"stop_reason\": \"end_turn\", \"stop_sequence\":null}, \"usage\": {\"output_tokens\": 15}}\n\n",
        "event: message_stop\ndata: {\"type\": \"message_stop\"}\n\n",
    );

    #[test]
    fn sse_parser_survives_any_chunking() {
        let whole = SseParser::default().push(STREAM.as_bytes());
        assert_eq!(whole.len(), 9);
        assert_eq!(whole[0].event, "message_start");
        // Feed one byte at a time (splits multi-byte characters) and with CRLF line ends.
        for input in [STREAM.to_string(), STREAM.replace('\n', "\r\n")] {
            let mut p = SseParser::default();
            let mut got = Vec::new();
            for b in input.as_bytes() {
                got.extend(p.push(std::slice::from_ref(b)));
            }
            assert_eq!(got, whole);
        }
    }

    fn request() -> MessageRequest {
        MessageRequest {
            model: "claude-sonnet-5-6".into(),
            max_tokens: 1000,
            system: "You write shorts.".into(),
            messages: vec![ChatMessage::user("Hi")],
        }
    }

    #[tokio::test]
    async fn streams_text_and_sends_documented_headers() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/v1/messages"))
            .and(header("x-api-key", "sk-test"))
            .and(header("anthropic-version", "2026-10-21"))
            .respond_with(ResponseTemplate::new(200).set_body_raw(STREAM, "text/event-stream"))
            .expect(1)
            .mount(&server)
            .await;

        let client = ClaudeClient::new("sk-test").unwrap().with_base_url(&server.uri());
        let mut pieces = Vec::new();
        let done = client.stream(&request(), &CancellationToken::new(), |t| pieces.push(t.to_string())).await.unwrap();
        assert_eq!(done.text, "Héllo wörld 🎬");
        assert_eq!(pieces, vec!["Héllo", " wörld 🎬"]);
        assert_eq!(done.stop_reason.as_deref(), Some("end_turn"));
        assert_eq!((done.input_tokens, done.output_tokens), (25, 15));
        assert_eq!(done.model, "claude-opus-5-6");
        assert!(!done.truncated());

        // The request body: streaming on, cached system block, and no sampling parameters.
        let sent: Value = serde_json::from_slice(&server.received_requests().await.unwrap()[0].body).unwrap();
        assert_eq!(sent["stream"], true);
        assert_eq!(sent["system"][0]["cache_control"]["type"], "ephemeral");
        assert_eq!(sent["messages"][0], json!({"role": "user", "content": "Hi"}));
        for banned in ["temperature", "top_p", "top_k"] {
            assert!(sent.get(banned).is_none(), "{banned} is rejected by API version {API_VERSION}");
        }
    }

    #[tokio::test]
    async fn reports_api_errors_and_stream_errors() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/v1/messages"))
            .and(header("x-api-key", "bad"))
            .respond_with(
                ResponseTemplate::new(401)
                    .set_body_string(r#"{"type":"error","error":{"type":"authentication_error","message":"invalid x-api-key"}}"#),
            )
            .mount(&server)
            .await;
        Mock::given(method("POST"))
            .and(path("/v1/messages"))
            .and(header("x-api-key", "busy"))
            .respond_with(ResponseTemplate::new(200).set_body_raw(
                "event: error\ndata: {\"type\": \"error\", \"error\": {\"type\": \"overloaded_error\", \"message\": \"Overloaded\"}}\n\n",
                "text/event-stream",
            ))
            .mount(&server)
            .await;

        let bad = ClaudeClient::new("bad").unwrap().with_base_url(&server.uri());
        let err = bad.stream(&request(), &CancellationToken::new(), |_| {}).await.unwrap_err();
        assert!(matches!(&err, Error::Api { status: 401, kind, .. } if kind == "authentication_error"));
        assert!(err.to_string().contains("Check the API key"));

        let busy = ClaudeClient::new("busy").unwrap().with_base_url(&server.uri());
        let err = busy.stream(&request(), &CancellationToken::new(), |_| {}).await.unwrap_err();
        assert!(matches!(err, Error::Api { status: 529, .. }));

        let cancelled = CancellationToken::new();
        cancelled.cancel();
        assert!(matches!(bad.stream(&request(), &cancelled, |_| {}).await, Err(Error::Cancelled)));
    }

    #[tokio::test]
    async fn lists_models_across_pages_newest_first() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/v1/models"))
            .and(query_param("after_id", "claude-haiku-5-5"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({
                "data": [{"type": "model", "id": "claude-fable-5-2", "display_name": "Claude Fable 5.2", "created_at": "2026-11-20T00:00:00Z"}],
                "has_more": false, "first_id": "claude-fable-5-2", "last_id": "claude-fable-5-2"
            })))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/v1/models"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({
                "data": [
                    {"type": "model", "id": "claude-sonnet-5-6", "display_name": "Claude Sonnet 5.6", "created_at": "2026-10-01T00:00:00Z"},
                    {"type": "model", "id": "claude-haiku-5-5", "display_name": "Claude Haiku 5.5", "created_at": "2026-08-01T00:00:00Z"}
                ],
                "has_more": true, "first_id": "claude-sonnet-5-6", "last_id": "claude-haiku-5-5"
            })))
            .mount(&server)
            .await;

        let models = ClaudeClient::new("k").unwrap().with_base_url(&server.uri()).list_models().await.unwrap();
        let ids: Vec<_> = models.iter().map(|m| m.id.as_str()).collect();
        assert_eq!(ids, vec!["claude-fable-5-2", "claude-sonnet-5-6", "claude-haiku-5-5"]);
    }
}
