'use client';

import { useCallback, useEffect, useState } from 'react';
import { tauriApi, type ModelAvailability } from '../lib/tauriApi';
import {
  fetchEntitlements,
  readCachedEntitlements,
  type Entitlements,
} from '../lib/entitlements';

/**
 * Canonical IDs — must match canonical_model_id() in models.rs.
 * Legacy aliases (rgt-webphoto, 4x-bhi, rgt-s, atd-srx4) still resolve
 * server-side, but the UI emits canonical IDs only.
 */
const MODELS = [
  {
    id: 'bhi',
    displayName: '4x BHI RealPLKSR',
    note: 'CNN · fastest real model',
    badge: 'Fastest',
  },
  {
    id: 'atd-webphoto',
    displayName: 'Real Web Photo ATD',
    note: 'Transformer · balanced quality',
    badge: 'Balanced',
  },
  {
    id: 'real-web-photo-rgt-s',
    displayName: 'Real Web Photo RGT-S',
    note: 'Transformer · high detail, slower',
    badge: null,
  },
  {
    id: 'dat2',
    displayName: 'DAT2 x4',
    note: 'Transformer · heaviest, highest quality',
    badge: 'Best quality',
  },
] as const;

type LoadedInfo = {
  name: string | null;
  tensorCount: number;
  device: string | null;
  inferenceKind: string | null;
};

