//! Just enough WAV handling to measure, tidy and build narration clips.
//!
//! Every voice service ends up as 16-bit PCM here, so a clip's length is exact and the
//! export needs no extra tool to read it.

use crate::{Error, Result};

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Format {
    pub channels: u16,
    pub rate: u32,
    pub bits: u16,
}

struct Parsed<'a> {
    format: Format,
    /// 1 = integer PCM. Anything else is passed through untouched.
    encoding: u16,
    data: &'a [u8],
}

fn u16_at(b: &[u8], i: usize) -> u16 {
    u16::from_le_bytes([b[i], b[i + 1]])
}
fn u32_at(b: &[u8], i: usize) -> u32 {
    u32::from_le_bytes([b[i], b[i + 1], b[i + 2], b[i + 3]])
}

fn parse(bytes: &[u8]) -> Result<Parsed<'_>> {
    if bytes.len() < 12 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WAVE" {
        return Err(Error::msg("The voice service did not return WAV audio."));
    }
    let mut at = 12;
    let mut fmt: Option<(Format, u16)> = None;
    while at + 8 <= bytes.len() {
        let id = &bytes[at..at + 4];
        let declared = u32_at(bytes, at + 4) as usize;
        let body = at + 8;
        // Streamed files leave the size as 0 or 0xFFFFFFFF; then the chunk runs to the end.
        let len = if declared == 0 && id == b"data" || body + declared > bytes.len() { bytes.len() - body } else { declared };
        if id == b"fmt " && len >= 16 {
            let mut encoding = u16_at(bytes, body);
            // WAVE_FORMAT_EXTENSIBLE keeps the real encoding in the sub-format.
            if encoding == 0xFFFE && len >= 26 {
                encoding = u16_at(bytes, body + 24);
            }
            fmt = Some((Format { channels: u16_at(bytes, body + 2), rate: u32_at(bytes, body + 4), bits: u16_at(bytes, body + 14) }, encoding));
        } else if id == b"data" {
            let (format, encoding) = fmt.ok_or_else(|| Error::msg("The WAV audio has no format block."))?;
            if format.channels == 0 || format.rate == 0 || format.bits == 0 {
                return Err(Error::msg("The WAV audio has an empty format block."));
            }
            return Ok(Parsed { format, encoding, data: &bytes[body..body + len] });
        }
        at = body + len + (len & 1);
    }
    Err(Error::msg("The WAV audio has no sound data."))
}

/// A WAV file from raw 16-bit little-endian samples.
pub fn from_pcm16(samples: &[u8], rate: u32, channels: u16) -> Vec<u8> {
    let len = samples.len() - samples.len() % (2 * channels.max(1) as usize);
    let mut out = Vec::with_capacity(44 + len);
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&(36 + len as u32).to_le_bytes());
    out.extend_from_slice(b"WAVEfmt ");
    out.extend_from_slice(&16u32.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&channels.to_le_bytes());
    out.extend_from_slice(&rate.to_le_bytes());
    out.extend_from_slice(&(rate * channels as u32 * 2).to_le_bytes());
    out.extend_from_slice(&(channels * 2).to_le_bytes());
    out.extend_from_slice(&16u16.to_le_bytes());
    out.extend_from_slice(b"data");
    out.extend_from_slice(&(len as u32).to_le_bytes());
    out.extend_from_slice(&samples[..len]);
    out
}

/// Length in seconds.
pub fn seconds(bytes: &[u8]) -> Result<f32> {
    let p = parse(bytes)?;
    let frame = (p.format.channels as usize * p.format.bits as usize / 8).max(1);
    Ok((p.data.len() / frame) as f32 / p.format.rate as f32)
}

pub fn format(bytes: &[u8]) -> Result<Format> {
    Ok(parse(bytes)?.format)
}

