//desktop

import { useCallback, useEffect, useState } from 'react';
import { open } from '@tauri-apps/plugin-dialog';

export type DesktopScenario = {
  network: 'slow' | 'fast';
  device: 'weak' | 'strong';
  content: 'video' | 'screen' | 'image' | 'other';
  platform: 'tauri';
};

interface UploadZoneProps {
  onUpload: (filePath: string, scenario: DesktopScenario) => void | Promise<void>;
  disabled?: boolean;
  /** From HardwareInfo / get_gpu_memory_info when available. */
  device?: 'weak' | 'strong';
}

const SCREEN_HINTS =
  /(screen[ _-]?record|screen[ _-]?shot|screenshot|screencast|\bobs\b|captura|bandicam|camtasia|\bloom\b|\bzoom\b|\bmeet\b|\bteams\b)/i;

const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'bmp', 'tiff', 'tif'];
const AUDIO_EXT = ['mp3', 'wav', 'flac', 'aac', 'm4a', 'ogg', 'opus'];
const VIDEO_EXT = ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v', 'ts'];

function contentFromPath(p: string, screen: boolean): DesktopScenario['content'] {
  const ext = p.split('.').pop()?.toLowerCase() ?? '';
  if (IMAGE_EXT.includes(ext)) return 'image';
  if (AUDIO_EXT.includes(ext)) return 'other';
  if (VIDEO_EXT.includes(ext)) {
    return screen || SCREEN_HINTS.test(p) ? 'screen' : 'video';
  }
  return 'other';
}

function detectDevice(): 'weak' | 'strong' {
  const cores = Number((navigator as any)?.hardwareConcurrency ?? 4);
  const mem = Number((navigator as any)?.deviceMemory ?? 8);
  return cores >= 4 && mem >= 4 ? 'strong' : 'weak';
}

export default function UploadZone({
  onUpload,
  disabled = false,
  device,
}: UploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [picking, setPicking] = useState(false);
  const [isScreenRecording, setIsScreenRecording] = useState(false);

  const handlePath = useCallback(
    async (filePath: string) => {
      const scenario: DesktopScenario = {
        // Desktop encodes locally — network only affects auth/model fetches.
        network: 'fast',
        device: device ?? detectDevice(),
        content: contentFromPath(filePath, isScreenRecording),
        platform: 'tauri',
      };
      await onUpload(filePath, scenario);
    },
    [onUpload, device, isScreenRecording]
  );

  const pickFile = useCallback(async () => {
    if (disabled || picking) return;
    setPicking(true);
    try {
      const selected = await open({
        multiple: false,
        filters: [
          { name: 'Video', extensions: VIDEO_EXT },
          { name: 'Image', extensions: IMAGE_EXT },
          { name: 'Audio', extensions: AUDIO_EXT },
        ],
      });

      if (typeof selected === 'string' && selected.length > 0) {
        await handlePath(selected);
      }
    } catch (err) {
      console.error('Failed to open file dialog', err);
    } finally {
      setPicking(false);
      setIsDragging(false);
    }
  }, [disabled, picking, handlePath]);

  // Real Tauri drag-drop — the previous version ignored the dropped file.
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;

    (async () => {
      try {
        const { getCurrentWebview } = await import('@tauri-apps/api/webview');
        const un = await getCurrentWebview().onDragDropEvent((event) => {
          const p = event.payload;
          if (p.type === 'enter' || p.type === 'over') {
            setIsDragging(true);
          } else if (p.type === 'leave') {
            setIsDragging(false);
          } else if (p.type === 'drop') {
            setIsDragging(false);
            const first = p.paths?.[0];
            if (first && !disabled) void handlePath(first);
          }
        });
        if (cancelled) un();
        else unlisten = un;
      } catch {
        /* not running inside Tauri — click-to-pick still works */
      }
    })();

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [disabled, handlePath]);

  return (
    <div
      onClick={pickFile}
      className={`relative border-2 border-dashed rounded-2xl p-14 text-center cursor-pointer transition-all duration-200 glass ${
        isDragging
          ? 'border-orange-500 bg-orange-500/10'
          : 'border-white/15 hover:border-orange-500/50 hover:bg-white/5'
      } ${disabled || picking ? 'opacity-50 cursor-not-allowed' : ''}`}
    >
      <div className="space-y-3">
        <div className="text-5xl">🎬</div>
        <div>
          <p className="text-xl font-medium text-white">
            {disabled || picking
              ? 'Processing…'
              : isDragging
              ? 'Drop your file here'
              : 'Select a file to process'}
          </p>
          <p className="text-sm text-zinc-400 mt-2">
            Video · Image · Audio · Local GPU processing
          </p>
        </div>

        <label
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-2 text-xs text-zinc-400 cursor-pointer select-none"
        >
          <input
            type="checkbox"
            checked={isScreenRecording}
            disabled={disabled || picking}
            onChange={(e) => setIsScreenRecording(e.target.checked)}
            className="h-3.5 w-3.5 accent-orange-500"
          />
          Screen recording / screencast
        </label>

        <div>
          <button
            type="button"
            disabled={disabled || picking}
            className="mt-4 px-5 py-2 rounded-lg bg-orange-500 text-black font-medium text-sm hover:bg-orange-400 transition disabled:opacity-60"
          >
            Browse files
          </button>
        </div>
      </div>
    </div>
  );
}