export default function ModelSelector({
  defaultModel = 'atd-webphoto',
  onModelChange,
  onEntitlements,
}: {
  defaultModel?: string;
  onModelChange?: (id: string, allowRealModel: boolean) => void;
  onEntitlements?: (ent: Entitlements | null) => void;
}) {
  const [selected, setSelected] = useState(defaultModel);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ent, setEnt] = useState<Entitlements | null>(null);
  const [checking, setChecking] = useState(true);
  const [availability, setAvailability] = useState<
    Record<string, ModelAvailability>
  >({});
  const [availabilityKnown, setAvailabilityKnown] = useState(false);
  const [loadedInfo, setLoadedInfo] = useState<LoadedInfo | null>(null);

  const refreshAvailability = useCallback(async () => {
    try {
      const list = await tauriApi.listModels?.();
      if (Array.isArray(list)) {
        const map: Record<string, ModelAvailability> = {};
        for (const m of list) map[m.id] = m;
        setAvailability(map);
        setAvailabilityKnown(true);
      }
    } catch {
      // Older Rust binary without list_models — let load_model report errors.
      setAvailabilityKnown(false);
    }
  }, []);

  const refreshLoaded = useCallback(async () => {
    try {
      const s = await tauriApi.getModelStatus?.();
      if (s?.loaded) {
        setLoadedInfo({
          name: s.name ?? null,
          tensorCount: s.tensor_count ?? s.metadata?.tensor_count ?? 0,
          device: s.device ?? null,
          inferenceKind:
            (s as any).inference_kind ?? s.metadata?.inference_kind ?? null,
        });
      } else {
        setLoadedInfo(null);
      }
    } catch {
      setLoadedInfo(null);
    }
  }, []);

  useEffect(() => {
    void refreshAvailability();
    void refreshLoaded();
  }, [refreshAvailability, refreshLoaded]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setChecking(true);

      const cached = readCachedEntitlements();
      if (cached && !cancelled) {
        setEnt(cached);
        onEntitlements?.(cached);
      }

      const token =
        typeof localStorage !== 'undefined'
          ? localStorage.getItem('token')
          : null;

      if (!token) {
        if (!cancelled) {
          setEnt(null);
          onEntitlements?.(null);
          setChecking(false);
        }
        return;
      }

      try {
        const fresh = await fetchEntitlements(token);
        if (!cancelled) {
          setEnt(fresh);
          onEntitlements?.(fresh);
        }
      } catch {
        if (!cancelled && !cached) {
          setEnt(null);
          onEntitlements?.(null);
        }
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [onEntitlements]);

  /**
   * ID-agnostic on purpose: canUseDesktopModel() hardcodes the legacy ID list,
   * so canonical IDs (bhi / dat2 / real-web-photo-rgt-s) would be rejected even
   * for paying users. Every desktop model is Premium-gated, so the entitlement
   * flag alone is the correct check.
   */
  const premium = Boolean(
    (ent as any)?.desktopRealModels || (ent as any)?.allowRealModel
  );

  const handle = async (id: string) => {
    setError(null);
    setLoading(true);
    setSelected(id);

    const token = localStorage.getItem('token');
    if (!token) {
      setError('Log in with a Premium account to load real restoration models.');
      setLoading(false);
      onModelChange?.(id, false);
      return;
    }

    let current = ent;
    try {
      current = await fetchEntitlements(token);
      setEnt(current);
      onEntitlements?.(current);
    } catch {
      setError('Could not verify Premium. Check network and login.');
      setLoading(false);
      onModelChange?.(id, false);
      return;
    }

    const allow = Boolean(
      (current as any)?.desktopRealModels || (current as any)?.allowRealModel
    );
    if (!allow) {
      setError('Real restoration models require an active Premium plan.');
      setLoading(false);
      onModelChange?.(id, false);
      return;
    }

    try {
      await tauriApi.loadModel(id, true);
      onModelChange?.(id, true);
      await refreshLoaded();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg || 'Failed to load model');
      onModelChange?.(id, false);
      setLoadedInfo(null);
    } finally {
      setLoading(false);
    }
  };

  const isPlaceholder =
    loadedInfo?.inferenceKind === 'nearest-upsample-placeholder';

  return (
    <div className="backdrop-blur-2xl bg-white/5 border border-white/10 rounded-3xl p-8 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h3 className="text-xl font-semibold">Restoration model</h3>
        <div className="flex items-center gap-2">
          <span className="text-xs px-3 py-1 rounded-full bg-gradient-to-r from-[#f97316] to-[#c084fc] text-black font-medium">
            DESKTOP
          </span>
          <span
            className={`text-xs px-3 py-1 rounded-full border ${
              premium
                ? 'border-emerald-500/40 text-emerald-300 bg-emerald-500/10'
                : 'border-amber-500/40 text-amber-200 bg-amber-500/10'
            }`}
          >
            {checking
              ? 'Checking…'
              : premium
                ? 'Premium · real models'
                : 'Compress only'}
          </span>
        </div>
      </div>

      {!premium && (
        <p className="text-xs text-amber-200/90 leading-relaxed">
          Real inference (RGT-S / ATD / BHI / DAT2 desktop weights) requires
          Premium. Compression still works without loading a model.
        </p>
      )}

      {loadedInfo && (
        <p className="text-xs text-white/50">
          Session · <span className="text-[#c084fc]">{loadedInfo.name}</span> ·{' '}
          {loadedInfo.tensorCount} tensors
          {loadedInfo.device ? ` · ${loadedInfo.device}` : ''}
        </p>
      )}

      {isPlaceholder && (
        <p className="text-xs text-amber-200/90 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2 leading-relaxed">
          Weights loaded and verified, but the inference core is still a
          nearest-neighbour placeholder — frames are upscaled, not AI-restored.
          Architecture-specific forward passes are not wired yet.
        </p>
      )}

      <div className="grid gap-3">
        {MODELS.map((m) => {
          const info = availability[m.id];
          const missing = availabilityKnown && info ? !info.available : false;
          const locked = !premium;
          const disabled = loading || checking || missing;

          return (
            <button
              key={m.id}
              type="button"
              disabled={disabled}
              onClick={() => handle(m.id)}
              className={`p-5 rounded-2xl border text-left flex justify-between items-center gap-3 transition ${
                selected === m.id && !locked && !missing
                  ? 'border-[#f97316] bg-white/10 shadow-lg shadow-[#f97316]/15'
                  : locked || missing
                    ? 'border-white/5 opacity-55'
                    : 'border-white/10 hover:border-white/30'
              }`}
            >
              <div className="min-w-0">
                <div className="font-semibold flex items-center gap-2 flex-wrap">
                  {m.displayName}
                  {locked && (
                    <span className="text-[10px] uppercase tracking-wide text-amber-200/80">
                      Premium
                    </span>
                  )}
                  {missing && (
                    <span className="text-[10px] uppercase tracking-wide text-red-300/80">
                      Weight missing
                    </span>
                  )}
                </div>
                <div className="text-xs text-white/40 mt-1">{m.note}</div>
                {missing && info?.expected_files?.length ? (
                  <div className="text-[11px] text-white/30 mt-1 break-all">
                    Needs one of: {info.expected_files.join(', ')}
                  </div>
                ) : info?.weight_file ? (
                  <div className="text-[11px] text-white/30 mt-1 break-all">
                    {info.weight_file}
                  </div>
                ) : null}
              </div>

              {m.badge && !locked && !missing && (
                <span className="shrink-0 text-[10px] px-2.5 py-1 rounded-full border border-[#c084fc]/40 text-[#c084fc] bg-[#c084fc]/10">
                  {m.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {availabilityKnown && (
        <button
          type="button"
          onClick={() => void refreshAvailability()}
          className="text-xs text-white/40 hover:text-white/70 transition"
        >
          Re-scan models folder
        </button>
      )}

      {loading && (
        <p className="text-center text-sm text-[#f97316]">Loading model…</p>
      )}

      {error && (
        <p className="text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2 whitespace-pre-wrap break-words">
          {error}
        </p>
      )}
    </div>
  );
}