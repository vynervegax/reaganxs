import mongoose, { Schema, type Model } from 'mongoose';

export type EnergyReport = {
  joules: number;
  source: string;
  cpuJoules: number | null;
  gpuJoules: number | null;
  wattsAvg: number | null;
  durationMs: number;
  estimateBasis?: string | null;
  joulesPerMinute: number | null;
  whPerGbSaved: number | null;
  wh: number;
};

export type QualityReport = {
  vmaf: number | null;
  vmafScore: number | null;
  harmonicMean: number | null;
  min: number | null;
  max: number | null;
  model: string | null;
  subsample: number | null;
  frames: number | null;
  measured: boolean;
  reason: string | null;
  durationMs: number;
};

/** Plain shape returned by .lean() — no Document methods. */
export type JobLean = {
  _id: mongoose.Types.ObjectId;
  userId?: mongoose.Types.ObjectId | null;
  bullJobId?: string | null;
  originalFilename: string;
  originalSize: number;
  compressedSize?: number | null;
  mediaKind?: string;
  mimeType?: string | null;
  status: string;
  progress?: number;
  error?: string | null;
  tier?: string;
  forceVp9?: boolean;
  priority?: string;
  platform?: string;
  content?: string | null;
  restoreMethod?: string | null;
  r2Key?: string | null;
  compressedKey?: string | null;
  finalUrl?: string | null;
  codec?: string | null;
  codecKind?: string | null;
  encoder?: string | null;
  hardwareEncoder?: boolean;
  encoderNotes?: string[];
  scenario?: number | null;
  crf?: number | null;
  preset?: number | null;
  restoreEngine?: string | null;
  restoreExact?: boolean;
  restoreNotes?: string[];
  restorePlanReason?: string | null;
  restored?: boolean;
  restoreMode?: string;
  restoreSkippedReason?: string | null;
  modelUsed?: string | null;
  route?: string | null;
  savingsPercent?: number;
  energy?: EnergyReport;
  quality?: QualityReport;
  qualityGate?: string | null;
  vmafScore?: number | null;
  previewFrameUrls?: string[];
  previewClipUrl?: string | null;
  verifiedCodecs?: string[];
  completedAt?: Date | null;
  expiresAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
};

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

const QualitySchema = new Schema({
  vmaf: { type: Number, default: null },
  vmafScore: { type: Number, default: null },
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
  platform: { type: String, default: 'web' },
  content: { type: String, default: null },
  restoreMethod: { type: String, default: null },

  r2Key: { type: String, default: null },
  compressedKey: { type: String, default: null },
  finalUrl: { type: String, default: null },

  codec: { type: String, default: null },
  codecKind: { type: String, default: null },
  encoder: { type: String, default: null },
  hardwareEncoder: { type: Boolean, default: false },
  encoderNotes: { type: [String], default: [] },
  scenario: { type: Number, default: null },
  crf: { type: Number, default: null },
  preset: { type: Number, default: null },

  restoreEngine: { type: String, default: null },
  restoreExact: { type: Boolean, default: false },
  restoreNotes: { type: [String], default: [] },
  restorePlanReason: { type: String, default: null },
  restored: { type: Boolean, default: false },
  restoreMode: { type: String, default: 'none' },
  restoreSkippedReason: { type: String, default: null },
  modelUsed: { type: String, default: null },

  route: { type: String, default: null },
  savingsPercent: { type: Number, default: 0 },

  energy: { type: EnergySchema, default: () => ({}) },
  quality: { type: QualitySchema, default: () => ({}) },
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

export const ProcessingJob: Model<JobLean> =
  (mongoose.models.ProcessingJob as Model<JobLean>) ||
  mongoose.model<JobLean>('ProcessingJob', ProcessingJobSchema);

/**
 * Single-document lean read. Mongoose's untyped overloads widen `.lean()` to
 * `T | T[]`; this narrows it once so every caller gets a plain object or null.
 */
export async function findJobLean(id: string): Promise<JobLean | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await ProcessingJob.findById(id).lean().exec();
  if (!doc || Array.isArray(doc)) return null;
  return doc as JobLean;
}