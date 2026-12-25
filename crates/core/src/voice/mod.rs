//! Voice-over.
//!
//! Three sources of voices, all behind the same three calls (list, sample, speak):
//!
//! * `system`     – the voices that come with the operating system; free and offline
//! * `elevenlabs` – ElevenLabs, with the user's key
//! * `azure`      – Azure Speech, with the user's key and region
//!
//! A voice says which languages it is listed for, so the Studio can show the voices that
//! fit a short's language. Speech always comes back as 16-bit WAV, one clip per beat, and
//! [`narrate`] lengthens a beat when its line needs more time than the beat had.

pub mod azure;
pub mod elevenlabs;
pub mod system;
pub mod wav;

use crate::project::{Project, ProjectStore, Script, VoiceClip, VoiceOver};
use crate::secrets::Secrets;
use crate::{CancellationToken, Error, Result};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::time::Duration;

/// A line starts this long after its beat begins.
pub const LEAD: f32 = 0.05;
/// Pause kept between the end of a line and the next beat.
pub const GAP: f32 = 0.25;
const LONGEST_LINE: usize = 2000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Provider {
    System,
    Elevenlabs,
    Azure,
}

impl Provider {
    pub const ALL: [Provider; 3] = [Provider::System, Provider::Elevenlabs, Provider::Azure];

    pub fn id(self) -> &'static str {
        match self {
            Provider::System => "system",
            Provider::Elevenlabs => "elevenlabs",
            Provider::Azure => "azure",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Provider::System => "Voices on this computer",
            Provider::Elevenlabs => "ElevenLabs",
            Provider::Azure => "Azure Speech",
        }
    }

    pub fn parse(s: &str) -> Result<Self> {
        Self::ALL.into_iter().find(|p| p.id() == s.trim()).ok_or_else(|| Error::msg(format!("unknown voice service: {s}")))
    }

    fn secret(self) -> String {
        format!("voice:{}:key", self.id())
    }
}

/// What the Studio shows for a service before any voice is listed.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct ProviderStatus {
    pub id: &'static str,
    pub name: &'static str,
    /// Voices can be listed and used right now.
    pub ready: bool,
    pub needs_key: bool,
    pub has_key: bool,
    /// What is missing, in a sentence, when not ready.
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct Voice {
    pub id: String,
    pub name: String,
    pub provider: String,
    /// Language tags the voice is listed for, its own first: `hi-IN`, `en-US`, or a bare `en`.
    pub languages: Vec<String>,
    /// `female`, `male` or empty.
    pub gender: String,
    /// A few words about the voice: its kind, accent or character.
    pub note: String,
    /// Ready-made listening samples by two-letter language; the empty key is the general one.
    pub samples: BTreeMap<String, String>,
    /// Speaks other languages too, with its own accent.
    pub multilingual: bool,
}

pub struct SpeakRequest<'a> {
    pub voice_id: &'a str,
    pub text: &'a str,
    /// The language to speak, as a tag from the voice's own list.
    pub language: &'a str,
    /// 1.0 is the voice's normal pace.
    pub pace: f32,
    /// The lines around this one, for services that use them to keep the delivery even.
    pub before: Option<&'a str>,
    pub after: Option<&'a str>,
}

/// A spoken line: tidy 16-bit WAV and its exact length.
#[derive(Debug, Clone)]
pub struct Clip {
    pub wav: Vec<u8>,
    pub seconds: f32,
}

#[derive(Debug, Clone)]
pub struct Endpoints {
    pub elevenlabs: String,
    /// Replaces the regional Azure host (tests).
    pub azure: Option<String>,
}

impl Default for Endpoints {
    fn default() -> Self {
        Self { elevenlabs: "https://api.elevenlabs.io".into(), azure: None }
    }
}

#[derive(Clone)]
pub struct VoiceEngine {
    http: reqwest::Client,
    secrets: Secrets,
    ep: Endpoints,
}

impl VoiceEngine {
    pub fn new(secrets: Secrets) -> Result<Self> {
        let http = reqwest::Client::builder()
            .user_agent(concat!("reelwright/", env!("CARGO_PKG_VERSION")))
            .connect_timeout(Duration::from_secs(20))
            .timeout(Duration::from_secs(120))
            .build()?;
        Ok(Self { http, secrets, ep: Endpoints::default() })
    }

