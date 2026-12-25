//! Azure Speech: `GET /cognitiveservices/voices/list` for the voices of a region,
//! `POST /cognitiveservices/v1` with SSML for speech.

use super::{SpeakRequest, Voice};
use crate::{Error, Result};
use serde_json::Value;

const NAME: &str = "Azure Speech";

/// The host for a region such as `southeastasia`.
pub fn host(region: &str) -> Result<String> {
    let region = region.trim().to_lowercase();
    if region.len() < 3 || region.len() > 32 || !region.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Err(Error::msg("Enter the region of your Azure Speech resource, for example southeastasia or eastus (Settings → Voice services)."));
    }
    Ok(format!("https://{region}.tts.speech.microsoft.com"))
}

fn describe(status: u16, body: &str) -> Error {
    let detail = crate::util::truncate_chars(body.trim(), 200);
    let message = match status {
        401 | 403 => "The key was not accepted for this region. Check both under Settings → Voice services.".to_string(),
        429 => "Too many requests, or the free allowance is used up.".to_string(),
        400 if detail.is_empty() => "Azure could not read the request (400).".to_string(),
        _ if detail.is_empty() => format!("the request failed ({status})"),
        _ => format!("{detail} ({status})"),
    };
    Error::platform(NAME, message)
}

fn to_voice(v: &Value) -> Option<Voice> {
    let id = v["ShortName"].as_str()?.to_string();
    if v["Status"].as_str() == Some("Deprecated") {
        return None;
    }
    let display = v["DisplayName"].as_str().unwrap_or(&id).to_string();
    let local = v["LocalName"].as_str().unwrap_or("");
    let mut languages = vec![v["Locale"].as_str().unwrap_or("").to_string()];
    for extra in v["SecondaryLocaleList"].as_array().into_iter().flatten() {
        // Listed as plain tags, or as objects in older responses.
        let tag = extra.as_str().or_else(|| extra["Name"].as_str()).or_else(|| extra["Locale"].as_str()).unwrap_or("");
        if !tag.is_empty() && !languages.iter().any(|l| l == tag) {
            languages.push(tag.to_string());
        }
    }
    languages.retain(|l| !l.is_empty());
    let mut note = v["VoiceType"].as_str().unwrap_or("").to_string();
    let styles = v["StyleList"].as_array().map(Vec::len).unwrap_or(0);
    if styles > 0 {
        note.push_str(&format!(", {styles} styles"));
    }
    Some(Voice {
        name: if !local.is_empty() && local != display { format!("{display} ({local})") } else { display },
        multilingual: languages.len() > 1,
        id,
        provider: "azure".into(),
        languages,
        gender: v["Gender"].as_str().unwrap_or("").to_lowercase(),
        note,
        ..Default::default()
    })
}

pub async fn voices(http: &reqwest::Client, base: &str, key: &str) -> Result<Vec<Voice>> {
    let resp = http.get(format!("{base}/cognitiveservices/voices/list")).header("Ocp-Apim-Subscription-Key", key).send().await?;
    let status = resp.status().as_u16();
    let body = resp.text().await.unwrap_or_default();
    if !(200..300).contains(&status) {
        return Err(describe(status, &body));
    }
    let list: Value = serde_json::from_str(&body)?;
    let mut out: Vec<Voice> = list.as_array().into_iter().flatten().filter_map(to_voice).collect();
    out.sort_by_key(|v| v.name.to_lowercase());
    Ok(out)
}

fn xml(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;").replace('\'', "&apos;")
}

/// The voice's own locale is the first two parts of its name: `hi-IN-SwaraNeural` → `hi-IN`.
fn own_locale(voice_id: &str) -> String {
    voice_id.split('-').take(2).collect::<Vec<_>>().join("-")
}

pub(crate) fn ssml(req: &SpeakRequest<'_>) -> String {
    let own = own_locale(req.voice_id);
    let wanted = req.language.trim();
    let mut inner = xml(req.text);
    if (req.pace - 1.0).abs() > 0.01 {
        let percent = ((req.pace.clamp(0.5, 2.0) - 1.0) * 100.0).round() as i32;
        inner = format!("<prosody rate='{percent:+}%'>{inner}</prosody>");
    }
    // A multilingual voice speaking another of its languages is told which one.
    let other = !wanted.is_empty() && wanted.contains('-') && !wanted.eq_ignore_ascii_case(&own);
    if other {
        inner = format!("<lang xml:lang='{}'>{inner}</lang>", xml(wanted));
    }
    format!(
        "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xmlns:mstts='http://www.w3.org/2001/mstts' xml:lang='{}'><voice name='{}'>{inner}</voice></speak>",
        xml(&own),
        xml(req.voice_id)
    )
}

/// One line of speech as 24 kHz WAV.
pub async fn speak(http: &reqwest::Client, base: &str, key: &str, req: &SpeakRequest<'_>) -> Result<Vec<u8>> {
    let resp = http
        .post(format!("{base}/cognitiveservices/v1"))
        .header("Ocp-Apim-Subscription-Key", key)
        .header("Content-Type", "application/ssml+xml")
        .header("X-Microsoft-OutputFormat", "riff-24khz-16bit-mono-pcm")
        .header("User-Agent", "reelwright-studio")
        .body(ssml(req))
        .send()
        .await?;
    let status = resp.status().as_u16();
    if !(200..300).contains(&status) {
        return Err(describe(status, &resp.text().await.unwrap_or_default()));
    }
    Ok(resp.bytes().await?.to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_ssml_with_escaping_pace_and_language() {
        let plain = ssml(&SpeakRequest {
            voice_id: "hi-IN-SwaraNeural",
            text: "क्या <आप> & \"हम\"?",
            language: "hi-IN",
            pace: 1.0,
            before: None,
            after: None,
        });
        assert!(plain.contains("xml:lang='hi-IN'><voice name='hi-IN-SwaraNeural'>क्या &lt;आप&gt; &amp; &quot;हम&quot;?</voice>"), "{plain}");
        let other = ssml(&SpeakRequest {
            voice_id: "en-US-AvaMultilingualNeural",
            text: "Bonjour",
            language: "fr-FR",
            pace: 1.15,
            before: None,
            after: None,
        });
        assert!(other.contains("<lang xml:lang='fr-FR'><prosody rate='+15%'>Bonjour</prosody></lang>"), "{other}");
        let slow = ssml(&SpeakRequest { voice_id: "en-GB-RyanNeural", text: "Hi", language: "en", pace: 0.9, before: None, after: None });
        assert!(slow.contains("<prosody rate='-10%'>Hi</prosody></voice>") && !slow.contains("<lang"), "{slow}");
    }

    #[test]
    fn checks_the_region() {
        assert_eq!(host(" SouthEastAsia ").unwrap(), "https://southeastasia.tts.speech.microsoft.com");
        assert!(host("").is_err());
        assert!(host("evil.example.com/x").is_err());
    }
}
