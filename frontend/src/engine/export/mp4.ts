import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { SharedTemplateConfig, TemplateDefinition, Viewport } from '../../types/template';

export interface VideoExportOptions<TPrepared = unknown, TConfig extends SharedTemplateConfig = SharedTemplateConfig> {
  template: TemplateDefinition<TPrepared, TConfig>;
  prepared: TPrepared;
  config: TConfig;
  resolution: '720p' | '1080p';
  fps: 30 | 60;
  durationSec: number;
  signal?: AbortSignal;
  onProgress?: (current: number, total: number) => void;
}

export function supportsWebCodecsMp4(): boolean {
  return typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
}

function getDimensions(resolution: '720p' | '1080p'): Viewport {
  return resolution === '1080p' ? { width: 1920, height: 1080 } : { width: 1280, height: 720 };
}

function getAvcCodec(resolution: '720p' | '1080p', fps: 30 | 60): string {
  if (resolution === '1080p') {
    return fps === 60 ? 'avc1.64002a' : 'avc1.640028';
  }
  return fps === 60 ? 'avc1.420020' : 'avc1.42001f';
}

export async function exportVideoAnimation<TPrepared, TConfig extends SharedTemplateConfig>(
  opts: VideoExportOptions<TPrepared, TConfig>
): Promise<{ blob: Blob; format: 'mp4' | 'webm'; usedFallback: boolean }> {
  const viewport = getDimensions(opts.resolution);
  const totalFrames = Math.max(2, Math.round(opts.durationSec * opts.fps));
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to acquire 2D canvas context for video export.');

  if (supportsWebCodecsMp4()) {
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: { codec: 'avc', width: viewport.width, height: viewport.height },
      fastStart: 'in-memory',
    });

    let encoderError: unknown = null;
    const encoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (err) => {
        encoderError = err;
      },
    });

    const codec = getAvcCodec(opts.resolution, opts.fps);
    encoder.configure({
      codec,
      width: viewport.width,
      height: viewport.height,
      bitrate: opts.resolution === '1080p' ? 6_000_000 : 3_000_000,
      framerate: opts.fps,
    });

    try {
      for (let i = 0; i < totalFrames; i++) {
        if (encoderError) throw encoderError;
        if (opts.signal?.aborted) throw new Error('Export cancelled.');
        const t = i / (totalFrames - 1);
        opts.template.renderFrame(ctx, opts.prepared, opts.config, t, viewport);
        const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1_000_000) / opts.fps) });
        try {
          encoder.encode(frame, { keyFrame: i % opts.fps === 0 });
        } finally {
          frame.close();
        }
        opts.onProgress?.(i + 1, totalFrames);
        if (i % 10 === 0) await new Promise((r) => setTimeout(r, 0));
      }
      await encoder.flush();
      if (encoderError) throw encoderError;
      muxer.finalize();
      return {
        blob: new Blob([target.buffer], { type: 'video/mp4' }),
        format: 'mp4',
        usedFallback: false,
      };
    } finally {
      if (encoder.state !== 'closed') encoder.close();
    }
  }

  // Fallback: MediaRecorder WebM
  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
    throw new Error('This browser does not support WebCodecs MP4 or MediaRecorder WebM export. Try GIF or PNG/SVG.');
  }

  const stream = canvas.captureStream(opts.fps);
  const recorderOptions =
    typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported('video/webm')
      ? { mimeType: 'video/webm' }
      : undefined;
  const recorder = new MediaRecorder(stream, recorderOptions);
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
    recorder.onerror = (ev) => {
      const err = (ev as { error?: unknown }).error;
      reject(err instanceof Error ? err : new Error('MediaRecorder WebM export failed.'));
    };
  });
  donePromise.catch(() => {});

  try {
    recorder.start();

    const frameDelayMs = Math.round(1000 / opts.fps);
    for (let i = 0; i < totalFrames; i++) {
      if (opts.signal?.aborted) {
        throw new Error('Export cancelled.');
      }
      const t = i / (totalFrames - 1);
      opts.template.renderFrame(ctx, opts.prepared, opts.config, t, viewport);
      opts.onProgress?.(i + 1, totalFrames);
      await new Promise((r) => setTimeout(r, frameDelayMs));
    }
    if (recorder.state !== 'inactive') recorder.stop();
    const blob = await donePromise;
    return { blob, format: 'webm', usedFallback: true };
  } finally {
    if (recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // ignore stop errors during cleanup
      }
    }
    stream.getTracks().forEach((t) => t.stop());
  }
}
