use candle_core::{safetensors::MmapedSafetensors, Device, Tensor};
use std::collections::HashMap;
use std::path::PathBuf;
use sysinfo::{MemoryRefreshKind, RefreshKind, System};
use tauri::{AppHandle, Manager, State};

use crate::state::AppState;

/// Every ID that requires Premium — canonical scenario IDs plus legacy aliases.
const REAL_MODELS: &[&str] = &[
    "real-web-photo-rgt-s",
    "bhi",
    "dat2",
    "atd-webphoto",
    "rgt-webphoto",
    "rgt-s",
    "rgt",
    "4x-bhi",
    "atd-srx4",
    "atd",
];

/// Normalize any accepted alias to a canonical model ID.
/// Returns None for unknown IDs — never silently substitute another model.
pub fn canonical_model_id(name: &str) -> Option<&'static str> {
    match name.trim() {
        "real-web-photo-rgt-s" | "rgt-webphoto" | "rgt-s" | "rgt" => {
            Some("real-web-photo-rgt-s")
        }
        "bhi" | "4x-bhi" => Some("bhi"),
        "dat2" => Some("dat2"),
        "atd-webphoto" | "atd-srx4" | "atd" => Some("atd-webphoto"),
        _ => None,
    }
}

fn is_real_model(name: &str) -> bool {
    canonical_model_id(name).is_some()
}

fn display_name_for(canonical: &str) -> &'static str {
    match canonical {
        "real-web-photo-rgt-s" => "Real Web Photo RGT-S",
        "bhi" => "4x BHI RealPLKSR",
        "dat2" => "DAT2 x4",
        "atd-webphoto" => "Real Web Photo ATD",
        _ => "Unknown model",
    }
}

