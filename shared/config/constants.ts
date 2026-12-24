// shared/config/constant.ts

export const MODEL_FILES = {
  'basicvsr++': 'basicvsr++.int8.onnx',
  'fbcnn': 'fbcnn.int8.onnx',
} as const;

export const MODEL_DISPLAY = {
  'basicvsr++': 'BasicVSR++ (Temporal)',
  'fbcnn': 'FBCNN (Deblocking)',
  'compression-only': 'Compression only',
} as const;

export type ModelId = keyof typeof MODEL_FILES;

export const COMPRESSION = {
  primary: 'libsvtav1',
  fallback: 'libvpx-vp9',
  svtPreset: 8,
  svtCrf: 28,
  vp9Crf: 28,
  audioCodec: 'libopus',
  audioBitrate: '96k',
  audioChannels: 2,
  audioRate: 48000,
} as const;

export const RESTORE_MIN_SAVINGS = 0.15;