    pub fn with_endpoints(mut self, ep: Endpoints) -> Self {
        self.ep = ep;
        self
    }

    /// Store a service's key in the credential store. An empty key removes it.
    pub fn set_key(&self, provider: Provider, key: &str) -> Result<()> {
        if provider == Provider::System {
            return Err(Error::msg("The voices on this computer need no key."));
        }
        let key = key.trim();
        if key.is_empty() {
            self.secrets.delete(&provider.secret())
        } else {
            self.secrets.set(&provider.secret(), key)
        }
    }

    pub fn has_key(&self, provider: Provider) -> bool {
        self.secrets.get(&provider.secret()).ok().flatten().is_some_and(|k| !k.is_empty())
    }

    fn key(&self, provider: Provider) -> Result<String> {
        self.secrets
            .get(&provider.secret())?
            .filter(|k| !k.is_empty())
            .ok_or_else(|| Error::msg(format!("Add your {} key under Settings → Voice services first.", provider.label())))
    }

    fn azure_base(&self, region: &str) -> Result<String> {
        match &self.ep.azure {
            Some(base) => Ok(base.trim_end_matches('/').to_string()),
            None => azure::host(region),
        }
    }

    pub fn status(&self, azure_region: &str) -> Vec<ProviderStatus> {
        Provider::ALL
            .into_iter()
            .map(|p| {
                let has_key = p != Provider::System && self.has_key(p);
                let (ready, note) = match p {
                    Provider::System if system::available() => (true, String::new()),
                    Provider::System => (false, system::more_voices_hint().to_string()),
                    Provider::Elevenlabs if has_key => (true, String::new()),
                    Provider::Azure if has_key && azure::host(azure_region).is_ok() => (true, String::new()),
                    Provider::Azure if has_key => (false, "Add the region of your Azure Speech resource under Settings → Voice services.".into()),
                    _ => (false, format!("Add your {} key under Settings → Voice services.", p.label())),
                };
                ProviderStatus { id: p.id(), name: p.label(), ready, needs_key: p != Provider::System, has_key, note }
            })
            .collect()
    }

    /// Every voice the service offers this user.
    pub async fn voices(&self, provider: Provider, azure_region: &str) -> Result<Vec<Voice>> {
        match provider {
            Provider::System => tokio::task::spawn_blocking(system::voices).await.map_err(|e| Error::msg(e.to_string()))?,
            Provider::Elevenlabs => elevenlabs::voices(&self.http, self.ep.elevenlabs.trim_end_matches('/'), &self.key(provider)?).await,
            Provider::Azure => azure::voices(&self.http, &self.azure_base(azure_region)?, &self.key(provider)?).await,
        }
    }

    /// Speak one line.
    pub async fn speak(&self, provider: Provider, azure_region: &str, req: &SpeakRequest<'_>) -> Result<Clip> {
        let text = req.text.trim();
        if text.is_empty() {
            return Err(Error::msg("There is nothing to say."));
        }
        if text.chars().count() > LONGEST_LINE {
            return Err(Error::msg(format!("A single line is limited to {LONGEST_LINE} characters. Split the beat in two.")));
        }
        let req = SpeakRequest { text, ..*req };
        let raw = match provider {
            Provider::System => {
                let (voice, text, pace) = (req.voice_id.to_string(), text.to_string(), req.pace);
                tokio::task::spawn_blocking(move || system::speak(&voice, &text, pace)).await.map_err(|e| Error::msg(e.to_string()))??
            }
            Provider::Elevenlabs => elevenlabs::speak(&self.http, self.ep.elevenlabs.trim_end_matches('/'), &self.key(provider)?, &req).await?,
            Provider::Azure => azure::speak(&self.http, &self.azure_base(azure_region)?, &self.key(provider)?, &req).await?,
        };
        let (wav, seconds) = wav::tidy(&raw)?;
        Ok(Clip { wav, seconds })
    }

