import { useEffect, useState } from 'react';
import UploadZone, { type DesktopScenario } from './components/UploadZone';
import ProgressBar from './components/ProgressBar';
import ModelSelector from './components/ModelSelector';
import HardwareInfo from './components/HardwareInfo';
import SettingsPanel from './components/SettingsPanel';
import SavingsCard from './components/SavingsCard';
import { tauriApi, type ProcessResult } from './lib/tauriApi';

export default function App() {
  const [result, setResult] = useState<ProcessResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('idle');
  const [selectedModel, setSelectedModel] = useState('atd-webphoto');
  const [allowRealModel, setAllowRealModel] = useState(false);
  const [deviceTier, setDeviceTier] = useState<'weak' | 'strong'>('strong');
  const [modelStatus, setModelStatus] = useState<{
    loaded: boolean;
    name?: string | null;
  }>({ loaded: false });

  useEffect(() => {
    tauriApi
      .getModelStatus?.()
      .then((s) =>
        setModelStatus({ loaded: !!s?.loaded, name: s?.name ?? null })
      )
      .catch(() => setModelStatus({ loaded: false }));
  }, []);

  // Real GPU VRAM is a far better signal than navigator.deviceMemory
  // (which WKWebView / WebKitGTK do not expose).
  useEffect(() => {
    tauriApi
      .getGpuMemoryInfo?.()
      .then((g) => {
        const available = Number(g?.available_vram_mb ?? 4096);
        const strong = available >= 4096 && !g?.is_low_memory;
        setDeviceTier(strong ? 'strong' : 'weak');
      })
      .catch(() => setDeviceTier('strong'));
  }, []);

  const handleUpload = async (filePath: string, scenario: DesktopScenario) => {
    setIsProcessing(true);
    setError(null);
    setResult(null);
    setProgress(10);
    setStage('compressing');

    try {
      setProgress(40);
      const res = await tauriApi.processVideo(
        filePath,
        selectedModel,
        allowRealModel,
        scenario
      );
      setProgress(100);
      setStage('complete');
      setResult(res);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message || 'Processing failed');
      setResult(null);
      setStage('error');
    } finally {
      setIsProcessing(false);
    }
  };

  /** ModelSelector reports (id, allowReal) after entitlement check */
  const handleModelChange = (modelId: string, allow: boolean) => {
    setSelectedModel(modelId);
    setAllowRealModel(allow);
    if (allow) {
      setModelStatus({ loaded: true, name: modelId });
    } else {
      setModelStatus({ loaded: false, name: null });
    }
  };

  const presetLabel =
    result?.codec === 'libvpx-vp9' ? 'cpu-used' : 'Preset';

  return (
    <div className="min-h-screen bg-[#1c140f] text-white relative overflow-hidden">
      <div className="relative max-w-4xl mx-auto px-6 py-8 space-y-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
              <span className="bg-gradient-to-r from-[#f97316] via-[#e879f9] to-[#c084fc] bg-clip-text text-transparent">
                ReaganXS
              </span>
            </h1>
            <p className="text-sm text-[#c084fc]/80 mt-1">
              Desktop · compress first · real RGT/ATD with Premium
            </p>
          </div>
          <span className="text-xs px-4 py-1.5 rounded-full bg-gradient-to-r from-[#f97316] to-[#c084fc] text-black font-semibold shadow-lg shadow-[#c084fc]/25">
            LOCAL GPU
          </span>
        </div>

        <HardwareInfo />

        <ModelSelector
          defaultModel={selectedModel}
          onModelChange={handleModelChange}
        />

        <div className="text-xs space-y-1">
          <div>
            <span className="text-white/40">Model session · </span>
            <span
              className={
                modelStatus.loaded ? 'text-[#c084fc]' : 'text-amber-300'
              }
            >
              {modelStatus.loaded
                ? `Loaded (${modelStatus.name})`
                : 'Not loaded — compression still works'}
            </span>
          </div>
          <div>
            <span className="text-white/40">Real inference · </span>
            <span
              className={
                allowRealModel ? 'text-emerald-300' : 'text-amber-200/90'
              }
            >
              {allowRealModel
                ? 'Premium unlocked'
                : 'Locked — Premium required for RGT/ATD'}
            </span>
          </div>
          <div>
            <span className="text-white/40">Device class · </span>
            <span className="text-white/70">{deviceTier}</span>
          </div>
        </div>

        {!result && (
          <UploadZone
            onUpload={handleUpload}
            disabled={isProcessing}
            device={deviceTier}
          />
        )}

        {isProcessing && (
          <ProgressBar
            stage={stage}
            progress={progress}
            message={
              stage === 'compressing'
                ? 'Compressing (SVT-AV1 → VP9)…'
                : allowRealModel
                  ? 'Restoring (Premium models)…'
                  : 'Working…'
            }
          />
        )}

        {error && (
          <div className="rounded-2xl border border-red-500/40 bg-red-500/10 text-red-200 p-4 text-sm">
            {error}
          </div>
        )}

        {result && (
          <div className="space-y-6">
            <div className="rounded-3xl border border-[#c084fc]/35 bg-gradient-to-br from-[#c084fc]/15 via-transparent to-[#f97316]/10 p-5">
              <p className="text-[#c084fc] font-medium text-sm">
                Processing complete
              </p>
              <p className="text-xs text-white/50 mt-1">
                {result.message ||
                  (result.restored
                    ? 'Compressed and restored'
                    : 'Compressed. Restoration skipped or not beneficial.')}
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-[#c084fc]/20 bg-white/5 p-4">
                <p className="text-xs text-[#c084fc]/70 mb-1">Codec</p>
                <p className="font-medium">
                  {result.codec || 'svt-av1 / vp9'}
                </p>
              </div>
              <div className="rounded-2xl border border-[#c084fc]/20 bg-white/5 p-4">
                <p className="text-xs text-[#c084fc]/70 mb-1">Savings</p>
                <p className="font-semibold text-transparent bg-gradient-to-r from-[#f97316] to-[#c084fc] bg-clip-text">
                  {result.savings_percent}%
                </p>
              </div>
              <div className="rounded-2xl border border-[#c084fc]/20 bg-white/5 p-4">
                <p className="text-xs text-[#c084fc]/70 mb-1">Output</p>
                <p className="font-mono text-xs break-all text-white/70">
                  {result.output_path}
                </p>
              </div>
            </div>

            {/* Scenario / encode settings */}
            <div className="flex flex-wrap gap-2 text-xs">
              {typeof result.scenario === 'number' && (
                <span className="px-3 py-1 rounded-full border border-white/15 bg-white/5 text-white/70">
                  Scenario {result.scenario}
                </span>
              )}
              {typeof result.crf === 'number' && (
                <span className="px-3 py-1 rounded-full border border-white/15 bg-white/5 text-white/70">
                  CRF {result.crf}
                </span>
              )}
              {typeof result.preset === 'number' && (
                <span className="px-3 py-1 rounded-full border border-white/15 bg-white/5 text-white/70">
                  {presetLabel} {result.preset}
                </span>
              )}
              {result.media_type && (
                <span className="px-3 py-1 rounded-full border border-white/15 bg-white/5 text-white/70">
                  {result.media_type}
                </span>
              )}
              {result.restore_plan_reason && (
                <span className="px-3 py-1 rounded-full border border-[#c084fc]/30 bg-[#c084fc]/10 text-[#c084fc]/90">
                  {result.restore_plan_reason}
                </span>
              )}
            </div>

            <SavingsCard result={result} />

            <button
              type="button"
              onClick={() => {
                setResult(null);
                setError(null);
                setProgress(0);
                setStage('idle');
              }}
              className="px-6 py-3 rounded-2xl border border-[#c084fc]/40 text-[#c084fc] hover:bg-[#c084fc]/10 text-sm transition"
            >
              Process another
            </button>
          </div>
        )}

        <SettingsPanel />
      </div>
    </div>
  );
}