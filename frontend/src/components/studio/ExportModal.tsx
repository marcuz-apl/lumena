import { Download, Film, Image, Layers, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { apiClient } from '../../api/client';
import { exportGifAnimation } from '../../engine/export/gif';
import { exportVideoAnimation, supportsWebCodecsMp4 } from '../../engine/export/mp4';
import { downloadBlob, exportPngBlob, exportSvgBlob } from '../../engine/export/pngSvg';
import type { AspectRatioId, SharedTemplateConfig, TemplateDefinition, Viewport } from '../../types/template';

type ExportTab = 'png' | 'svg' | 'mp4' | 'gif';

interface ExportModalProps<TPrepared = unknown, TConfig extends SharedTemplateConfig = SharedTemplateConfig> {
  open: boolean;
  onClose: () => void;
  template: TemplateDefinition<TPrepared, TConfig>;
  prepared: TPrepared;
  config: TConfig;
  currentT: number;
  aspectRatio: AspectRatioId;
}

function viewportForAspect(ratio: AspectRatioId): Viewport {
  if (ratio === '1:1') return { width: 1080, height: 1080 };
  if (ratio === '9:16') return { width: 720, height: 1280 };
  return { width: 1280, height: 720 };
}

function slugifyFilename(title: string): string {
  return (title || 'lumena-chart').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lumena-chart';
}

export function ExportModal<TPrepared, TConfig extends SharedTemplateConfig>({
  open,
  onClose,
  template,
  prepared,
  config,
  currentT,
  aspectRatio,
}: ExportModalProps<TPrepared, TConfig>) {
  const [tab, setTab] = useState<ExportTab>('png');
  const [pngScale, setPngScale] = useState<1 | 2 | 3>(2);
  const [transparent, setTransparent] = useState(false);
  const [mp4Res, setMp4Res] = useState<'720p' | '1080p'>('720p');
  const [mp4Fps, setMp4Fps] = useState<30 | 60>(30);
  const [gifWidth, setGifWidth] = useState<480 | 720>(480);
  const [gifFps, setGifFps] = useState<12 | 15 | 20>(15);
  const [gifLoop, setGifLoop] = useState(true);
  const [durationSec, setDurationSec] = useState<number>(Math.max(2, Math.min(20, config.durationSec || 8)));
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) {
      setDurationSec(Math.max(2, Math.min(20, config.durationSec || 8)));
    }
  }, [open, config.durationSec]);

  if (!open) return null;

  const hasWebCodecs = supportsWebCodecsMp4();
  const baseName = slugifyFilename(config.title);
  const staticVp = viewportForAspect(aspectRatio);

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
    setProgress(null);
  };

  const handleClose = () => {
    handleCancel();
    onClose();
  };

  const handleExport = async () => {
    setError(null);
    setBusy(true);
    setProgress(null);
    const ac = new AbortController();
    abortRef.current = ac;

    try {
      if (tab === 'png') {
        const blob = await exportPngBlob(template, prepared, config, currentT, staticVp, {
          scale: pngScale,
          transparent,
        });
        if (abortRef.current !== ac || ac.signal.aborted) return;
        downloadBlob(blob, `${baseName}-${pngScale}x.png`);
      } else if (tab === 'svg') {
        const blob = exportSvgBlob(template, prepared, config, currentT, staticVp);
        if (abortRef.current !== ac || ac.signal.aborted) return;
        downloadBlob(blob, `${baseName}.svg`);
      } else if (tab === 'mp4') {
        const result = await exportVideoAnimation({
          template,
          prepared,
          config,
          resolution: mp4Res,
          fps: mp4Fps,
          durationSec,
          signal: ac.signal,
          onProgress: (current, total) => {
            if (abortRef.current === ac) {
              setProgress({ current, total });
            }
          },
        });
        if (abortRef.current !== ac || ac.signal.aborted) return;
        downloadBlob(result.blob, `${baseName}.${result.format}`);
      } else if (tab === 'gif') {
        const blob = await exportGifAnimation({
          template,
          prepared,
          config,
          width: gifWidth,
          fps: gifFps,
          durationSec,
          loop: gifLoop,
          signal: ac.signal,
          onProgress: (current, total) => {
            if (abortRef.current === ac) {
              setProgress({ current, total });
            }
          },
        });
        if (abortRef.current !== ac || ac.signal.aborted) return;
        downloadBlob(blob, `${baseName}.gif`);
      }

      if (abortRef.current !== ac || ac.signal.aborted) return;
      void apiClient.recordVisit({
        eventType: 'export_completed',
        path: window.location.pathname,
        templateSlug: template.slug,
      });
    } catch (err) {
      if (!ac.signal.aborted && abortRef.current === ac) {
        setError(err instanceof Error ? err.message : 'Export failed.');
      }
    } finally {
      if (abortRef.current === ac) {
        abortRef.current = null;
        setBusy(false);
        setProgress(null);
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export visualization"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-[#111827]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Export Visualization (100% Free Client-Side)</h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close export modal"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-slate-200 px-5 pt-3 dark:border-slate-800">
          {(
            [
              { id: 'png', label: 'PNG', icon: Image },
              { id: 'svg', label: 'SVG', icon: Layers },
              { id: 'mp4', label: 'MP4', icon: Film },
              { id: 'gif', label: 'GIF', icon: Sparkles },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              disabled={busy}
              onClick={() => {
                setTab(id);
                if (id === 'gif') setDurationSec((d) => Math.min(20, d));
              }}
              className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                tab === id ? 'border-[#003057] text-[#003057]' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="space-y-4 p-5 text-xs">
          {tab === 'png' && (
            <>
              <label className="block">
                <span className="font-semibold text-slate-700">Resolution Scale</span>
                <select
                  aria-label="PNG Scale"
                  value={pngScale}
                  onChange={(e) => setPngScale(Number(e.target.value) as 1 | 2 | 3)}
                  className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2"
                >
                  <option value={1}>1x ({staticVp.width}×{staticVp.height})</option>
                  <option value={2}>2x Retina ({staticVp.width * 2}×{staticVp.height * 2})</option>
                  <option value={3}>3x Print ({staticVp.width * 3}×{staticVp.height * 3})</option>
                </select>
              </label>
              <label className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">Transparent Background</span>
                <input
                  type="checkbox"
                  checked={transparent}
                  onChange={(e) => setTransparent(e.target.checked)}
                  className="h-4 w-4 accent-[#003057]"
                />
              </label>
            </>
          )}

          {tab === 'svg' && (
            <p className="rounded-lg bg-stone-50 p-3 text-slate-600">
              Exports a crisp, scalable SVG vector ({staticVp.width}×{staticVp.height}) with embedded typography—ideal for academic papers, print, and Figma.
            </p>
          )}

          {tab === 'mp4' && (
            <>
              {!hasWebCodecs && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-900">
                  WebCodecs H.264 is unavailable in this browser — export will automatically use <strong>WebM fallback</strong>.
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-semibold text-slate-700">Resolution</span>
                  <select
                    value={mp4Res}
                    onChange={(e) => setMp4Res(e.target.value as '720p' | '1080p')}
                    className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2"
                  >
                    <option value="720p">720p (1280×720)</option>
                    <option value="1080p">1080p (1920×1080)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="font-semibold text-slate-700">Frame Rate</span>
                  <select
                    value={mp4Fps}
                    onChange={(e) => setMp4Fps(Number(e.target.value) as 30 | 60)}
                    className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2"
                  >
                    <option value={30}>30 FPS</option>
                    <option value={60}>60 FPS</option>
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="font-semibold text-slate-700">Duration (seconds): {durationSec}s</span>
                <input
                  type="range"
                  min={2}
                  max={25}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  className="mt-1 w-full accent-[#003057]"
                />
              </label>
            </>
          )}

          {tab === 'gif' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-semibold text-slate-700">Width</span>
                  <select
                    aria-label="GIF Width"
                    value={gifWidth}
                    onChange={(e) => setGifWidth(Number(e.target.value) as 480 | 720)}
                    className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2"
                  >
                    <option value={480}>480p (Fast & Small)</option>
                    <option value={720}>720p (HD)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="font-semibold text-slate-700">Frame Rate</span>
                  <select
                    value={gifFps}
                    onChange={(e) => setGifFps(Number(e.target.value) as 12 | 15 | 20)}
                    className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2"
                  >
                    <option value={12}>12 FPS</option>
                    <option value={15}>15 FPS</option>
                    <option value={20}>20 FPS</option>
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="font-semibold text-slate-700">Duration (seconds): {durationSec}s</span>
                <input
                  type="range"
                  min={2}
                  max={20}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  className="mt-1 w-full accent-[#003057]"
                />
              </label>
              <label className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">Loop Forever</span>
                <input
                  type="checkbox"
                  checked={gifLoop}
                  onChange={(e) => setGifLoop(e.target.checked)}
                  className="h-4 w-4 accent-[#003057]"
                />
              </label>
            </>
          )}

          {progress && (
            <div className="space-y-1.5 rounded-lg bg-stone-50 p-3">
              <div className="tabular-nums flex justify-between font-medium text-slate-700">
                <span>
                  Rendering frame {progress.current} / {progress.total}
                </span>
                <span>{Math.round((progress.current / progress.total) * 100)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-stone-200">
                <div
                  className="h-full bg-[#003057] transition-all"
                  style={{ width: `${Math.round((progress.current / progress.total) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-red-800">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-stone-200 px-5 py-3.5">
          {busy ? (
            <button
              type="button"
              onClick={handleCancel}
              className="rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              Cancel Export
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-stone-100"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => void handleExport()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#003057] px-4 py-2 text-xs font-semibold text-white hover:bg-[#00457c]"
              >
                <Download className="h-3.5 w-3.5" />
                Download {tab.toUpperCase()}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
