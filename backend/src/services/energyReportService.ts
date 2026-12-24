// backend/src/services/energyReportService.ts
import fs from 'fs';
import path from 'path';
import { energyService, type EnergyMeter, type EnergySource } from './energyService';
import {
  joulesPerCoreSecond,
  whFromJoules,
  joulesPerVideoMinute,
  whPerGbSaved,
} from '../core/policy';
import type { EnergyReport } from '../models/ProcessingJob';

// ── Types ────────────────────────────────────────────────────────────────────

export type ReportScope = 'job' | 'session' | 'user' | 'global';

export type EnergyMetric = {
  joules: number;
  wh: number;
  videoMinutes: number;
  bytesSaved: number;
  joulesPerMinute: number | null;
  whPerGbSaved: number | null;
  source: EnergySource;
  durationMs: number;
};

export type EnergyReportRecord = {
  id: string;
  jobId: string;
  userId?: string;
  scope: ReportScope;
  createdAt: number;
  inputBytes: number;
  outputBytes: number;
  videoSeconds: number;
  codec: 'av1' | 'vp9';
  tier: string;
  metric: EnergyMetric;
  baseline: BaselineEstimate;
  delta: SavingsDelta;
};

export type BaselineEstimate = {
  // What the same job would have cost with a naive H.264/HEVC pipeline
  // (no selective restore, no bounded neural budget, no fused shaders).
  joules: number;
  wh: number;
  bytes: number; // naive output size
  note: string;
};

export type SavingsDelta = {
  joulesSaved: number;
  whSaved: number;
  bytesSaved: number;
  percentSmaller: number;
  percentCheaper: number;
  co2KgSaved: number; // using global grid average
};

export type AggregatedReport = {
  scope: ReportScope;
  scopeId: string;
  windowStart: number;
  windowEnd: number;
  jobCount: number;
  totals: {
    inputBytes: number;
    outputBytes: number;
    videoSeconds: number;
    joules: number;
    wh: number;
    baselineJoules: number;
    baselineWh: number;
    joulesSaved: number;
    whSaved: number;
    bytesSaved: number;
    co2KgSaved: number;
  };
  averages: {
    joulesPerJob: number;
    whPerJob: number;
    joulesPerVideoMinute: number;
    whPerGbSaved: number;
    percentSmaller: number;
  };
  sources: Record<EnergySource, number>;
  codecs: Record<'av1' | 'vp9', number>;
  tiers: Record<string, number>;
};

export type ReportFormat = 'json' | 'csv' | 'human';

export type ReportOptions = {
  scope: ReportScope;
  scopeId?: string;
  userId?: string;
  windowStart?: number;
  windowEnd?: number;
  format?: ReportFormat;
  includeBaseline?: boolean;
  co2GridKgPerKwh?: number; // default: world avg ~0.475
};

// ── Constants ────────────────────────────────────────────────────────────────

// Naive H.264 baseline assumptions (no selective restore, no fused shaders,
// no bounded neural budget, no aggressive AV1 compression).
const NAIVE_H264_BYTES_PER_VIDEO_SECOND = 2_500_000; // ~20 Mbps
const NAIVE_H264_JOULES_PER_VIDEO_SECOND = 18;       // CPU encode + network tx
const NAIVE_NETWORK_JOULES_PER_GB = 0.07 * 3_600_000; // 0.07 Wh/GB → joules

// Global grid average (IEA 2023). Override via ReportOptions.
const DEFAULT_GRID_KG_PER_KWH = 0.475;

const REPORTS_DIR = path.join(process.cwd(), 'data', 'energy-reports');

// ── Helpers ──────────────────────────────────────────────────────────────────

function ensureDir() {
  if (!fs.existsSync(REPORTS_DIR)) {
    fs.mkdirSync(REPORTS_DIR, { recursive: true });
  }
}

function reportPath(scope: ReportScope, scopeId: string): string {
  return path.join(REPORTS_DIR, `${scope}_${scopeId}.jsonl`);
}