/// Rewrite a clip with a clean header and without the silence services put before and
/// after the speech (a short margin is kept). Returns the clip and its length in seconds.
pub fn tidy(bytes: &[u8]) -> Result<(Vec<u8>, f32)> {
    let p = parse(bytes)?;
    if p.encoding != 1 || p.format.bits != 16 {
        // Not plain 16-bit PCM: keep it as it is.
        return Ok((bytes.to_vec(), seconds(bytes)?));
    }
    let frame = p.format.channels as usize * 2;
    let frames = p.data.len() / frame;
    let loud = |i: usize| {
        (0..p.format.channels as usize).any(|c| (i16::from_le_bytes([p.data[i * frame + c * 2], p.data[i * frame + c * 2 + 1]]) as i32).abs() > 260)
    };
    let first = (0..frames).find(|&i| loud(i));
    let Some(first) = first else {
        return Err(Error::msg("The voice returned only silence for this line."));
    };
    let last = (0..frames).rev().find(|&i| loud(i)).unwrap_or(frames - 1);
    let margin = (p.format.rate as usize * 45) / 1000;
    let from = first.saturating_sub(margin);
    let to = (last + 1 + margin * 2).min(frames);
    let out = from_pcm16(&p.data[from * frame..to * frame], p.format.rate, p.format.channels);
    let secs = (to - from) as f32 / p.format.rate as f32;
    Ok((out, secs))
}

#[cfg(test)]
pub(crate) fn tone(seconds: f32, rate: u32, lead_silence: f32, tail_silence: f32) -> Vec<u8> {
    let mut pcm = Vec::new();
    let push = |pcm: &mut Vec<u8>, v: i16| pcm.extend_from_slice(&v.to_le_bytes());
    for _ in 0..(lead_silence * rate as f32) as usize {
        push(&mut pcm, 0);
    }
    for i in 0..(seconds * rate as f32) as usize {
        push(&mut pcm, ((i as f32 * 440.0 * std::f32::consts::TAU / rate as f32).sin() * 9000.0) as i16);
    }
    for _ in 0..(tail_silence * rate as f32) as usize {
        push(&mut pcm, 0);
    }
    from_pcm16(&pcm, rate, 1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn measures_a_clip_and_trims_the_silence_around_it() {
        let wav = tone(1.0, 24000, 0.5, 0.8);
        assert!((seconds(&wav).unwrap() - 2.3).abs() < 0.01);
        let (tidy, secs) = tidy(&wav).unwrap();
        assert!((secs - 1.135).abs() < 0.03, "{secs}");
        assert_eq!(format(&tidy).unwrap(), Format { channels: 1, rate: 24000, bits: 16 });
        assert!((seconds(&tidy).unwrap() - secs).abs() < 0.001);
    }

    #[test]
    fn reads_streamed_files_whose_sizes_were_never_filled_in() {
        let mut wav = tone(0.5, 16000, 0.0, 0.0);
        wav[4..8].copy_from_slice(&0xFFFF_FFFFu32.to_le_bytes());
        wav[40..44].copy_from_slice(&0xFFFF_FFFFu32.to_le_bytes());
        assert!((seconds(&wav).unwrap() - 0.5).abs() < 0.01);
        let (clean, _) = tidy(&wav).unwrap();
        assert_eq!(u32_at(&clean, 40) as usize, clean.len() - 44);
    }

    #[test]
    fn skips_extra_chunks_and_refuses_what_is_not_wav() {
        let wav = tone(0.25, 22050, 0.0, 0.0);
        let mut with_list = wav[..36].to_vec();
        with_list.extend_from_slice(b"LIST");
        with_list.extend_from_slice(&5u32.to_le_bytes());
        with_list.extend_from_slice(b"INFOx\0");
        with_list.extend_from_slice(&wav[36..]);
        assert!((seconds(&with_list).unwrap() - 0.25).abs() < 0.01);
        assert!(seconds(b"ID3\x04 not a wav file at all").is_err());
        assert!(tidy(&from_pcm16(&[0u8; 4000], 16000, 1)).unwrap_err().to_string().contains("silence"));
    }
}
