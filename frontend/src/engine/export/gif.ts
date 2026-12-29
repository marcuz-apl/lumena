import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import type { SharedTemplateConfig, TemplateDefinition } from '../../types/template';

export interface GifExportOptions<TPrepared = unknown, TConfig extends SharedTemplateConfig = SharedTemplateConfig> {
  template: TemplateDefinition<TPrepared, TConfig>;
  prepared: TPrepared;
  config: TConfig;
  width: 480 | 720;
  fps: 12 | 15 | 20;
  durationSec: number;
  loop: boolean;
  signal?: AbortSignal;
  onProgress?: (current: number, total: number) => void;
}

export function encodeFramesToGifBytes(
  frames: Uint8ClampedArray[],
  width: number,
  height: number,
  fps: number,
  loop: boolean,
  signal?: AbortSignal
): Uint8Array<ArrayBuffer> {
  const gif = GIFEncoder();
  const delay = Math.round(1000 / Math.max(1, fps));
  const repeat = loop ? 0 : -1;
  for (const rgba of frames) {
    if (signal?.aborted) throw new Error('GIF export cancelled.');
    const palette = quantize(rgba, 256);
    const index = applyPalette(rgba, palette);
    gif.writeFrame(index, width, height, { palette, delay, repeat });
  }
  gif.finish();
  return new Uint8Array(gif.bytes());
}

export async function exportGifAnimation<TPrepared, TConfig extends SharedTemplateConfig>(
  opts: GifExportOptions<TPrepared, TConfig>
): Promise<Blob> {
  const width = opts.width;
  const height = Math.round((width * 9) / 16);
  const totalFrames = Math.max(2, Math.round(opts.durationSec * opts.fps));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Unable to acquire 2D canvas context for GIF export.');

  if (typeof Worker === 'undefined') {
    const frames: Uint8ClampedArray[] = [];
    for (let i = 0; i < totalFrames; i++) {
      if (opts.signal?.aborted) throw new Error('GIF export cancelled.');
      opts.template.renderFrame(ctx, opts.prepared, opts.config, i / (totalFrames - 1), { width, height });
      frames.push(ctx.getImageData(0, 0, width, height).data);
      opts.onProgress?.(i + 1, totalFrames);
    }
    const bytes = encodeFramesToGifBytes(frames, width, height, opts.fps, opts.loop, opts.signal);
    return new Blob([bytes], { type: 'image/gif' });
  }

  if (opts.signal?.aborted) {
    return Promise.reject(new Error('GIF export cancelled.'));
  }

  return new Promise<Blob>((resolve, reject) => {
    const worker = new Worker(new URL('./gifWorker.ts', import.meta.url), { type: 'module' });
    let settled = false;
    const cleanup = () => {
      opts.signal?.removeEventListener('abort', abortHandler);
      worker.terminate();
    };
    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err instanceof Error ? err : new Error(String(err)));
    };
    const abortHandler = () => {
      fail(new Error('GIF export cancelled.'));
    };
    opts.signal?.addEventListener('abort', abortHandler, { once: true });

    let nextFrame = 0;
    const sendNext = () => {
      if (settled) return;
      if (opts.signal?.aborted) {
        fail(new Error('GIF export cancelled.'));
        return;
      }
      try {
        if (nextFrame >= totalFrames) {
          worker.postMessage({ type: 'finish' });
          return;
        }
        const t = nextFrame / (totalFrames - 1);
        opts.template.renderFrame(ctx, opts.prepared, opts.config, t, { width, height });
        const rgba = ctx.getImageData(0, 0, width, height).data;
        worker.postMessage({ type: 'frame', rgba, index: nextFrame }, [rgba.buffer]);
        nextFrame++;
      } catch (err) {
        fail(err);
      }
    };

    worker.onmessage = (ev: MessageEvent<{ type: string; index?: number; buffer?: ArrayBuffer }>) => {
      if (settled) return;
      try {
        if (ev.data.type === 'ready') {
          sendNext();
        } else if (ev.data.type === 'encoded') {
          opts.onProgress?.((ev.data.index ?? 0) + 1, totalFrames);
          sendNext();
        } else if (ev.data.type === 'done' && ev.data.buffer) {
          settled = true;
          cleanup();
          resolve(new Blob([ev.data.buffer], { type: 'image/gif' }));
        }
      } catch (err) {
        fail(err);
      }
    };
    worker.onerror = (err) => {
      fail(new Error(err.message || 'GIF worker failed.'));
    };

    try {
      worker.postMessage({ type: 'start', width, height, fps: opts.fps, loop: opts.loop });
    } catch (err) {
      fail(err);
    }
  });
}
