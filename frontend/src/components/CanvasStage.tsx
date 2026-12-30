import { AlertTriangle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AspectRatioId, HitResult, SharedTemplateConfig, TemplateDefinition, Viewport } from '../types/template';
import { PlaybackController, type PlaybackState } from '../engine/primitives/playback';
import { ensureWorldGeoLoaded } from '../engine/templates/choropleth-map';
import { PlaybackBar } from './PlaybackBar';

interface CanvasStageProps<TPrepared = unknown, TConfig extends SharedTemplateConfig = SharedTemplateConfig> {
  template: TemplateDefinition<TPrepared, TConfig>;
  prepared: TPrepared;
  config: TConfig;
  aspectRatio?: AspectRatioId;
  autoPlay?: boolean;
  showPlaybackBar?: boolean;
  compactHeight?: number;
  externalT?: number;
  onTChange?: (t: number) => void;
  onFixData?: () => void;
}

function getAspectStyle(aspectRatio: AspectRatioId, compactHeight?: number) {
  if (compactHeight) return { height: `${compactHeight}px`, width: '100%' };
  if (aspectRatio === '1:1') return { aspectRatio: '1 / 1', maxHeight: '640px', margin: '0 auto' };
  if (aspectRatio === '9:16') return { aspectRatio: '9 / 16', maxHeight: '680px', margin: '0 auto' };
  if (aspectRatio === '16:9') return { aspectRatio: '16 / 9', width: '100%' };
  return { height: '540px', width: '100%' };
}

export function CanvasStage<TPrepared, TConfig extends SharedTemplateConfig>({
  template,
  prepared,
  config,
  aspectRatio = '16:9',
  autoPlay = false,
  showPlaybackBar = true,
  compactHeight,
  externalT,
  onTChange,
  onFixData,
}: CanvasStageProps<TPrepared, TConfig>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<PlaybackController | null>(null);
  const onTChangeRef = useRef(onTChange);
  onTChangeRef.current = onTChange;

  const [viewport, setViewport] = useState<Viewport>({ width: 900, height: compactHeight ?? 506 });
  const [playback, setPlayback] = useState<PlaybackState>({
    t: template.supportsAnimation ? (autoPlay ? 0 : 1) : 1,
    playing: false,
    speed: 1,
    loop: true,
    durationSec: config.durationSec || 12,
  });
  const [hit, setHit] = useState<HitResult | null>(null);
  const [geoTick, setGeoTick] = useState(0);

  const effectiveT = externalT ?? playback.t;
  const stageError = (prepared as { error?: string } | null)?.error;

  useEffect(() => {
    if (template.slug === 'choropleth-map') {
      ensureWorldGeoLoaded(() => setGeoTick((n) => n + 1));
    }
  }, [template.slug]);

  useEffect(() => {
    const ctrl = new PlaybackController({
      durationSec: config.durationSec || 12,
      loop: true,
      initialT: template.supportsAnimation && autoPlay ? 0 : 1,
      onChange: (state) => {
        setPlayback(state);
        onTChangeRef.current?.(state.t);
      },
    });
    controllerRef.current = ctrl;
    setPlayback(ctrl.getState());
    if (template.supportsAnimation && autoPlay) ctrl.play();
    return () => ctrl.destroy();
  }, [template.slug, template.supportsAnimation, autoPlay]);

  useEffect(() => {
    controllerRef.current?.setDuration(config.durationSec || 12);
  }, [config.durationSec]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 40 && rect.height > 40) {
        setViewport({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(viewport.width * dpr);
    canvas.height = Math.round(viewport.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    template.renderFrame(ctx, prepared, config, effectiveT, viewport);
    ctx.restore();
  }, [template, prepared, config, effectiveT, viewport, geoTick]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setHit(template.hitTest(x, y, prepared, config, effectiveT, viewport));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!template.supportsAnimation) return;
    if (e.code === 'Space') {
      e.preventDefault();
      controllerRef.current?.toggle();
    } else if (e.code === 'ArrowRight') {
      e.preventDefault();
      controllerRef.current?.seek(effectiveT + 0.05);
    } else if (e.code === 'ArrowLeft') {
      e.preventDefault();
      controllerRef.current?.seek(effectiveT - 0.05);
    }
  };

  const periodLabel = template.getCurrentPeriodLabel?.(prepared, effectiveT) ?? '';

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={containerRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        role="img"
        aria-label={`${config.title || template.name}${periodLabel ? ` — ${periodLabel}` : ''}`}
        style={getAspectStyle(aspectRatio, compactHeight)}
        className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm focus:outline-2 focus:outline-sky-500 dark:border-slate-700/80 dark:bg-slate-950"
      >
        <canvas
          ref={canvasRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHit(null)}
          className="block h-full w-full cursor-crosshair"
        />

        {stageError && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/90 p-6 text-center">
            <div className="max-w-md rounded-xl border border-amber-300 bg-amber-50 p-5 shadow-xs">
              <AlertTriangle className="mx-auto mb-2 h-7 w-7 text-amber-600" />
              <p className="text-sm font-semibold text-amber-950">Data Mapping Required</p>
              <p className="mt-1 text-xs text-amber-900">{stageError}</p>
              {onFixData && (
                <button
                  type="button"
                  onClick={onFixData}
                  className="mt-3 rounded-lg bg-[#003057] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#00457c]"
                >
                  Fix in Data Tab
                </button>
              )}
            </div>
          </div>
        )}

        {hit && !stageError && (
          <div
            style={{
              left: Math.min(viewport.width - 210, Math.max(12, hit.x + 14)),
              top: Math.min(viewport.height - 110, Math.max(12, hit.y - 14)),
            }}
            className="pointer-events-none absolute z-20 w-48 rounded-lg border border-stone-200 bg-slate-900/95 p-2.5 text-xs text-white shadow-lg"
          >
            <div className="flex items-center gap-1.5 font-semibold">
              {hit.color && <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: hit.color }} />}
              <span className="truncate">{hit.title}</span>
            </div>
            {hit.subtitle && <div className="mt-0.5 text-[11px] text-slate-300">{hit.subtitle}</div>}
            <div className="mt-1.5 space-y-0.5 border-t border-slate-700 pt-1.5">
              {hit.metrics.map((m) => (
                <div key={m.label} className="flex justify-between gap-2">
                  <span className="text-slate-400">{m.label}</span>
                  <span className="tabular-nums font-semibold">{m.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {showPlaybackBar && template.supportsAnimation && (
        <PlaybackBar
          playing={playback.playing}
          t={effectiveT}
          speed={playback.speed}
          loop={playback.loop}
          periodLabel={periodLabel}
          onToggle={() => controllerRef.current?.toggle()}
          onSeek={(nextT) => controllerRef.current?.seek(nextT)}
          onSpeedChange={(s) => controllerRef.current?.setSpeed(s)}
          onLoopToggle={() => controllerRef.current?.setLoop(!playback.loop)}
        />
      )}
    </div>
  );
}