function appendRecord(scope: ReportScope, scopeId: string, record: EnergyReportRecord) {
  ensureDir();
  fs.appendFileSync(reportPath(scope, scopeId), JSON.stringify(record) + '\n');
}

function readRecords(scope: ReportScope, scopeId: string): EnergyReportRecord[] {
  const p = reportPath(scope, scopeId);
  if (!fs.existsSync(p)) return [];
  const lines = fs.readFileSync(p, 'utf8').split('\n').filter(Boolean);
  return lines.map((l) => {
    try {
      return JSON.parse(l) as EnergyReportRecord;
    } catch {
      return null;
    }
  }).filter((r): r is EnergyReportRecord => r !== null);
}

// ── Baseline estimation ──────────────────────────────────────────────────────

function estimateBaseline(
  inputBytes: number,
  videoSeconds: number,
  codec: 'av1' | 'vp9'
): BaselineEstimate {
  // Naive pipeline: H.264 @ ~20 Mbps, full-timeline brute-force upscale,
  // no selective restore, no shader fusion, higher network tx cost.
  const naiveBytes = videoSeconds * NAIVE_H264_BYTES_PER_VIDEO_SECOND;
  const naiveEncodeJ = videoSeconds * NAIVE_H264_JOULES_PER_VIDEO_SECOND;
  const naiveNetworkJ = (naiveBytes / 1e9) * NAIVE_NETWORK_JOULES_PER_GB;
  const joules = naiveEncodeJ + naiveNetworkJ;

  const codecLabel = codec === 'av1' ? 'AV1' : 'VP9';
  const note = `Baseline: H.264 @ 20 Mbps, full-timeline brute-force restore, no shader fusion. ` +
    `ReaganXS uses royalty-free ${codecLabel} + selective restore + fused GPU shaders.`;

  return {
    joules: Math.round(joules * 1000) / 1000,
    wh: Math.round(whFromJoules(joules) * 10000) / 10000,
    bytes: naiveBytes,
    note,
  };
}

function computeDelta(
  actual: EnergyMetric,
  baseline: BaselineEstimate,
  inputBytes: number,
  outputBytes: number,
  gridKgPerKwh: number
): SavingsDelta {
  const joulesSaved = Math.max(0, baseline.joules - actual.joules);
  const whSaved = Math.max(0, baseline.wh - actual.wh);
  const bytesSaved = Math.max(0, inputBytes - outputBytes);
  const percentSmaller = inputBytes > 0
    ? Math.round(((inputBytes - outputBytes) / inputBytes) * 1000) / 10
    : 0;
  const percentCheaper = baseline.joules > 0
    ? Math.round((joulesSaved / baseline.joules) * 1000) / 10
    : 0;
  const co2KgSaved = (whSaved / 1000) * gridKgPerKwh;

  return {
    joulesSaved: Math.round(joulesSaved * 1000) / 1000,
    whSaved: Math.round(whSaved * 10000) / 10000,
    bytesSaved,
    percentSmaller,
    percentCheaper,
    co2KgSaved: Math.round(co2KgSaved * 10000) / 10000,
  };
}

// ── Core API ─────────────────────────────────────────────────────────────────

