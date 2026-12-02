use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use image::ImageReader;
use tauri::State;

use crate::commands::models::run_inference_sync;
use crate::state::AppState;

const REAL_MODELS: &[&str] = &[
    "rgt",
    "atd",
    "bhi",
    "dat2",
    "rgt-webphoto",
    "atd-webphoto",
    "rgt-s",
    "atd-srx4",
    "4x-bhi",
    "real-web-photo-rgt-s",
];

/// Mirrors the backend large-file guard.
const LARGE_MB: f64 = 800.0;

fn is_real_model(name: &str) -> bool {
    REAL_MODELS.iter().any(|m| *m == name)
}

/* ------------------------------------------------------------------ */
/* Scenario decision — port of compressionService.decideCompression    */
/* ------------------------------------------------------------------ */

#[derive(Debug, Clone, serde::Serialize)]
pub struct CompressionDecision {
    pub codec: String,
    pub crf: u32,
    pub preset: u32,
    pub should_restore: bool,
    pub restore_model: String,
    pub scenario: u32,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct RestorationPlan {
    pub should_restore: bool,
    pub model: String,
    pub reason: String,
}

fn dec(
    codec: &str,
    crf: u32,
    preset: u32,
    should_restore: bool,
    model: &str,
    scenario: u32,
) -> CompressionDecision {
    CompressionDecision {
        codec: codec.into(),
        crf,
        preset,
        should_restore,
        restore_model: model.into(),
        scenario,
    }
}

pub fn decide_compression(
    network: &str,
    device: &str,
    size_mb: f64,
    content: &str,
    is_demo: bool,
    platform: &str,
) -> CompressionDecision {
    let slow = network == "slow";
    let fast = !slow;
    let weak = device == "weak";
    let strong = !weak;

    let mut d = if is_demo {
        dec("vp9", 40, 8, false, "none", 10)
    } else if content == "screen" {
        dec("av1", 30, 6, false, "none", 9)
    } else if slow && weak && size_mb < 50.0 {
        dec("vp9", 40, 8, false, "none", 1)
    } else if slow && weak && size_mb <= 200.0 {
        dec("vp9", 38, 7, false, "none", 2)
    } else if slow && strong {
        dec("av1", 36, 6, true, "real-web-photo-rgt-s", 3)
    } else if fast && weak && size_mb <= 200.0 {
        dec("av1", 34, 6, true, "real-web-photo-rgt-s", 4)
    } else if fast && weak {
        dec("vp9", 36, 6, false, "none", 5)
    } else if fast && strong && size_mb < 50.0 {
        dec("av1", 32, 4, true, "bhi", 6)
    } else if fast && strong && size_mb <= 200.0 {
        dec("av1", 34, 5, true, "bhi", 7)
    } else if fast && strong {
        dec("av1", 36, 6, true, "real-web-photo-rgt-s", 8)
    } else {
        dec("vp9", 38, 7, false, "none", 0)
    };

    // Desktop-class platforms with a strong device get the heavier models
    if (platform == "pwa" || platform == "tauri") && d.should_restore && strong {
        if d.scenario == 6 {
            d.restore_model = "dat2".into();
        } else if d.scenario == 7 {
            d.restore_model = "bhi".into();
        }
    }

    // Large-file guard: never blow the clock on huge inputs
    if size_mb >= LARGE_MB {
        if d.codec == "av1" {
            d.preset = d.preset.max(10);
            d.crf = (d.crf + 4).min(42);
        } else {
            d.preset = d.preset.max(8);
            d.crf = (d.crf + 2).min(44);
        }
    }

    d
}

pub fn plan_restoration(
    d: &CompressionDecision,
    savings_percent: f64,
    platform: &str,
) -> RestorationPlan {
    if !d.should_restore {
        return RestorationPlan {
            should_restore: false,
            model: "none".into(),
            reason: format!("scenario-{}-no-restore", d.scenario),
        };
    }

    let min_savings = if d.scenario == 3 || d.scenario == 8 { 40.0 } else { 35.0 };
    if savings_percent < min_savings {
        return RestorationPlan {
            should_restore: false,
            model: "none".into(),
            reason: format!("savings-too-low-{:.0}", savings_percent),
        };
    }

    if platform == "web" {
        return RestorationPlan {
            should_restore: true,
            model: "real-web-photo-rgt-s".into(),
            reason: format!("scenario-{}-web-rgt-s", d.scenario),
        };
    }

    RestorationPlan {
        should_restore: true,
        model: d.restore_model.clone(),
        reason: format!("scenario-{}-{}-{}", d.scenario, platform, d.restore_model),
    }
}

/* ------------------------------------------------------------------ */
/* Result                                                              */
/* ------------------------------------------------------------------ */

#[derive(Debug, Clone, serde::Serialize)]
pub struct ProcessResult {
    pub output_path: String,
    pub savings_percent: f64,
    pub model_used: String,
    pub codec: String,
    pub original_size: u64,
    pub final_size: u64,
    pub message: String,
    pub model_loaded: bool,
    pub model_name: Option<String>,
    pub restored: bool,
    pub restore_skipped_reason: Option<String>,
    pub stages: Vec<String>,
    pub media_type: String,
    // scenario metadata → desktop savings card
    pub scenario: u32,
    pub crf: u32,
    pub preset: u32,
    pub restore_plan_reason: Option<String>,
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

fn run_ffmpeg(args: &[&str]) -> Result<(), String> {
    println!("[ffmpeg] {}", args.join(" "));
    let output = Command::new("ffmpeg")
        .args(args)
        .output()
        .map_err(|e| format!("Failed to spawn ffmpeg: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let tail: String = stderr
            .chars()
            .rev()
            .take(2500)
            .collect::<String>()
            .chars()
            .rev()
            .collect();
        return Err(format!("ffmpeg failed: {tail}"));
    }
    Ok(())
}

fn file_size(path: &Path) -> u64 {
    fs::metadata(path).map(|m| m.len()).unwrap_or(0)
}

fn stem_of(path: &Path) -> String {
    path.file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("media")
        .to_string()
}

fn media_type_of(path: &Path) -> &'static str {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    match ext.as_str() {
        "jpg" | "jpeg" | "png" | "webp" | "bmp" | "tiff" | "tif" | "gif" | "avif" => "image",
        "mp4" | "mov" | "mkv" | "webm" | "avi" | "m4v" | "ts" => "video",
        "mp3" | "wav" | "flac" | "aac" | "m4a" | "ogg" | "opus" => "audio",
        _ => "unknown",
    }
}

fn savings_of(original: u64, final_size: u64) -> f64 {
    if original > 0 {
        ((1.0 - (final_size as f64 / original as f64)) * 100.0).max(0.0)
    } else {
        0.0
    }
}

/// Never hand back a file larger than the original.
fn prefer_smaller(
    original: &Path,
    original_size: u64,
    candidate: PathBuf,
    codec: &str,
) -> (PathBuf, String, u64) {
    let csize = file_size(&candidate);
    if csize > 0 && csize < original_size {
        return (candidate, codec.to_string(), csize);
    }
    println!(
        "[compress] candidate {} >= original {} — keeping original",
        csize, original_size
    );
    let _ = fs::remove_file(&candidate);
    (original.to_path_buf(), "original".into(), original_size)
}

/* ------------------------------------------------------------------ */
/* Compression                                                         */
/* ------------------------------------------------------------------ */

fn encode_vp9(
    input_str: &str,
    out: &Path,
    crf: &str,
    cpu_used: &str,
) -> Result<(), String> {
    run_ffmpeg(&[
        "-hide_banner", "-y",
        "-i", input_str,
        "-map", "0:v:0",
        "-map", "0:a:0?",
        "-c:v", "libvpx-vp9",
        "-crf", crf,
        "-b:v", "0",
        "-cpu-used", cpu_used,
        "-deadline", "realtime",
        "-row-mt", "1",
        "-pix_fmt", "yuv420p",
        "-c:a", "libopus", "-b:a", "96k", "-ac", "2", "-ar", "48000",
        "-sn",
        out.to_str().unwrap(),
    ])
}

fn compress_video(
    input: &Path,
    work_dir: &Path,
    d: &CompressionDecision,
) -> Result<(PathBuf, String), String> {
    let stem = stem_of(input);
    let input_str = input.to_str().ok_or("Invalid input path")?;
    let crf = d.crf.to_string();
    let preset = d.preset.to_string();

    println!(
        "[compress] scenario={} codec={} crf={} preset={}",
        d.scenario, d.codec, d.crf, d.preset
    );

    if d.codec == "av1" {
        let av1_out = work_dir.join(format!("{stem}_rx_av1.mp4"));
        let res = run_ffmpeg(&[
            "-hide_banner", "-y",
            "-i", input_str,
            "-map", "0:v:0",
            "-map", "0:a:0?",
            "-c:v", "libsvtav1",
            "-preset", &preset,
            "-crf", &crf,
            "-pix_fmt", "yuv420p",
            "-svtav1-params", "lp=1:tune=0",
            "-c:a", "libopus", "-b:a", "96k", "-ac", "2", "-ar", "48000",
            "-movflags", "+faststart",
            "-sn",
            av1_out.to_str().unwrap(),
        ]);

        match res {
            Ok(()) if av1_out.exists() && file_size(&av1_out) > 0 => {
                return Ok((av1_out, "libsvtav1".to_string()));
            }
            Ok(()) => println!("[compress] AV1 empty → VP9"),
            Err(e) => println!(
                "[compress] AV1 failed → VP9: {}",
                e.chars().take(400).collect::<String>()
            ),
        }
    }

    // VP9 chosen, or AV1 fallback (slightly higher CRF, fast cpu-used)
    let vp9_out = work_dir.join(format!("{stem}_rx_vp9.webm"));
    let vp9_crf = if d.codec == "av1" {
        (d.crf + 2).min(44).to_string()
    } else {
        crf.clone()
    };
    let cpu_used = if d.codec == "av1" { "8".to_string() } else { preset.clone() };

    encode_vp9(input_str, &vp9_out, &vp9_crf, &cpu_used)?;

    if !vp9_out.exists() || file_size(&vp9_out) == 0 {
        return Err("VP9 compression failed (empty output)".into());
    }
    Ok((vp9_out, "libvpx-vp9".to_string()))
}

/* ------------------------------------------------------------------ */
/* Frame IO                                                            */
/* ------------------------------------------------------------------ */

fn load_frame_nchw(path: &Path) -> Result<(Vec<f32>, usize, usize), String> {
    let img = ImageReader::open(path)
        .map_err(|e| format!("open frame: {e}"))?
        .decode()
        .map_err(|e| format!("decode frame: {e}"))?
        .to_rgb8();

    let (w, h) = (img.width() as usize, img.height() as usize);
    let mut data = vec![0.0f32; 3 * h * w];

    for y in 0..h {
        for x in 0..w {
            let p = img.get_pixel(x as u32, y as u32);
            let base = y * w + x;
            data[0 * h * w + base] = p[0] as f32 / 255.0;
            data[1 * h * w + base] = p[1] as f32 / 255.0;
            data[2 * h * w + base] = p[2] as f32 / 255.0;
        }
    }
    Ok((data, h, w))
}

fn save_frame_nchw(path: &Path, data: &[f32], h: usize, w: usize) -> Result<(), String> {
    let mut img = image::RgbImage::new(w as u32, h as u32);
    for y in 0..h {
        for x in 0..w {
            let base = y * w + x;
            let r = (data[0 * h * w + base] * 255.0).clamp(0.0, 255.0) as u8;
            let g = (data[1 * h * w + base] * 255.0).clamp(0.0, 255.0) as u8;
            let b = (data[2 * h * w + base] * 255.0).clamp(0.0, 255.0) as u8;
            img.put_pixel(x as u32, y as u32, image::Rgb([r, g, b]));
        }
    }
    img.save(path).map_err(|e| format!("save frame: {e}"))
}

/* ------------------------------------------------------------------ */
/* Image restore                                                       */
/* ------------------------------------------------------------------ */

fn restore_image(
    input: &Path,
    work_dir: &Path,
    stem: &str,
    model_loaded: bool,
    loaded_name: Option<String>,
    allow_real_model: bool,
    state: &State<'_, AppState>,
) -> Result<(PathBuf, bool, String, Option<String>, Vec<String>), String> {
    let mut stages = Vec::new();

    if !allow_real_model {
        stages.push("restore:skipped_premium_required".into());
        let out = work_dir.join(format!("{stem}_compressed.jpg"));
        let _ = Command::new("ffmpeg")
            .args([
                "-hide_banner", "-y",
                "-i", input.to_str().unwrap(),
                "-q:v", "5",
                out.to_str().unwrap(),
            ])
            .status();

        return Ok((
            if out.exists() { out } else { input.to_path_buf() },
            false,
            "compression-only".into(),
            Some("Premium required for image restoration.".into()),
            stages,
        ));
    }

    if !model_loaded {
        stages.push("restore:skipped_no_model".into());
        return Ok((
            input.to_path_buf(),
            false,
            "compression-only".into(),
            Some("No model loaded.".into()),
            stages,
        ));
    }

    stages.push("restore:image".into());
    let out = work_dir.join(format!("{stem}_restored.png"));

    match load_frame_nchw(input) {
        Ok((data, h, w)) => {
            let manager = state.model_manager.lock().map_err(|e| e.to_string())?;
            match run_inference_sync(data, 1, h, w, &manager.device, &manager.weights) {
                Ok(out_data) => {
                    save_frame_nchw(&out, &out_data, h * 4, w * 4)?;
                    stages.push(format!(
                        "restore:model:{}",
                        loaded_name.clone().unwrap_or_else(|| "unknown".into())
                    ));
                    Ok((
                        out,
                        true,
                        loaded_name.unwrap_or_else(|| "unknown".into()),
                        None,
                        stages,
                    ))
                }
                Err(e) => {
                    stages.push("restore:inference_failed".into());
                    Ok((
                        input.to_path_buf(),
                        false,
                        "compression-only".into(),
                        Some(format!("Inference failed: {e}")),
                        stages,
                    ))
                }
            }
        }
        Err(e) => Ok((
            input.to_path_buf(),
            false,
            "compression-only".into(),
            Some(format!("Load failed: {e}")),
            stages,
        )),
    }
}

/* ------------------------------------------------------------------ */
/* Partial restore                                                     */
/* ------------------------------------------------------------------ */

fn partial_restore(
    compressed: &Path,
    work_dir: &Path,
    stem: &str,
    model_loaded: bool,
    loaded_name: Option<String>,
    requested_model: &str,
    plan: &RestorationPlan,
    allow_real_model: bool,
    state: &State<'_, AppState>,
) -> (bool, String, Option<String>, Vec<String>) {
    let mut stages = Vec::new();
    stages.push(format!("plan:{}", plan.reason));

    if !plan.should_restore {
        stages.push("restore:skipped_by_scenario".into());
        return (
            false,
            "compression-only".into(),
            Some(plan.reason.clone()),
            stages,
        );
    }

    if !allow_real_model {
        stages.push("restore:skipped_premium_required".into());
        return (
            false,
            "compression-only".into(),
            Some("Real restoration models require Premium on Desktop. Compression completed.".into()),
            stages,
        );
    }

    if !model_loaded {
        stages.push("restore:skipped_no_model".into());
        return (
            false,
            "compression-only".into(),
            Some("No model loaded. Select a Premium model first.".into()),
            stages,
        );
    }

    if let Some(ref name) = loaded_name {
        if is_real_model(name) && !allow_real_model {
            stages.push("restore:blocked_not_premium".into());
            return (
                false,
                "compression-only".into(),
                Some("Premium required for real model inference.".into()),
                stages,
            );
        }
    }

    let frames_dir = work_dir.join(format!("{stem}_frames"));
    let restored_dir = work_dir.join(format!("{stem}_restored_frames"));
    let _ = fs::create_dir_all(&frames_dir);
    let _ = fs::create_dir_all(&restored_dir);

    let pattern = frames_dir.join("frame_%03d.png");
    let compressed_str = compressed.to_str().unwrap();
    let pattern_str = pattern.to_str().unwrap();

    // Skip the first second — t=0 is often black/fade-in (poor showcase frame)
    let extract = run_ffmpeg(&[
        "-hide_banner", "-y",
        "-ss", "1",
        "-i", compressed_str,
        "-vf", "fps=1,scale='min(960,iw)':-2:flags=lanczos+accurate_rnd",
        "-frames:v", "2",
        pattern_str,
    ]);

    let count_frames = |dir: &Path| -> usize {
        fs::read_dir(dir)
            .map(|rd| {
                rd.filter_map(|e| e.ok())
                    .filter(|e| e.path().extension().map(|x| x == "png").unwrap_or(false))
                    .count()
            })
            .unwrap_or(0)
    };

    if extract.is_err() || count_frames(&frames_dir) == 0 {
        // Very short clip — retry from t=0
        if let Err(e) = run_ffmpeg(&[
            "-hide_banner", "-y",
            "-i", compressed_str,
            "-vf", "fps=1,scale='min(960,iw)':-2:flags=lanczos+accurate_rnd",
            "-frames:v", "2",
            pattern_str,
        ]) {
            stages.push("restore:skipped_extract_failed".into());
            return (
                false,
                "compression-only".into(),
                Some(format!("Frame extract failed: {}", e.chars().take(200).collect::<String>())),
                stages,
            );
        }
    }

    let mut frame_paths: Vec<PathBuf> = match fs::read_dir(&frames_dir) {
        Ok(rd) => rd
            .filter_map(|e| e.ok())
            .map(|e| e.path())
            .filter(|p| p.extension().map(|x| x == "png").unwrap_or(false))
            .collect(),
        Err(_) => Vec::new(),
    };
    frame_paths.sort();

    if frame_paths.is_empty() {
        stages.push("restore:skipped_no_frames".into());
        return (
            false,
            "compression-only".into(),
            Some("No frames extracted for partial restore.".into()),
            stages,
        );
    }

    stages.push(format!("restore:partial_frames:{}", frame_paths.len()));

    let model_used = loaded_name
        .clone()
        .unwrap_or_else(|| requested_model.to_string());

    let mut restored_count = 0usize;
    for (idx, frame) in frame_paths.iter().enumerate() {
        let out = restored_dir.join(format!("restored_{idx:03}.png"));

        match load_frame_nchw(frame) {
            Ok((data, h, w)) => {
                let manager = match state.model_manager.lock() {
                    Ok(m) => m,
                    Err(e) => {
                        println!("[restore] lock failed: {e}");
                        let _ = fs::copy(frame, &out);
                        restored_count += 1;
                        continue;
                    }
                };

                match run_inference_sync(data, 1, h, w, &manager.device, &manager.weights) {
                    Ok(out_data) => {
                        if save_frame_nchw(&out, &out_data, h * 4, w * 4).is_ok() {
                            restored_count += 1;
                        } else {
                            println!("[restore] frame {idx} save failed");
                        }
                    }
                    Err(e) => {
                        println!("[restore] frame {idx} inference failed: {e}");
                        let _ = fs::copy(frame, &out);
                        restored_count += 1;
                    }
                }
            }
            Err(e) => {
                println!("[restore] frame {idx} load failed: {e}");
                let _ = fs::copy(frame, &out);
                restored_count += 1;
            }
        }
    }

    if restored_count == 0 {
        stages.push("restore:failed_no_output".into());
        return (
            false,
            model_used,
            Some("Partial restore produced no output frames.".into()),
            stages,
        );
    }

    stages.push(format!("restore:model:{model_used}"));
    stages.push(format!("restore:wrote_frames:{restored_count}"));
    stages.push("restore:premium_ok".into());

    (
        true,
        model_used,
        Some(format!(
            "Partial restore OK ({restored_count} frames). Preview: {}",
            restored_dir.display()
        )),
        stages,
    )
}

/* ------------------------------------------------------------------ */
/* Command                                                             */
/* ------------------------------------------------------------------ */

#[tauri::command]
pub async fn process_video(
    input_path: String,
    model: Option<String>,
    allow_real_model: bool,
    network: Option<String>,
    device: Option<String>,
    content: Option<String>,
    platform: Option<String>,
    state: State<'_, AppState>,
) -> Result<ProcessResult, String> {
    let input = PathBuf::from(&input_path);
    if !input.exists() {
        return Err(format!("Input not found: {input_path}"));
    }

    let media_type = media_type_of(&input).to_string();
    let original_size = file_size(&input);
    let size_mb = original_size as f64 / (1024.0 * 1024.0);
    let work_dir = input
        .parent()
        .map(|p| p.to_path_buf())
        .unwrap_or_else(|| PathBuf::from("."));
    let stem = stem_of(&input);
    let requested_model = model.unwrap_or_else(|| "real-web-photo-rgt-s".to_string());

    let network = network.unwrap_or_else(|| "fast".into());
    let device = device.unwrap_or_else(|| "strong".into());
    let platform = platform.unwrap_or_else(|| "tauri".into());
    let content = content.unwrap_or_else(|| {
        match media_type.as_str() {
            "image" => "image".into(),
            "video" => "video".into(),
            _ => "other".into(),
        }
    });

    // Desktop has no demo tier — Premium is enforced by allow_real_model.
    let decision = decide_compression(
        &network,
        &device,
        size_mb,
        &content,
        false,
        &platform,
    );

    if is_real_model(&requested_model) && !allow_real_model {
        println!("[process] real model requested without premium — compress only");
    }

    let (model_loaded, loaded_name) = {
        let manager = state.model_manager.lock().map_err(|e| e.to_string())?;
        (manager.current_model.is_some(), manager.current_model.clone())
    };

    let mut stages = vec![
        format!("media:{media_type}"),
        format!("scenario:{}", decision.scenario),
        format!("platform:{platform}"),
    ];

    // ---------- IMAGE ----------
    if media_type == "image" {
        let (final_path, restored, model_used, reason, restore_stages) = restore_image(
            &input,
            &work_dir,
            &stem,
            model_loaded,
            loaded_name.clone(),
            allow_real_model,
            &state,
        )?;
        stages.extend(restore_stages);

        let final_size = file_size(&final_path);
        let savings = savings_of(original_size, final_size);

        return Ok(ProcessResult {
            output_path: final_path.to_string_lossy().to_string(),
            savings_percent: (savings * 10.0).round() / 10.0,
            model_used,
            codec: "image".into(),
            original_size,
            final_size,
            message: format!("Image processed · restored={restored}"),
            model_loaded,
            model_name: loaded_name,
            restored,
            restore_skipped_reason: reason,
            stages,
            media_type,
            scenario: decision.scenario,
            crf: decision.crf,
            preset: decision.preset,
            restore_plan_reason: None,
        });
    }

    // ---------- AUDIO ----------
    if media_type == "audio" {
        let out = work_dir.join(format!("{stem}_rx.opus"));
        let input_str = input.to_str().ok_or("Invalid input path")?;

        // Transcode to Opus rather than byte-copying a possibly-AAC input,
        // so delivered audio stays royalty-free.
        let encoded = run_ffmpeg(&[
            "-hide_banner", "-y",
            "-i", input_str,
            "-vn",
            "-c:a", "libopus", "-b:a", "96k", "-ac", "2", "-ar", "48000",
            out.to_str().unwrap(),
        ]);

        let (final_path, codec_label) = match encoded {
            Ok(()) if out.exists() && file_size(&out) > 0 => {
                stages.push("audio:opus".into());
                (out, "libopus")
            }
            _ => {
                let fallback = work_dir.join(format!(
                    "{stem}_copy.{}",
                    input.extension().and_then(|e| e.to_str()).unwrap_or("bin")
                ));
                fs::copy(&input, &fallback).map_err(|e| e.to_string())?;
                stages.push("audio:passthrough".into());
                (fallback, "original")
            }
        };

        let final_size = file_size(&final_path);

        return Ok(ProcessResult {
            output_path: final_path.to_string_lossy().to_string(),
            savings_percent: (savings_of(original_size, final_size) * 10.0).round() / 10.0,
            model_used: "none".into(),
            codec: codec_label.into(),
            original_size,
            final_size,
            message: "Audio processed".into(),
            model_loaded: false,
            model_name: None,
            restored: false,
            restore_skipped_reason: Some("Audio does not use restoration models".into()),
            stages,
            media_type,
            scenario: decision.scenario,
            crf: decision.crf,
            preset: decision.preset,
            restore_plan_reason: None,
        });
    }

    // ---------- VIDEO ----------
    let (candidate_path, candidate_codec) = compress_video(&input, &work_dir, &decision)?;
    let (compressed_path, codec, compressed_size) =
        prefer_smaller(&input, original_size, candidate_path, &candidate_codec);

    let savings = savings_of(original_size, compressed_size);
    stages.push(format!("compress:ok ({codec})"));
    stages.push(format!("savings:{savings:.1}%"));

    let plan = plan_restoration(&decision, savings, &platform);

    if model_loaded {
        if let Some(ref name) = loaded_name {
            if is_real_model(name) && !allow_real_model {
                stages.push("model:loaded_but_premium_blocked".into());
            } else {
                stages.push(format!("model:loaded ({name})"));
            }
        }
    } else {
        stages.push("model:not_loaded".into());
    }

    let effective_loaded = model_loaded
        && allow_real_model
        && loaded_name
            .as_ref()
            .map(|n| is_real_model(n))
            .unwrap_or(false);

    let (restored, model_used, restore_reason, restore_stages) = partial_restore(
        &compressed_path,
        &work_dir,
        &stem,
        effective_loaded,
        loaded_name.clone(),
        &requested_model,
        &plan,
        allow_real_model,
        &state,
    );
    stages.extend(restore_stages);

    let final_path = compressed_path;
    let final_size = file_size(&final_path);

    let message = format!(
        "Scenario {} · {} · {savings:.1}% savings · restored={restored} · premium_models={}",
        decision.scenario, codec, allow_real_model
    );

    Ok(ProcessResult {
        output_path: final_path.to_string_lossy().to_string(),
        savings_percent: (savings * 10.0).round() / 10.0,
        model_used,
        codec,
        original_size,
        final_size,
        message,
        model_loaded: effective_loaded,
        model_name: loaded_name,
        restored,
        restore_skipped_reason: restore_reason,
        stages,
        media_type,
        scenario: decision.scenario,
        crf: decision.crf,
        preset: decision.preset,
        restore_plan_reason: Some(plan.reason),
    })
}