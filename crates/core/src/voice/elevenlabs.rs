//! ElevenLabs: `GET /v2/voices` for the account's voices (each with a ready-made sample),
//! `POST /v1/text-to-speech/{voice_id}` for speech.

use super::{SpeakRequest, Voice};
use crate::{Error, Result};
use serde_json::{json, Value};

/// Speaks 29 languages and honours the speed setting.
pub const MODEL: &str = "eleven_multilingual_v2";
const NAME: &str = "ElevenLabs";

fn text_of(v: &Value) -> String {
    v.as_str().unwrap_or("").trim().to_string()
}

pub(crate) fn describe(status: u16, body: &str) -> Error {
    let v: Value = serde_json::from_str(body).unwrap_or(Value::Null);
    let d = &v["detail"];
    let said = d["message"]
        .as_str()
        .or_else(|| d[0]["msg"].as_str())
        .or_else(|| d.as_str())
        .or_else(|| v["message"].as_str())
        .map(str::to_string)
        .unwrap_or_else(|| crate::util::truncate_chars(body.trim(), 200));
    let message = match status {
        401 => "The key was not accepted. Check it under Settings → Voice services.".to_string(),
        429 => format!("Too many requests or the plan's limit is reached. {said}"),
        _ if said.is_empty() => format!("the request failed ({status})"),
        _ => format!("{said} ({status})"),
    };
    Error::platform(NAME, message)
}

fn to_voice(v: &Value) -> Option<Voice> {
    let id = text_of(&v["voice_id"]);
    if id.is_empty() {
        return None;
    }
    let labels = &v["labels"];
    let mut voice = Voice {
        id,
        name: text_of(&v["name"]),
        provider: "elevenlabs".into(),
        multilingual: true,
        gender: text_of(&labels["gender"]).to_lowercase(),
        ..Default::default()
    };
    let mut note: Vec<String> = Vec::new();
    for key in ["accent", "descriptive", "description", "age", "use_case"] {
        let s = text_of(&labels[key]).replace('_', " ");
        if !s.is_empty() && !note.contains(&s) {
            note.push(s);
        }
    }
    voice.note = note.join(", ");
    let general = text_of(&v["preview_url"]);
    if !general.is_empty() {
        voice.samples.insert(String::new(), general);
    }
    let mut add = |tag: String| {
        if !tag.is_empty() && !voice.languages.iter().any(|l| l.eq_ignore_ascii_case(&tag)) {
            voice.languages.push(tag);
        }
    };
    for lang in v["verified_languages"].as_array().into_iter().flatten() {
        let code = text_of(&lang["language"]).to_lowercase();
        let locale = text_of(&lang["locale"]);
        add(if locale.is_empty() { code.clone() } else { locale });
        let sample = text_of(&lang["preview_url"]);
        if !code.is_empty() && !sample.is_empty() {
            voice.samples.entry(code).or_insert(sample);
        }
    }
    add(text_of(&labels["language"]).to_lowercase());
    Some(voice)
}

/// Every voice in the account (its own and the ready-made ones).
pub async fn voices(http: &reqwest::Client, base: &str, key: &str) -> Result<Vec<Voice>> {
    let mut out = Vec::new();
    let mut token: Option<String> = None;
    for _ in 0..6 {
        let mut query = vec![("page_size", "100".to_string()), ("include_total_count", "false".to_string())];
        if let Some(t) = &token {
            query.push(("next_page_token", t.clone()));
        }
        let resp = http.get(format!("{base}/v2/voices")).header("xi-api-key", key).query(&query).send().await?;
        let status = resp.status().as_u16();
        let body = resp.text().await.unwrap_or_default();
        if !(200..300).contains(&status) {
            return Err(describe(status, &body));
        }
        let page: Value = serde_json::from_str(&body)?;
        out.extend(page["voices"].as_array().into_iter().flatten().filter_map(to_voice));
        token = page["next_page_token"].as_str().filter(|t| !t.is_empty()).map(str::to_string);
        if !page["has_more"].as_bool().unwrap_or(false) || token.is_none() {
            break;
        }
    }
    out.sort_by_key(|v| v.name.to_lowercase());
    Ok(out)
}

/// One line of speech as WAV. Asks for raw 24 kHz PCM, which every plan includes.
pub async fn speak(http: &reqwest::Client, base: &str, key: &str, req: &SpeakRequest<'_>) -> Result<Vec<u8>> {
    let mut body = json!({ "text": req.text, "model_id": MODEL });
    if (req.pace - 1.0).abs() > 0.01 {
        // Two decimals, so the number is sent as 1.1 and not as 1.100000023841858.
        body["voice_settings"] = json!({ "speed": (f64::from(req.pace.clamp(0.7, 1.2)) * 100.0).round() / 100.0 });
    }
    if let Some(before) = req.before.filter(|s| !s.trim().is_empty()) {
        body["previous_text"] = json!(before);
    }
    if let Some(after) = req.after.filter(|s| !s.trim().is_empty()) {
        body["next_text"] = json!(after);
    }
    let url = format!("{base}/v1/text-to-speech/{}", urlencode(req.voice_id));
    let resp = http.post(url).header("xi-api-key", key).query(&[("output_format", "pcm_24000")]).json(&body).send().await?;
    let status = resp.status().as_u16();
    if !(200..300).contains(&status) {
        return Err(describe(status, &resp.text().await.unwrap_or_default()));
    }
    let bytes = resp.bytes().await?;
    if bytes.starts_with(b"RIFF") {
        return Ok(bytes.to_vec());
    }
    if bytes.len() < 2400 {
        return Err(Error::platform(NAME, "the service returned no audio for this line"));
    }
    Ok(super::wav::from_pcm16(&bytes, 24000, 1))
}

fn urlencode(s: &str) -> String {
    url::form_urlencoded::byte_serialize(s.as_bytes()).collect()
}
