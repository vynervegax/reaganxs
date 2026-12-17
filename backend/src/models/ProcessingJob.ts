import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const EnergySchema = new Schema({
  joules: { type: Number, default: 0 },
  source: { type: String, default: 'unavailable' },
  cpuJoules: { type: Number, default: null },
  gpuJoules: { type: Number, default: null },
  wattsAvg: { type: Number, default: null },
  durationMs: { type: Number, default: 0 },
  estimateBasis: { type: String, default: null },
  joulesPerMinute: { type: Number, default: null },
  whPerGbSaved: { type: Number, default: null },
  wh: { type: Number, default: 0 },
}, { _id: false });

const VmafSchema = new Schema({
  vmaf: { type: Number, default: null },
  harmonicMean: { type: Number, default: null },
  min: { type: Number, default: null },
  max: { type: Number, default: null },
  model: { type: String, default: null },
  subsample: { type: Number, default: null },
  frames: { type: Number, default: null },
  measured: { type: Boolean, default: false },
  reason: { type: String, default: null },
  durationMs: { type: Number, default: 0 },
}, { _id: false });

const ProcessingJobSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true, default: null },
  bullJobId: { type: String, default: null },

  originalFilename: { type: String, required: true },
  originalSize: { type: Number, required: true },
  compressedSize: { type: Number, default: null },
  mediaKind: { type: String, default: 'video' },
  mimeType: { type: String, default: null },

  status: { type: String, default: 'queued', index: true },
  progress: { type: Number, default: 0 },
  error: { type: String, default: null },

  tier: { type: String, default: 'demo' },
  forceVp9: { type: Boolean, default: false },
  priority: { type: String, default: 'balanced' },

  r2Key: { type: String, default: null },
  compressedKey: { type: String, default: null },
  finalUrl: { type: String, default: null },

  codec: { type: String, default: null },
  codecKind: { type: String, default: null },
  encoder: { type: String, default: null },
  hardwareEncoder: { type: Boolean, default: false },
  encoderNotes: { type: [String], default: [] },

  restoreMethod: { type: String, default: null },
  restoreEngine: { type: String, default: null },
  restoreExact: { type: Boolean, default: false },
  restoreNotes: { type: [String], default: [] },
  restored: { type: Boolean, default: false },
  restoreMode: { type: String, default: 'none' },
  restoreSkippedReason: { type: String, default: null },
  modelUsed: { type: String, default: null },

  route: { type: String, default: null },
  savingsPercent: { type: Number, default: 0 },

  energy: { type: EnergySchema, default: () => ({}) },
  quality: { type: VmafSchema, default: () => ({}) },
  qualityGate: { type: String, default: null },
  vmafScore: { type: Number, default: null },

  previewFrameUrls: { type: [String], default: [] },
  previewClipUrl: { type: String, default: null },
  verifiedCodecs: { type: [String], default: [] },

  completedAt: { type: Date, default: null },
  expiresAt: { type: Date, default: null, index: true },
}, { timestamps: true });

ProcessingJobSchema.index({ userId: 1, createdAt: -1 });
ProcessingJobSchema.index({ status: 1, expiresAt: 1 });

export type ProcessingJobDoc = InferSchemaType<typeof ProcessingJobSchema>;

export const ProcessingJob =
  mongoose.models.ProcessingJob || mongoose.model('ProcessingJob', ProcessingJobSchema);