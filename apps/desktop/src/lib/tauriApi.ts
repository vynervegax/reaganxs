import { invoke } from '@tauri-apps/api/core';

/* ------------------------------------------------------------------ */
/* Scenario types — mirror compressionService / process_video.rs       */
/* ------------------------------------------------------------------ */

export type ScenarioNetwork = 'slow' | 'fast';
export type ScenarioDevice = 'weak' | 'strong';
export type ScenarioContent = 'video' | 'screen' | 'image' | 'other';
export type ScenarioPlatform = 'web' | 'pwa' | 'tauri';

export interface ScenarioInput {
  network: ScenarioNetwork;
  device: ScenarioDevice;
  content: ScenarioContent;
  platform: ScenarioPlatform;
}

/* ------------------------------------------------------------------ */
/* Results                                                             */
/* ------------------------------------------------------------------ */

export interface ProcessResult {
  output_path: string;
  savings_percent: number;
  model_used: string;
  codec: string;
  original_size: number;
  final_size: number;
  message: string;
  model_loaded: boolean;
  model_name: string | null;
  restored: boolean;
  restore_skipped_reason: string | null;
  stages: string[];
  media_type: string;
  // ---- scenario metadata ----
  scenario: number;
  crf: number;
  preset: number;
  restore_plan_reason: string | null;
}

export interface ModelMetadata {
  name: string;
  canonical_id: string;
  scale: number;
  description: string;
  weight_file: string;
  tensor_count: number;
  inference_kind: string;
}

export interface ModelStatus {
  loaded: boolean;
  name: string | null;
  canonical_id?: string | null;
  metadata?: ModelMetadata | null;
  device?: string;
  tensor_count?: number;
  inference_kind?: string | null;
}

export interface ModelAvailability {
  id: string;
  display_name: string;
  available: boolean;
  weight_file: string | null;
  expected_files: string[];
}

export interface GpuMemoryInfo {
  total_vram_mb: number;
  used_vram_mb: number;
  available_vram_mb: number;
  /** 'system-memory-estimate' — this is RAM, not dedicated VRAM. */
  device_type: string;
  is_low_memory: boolean;
}

/** quality_metrics.rs returns VmafResult, not a bare number. */
export interface VmafResult {
  vmaf_score: number;
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

export const tauriApi = {
  processVideo: (
    inputPath: string,
    model?: string,
    allowRealModel?: boolean,
    scenario?: Partial<ScenarioInput>
  ) =>
    invoke<ProcessResult>('process_video', {
      inputPath,
      model: model ?? null,
      allowRealModel: allowRealModel ?? false,
      network: scenario?.network ?? null,
      device: scenario?.device ?? null,
      content: scenario?.content ?? null,
      platform: scenario?.platform ?? 'tauri',
    }),

  loadModel: (modelName: string, allowRealModel?: boolean) =>
    invoke<string>('load_model', {
      modelName,
      allowRealModel: allowRealModel ?? false,
    }),

  listModels: () => invoke<ModelAvailability[]>('list_models'),

  getModelStatus: () => invoke<ModelStatus>('get_model_status'),

  unloadModel: () => invoke<void>('unload_model'),

  getGpuMemoryInfo: () => invoke<GpuMemoryInfo>('get_gpu_memory_info'),

  runBatchInference: (
    inputData: number[],
    batchSize: number,
    height: number,
    width: number,
    allowRealModel?: boolean
  ) =>
    invoke<number[]>('run_batch_inference', {
      inputData,
      batchSize,
      height,
      width,
      allowRealModel: allowRealModel ?? false,
    }),

  runVmaf: (reference: string, distorted: string) =>
    invoke<VmafResult>('run_vmaf', { reference, distorted }),

  sendContribution: (payload: unknown) =>
    invoke<void>('send_contribution', { payload }),
};