/// Acceptable weight filenames, in priority order.
/// Candle reads safetensors here — .onnx is NOT usable by this loader.
fn weight_candidates_for(canonical: &str) -> &'static [&'static str] {
    match canonical {
        "real-web-photo-rgt-s" => &[
            "4xRealWebPhoto_v2_rtg_s.safetensors",
            "RGT_S_x4.safetensors",
        ],
        "bhi" => &[
            "4xBHI_realplksr_dysample_real.safetensors",
            "4xBHI_realplksr_dysample.safetensors",
        ],
        "dat2" => &[
            "DAT2_x4.safetensors",
            "DAT2_x4_finetune.safetensors",
        ],
        "atd-webphoto" => &[
            "4xRealWebPhoto_v3_atd.safetensors",
            "003_ATD_SRx4_finetune.safetensors",
        ],
        _ => &[],
    }
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct ModelMetadata {
    pub name: String,
    pub canonical_id: String,
    pub scale: u32,
    pub description: String,
    pub weight_file: String,
    pub tensor_count: usize,
    /// Honest label — see run_inference_sync. The UI must not claim AI
    /// super-resolution while this says "placeholder".
    pub inference_kind: String,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct GpuMemoryInfo {
    pub total_vram_mb: u64,
    pub used_vram_mb: u64,
    pub available_vram_mb: u64,
    pub device_type: String,
    pub is_low_memory: bool,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct ModelAvailability {
    pub id: String,
    pub display_name: String,
    pub available: bool,
    pub weight_file: Option<String>,
    pub expected_files: Vec<String>,
}

pub struct ModelManager {
    pub device: Device,
    pub current_model: Option<String>,
    pub metadata: Option<ModelMetadata>,
    pub weights: HashMap<String, Tensor>,
}

impl Default for ModelManager {
    fn default() -> Self {
        Self {
            device: Device::Cpu,
            current_model: None,
            metadata: None,
            weights: HashMap::new(),
        }
    }
}

/// Search bundled resources first, then the source tree so
/// `pnpm tauri dev` finds models/ without a full bundle.
fn model_dirs(app: &AppHandle) -> Vec<PathBuf> {
    let mut dirs = Vec::new();

    if let Ok(resource) = app.path().resource_dir() {
        dirs.push(resource.join("models"));
        dirs.push(resource.clone()); // some bundle layouts flatten one level
    }

    dirs.push(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("models"));
    dirs
}

fn resolve_model_path(
    app: &AppHandle,
    canonical: &str,
) -> Result<(PathBuf, String), String> {
    let candidates = weight_candidates_for(canonical);
    if candidates.is_empty() {
        return Err(format!("No weight mapping for model '{canonical}'."));
    }

    let dirs = model_dirs(app);
    let mut searched: Vec<String> = Vec::new();

    for dir in &dirs {
        for file in candidates {
            let path = dir.join(file);
            searched.push(path.display().to_string());
            if path.exists() {
                return Ok((path, (*file).to_string()));
            }
        }
    }

    Err(format!(
        "Model file not found for '{}' ({}). Expected one of [{}]. Searched:\n  {}\n\
         Note: this loader reads .safetensors — .onnx files are not usable here.",
        canonical,
        display_name_for(canonical),
        candidates.join(", "),
        searched.join("\n  ")
    ))
}

#[tauri::command]
pub async fn load_model(
    app: AppHandle,
    model_name: String,
    allow_real_model: bool,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let canonical = canonical_model_id(&model_name).ok_or_else(|| {
        format!(
            "Unknown model '{model_name}'. Accepted: real-web-photo-rgt-s, bhi, dat2, atd-webphoto \
             (aliases: rgt-webphoto, rgt-s, 4x-bhi, atd-srx4)."
        )
    })?;

    if is_real_model(canonical) && !allow_real_model {
        return Err(
            "Premium required to load real restoration models on Desktop.".into(),
        );
    }

    let (model_path, weight_file) = resolve_model_path(&app, canonical)?;

    let device = Device::cuda_if_available(0).unwrap_or(Device::Cpu);

    let st = unsafe { MmapedSafetensors::new(&model_path) }
        .map_err(|e| format!("safetensors open: {e}"))?;

    let mut weights = HashMap::new();
    for (name, _view) in st.tensors() {
        let t = st
            .load(&name, &device)
            .map_err(|e| format!("load tensor {name}: {e}"))?;
        weights.insert(name, t);
    }

    let tensor_count = weights.len();

    let mut manager = state.model_manager.lock().map_err(|e| e.to_string())?;
    manager.device = device;
    manager.current_model = Some(canonical.to_string());
    manager.weights = weights;
    manager.metadata = Some(ModelMetadata {
        name: canonical.to_string(),
        canonical_id: canonical.to_string(),
        scale: 4,
        description: format!(
            "{} loaded for ReaganXS desktop",
            display_name_for(canonical)
        ),
        weight_file,
        tensor_count,
        inference_kind: "nearest-upsample-placeholder".into(),
    });

    println!(
        "[Models] Loaded {} ({}) → {:?} ({} tensors)",
        canonical,
        display_name_for(canonical),
        model_path,
        tensor_count
    );

    Ok(format!(
        "Model '{}' loaded ({} tensors)",
        canonical, tensor_count
    ))
}

/// Lets ModelSelector show only models whose weights are actually present.
#[tauri::command]
pub async fn list_models(app: AppHandle) -> Result<Vec<ModelAvailability>, String> {
    const CANONICAL: &[&str] = &[
        "real-web-photo-rgt-s",
        "bhi",
        "dat2",
        "atd-webphoto",
    ];

    let dirs = model_dirs(&app);
    let mut out = Vec::new();

    for id in CANONICAL {
        let candidates = weight_candidates_for(id);
        let mut found: Option<String> = None;

        'outer: for dir in &dirs {
            for file in candidates {
                if dir.join(file).exists() {
                    found = Some((*file).to_string());
                    break 'outer;
                }
            }
        }

        out.push(ModelAvailability {
            id: (*id).to_string(),
            display_name: display_name_for(id).to_string(),
            available: found.is_some(),
            weight_file: found,
            expected_files: candidates.iter().map(|s| s.to_string()).collect(),
        });
    }

    Ok(out)
}

#[tauri::command]
pub async fn get_model_status(
    state: State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let manager = state.model_manager.lock().map_err(|e| e.to_string())?;

    Ok(serde_json::json!({
        "loaded": manager.current_model.is_some(),
        "name": manager.current_model,
        "canonical_id": manager.metadata.as_ref().map(|m| m.canonical_id.clone()),
        "metadata": manager.metadata,
        "device": format!("{:?}", manager.device),
        "tensor_count": manager.weights.len(),
        "inference_kind": manager.metadata.as_ref().map(|m| m.inference_kind.clone()),
    }))
}

#[tauri::command]
pub async fn unload_model(state: State<'_, AppState>) -> Result<(), String> {
    let mut manager = state.model_manager.lock().map_err(|e| e.to_string())?;
    manager.current_model = None;
    manager.metadata = None;
    manager.weights.clear();
    Ok(())
}

/// NOTE: despite the type name this reports SYSTEM RAM via sysinfo, not
/// dedicated VRAM — `device_type` says so explicitly. It is a capability
/// proxy for the weak/strong scenario split, not a real GPU query.
#[tauri::command]
pub async fn get_gpu_memory_info() -> Result<GpuMemoryInfo, String> {
    let mut sys = System::new_with_specifics(
        RefreshKind::new().with_memory(MemoryRefreshKind::everything()),
    );
    sys.refresh_memory();

    let total = sys.total_memory() / (1024 * 1024);
    let used = sys.used_memory() / (1024 * 1024);
    let available = total.saturating_sub(used);

    Ok(GpuMemoryInfo {
        total_vram_mb: total,
        used_vram_mb: used,
        available_vram_mb: available,
        device_type: "system-memory-estimate".into(),
        is_low_memory: available < 2048,
    })
}

/// Sync inference core — used by both the Tauri command and process_video.
///
/// ⚠️ STILL A PLACEHOLDER. Nearest-neighbour 4× upsample; it touches one
/// loaded tensor so the session is not dead code. It does NOT run the
/// RGT / ATD / BHI / DAT2 forward pass. Correct weight mapping (fixed above)
/// does not change this — architecture-specific inference is still required
/// before the product can claim AI restoration.
pub fn run_inference_sync(
    input_data: Vec<f32>,
    batch_size: usize,
    height: usize,
    width: usize,
    device: &Device,
    weights: &HashMap<String, Tensor>,
) -> Result<Vec<f32>, String> {
    if weights.is_empty() {
        return Err("Weights not loaded.".into());
    }

    let expected = batch_size
        .saturating_mul(3)
        .saturating_mul(height)
        .saturating_mul(width);

    if input_data.len() != expected {
        return Err(format!(
            "Invalid tensor size: got {}, expected {} (Bx3xHxW)",
            input_data.len(),
            expected
        ));
    }

    let scale = 4usize;
    let input = Tensor::from_vec(input_data, (batch_size, 3, height, width), device)
        .map_err(|e| format!("input tensor: {e}"))?;

    let up = input
        .upsample_nearest2d(height * scale, width * scale)
        .map_err(|e| format!("upsample: {e}"))?;

    if let Some((_k, t)) = weights.iter().next() {
        let _ = t.dtype();
    }

    up.flatten_all()
        .map_err(|e| format!("flatten: {e}"))?
        .to_vec1::<f32>()
        .map_err(|e| format!("to_vec: {e}"))
}

#[tauri::command]
pub async fn run_batch_inference(
    input_data: Vec<f32>,
    batch_size: usize,
    height: usize,
    width: usize,
    allow_real_model: bool,
    state: State<'_, AppState>,
) -> Result<Vec<f32>, String> {
    let manager = state.model_manager.lock().map_err(|e| e.to_string())?;
    let name = manager
        .current_model
        .as_ref()
        .ok_or_else(|| "No model loaded. Call load_model first.".to_string())?;

    if is_real_model(name) && !allow_real_model {
        return Err("Premium required for real model inference on Desktop.".into());
    }

    run_inference_sync(
        input_data,
        batch_size,
        height,
        width,
        &manager.device,
        &manager.weights,
    )
}