//! The voices that come with the operating system. Free, offline, no account.
//!
//! * Windows: the speech synthesizer every Windows 10 and 11 install has. More languages
//!   are added under Settings → Time & language → Speech → Manage voices.
//! * macOS: the `say` command.
//! * Linux: `espeak-ng`, when it is installed.
//!
//! Everything here blocks; callers run it on a blocking thread.

use super::Voice;
use crate::Result;

pub use imp::{available, speak, voices};

/// Where to get more voices, shown when the list has none for a language.
pub fn more_voices_hint() -> &'static str {
    if cfg!(windows) {
        "Windows adds voices under Settings → Time & language → Speech → Manage voices → Add voices."
    } else if cfg!(target_os = "macos") {
        "macOS adds voices under System Settings → Accessibility → Spoken Content → System voice → Manage voices."
    } else {
        "Linux uses espeak-ng. Install it with your package manager, for example `sudo apt install espeak-ng`."
    }
}

fn voice(id: String, name: String, language: String, gender: &str, note: &str) -> Voice {
    Voice { id, name, provider: "system".into(), languages: vec![language], gender: gender.into(), note: note.into(), ..Default::default() }
}

#[cfg(windows)]
mod imp {
    use super::*;
    use crate::Error;
    use windows::core::HSTRING;
    use windows::Media::SpeechSynthesis::{SpeechSynthesizer, VoiceGender, VoiceInformation};
    use windows::Storage::Streams::{Buffer, DataReader, InputStreamOptions};

    fn win(e: windows::core::Error) -> Error {
        Error::msg(format!("Windows speech: {e}"))
    }

    fn installed() -> windows::core::Result<Vec<VoiceInformation>> {
        let list = SpeechSynthesizer::AllVoices()?;
        let mut out = Vec::new();
        for i in 0..list.Size()? {
            out.push(list.GetAt(i)?);
        }
        Ok(out)
    }

    pub fn available() -> bool {
        true
    }

    pub fn voices() -> Result<Vec<Voice>> {
        let mut out = Vec::new();
        for v in installed().map_err(win)? {
            let read = || -> windows::core::Result<Voice> {
                let name = v.DisplayName()?.to_string_lossy();
                let gender = if v.Gender()? == VoiceGender::Female { "female" } else { "male" };
                Ok(voice(
                    v.Id()?.to_string_lossy(),
                    name.trim_start_matches("Microsoft ").to_string(),
                    v.Language()?.to_string_lossy(),
                    gender,
                    "On this computer",
                ))
            };
            if let Ok(voice) = read() {
                out.push(voice);
            }
        }
        Ok(out)
    }

    pub fn speak(voice_id: &str, text: &str, pace: f32) -> Result<Vec<u8>> {
        let chosen = installed()
            .map_err(win)?
            .into_iter()
            .find(|v| v.Id().map(|id| id.to_string_lossy() == voice_id).unwrap_or(false))
            .ok_or_else(|| Error::msg("That voice is no longer installed on this computer."))?;
        let run = || -> windows::core::Result<Vec<u8>> {
            let synth = SpeechSynthesizer::new()?;
            synth.SetVoice(&chosen)?;
            if (pace - 1.0).abs() > 0.01 {
                // Older Windows 10 builds have no speaking-rate option; the default pace is fine there.
                if let Ok(options) = synth.Options() {
                    let _ = options.SetSpeakingRate(f64::from(pace.clamp(0.5, 2.0)));
                }
            }
            let stream = synth.SynthesizeTextToStreamAsync(&HSTRING::from(text))?.join()?;
            let total = stream.Size()? as usize;
            let mut bytes = Vec::with_capacity(total);
            while bytes.len() < total {
                let want = (total - bytes.len()).min(1 << 20) as u32;
                let buffer = Buffer::Create(want)?;
                let filled = stream.ReadAsync(&buffer, want, InputStreamOptions::None)?.join()?;
                let got = filled.Length()? as usize;
                if got == 0 {
                    break;
                }
                let reader = DataReader::FromBuffer(&filled)?;
                let mut part = vec![0u8; got];
                reader.ReadBytes(&mut part)?;
                bytes.extend_from_slice(&part);
            }
            Ok(bytes)
        };
        run().map_err(win)
    }
}

#[cfg(target_os = "macos")]
mod imp {
    use super::*;
    use crate::Error;
    use std::process::Command;

    pub fn available() -> bool {
        Command::new("say").arg("-v").arg("?").output().map(|o| o.status.success()).unwrap_or(false)
    }

    /// `say -v ?` prints `Name    xx_YY    # sample sentence` per voice.
    pub(crate) fn parse(listing: &str) -> Vec<Voice> {
        listing
            .lines()
            .filter_map(|line| {
                let left = line.split('#').next()?.trim_end();
                let (name, locale) = left.rsplit_once(char::is_whitespace)?;
                let name = name.trim();
                if name.is_empty() || locale.len() < 2 {
                    return None;
                }
                Some(voice(name.to_string(), name.to_string(), locale.replace('_', "-"), "", "On this computer"))
            })
            .collect()
    }