    /// Download a service's ready-made listening sample (an MP3 a few seconds long).
    pub async fn sample(&self, url: &str) -> Result<Vec<u8>> {
        let local = url.starts_with("http://127.0.0.1:") || url.starts_with("http://localhost:");
        if !url.starts_with("https://") && !(cfg!(test) && local) {
            return Err(Error::msg("The sample address is not a secure web address."));
        }
        let resp = self.http.get(url).send().await?;
        if !resp.status().is_success() {
            return Err(Error::msg(format!("The sample could not be loaded ({}).", resp.status().as_u16())));
        }
        let bytes = resp.bytes().await?;
        if bytes.len() > 8 * 1024 * 1024 {
            return Err(Error::msg("The sample is unexpectedly large."));
        }
        Ok(bytes.to_vec())
    }
}

impl<'a> Clone for SpeakRequest<'a> {
    fn clone(&self) -> Self {
        *self
    }
}
impl<'a> Copy for SpeakRequest<'a> {}

/// Give every beat at least the time its spoken line needs. Returns true when a beat grew.
pub fn fit_beats(script: &mut Script, spoken: &[(usize, f32)]) -> bool {
    let mut changed = false;
    for &(index, seconds) in spoken {
        let Some(beat) = script.beats.get_mut(index) else { continue };
        let need = ((LEAD + seconds + GAP) * 10.0).ceil() / 10.0;
        if beat.end - beat.start + 0.005 < need {
            beat.end = beat.start + need;
            changed = true;
        }
    }
    if changed {
        script.normalize();
    }
    changed
}

#[derive(Debug, Clone, Deserialize)]
pub struct NarrationRequest {
    pub provider: Provider,
    pub voice_id: String,
    #[serde(default)]
    pub voice_name: String,
    #[serde(default)]
    pub language: String,
    #[serde(default = "normal")]
    pub pace: f32,
    #[serde(default = "normal")]
    pub volume: f32,
}

fn normal() -> f32 {
    1.0
}

#[derive(Debug, Clone, Serialize)]
pub struct Narration {
    pub project: Project,
    /// Beats were lengthened to hold their lines, so a scene built earlier is out of step.
    pub timing_changed: bool,
    /// Total length of the spoken lines.
    pub seconds: f32,
}

fn clip_file(beat: usize) -> String {
    format!("voice-{:02}.wav", beat + 1)
}

fn is_clip_file(name: &str) -> bool {
    name.strip_prefix("voice-").and_then(|r| r.strip_suffix(".wav")).is_some_and(|n| !n.is_empty() && n.chars().all(|c| c.is_ascii_digit()))
}

