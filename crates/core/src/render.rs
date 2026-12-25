//! Export: the Studio player draws every frame, this module encodes them.
//!
//! Frames arrive as JPEG (or PNG) images and are written to ffmpeg's standard input, so
//! nothing is staged on disk. The output is an H.264 + AAC MP4 with the settings the
//! three platforms ask for: yuv420p, BT.709, constant frame rate, `faststart`.

use crate::{Error, Result};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::{Arc, Mutex};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::process::{Child, ChildStdin, Command};

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct FfmpegInfo {
    pub path: String,
    pub version: String,
}

fn command(program: &str) -> Command {
    let mut cmd = Command::new(program);
    cmd.kill_on_drop(true);
    #[cfg(windows)]
    {
        // Without this a console window flashes up every time ffmpeg starts.
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

fn candidates(configured: Option<&str>) -> Vec<String> {
    let mut list = Vec::new();
    if let Some(c) = configured.map(str::trim).filter(|c| !c.is_empty()) {
        list.push(c.to_string());
    }
    list.push("ffmpeg".to_string());
    #[cfg(windows)]
    {
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            list.push(format!(r"{local}\Microsoft\WinGet\Links\ffmpeg.exe"));
        }
        for p in [r"C:\ffmpeg\bin\ffmpeg.exe", r"C:\ProgramData\chocolatey\bin\ffmpeg.exe", r"C:\Program Files\ffmpeg\bin\ffmpeg.exe"] {
            list.push(p.to_string());
        }
        if let Ok(home) = std::env::var("USERPROFILE") {
            list.push(format!(r"{home}\scoop\shims\ffmpeg.exe"));
        }
    }
    #[cfg(not(windows))]
    for p in ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/usr/bin/ffmpeg"] {
        list.push(p.to_string());
    }
    list
}