    pub fn voices() -> Result<Vec<Voice>> {
        let out = Command::new("say").arg("-v").arg("?").output()?;
        Ok(parse(&String::from_utf8_lossy(&out.stdout)))
    }

    pub fn speak(voice_id: &str, text: &str, pace: f32) -> Result<Vec<u8>> {
        let dir = std::env::temp_dir();
        let stamp = crate::util::random_hex(6);
        let (txt, wav) = (dir.join(format!("reelwright-{stamp}.txt")), dir.join(format!("reelwright-{stamp}.wav")));
        std::fs::write(&txt, text)?;
        let rate = (175.0 * pace.clamp(0.5, 2.0)).round().to_string();
        let done = Command::new("say").args(["-v", voice_id, "-r", &rate, "--data-format=LEI16@24000", "-o"]).arg(&wav).arg("-f").arg(&txt).output();
        let bytes = std::fs::read(&wav);
        let _ = std::fs::remove_file(&txt);
        let _ = std::fs::remove_file(&wav);
        let done = done?;
        if !done.status.success() {
            return Err(Error::msg(format!("say: {}", String::from_utf8_lossy(&done.stderr).trim())));
        }
        Ok(bytes?)
    }
}

#[cfg(all(unix, not(target_os = "macos")))]
mod imp {
    use super::*;
    use crate::Error;
    use std::io::Write;
    use std::process::{Command, Stdio};

    pub fn available() -> bool {
        Command::new("espeak-ng").arg("--version").stdout(Stdio::null()).stderr(Stdio::null()).status().map(|s| s.success()).unwrap_or(false)
    }

    /// `espeak-ng --voices` prints `Pty Language Age/Gender VoiceName File Other`.
    pub(crate) fn parse(listing: &str) -> Vec<Voice> {
        let mut out: Vec<Voice> = Vec::new();
        for line in listing.lines().skip(1) {
            let cols: Vec<&str> = line.split_whitespace().collect();
            // MBROLA voices need extra data files that are rarely installed.
            if cols.len() < 5 || cols[4].starts_with("mb/") || out.iter().any(|v| v.id == cols[1]) {
                continue;
            }
            let gender = match cols[2].rsplit('/').next() {
                Some("F") => "female",
                Some("M") => "male",
                _ => "",
            };
            out.push(voice(cols[1].to_string(), cols[3].replace('_', " "), cols[1].to_string(), gender, "espeak-ng"));
        }
        out
    }

    pub fn voices() -> Result<Vec<Voice>> {
        let out = Command::new("espeak-ng").arg("--voices").output().map_err(|_| Error::msg(super::more_voices_hint()))?;
        Ok(parse(&String::from_utf8_lossy(&out.stdout)))
    }

    pub fn speak(voice_id: &str, text: &str, pace: f32) -> Result<Vec<u8>> {
        if !voice_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
            return Err(Error::msg("That is not a system voice."));
        }
        let wav = std::env::temp_dir().join(format!("reelwright-{}.wav", crate::util::random_hex(6)));
        let rate = (165.0 * pace.clamp(0.5, 2.0)).round().to_string();
        let mut child = Command::new("espeak-ng")
            .args(["-v", voice_id, "-s", &rate, "--stdin", "-w"])
            .arg(&wav)
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|_| Error::msg(super::more_voices_hint()))?;
        if let Some(mut stdin) = child.stdin.take() {
            stdin.write_all(text.as_bytes())?;
        }
        let done = child.wait_with_output()?;
        let bytes = std::fs::read(&wav);
        let _ = std::fs::remove_file(&wav);
        if !done.status.success() {
            return Err(Error::msg(format!("espeak-ng: {}", String::from_utf8_lossy(&done.stderr).trim())));
        }
        Ok(bytes?)
    }
}

#[cfg(not(any(unix, windows)))]
mod imp {
    use super::*;
    pub fn available() -> bool {
        false
    }
    pub fn voices() -> Result<Vec<Voice>> {
        Ok(Vec::new())
    }
    pub fn speak(_: &str, _: &str, _: f32) -> Result<Vec<u8>> {
        Err(crate::Error::msg("This system has no built-in voices."))
    }
}

#[cfg(all(test, unix, not(target_os = "macos")))]
mod tests {
    use super::imp::parse;

    #[test]
    fn reads_the_espeak_voice_table() {
        let listing = "Pty Language       Age/Gender VoiceName          File                 Other Languages\n 5  af              --/M      Afrikaans          gmw/af               \n 2  en-us           --/M      English_(America)  gmw/en-US            (en 3)\n 1  hi              --/M      hindi-mbrola-1     mb/mb-in1            \n 5  hi              --/M      Hindi              inc/hi               \n";
        let voices = parse(listing);
        assert_eq!(voices.iter().map(|v| v.id.as_str()).collect::<Vec<_>>(), ["af", "en-us", "hi"]);
        assert_eq!(voices[1].name, "English (America)");
        assert_eq!(voices[2].languages, ["hi"]);
        assert_eq!(voices[2].gender, "male");
    }
}