export const energyReportService = {
  /**
   * Create a one-shot energy report for a completed job.
   * Call this after the job finishes, passing the meter's stop() result.
   */
  async reportJob(params: {
    jobId: string;
    userId?: string;
    inputBytes: number;
    outputBytes: number;
    videoSeconds: number;
    codec: 'av1' | 'vp9';
    tier: string;
    meter: EnergyMeter;
  }): Promise<EnergyReportRecord> {
    const { jobId, userId, inputBytes, outputBytes, videoSeconds, codec, tier, meter } = params;

    const metric = await meter.stop(videoSeconds, Math.max(0, inputBytes - outputBytes));

    const baseline = estimateBaseline(inputBytes, videoSeconds, codec);
    const delta = computeDelta(
      {
        joules: metric.joules,
        wh: metric.wh,
        videoMinutes: videoSeconds / 60,
        bytesSaved: Math.max(0, inputBytes - outputBytes),
        joulesPerMinute: metric.joulesPerMinute,
        whPerGbSaved: metric.whPerGbSaved,
        source: metric.source,
        durationMs: metric.durationMs,
      },
      baseline,
      inputBytes,
      outputBytes,
      DEFAULT_GRID_KG_PER_KWH
    );

    const record: EnergyReportRecord = {
      id: `rep_${Date.now()}_${jobId.slice(-8)}`,
      jobId,
      userId,
      scope: 'job',
      createdAt: Date.now(),
      inputBytes,
      outputBytes,
      videoSeconds,
      codec,
      tier,
      metric: {
        joules: metric.joules,
        wh: metric.wh,
        videoMinutes: videoSeconds / 60,
        bytesSaved: Math.max(0, inputBytes - outputBytes),
        joulesPerMinute: metric.joulesPerMinute,
        whPerGbSaved: metric.whPerGbSaved,
        source: metric.source,
        durationMs: metric.durationMs,
      },
      baseline,
      delta,
    };

    // Persist to job scope
    appendRecord('job', jobId, record);

    // Also persist to user scope (if user is known)
    if (userId) {
      const userRecord = { ...record, scope: 'user' as const };
      appendRecord('user', userId, userRecord);
    }

    // And to global scope
    const globalRecord = { ...record, scope: 'global' as const, scopeId: 'all' };
    appendRecord('global', 'all', globalRecord);

    return record;
  },

  /**
   * Aggregate reports for a given scope and time window.
   */
  aggregate(opts: ReportOptions): AggregatedReport {
    const scope = opts.scope;
    const scopeId = opts.scopeId ?? (scope === 'global' ? 'all' : 'unknown');
    const records = readRecords(scope, scopeId);

    const windowStart = opts.windowStart ?? 0;
    const windowEnd = opts.windowEnd ?? Date.now();

    const filtered = records.filter(
      (r) => r.createdAt >= windowStart && r.createdAt <= windowEnd
    );

    if (filtered.length === 0) {
      return {
        scope,
        scopeId,
        windowStart,
        windowEnd,
        jobCount: 0,
        totals: {
          inputBytes: 0, outputBytes: 0, videoSeconds: 0,
          joules: 0, wh: 0, baselineJoules: 0, baselineWh: 0,
          joulesSaved: 0, whSaved: 0, bytesSaved: 0, co2KgSaved: 0,
        },
        averages: {
          joulesPerJob: 0, whPerJob: 0, joulesPerVideoMinute: 0,
          whPerGbSaved: 0, percentSmaller: 0,
        },
        sources: { rapl: 0, 'rapl+nvidia': 0, nvidia: 0, estimated: 0, unavailable: 0 },
        codecs: { av1: 0, vp9: 0 },
        tiers: {},
      };
    }

    const totals = filtered.reduce(
      (acc, r) => {
        acc.inputBytes += r.inputBytes;
        acc.outputBytes += r.outputBytes;
        acc.videoSeconds += r.videoSeconds;
        acc.joules += r.metric.joules;
        acc.wh += r.metric.wh;
        acc.baselineJoules += r.baseline.joules;
        acc.baselineWh += r.baseline.wh;
        acc.joulesSaved += r.delta.joulesSaved;
        acc.whSaved += r.delta.whSaved;
        acc.bytesSaved += r.delta.bytesSaved;
        acc.co2KgSaved += r.delta.co2KgSaved;
        return acc;
      },
      {
        inputBytes: 0, outputBytes: 0, videoSeconds: 0,
        joules: 0, wh: 0, baselineJoules: 0, baselineWh: 0,
        joulesSaved: 0, whSaved: 0, bytesSaved: 0, co2KgSaved: 0,
      }
    );

    const sources = filtered.reduce((acc, r) => {
      acc[r.metric.source] = (acc[r.metric.source] ?? 0) + 1;
      return acc;
    }, {} as Record<EnergySource, number>);

    const codecs = filtered.reduce((acc, r) => {
      acc[r.codec] = (acc[r.codec] ?? 0) + 1;
      return acc;
    }, { av1: 0, vp9: 0 } as Record<'av1' | 'vp9', number>);

    const tiers = filtered.reduce((acc, r) => {
      acc[r.tier] = (acc[r.tier] ?? 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const n = filtered.length;
    const totalVideoMinutes = totals.videoSeconds / 60;
    const totalGbSaved = totals.bytesSaved / 1e9;

    const averages = {
      joulesPerJob: totals.joules / n,
      whPerJob: totals.wh / n,
      joulesPerVideoMinute: totalVideoMinutes > 0 ? totals.joules / totalVideoMinutes : 0,
      whPerGbSaved: totalGbSaved > 0 ? totals.whSaved / totalGbSaved : 0,
      percentSmaller: totals.inputBytes > 0
        ? Math.round(((totals.inputBytes - totals.outputBytes) / totals.inputBytes) * 1000) / 10
        : 0,
    };

    return {
      scope,
      scopeId,
      windowStart,
      windowEnd,
      jobCount: n,
      totals: {
        inputBytes: totals.inputBytes,
        outputBytes: totals.outputBytes,
        videoSeconds: totals.videoSeconds,
        joules: Math.round(totals.joules * 1000) / 1000,
        wh: Math.round(totals.wh * 10000) / 10000,
        baselineJoules: Math.round(totals.baselineJoules * 1000) / 1000,
        baselineWh: Math.round(totals.baselineWh * 10000) / 10000,
        joulesSaved: Math.round(totals.joulesSaved * 1000) / 1000,
        whSaved: Math.round(totals.whSaved * 10000) / 10000,
        bytesSaved: totals.bytesSaved,
        co2KgSaved: Math.round(totals.co2KgSaved * 10000) / 10000,
      },
      averages: {
        joulesPerJob: Math.round(averages.joulesPerJob * 1000) / 1000,
        whPerJob: Math.round(averages.whPerJob * 10000) / 10000,
        joulesPerVideoMinute: Math.round(averages.joulesPerVideoMinute * 100) / 100,
        whPerGbSaved: Math.round(averages.whPerGbSaved * 10000) / 10000,
        percentSmaller: averages.percentSmaller,
      },
      sources,
      codecs,
      tiers,
    };
  },

  /**
   * Format an aggregated report for human consumption.
   */
  formatHuman(report: AggregatedReport): string {
    if (report.jobCount === 0) {
      return `No energy data recorded for ${report.scope} "${report.scopeId}" in this window.`;
    }

    const t = report.totals;
    const a = report.averages;
    const windowDays = (report.windowEnd - report.windowStart) / (1000 * 60 * 60 * 24);

    const lines = [
      `═══════════════════════════════════════════════════════════════`,
      `  ReaganXS Energy Report — ${report.scope.toUpperCase()}`,
      `═══════════════════════════════════════════════════════════════`,
      ``,
      `  Window:       ${new Date(report.windowStart).toISOString().slice(0, 10)} → ${new Date(report.windowEnd).toISOString().slice(0, 10)} (${windowDays.toFixed(1)} days)`,
      `  Jobs:         ${report.jobCount}`,
      `  Video:        ${(t.videoSeconds / 60).toFixed(1)} min processed`,
      ``,
      `  ── ACTUAL ENERGY ───────────────────────────────────────`,
      `  Total:        ${t.joules.toFixed(2)} J  (${t.wh.toFixed(4)} Wh)`,
      `  Per job:      ${a.joulesPerJob.toFixed(2)} J  (${a.whPerJob.toFixed(4)} Wh)`,
      `  Per minute:   ${a.joulesPerVideoMinute.toFixed(2)} J/min`,
      ``,
      `  ── BASELINE (naive H.264 pipeline) ─────────────────────`,
      `  Total:        ${t.baselineJoules.toFixed(2)} J  (${t.baselineWh.toFixed(4)} Wh)`,
      ``,
      `  ── SAVINGS vs BASELINE ─────────────────────────────────`,
      `  Energy saved: ${t.joulesSaved.toFixed(2)} J  (${t.whSaved.toFixed(4)} Wh)`,
      `  Bytes saved:  ${(t.bytesSaved / 1e6).toFixed(2)} MB`,
      `  Size reduced: ${a.percentSmaller}% smaller on average`,
      `  CO₂ avoided:  ${t.co2KgSaved.toFixed(4)} kg`,
      ``,
      `  ── BREAKDOWN ───────────────────────────────────────────`,
      `  Codecs:       AV1 ${report.codecs.av1} · VP9 ${report.codecs.vp9}`,
      `  Sources:      ${Object.entries(report.sources).map(([k, v]) => `${k} ${v}`).join(' · ')}`,
      `  Tiers:        ${Object.entries(report.tiers).map(([k, v]) => `${k} ${v}`).join(' · ')}`,
      ``,
      `  ── LONG-TERM IMPACT ────────────────────────────────────`,
      `  Wh per GB saved: ${a.whPerGbSaved.toFixed(4)} Wh/GB`,
      `  At global grid avg (0.475 kg/kWh), ReaganXS avoids`,
      `  ${t.co2KgSaved.toFixed(4)} kg CO₂ per ${windowDays.toFixed(1)} days in this scope.`,
      `═══════════════════════════════════════════════════════════════`,
    ];

    return lines.join('\n');
  },

  /**
   * Format an aggregated report as CSV.
   */
  formatCsv(report: AggregatedReport): string {
    const headers = [
      'scope', 'scopeId', 'windowStart', 'windowEnd', 'jobCount',
      'inputBytes', 'outputBytes', 'videoSeconds',
      'joules', 'wh', 'baselineJoules', 'baselineWh',
      'joulesSaved', 'whSaved', 'bytesSaved', 'co2KgSaved',
      'joulesPerJob', 'whPerJob', 'joulesPerVideoMinute', 'whPerGbSaved', 'percentSmaller',
      'av1Jobs', 'vp9Jobs',
    ];
    const row = [
      report.scope, report.scopeId,
      new Date(report.windowStart).toISOString(),
      new Date(report.windowEnd).toISOString(),
      report.jobCount,
      report.totals.inputBytes, report.totals.outputBytes, report.totals.videoSeconds,
      report.totals.joules, report.totals.wh,
      report.totals.baselineJoules, report.totals.baselineWh,
      report.totals.joulesSaved, report.totals.whSaved,
      report.totals.bytesSaved, report.totals.co2KgSaved,
      report.averages.joulesPerJob, report.averages.whPerJob,
      report.averages.joulesPerVideoMinute, report.averages.whPerGbSaved,
      report.averages.percentSmaller,
      report.codecs.av1, report.codecs.vp9,
    ];
    return headers.join(',') + '\n' + row.join(',');
  },

  /**
   * Main entry point: generate a report in the requested format.
   */
  generate(opts: ReportOptions): string {
    const report = this.aggregate(opts);
    const format = opts.format ?? 'human';

    switch (format) {
      case 'json':
        return JSON.stringify(report, null, 2);
      case 'csv':
        return this.formatCsv(report);
      case 'human':
      default:
        return this.formatHuman(report);
    }
  },

  /**
   * Quick summary for a single job (useful for API responses).
   */
  summarizeJob(record: EnergyReportRecord): {
    joules: number;
    wh: number;
    joulesSaved: number;
    whSaved: number;
    percentSmaller: number;
    co2KgSaved: number;
    source: EnergySource;
  } {
    return {
      joules: record.metric.joules,
      wh: record.metric.wh,
      joulesSaved: record.delta.joulesSaved,
      whSaved: record.delta.whSaved,
      percentSmaller: record.delta.percentSmaller,
      co2KgSaved: record.delta.co2KgSaved,
      source: record.metric.source,
    };
  },
};

export type { EnergyReportRecord, AggregatedReport, ReportOptions };