/// Find a working ffmpeg: the configured path first, then PATH, then the usual install places.
pub async fn locate_ffmpeg(configured: Option<&str>) -> Result<FfmpegInfo> {
    for cand in candidates(configured) {
        let run = command(&cand).arg("-version").stdin(Stdio::null()).stderr(Stdio::null()).output();
        let Ok(Ok(out)) = tokio::time::timeout(std::time::Duration::from_secs(8), run).await else { continue };
        if !out.status.success() {
            continue;
        }
        let text = String::from_utf8_lossy(&out.stdout);
        let first = text.lines().next().unwrap_or("");
        if let Some(rest) = first.strip_prefix("ffmpeg version ") {
            let version = rest.split_whitespace().next().unwrap_or("unknown").to_string();
            return Ok(FfmpegInfo { path: cand, version });
        }
    }
    Err(Error::msg(
        "ffmpeg was not found. Install it (Windows: `winget install Gyan.FFmpeg`, macOS: `brew install ffmpeg`, \
         Linux: your package manager), or set its full path in Settings.",
    ))
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AudioInput {
    pub path: PathBuf,
    pub volume: f32,
    pub start: f32,
    pub fade_in: f32,
    pub fade_out: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct RenderOptions {
    pub width: u32,
    pub height: u32,
    pub fps: u32,
    /// Seconds.
    pub duration: f32,
    pub output: PathBuf,
    /// x264 quality, lower is better. 18 is visually clean for flat graphics.
    pub crf: u8,
    /// `jpeg` or `png`: what the player sends.
    pub frame_format: String,
    pub audio: Vec<AudioInput>,
}

impl RenderOptions {
    pub fn total_frames(&self) -> u32 {
        (self.duration * self.fps as f32).round().max(1.0) as u32
    }

    fn validate(&self) -> Result<()> {
        let even = |n: u32| n >= 2 && n.is_multiple_of(2) && n <= 4096;
        if !even(self.width) || !even(self.height) {
            return Err(Error::msg("Width and height must be even numbers up to 4096."));
        }
        if !(1..=60).contains(&self.fps) {
            return Err(Error::msg("Frame rate must be between 1 and 60."));
        }
        if !(self.duration > 0.0 && self.duration <= 600.0) {
            return Err(Error::msg("Duration must be between 0 and 10 minutes."));
        }
        if !matches!(self.frame_format.as_str(), "jpeg" | "png") {
            return Err(Error::msg("Frame format must be jpeg or png."));
        }
        Ok(())
    }
}

fn num(v: f32) -> String {
    let s = format!("{:.3}", v.max(0.0));
    s.trim_end_matches('0').trim_end_matches('.').to_string()
}

/// The ffmpeg command line for an export. Pure, so it can be tested without ffmpeg.
pub fn ffmpeg_args(o: &RenderOptions) -> Vec<String> {
    let mut a: Vec<String> = Vec::new();
    let mut push = |s: &str| a.push(s.to_string());
    for s in ["-hide_banner", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate"] {
        push(s);
    }
    push(&o.fps.to_string());
    push("-c:v");
    push(if o.frame_format == "png" { "png" } else { "mjpeg" });
    push("-i");
    push("pipe:0");

    let dur = num(o.duration);
    if o.audio.is_empty() {
        // A silent track: some platforms mishandle files that have no audio stream at all.
        for s in ["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000"] {
            push(s);
        }
    } else {
        for track in &o.audio {
            push("-i");
            push(&track.path.to_string_lossy());
        }
        let mut graph = String::new();
        for (i, t) in o.audio.iter().enumerate() {
            let mut chain = format!("[{}:a]aresample=48000,aformat=channel_layouts=stereo,volume={}", i + 1, num(t.volume.clamp(0.0, 4.0)));
            if t.start > 0.0 {
                chain.push_str(&format!(",adelay={}:all=1", (t.start * 1000.0).round() as u64));
            }
            if t.fade_in > 0.0 {
                chain.push_str(&format!(",afade=t=in:st={}:d={}", num(t.start), num(t.fade_in)));
            }
            if t.fade_out > 0.0 {
                let st = (o.duration - t.fade_out).max(0.0);
                chain.push_str(&format!(",afade=t=out:st={}:d={}", num(st), num(t.fade_out)));
            }
            graph.push_str(&format!("{chain}[a{i}];"));
        }
        let mixed = if o.audio.len() == 1 {
            "[a0]".to_string()
        } else {
            let ins: String = (0..o.audio.len()).map(|i| format!("[a{i}]")).collect();
            graph.push_str(&format!("{ins}amix=inputs={}:duration=longest:normalize=0[mix];", o.audio.len()));
            "[mix]".to_string()
        };
        graph.push_str(&format!("{mixed}alimiter=limit=0.95,apad=whole_dur={dur}[aout]"));
        push("-filter_complex");
        push(&graph);
    }

    push("-map");
    push("0:v:0");
    push("-map");
    push(if o.audio.is_empty() { "1:a:0" } else { "[aout]" });
    push("-vf");
    push(&format!("scale={}:{}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p", o.width, o.height));
    for s in ["-c:v", "libx264", "-preset", "medium", "-profile:v", "high", "-crf"] {
        push(s);
    }
    push(&o.crf.clamp(10, 35).to_string());
    push("-r");
    push(&o.fps.to_string());
    push("-g");
    push(&(o.fps * 2).to_string());
    for s in [
        "-pix_fmt",
        "yuv420p",
        "-color_range",
        "tv",
        "-colorspace",
        "bt709",
        "-color_primaries",
        "bt709",
        "-color_trc",
        "bt709",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-ar",
        "48000",
        "-ac",
        "2",
        "-t",
    ] {
        push(s);
    }
    push(&dur);
    push("-movflags");
    push("+faststart");
    push(&o.output.to_string_lossy());
    a
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct RenderOutput {
    pub path: PathBuf,
    pub bytes: u64,
    pub frames: u32,
    pub expected_frames: u32,
}

/// A running ffmpeg that accepts frames one at a time.
pub struct Encoder {
    child: Child,
    stdin: Option<ChildStdin>,
    stderr: Arc<Mutex<String>>,
    frames: u32,
    opts: RenderOptions,
}

impl Encoder {
    pub async fn start(ffmpeg: &str, opts: RenderOptions) -> Result<Self> {
        opts.validate()?;
        for t in &opts.audio {
            if !t.path.is_file() {
                return Err(Error::NotFound(format!("audio file {}", t.path.display())));
            }
        }
        if let Some(parent) = opts.output.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let mut child = command(ffmpeg)
            .args(ffmpeg_args(&opts))
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| Error::msg(format!("could not start ffmpeg ({ffmpeg}): {e}")))?;
        let stdin = child.stdin.take();
        let stderr = Arc::new(Mutex::new(String::new()));
        if let Some(mut pipe) = child.stderr.take() {
            let sink = stderr.clone();
            tokio::spawn(async move {
                let mut buf = [0u8; 2048];
                while let Ok(n) = pipe.read(&mut buf).await {
                    if n == 0 {
                        break;
                    }
                    let mut s = sink.lock().unwrap();
                    s.push_str(&String::from_utf8_lossy(&buf[..n]));
                    if s.len() > 6000 {
                        let cut = s.len() - 4000;
                        let cut = (cut..s.len()).find(|i| s.is_char_boundary(*i)).unwrap_or(s.len());
                        s.drain(..cut);
                    }
                }
            });
        }
        Ok(Self { child, stdin, stderr, frames: 0, opts })
    }

    pub fn expected_frames(&self) -> u32 {
        self.opts.total_frames()
    }

    fn ffmpeg_said(&self) -> String {
        let s = self.stderr.lock().unwrap().trim().to_string();
        if s.is_empty() {
            "ffmpeg stopped without a message".into()
        } else {
            s
        }
    }

    /// Append one frame. Returns how many frames have been written so far.
    pub async fn write_frame(&mut self, image: &[u8]) -> Result<u32> {
        let ok = match self.opts.frame_format.as_str() {
            "png" => image.starts_with(&[0x89, b'P', b'N', b'G']),
            _ => image.starts_with(&[0xFF, 0xD8]),
        };
        if !ok {
            return Err(Error::msg(format!("frame {} is not a {} image", self.frames, self.opts.frame_format)));
        }
        let Some(stdin) = self.stdin.as_mut() else { return Err(Error::msg("the encoder is already closed")) };
        if stdin.write_all(image).await.is_err() {
            // ffmpeg exited; give it a moment to flush the reason.
            tokio::time::sleep(std::time::Duration::from_millis(150)).await;
            return Err(Error::msg(format!("ffmpeg failed: {}", self.ffmpeg_said())));
        }
        self.frames += 1;
        Ok(self.frames)
    }

    /// Close the input and wait for ffmpeg to finish the file.
    pub async fn finish(mut self) -> Result<RenderOutput> {
        if self.frames == 0 {
            self.abort().await;
            return Err(Error::msg("no frames were rendered"));
        }
        if let Some(mut stdin) = self.stdin.take() {
            let _ = stdin.shutdown().await;
        }
        let status = self.child.wait().await?;
        if !status.success() {
            let _ = std::fs::remove_file(&self.opts.output);
            return Err(Error::msg(format!("ffmpeg failed: {}", self.ffmpeg_said())));
        }
        let bytes = std::fs::metadata(&self.opts.output)?.len();
        Ok(RenderOutput { path: self.opts.output.clone(), bytes, frames: self.frames, expected_frames: self.opts.total_frames() })
    }

    /// Stop encoding and delete the partial file.
    pub async fn abort(mut self) {
        self.stdin.take();
        let _ = self.child.kill().await;
        let _ = std::fs::remove_file(&self.opts.output);
    }
}

/// `<name>-<timestamp>.mp4` inside `dir`, with the name made filesystem-safe.
pub fn output_path(dir: &Path, project_name: &str) -> PathBuf {
    let stamp = crate::util::now_secs();
    dir.join(format!("{}-{stamp}.mp4", crate::util::slugify(project_name)))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn opts(dir: &Path) -> RenderOptions {
        RenderOptions {
            width: 270,
            height: 480,
            fps: 30,
            duration: 1.0,
            output: dir.join("out/clip.mp4"),
            crf: 20,
            frame_format: "jpeg".into(),
            audio: vec![],
        }
    }

    #[test]
    fn builds_the_command_line() {
        let dir = Path::new("/tmp/x");
        let silent = ffmpeg_args(&opts(dir)).join(" ");
        assert!(silent.contains("-f image2pipe -framerate 30 -c:v mjpeg -i pipe:0"));
        assert!(silent.contains("anullsrc") && silent.contains("-map 1:a:0"));
        assert!(silent.contains("scale=270:480:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p"));
        assert!(silent.contains("-t 1 -movflags +faststart"));

        let mut o = opts(dir);
        o.duration = 12.5;
        o.frame_format = "png".into();
        o.audio = vec![
            AudioInput { path: "/a/voice.wav".into(), volume: 1.0, start: 0.0, fade_in: 0.0, fade_out: 0.0 },
            AudioInput { path: "/a/music bed.mp3".into(), volume: 0.25, start: 1.5, fade_in: 0.5, fade_out: 2.0 },
        ];
        let args = ffmpeg_args(&o);
        assert!(args.contains(&"/a/music bed.mp3".to_string()), "paths stay one argument each");
        let graph = &args[args.iter().position(|a| a == "-filter_complex").unwrap() + 1];
        assert_eq!(
            graph,
            "[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=1[a0];\
             [2:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.25,adelay=1500:all=1,afade=t=in:st=1.5:d=0.5,afade=t=out:st=10.5:d=2[a1];\
             [a0][a1]amix=inputs=2:duration=longest:normalize=0[mix];[mix]alimiter=limit=0.95,apad=whole_dur=12.5[aout]"
        );
        assert!(args.join(" ").contains("-c:v png") && args.join(" ").contains("-map [aout]"));
        assert_eq!(o.total_frames(), 375);
    }

    #[test]
    fn rejects_bad_options() {
        let dir = Path::new("/tmp/x");
        for change in [
            (|o: &mut RenderOptions| o.width = 271) as fn(&mut RenderOptions),
            |o| o.fps = 0,
            |o| o.duration = 0.0,
            |o| o.duration = f32::NAN,
            |o| o.frame_format = "gif".into(),
        ] {
            let mut o = opts(dir);
            change(&mut o);
            assert!(o.validate().is_err());
        }
        assert!(opts(dir).validate().is_ok());
    }

    /// End to end with the real ffmpeg when one is installed.
    #[tokio::test]
    async fn encodes_frames_and_audio_into_a_valid_mp4() {
        let Ok(ff) = locate_ffmpeg(None).await else {
            eprintln!("ffmpeg not installed; skipping");
            return;
        };
        let dir = tempfile::tempdir().unwrap();
        let run = |args: Vec<String>| {
            let st = std::process::Command::new(&ff.path).args(args).output().unwrap();
            assert!(st.status.success(), "{}", String::from_utf8_lossy(&st.stderr));
        };
        let frames = dir.path().join("f-%02d.jpg").to_string_lossy().to_string();
        run(["-v", "error", "-f", "lavfi", "-i", "testsrc=size=270x480:rate=30", "-frames:v", "30", "-q:v", "2", &frames]
            .iter()
            .map(|s| s.to_string())
            .collect());
        let tone = dir.path().join("tone.wav");
        run(["-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=3", &tone.to_string_lossy()].iter().map(|s| s.to_string()).collect());

        for with_audio in [false, true] {
            let mut o = opts(dir.path());
            o.output = dir.path().join(format!("out/clip-{with_audio}.mp4"));
            if with_audio {
                o.audio = vec![AudioInput { path: tone.clone(), volume: 0.5, start: 0.2, fade_in: 0.1, fade_out: 0.3 }];
            }
            let mut enc = Encoder::start(&ff.path, o.clone()).await.unwrap();
            assert_eq!(enc.expected_frames(), 30);
            assert!(enc.write_frame(b"not an image").await.is_err());
            for i in 1..=30 {
                let bytes = std::fs::read(dir.path().join(format!("f-{i:02}.jpg"))).unwrap();
                assert_eq!(enc.write_frame(&bytes).await.unwrap(), i);
            }
            let out = enc.finish().await.unwrap();
            assert_eq!((out.frames, out.expected_frames), (30, 30));
            assert!(out.bytes > 2000);

            // Inspect the file when ffprobe sits next to ffmpeg.
            let probe = std::process::Command::new("ffprobe")
                .args([
                    "-v",
                    "error",
                    "-show_entries",
                    "stream=codec_name,width,height,pix_fmt,r_frame_rate,nb_frames,color_space:format=duration",
                    "-of",
                    "json",
                ])
                .arg(&out.path)
                .output();
            if let Ok(p) = probe {
                let v: serde_json::Value = serde_json::from_slice(&p.stdout).unwrap();
                let streams = v["streams"].as_array().unwrap();
                let video = streams.iter().find(|s| s["codec_name"] == "h264").expect("h264 stream");
                assert_eq!((video["width"].as_u64(), video["height"].as_u64()), (Some(270), Some(480)));
                assert_eq!(video["pix_fmt"], "yuv420p");
                assert_eq!(video["r_frame_rate"], "30/1");
                assert_eq!(video["nb_frames"], "30");
                assert_eq!(video["color_space"], "bt709");
                assert!(streams.iter().any(|s| s["codec_name"] == "aac"), "audio stream present");
                let d: f64 = v["format"]["duration"].as_str().unwrap().parse().unwrap();
                assert!((d - 1.0).abs() < 0.08, "duration {d}");
            }
        }

        // A missing audio file is reported before ffmpeg starts.
        let mut bad = opts(dir.path());
        bad.audio = vec![AudioInput { path: dir.path().join("nope.mp3"), volume: 1.0, start: 0.0, fade_in: 0.0, fade_out: 0.0 }];
        assert!(Encoder::start(&ff.path, bad).await.is_err());
        // Aborting removes the partial file.
        let mut o = opts(dir.path());
        o.output = dir.path().join("out/aborted.mp4");
        let mut enc = Encoder::start(&ff.path, o.clone()).await.unwrap();
        enc.write_frame(&std::fs::read(dir.path().join("f-01.jpg")).unwrap()).await.unwrap();
        enc.abort().await;
        assert!(!o.output.exists());
    }
}