/// Speak every beat's line with one voice, store the clips in the project and fit the
/// beats to them. `progress(done, total)` is called before each line and once at the end.
pub async fn narrate(
    engine: &VoiceEngine,
    store: &ProjectStore,
    project_id: &str,
    azure_region: &str,
    req: &NarrationRequest,
    cancel: &CancellationToken,
    mut progress: impl FnMut(usize, usize),
) -> Result<Narration> {
    let project = store.load(project_id)?;
    let mut script = project.script.clone().ok_or_else(|| Error::msg("Write the script first. The voice-over speaks its Voice lines."))?;
    script.normalize();
    let lines: Vec<(usize, String)> =
        script.beats.iter().enumerate().filter(|(_, b)| !b.voice.trim().is_empty()).map(|(i, b)| (i, b.voice.trim().to_string())).collect();
    if lines.is_empty() {
        return Err(Error::msg("The script has no Voice lines yet. Fill in what should be said in each beat."));
    }

    let pace = req.pace.clamp(0.7, 1.3);
    let mut clips = Vec::new();
    for (n, (beat, text)) in lines.iter().enumerate() {
        if cancel.is_cancelled() {
            return Err(Error::Cancelled);
        }
        progress(n, lines.len());
        let speak = SpeakRequest {
            voice_id: &req.voice_id,
            text,
            language: &req.language,
            pace,
            before: n.checked_sub(1).map(|p| lines[p].1.as_str()),
            after: lines.get(n + 1).map(|l| l.1.as_str()),
        };
        let clip = tokio::select! {
            clip = engine.speak(req.provider, azure_region, &speak) => clip.map_err(|e| Error::msg(format!("Beat {}: {e}", beat + 1)))?,
            _ = cancel.cancelled() => return Err(Error::Cancelled),
        };
        let file = clip_file(*beat);
        store.write_asset(project_id, &file, &clip.wav)?;
        clips.push(VoiceClip { beat: *beat, file, start: 0.0, seconds: clip.seconds, text: text.clone() });
    }
    progress(lines.len(), lines.len());

    let before = script.duration();
    let spoken: Vec<(usize, f32)> = clips.iter().map(|c| (c.beat, c.seconds)).collect();
    let timing_changed = fit_beats(&mut script, &spoken) || (script.duration() - before).abs() > 0.01;
    for clip in &mut clips {
        clip.start = script.beats[clip.beat].start + LEAD;
    }
    // Lines of an earlier voice-over that this script no longer has.
    for asset in store.assets(project_id)? {
        if is_clip_file(&asset.name) && !clips.iter().any(|c| c.file == asset.name) {
            let _ = std::fs::remove_file(store.asset_path(project_id, &asset.name)?);
        }
    }

    // The project may have been edited while the voice was speaking; keep those edits.
    let mut project = store.load(project_id)?;
    let seconds = clips.iter().map(|c| c.seconds).sum();
    project.script = Some(script);
    project.voice = Some(VoiceOver {
        provider: req.provider.id().into(),
        voice_id: req.voice_id.clone(),
        voice_name: req.voice_name.clone(),
        language: req.language.clone(),
        pace,
        volume: req.volume.clamp(0.0, 2.0),
        clips,
    });
    store.save(&mut project)?;
    Ok(Narration { project, timing_changed, seconds })
}

/// Take the voice-over out of a project and delete its clips.
pub fn clear(store: &ProjectStore, project_id: &str) -> Result<Project> {
    let mut project = store.load(project_id)?;
    project.voice = None;
    store.save(&mut project)?;
    for asset in store.assets(project_id)? {
        if is_clip_file(&asset.name) {
            let _ = std::fs::remove_file(store.asset_path(project_id, &asset.name)?);
        }
    }
    Ok(project)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::paths::DataDirs;
    use crate::project::{Beat, Brief};
    use serde_json::json;
    use wiremock::matchers::{body_partial_json, body_string_contains, header, method, path, query_param};
    use wiremock::{Mock, MockServer, ResponseTemplate};

    fn beat(voice: &str, start: f32, end: f32) -> Beat {
        Beat { start, end, role: "point".into(), voice: voice.into(), screen: "x".into(), ..Default::default() }
    }

    fn engine(server: &MockServer) -> VoiceEngine {
        let secrets = Secrets::memory();
        let engine = VoiceEngine::new(secrets).unwrap().with_endpoints(Endpoints { elevenlabs: server.uri(), azure: Some(server.uri()) });
        engine.set_key(Provider::Elevenlabs, " el-key ").unwrap();
        engine.set_key(Provider::Azure, "az-key").unwrap();
        engine
    }

    #[test]
    fn beats_grow_to_hold_their_lines_and_never_shrink() {
        let mut script = Script { beats: vec![beat("one", 0.0, 2.0), beat("two", 2.0, 4.0), beat("three", 4.0, 9.0)], ..Default::default() };
        let changed = fit_beats(&mut script, &[(0, 1.0), (1, 3.18), (2, 2.0)]);
        assert!(changed);
        let lens: Vec<f32> = script.beats.iter().map(|b| ((b.end - b.start) * 100.0).round() / 100.0).collect();
        assert_eq!(lens, [2.0, 3.5, 5.0]);
        assert_eq!(script.beats[2].start, 5.5);
        assert!(!fit_beats(&mut script, &[(0, 1.0), (1, 3.18), (7, 99.0)]));
    }

    #[test]
    fn services_report_what_they_still_need() {
        let engine = VoiceEngine::new(Secrets::memory()).unwrap();
        let status = engine.status("");
        assert_eq!(status.iter().map(|s| s.id).collect::<Vec<_>>(), ["system", "elevenlabs", "azure"]);
        assert!(!status[1].ready && status[1].note.contains("ElevenLabs key"));
        engine.set_key(Provider::Azure, "k").unwrap();
        engine.set_key(Provider::Elevenlabs, "k").unwrap();
        let status = engine.status("");
        assert!(status[1].ready && !status[2].ready && status[2].note.contains("region"));
        assert!(engine.status("southeastasia")[2].ready);
        engine.set_key(Provider::Elevenlabs, "").unwrap();
        assert!(!engine.has_key(Provider::Elevenlabs));
        assert!(engine.set_key(Provider::System, "x").is_err());
        assert!(Provider::parse("google").is_err());
    }

    #[tokio::test]
    async fn elevenlabs_lists_voices_page_by_page_with_languages_and_samples() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/v2/voices"))
            .and(header("xi-api-key", "el-key"))
            .and(query_param("next_page_token", "p2"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({
                "voices": [{ "voice_id": "v2", "name": "Aarav", "labels": { "gender": "male", "language": "hi", "accent": "standard" }, "preview_url": "https://cdn.example/aarav.mp3", "verified_languages": [] }],
                "has_more": false, "next_page_token": null
            })))
            .mount(&server)
            .await;
        Mock::given(method("GET"))
            .and(path("/v2/voices"))
            .and(query_param("page_size", "100"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!({
                "voices": [{
                    "voice_id": "v1", "name": "Rachel", "category": "premade",
                    "labels": { "gender": "Female", "accent": "american", "use_case": "narrative_story" },
                    "preview_url": "https://cdn.example/rachel.mp3",
                    "verified_languages": [
                        { "language": "en", "model_id": "eleven_multilingual_v2", "accent": "american", "locale": "en-US", "preview_url": "https://cdn.example/rachel-en.mp3" },
                        { "language": "hi", "model_id": "eleven_multilingual_v2", "accent": "standard", "locale": "hi-IN", "preview_url": "https://cdn.example/rachel-hi.mp3" }
                    ]
                }],
                "has_more": true, "next_page_token": "p2"
            })))
            .mount(&server)
            .await;

        let voices = engine(&server).voices(Provider::Elevenlabs, "").await.unwrap();
        assert_eq!(voices.iter().map(|v| v.name.as_str()).collect::<Vec<_>>(), ["Aarav", "Rachel"]);
        let rachel = &voices[1];
        assert_eq!(rachel.languages, ["en-US", "hi-IN"]);
        assert_eq!(rachel.gender, "female");
        assert_eq!(rachel.note, "american, narrative story");
        assert_eq!(rachel.samples["hi"], "https://cdn.example/rachel-hi.mp3");
        assert_eq!(rachel.samples[""], "https://cdn.example/rachel.mp3");
        assert!(rachel.multilingual);
        assert_eq!(voices[0].languages, ["hi"]);
    }

    #[tokio::test]
    async fn elevenlabs_speaks_a_line_and_explains_refusals() {
        let server = MockServer::start().await;
        let pcm: Vec<u8> = wav::tone(0.6, 24000, 0.1, 0.1)[44..].to_vec();
        Mock::given(method("POST"))
            .and(path("/v1/text-to-speech/voice%2F1"))
            .and(query_param("output_format", "pcm_24000"))
            .and(header("xi-api-key", "el-key"))
            .and(body_partial_json(json!({ "text": "Hello there", "model_id": "eleven_multilingual_v2", "voice_settings": { "speed": 1.1 }, "previous_text": "Before." })))
            .respond_with(ResponseTemplate::new(200).set_body_bytes(pcm))
            .mount(&server)
            .await;
        Mock::given(method("POST"))
            .and(path("/v1/text-to-speech/gone"))
            .respond_with(
                ResponseTemplate::new(401).set_body_json(json!({ "detail": { "status": "invalid_api_key", "message": "Invalid API key" } })),
            )
            .mount(&server)
            .await;
        Mock::given(method("POST"))
            .and(path("/v1/text-to-speech/empty"))
            .respond_with(
                ResponseTemplate::new(422)
                    .set_body_json(json!({ "detail": [{ "loc": ["body", "text"], "msg": "field required", "type": "value_error" }] })),
            )
            .mount(&server)
            .await;

        let engine = engine(&server);
        let ask = |voice_id: &'static str| SpeakRequest {
            voice_id,
            text: "  Hello there ",
            language: "en",
            pace: 1.1,
            before: Some("Before."),
            after: None,
        };
        let clip = engine.speak(Provider::Elevenlabs, "", &ask("voice/1")).await.unwrap();
        assert!((clip.seconds - 0.735).abs() < 0.03, "{}", clip.seconds);
        assert_eq!(wav::format(&clip.wav).unwrap().rate, 24000);
        let refused = engine.speak(Provider::Elevenlabs, "", &ask("gone")).await.unwrap_err().to_string();
        assert!(refused.starts_with("ElevenLabs: The key was not accepted"), "{refused}");
        let invalid = engine.speak(Provider::Elevenlabs, "", &ask("empty")).await.unwrap_err().to_string();
        assert!(invalid.contains("field required (422)"), "{invalid}");
        assert!(engine.speak(Provider::Elevenlabs, "", &SpeakRequest { text: "  ", ..ask("x") }).await.is_err());
    }

    #[tokio::test]
    async fn azure_lists_voices_by_locale_and_speaks_ssml() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/cognitiveservices/voices/list"))
            .and(header("Ocp-Apim-Subscription-Key", "az-key"))
            .respond_with(ResponseTemplate::new(200).set_body_json(json!([
                { "Name": "Microsoft Server Speech Text to Speech Voice (hi-IN, SwaraNeural)", "DisplayName": "Swara", "LocalName": "स्वरा", "ShortName": "hi-IN-SwaraNeural", "Gender": "Female", "Locale": "hi-IN", "LocaleName": "Hindi (India)", "SampleRateHertz": "48000", "VoiceType": "Neural", "Status": "GA", "StyleList": ["cheerful", "newscast"] },
                { "DisplayName": "Ava Multilingual", "LocalName": "Ava Multilingual", "ShortName": "en-US-AvaMultilingualNeural", "Gender": "Female", "Locale": "en-US", "VoiceType": "Neural", "Status": "GA", "SecondaryLocaleList": ["hi-IN", "fr-FR"] },
                { "DisplayName": "Old", "ShortName": "en-US-OldNeural", "Gender": "Male", "Locale": "en-US", "VoiceType": "Neural", "Status": "Deprecated" }
            ])))
            .mount(&server)
            .await;
        Mock::given(method("POST"))
            .and(path("/cognitiveservices/v1"))
            .and(header("Ocp-Apim-Subscription-Key", "az-key"))
            .and(header("Content-Type", "application/ssml+xml"))
            .and(header("X-Microsoft-OutputFormat", "riff-24khz-16bit-mono-pcm"))
            .and(body_string_contains("<voice name='hi-IN-SwaraNeural'>नमस्ते</voice>"))
            .respond_with(ResponseTemplate::new(200).set_body_bytes(wav::tone(0.9, 24000, 0.2, 0.3)))
            .mount(&server)
            .await;
        Mock::given(method("POST")).and(path("/cognitiveservices/v1")).respond_with(ResponseTemplate::new(401)).mount(&server).await;

        let engine = engine(&server);
        let voices = engine.voices(Provider::Azure, "ignored-in-tests").await.unwrap();
        assert_eq!(voices.iter().map(|v| v.id.as_str()).collect::<Vec<_>>(), ["en-US-AvaMultilingualNeural", "hi-IN-SwaraNeural"]);
        assert_eq!(voices[0].languages, ["en-US", "hi-IN", "fr-FR"]);
        assert!(voices[0].multilingual && !voices[1].multilingual);
        assert_eq!(voices[1].name, "Swara (स्वरा)");
        assert_eq!(voices[1].note, "Neural, 2 styles");

        let ask =
            |voice_id: &'static str| SpeakRequest { voice_id, text: "नमस्ते", language: "hi-IN", pace: 1.0, before: None, after: None };
        let clip = engine.speak(Provider::Azure, "", &ask("hi-IN-SwaraNeural")).await.unwrap();
        assert!((clip.seconds - 1.035).abs() < 0.03, "{}", clip.seconds);
        let refused = engine.speak(Provider::Azure, "", &ask("hi-IN-MadhurNeural")).await.unwrap_err().to_string();
        assert!(refused.contains("key was not accepted for this region"), "{refused}");
    }

    #[tokio::test]
    async fn samples_are_fetched_only_from_secure_addresses() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .and(path("/s.mp3"))
            .respond_with(ResponseTemplate::new(200).set_body_bytes(b"ID3fake".to_vec()))
            .mount(&server)
            .await;
        let engine = engine(&server);
        assert_eq!(engine.sample(&format!("{}/s.mp3", server.uri())).await.unwrap(), b"ID3fake");
        assert!(engine.sample("http://example.com/s.mp3").await.is_err());
        assert!(engine.sample("file:///etc/passwd").await.is_err());
    }

    /// The whole path with a real voice, on machines that have one (CI images often do not).
    #[tokio::test]
    async fn narrates_a_script_with_a_system_voice_and_fits_the_beats() {
        if !system::available() {
            eprintln!("skipped: this machine has no system voice");
            return;
        }
        let tmp = tempfile::tempdir().unwrap();
        let store = ProjectStore::new(DataDirs::new(tmp.path().to_path_buf()).unwrap());
        let mut project = store.create("Voice test", Brief::default()).unwrap();
        project.script = Some(Script {
            beats: vec![
                beat("Why is the sky blue?", 0.0, 0.8),
                beat("", 0.8, 2.0),
                beat("Sunlight looks white, but it is every colour mixed together.", 2.0, 2.9),
            ],
            ..Default::default()
        });
        store.save(&mut project).unwrap();
        store.write_asset(&project.id, "voice-09.wav", b"left over from an earlier, longer script").unwrap();

        let engine = VoiceEngine::new(Secrets::memory()).unwrap();
        let voices = engine.voices(Provider::System, "").await.unwrap();
        let english = voices.iter().find(|v| v.languages.iter().any(|l| l.to_lowercase().starts_with("en"))).expect("an English system voice");
        let req = NarrationRequest {
            provider: Provider::System,
            voice_id: english.id.clone(),
            voice_name: english.name.clone(),
            language: english.languages[0].clone(),
            pace: 1.0,
            volume: 1.0,
        };
        let mut seen = Vec::new();
        let done = narrate(&engine, &store, &project.id, "", &req, &CancellationToken::new(), |a, b| seen.push((a, b))).await.unwrap();

        assert_eq!(seen, [(0, 2), (1, 2), (2, 2)]);
        assert!(done.timing_changed);
        let voice = done.project.voice.as_ref().unwrap();
        assert_eq!(voice.clips.iter().map(|c| (c.beat, c.file.as_str())).collect::<Vec<_>>(), [(0, "voice-01.wav"), (2, "voice-03.wav")]);
        let script = done.project.script.as_ref().unwrap();
        for clip in &voice.clips {
            let beat = &script.beats[clip.beat];
            assert!(
                clip.seconds > 0.4 && beat.end - beat.start >= clip.seconds + GAP,
                "beat {} is {}s for a {}s line",
                clip.beat,
                beat.end - beat.start,
                clip.seconds
            );
            assert!((clip.start - (beat.start + LEAD)).abs() < 0.001);
            let stored = std::fs::read(store.asset_path(&project.id, &clip.file).unwrap()).unwrap();
            assert!((wav::seconds(&stored).unwrap() - clip.seconds).abs() < 0.01);
        }
        assert_eq!(voice.tracks(Some(script)).len(), 2);
        let names: Vec<String> = store.assets(&project.id).unwrap().into_iter().map(|a| a.name).collect();
        assert_eq!(names, ["voice-01.wav", "voice-03.wav"]);
        assert_eq!(store.load(&project.id).unwrap().voice, done.project.voice);

        let cleared = clear(&store, &project.id).unwrap();
        assert!(cleared.voice.is_none() && store.assets(&project.id).unwrap().is_empty());

        let cancelled = CancellationToken::new();
        cancelled.cancel();
        assert!(matches!(narrate(&engine, &store, &project.id, "", &req, &cancelled, |_, _| {}).await, Err(Error::Cancelled)));
    }
}
