import { describe, expect, it, vi } from 'vitest';
import { barChartRaceTemplate } from '../engine/templates/bar-chart-race';
import { downloadBlob, exportPngBlob, exportSvgBlob } from '../engine/export/pngSvg';
import { encodeFramesToGifBytes, exportGifAnimation } from '../engine/export/gif';
import { exportVideoAnimation, supportsWebCodecsMp4 } from '../engine/export/mp4';

function readBlobAsText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob'));
    reader.readAsText(blob);
  });
}

describe('Client-side export pipeline', () => {
  it('exports valid escaped SVG blob for any template frame', async () => {
    const cfg = { ...barChartRaceTemplate.defaultConfig, title: 'Export <SVG> & Test' };
    const mapping = barChartRaceTemplate.autoMapColumns(barChartRaceTemplate.sampleData);
    const prepared = barChartRaceTemplate.prepareData(barChartRaceTemplate.sampleData, mapping, cfg);
    const blob = exportSvgBlob(barChartRaceTemplate, prepared, cfg, 1, { width: 800, height: 450 });
    expect(blob.type).toContain('image/svg+xml');
    const text = await readBlobAsText(blob);
    expect(text).toContain('Export &lt;SVG&gt; &amp; Test');
    expect(text.startsWith('<svg')).toBe(true);
  });

  it('encodes RGBA frames into a valid GIF89a byte stream and supports abort cancellation', () => {
    const width = 16;
    const height = 16;
    const frame = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < frame.length; i += 4) {
      frame[i] = 0;
      frame[i + 1] = 48;
      frame[i + 2] = 87;
      frame[i + 3] = 255;
    }
    const bytes = encodeFramesToGifBytes([frame, frame], width, height, 15, true);
    const header = new TextDecoder().decode(bytes.slice(0, 6));
    expect(header).toBe('GIF89a');
    expect(bytes.byteLength).toBeGreaterThan(32);

    const ac = new AbortController();
    ac.abort();
    expect(() => encodeFramesToGifBytes([frame], width, height, 15, true, ac.signal)).toThrow(/cancel/i);
  });

  it('detects WebCodecs MP4 availability cleanly without throwing in jsdom', () => {
    expect(typeof supportsWebCodecsMp4()).toBe('boolean');
  });

  it('exports PNG blob at requested scale and passes transparent background flag', async () => {
    const cfg = { ...barChartRaceTemplate.defaultConfig };
    const mapping = barChartRaceTemplate.autoMapColumns(barChartRaceTemplate.sampleData);
    const prepared = barChartRaceTemplate.prepareData(barChartRaceTemplate.sampleData, mapping, cfg);

    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
    } as unknown as CanvasRenderingContext2D;

    const renderSpy = vi.spyOn(barChartRaceTemplate, 'renderFrame').mockImplementation(() => {});
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => mockCtx),
      toBlob: vi.fn((cb: BlobCallback) => cb(new Blob(['png'], { type: 'image/png' }))),
    } as unknown as HTMLCanvasElement;

    const origCreate = document.createElement.bind(document);
    const createSpy = vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag === 'canvas') return fakeCanvas;
      return origCreate(tag);
    });

    try {
      const blob = await exportPngBlob(
        barChartRaceTemplate,
        prepared,
        cfg,
        0.5,
        { width: 800, height: 450 },
        { scale: 2, transparent: true }
      );
      expect(blob.type).toBe('image/png');
      expect(fakeCanvas.width).toBe(1600);
      expect(fakeCanvas.height).toBe(900);
      expect(mockCtx.scale).toHaveBeenCalledWith(2, 2);
      expect(renderSpy).toHaveBeenCalledWith(
        mockCtx,
        prepared,
        expect.objectContaining({ __transparentBg: true }),
        0.5,
        { width: 800, height: 450 }
      );
    } finally {
      createSpy.mockRestore();
      renderSpy.mockRestore();
    }
  });

  it('triggers anchor download and revokes object URL in downloadBlob', () => {
    vi.useFakeTimers();
    const createUrl = vi.fn(() => 'blob:mock-url');
    const revokeUrl = vi.fn();
    const origCreateUrl = URL.createObjectURL;
    const origRevokeUrl = URL.revokeObjectURL;
    URL.createObjectURL = createUrl;
    URL.revokeObjectURL = revokeUrl;

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      downloadBlob(new Blob(['hello'], { type: 'text/plain' }), 'chart.svg');
      expect(createUrl).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(1000);
      expect(revokeUrl).toHaveBeenCalledWith('blob:mock-url');
    } finally {
      clickSpy.mockRestore();
      URL.createObjectURL = origCreateUrl;
      URL.revokeObjectURL = origRevokeUrl;
      vi.useRealTimers();
    }
  });

  it('falls back to main-thread GIF encoding when Worker is undefined and reports progress', async () => {
    const cfg = { ...barChartRaceTemplate.defaultConfig };
    const mapping = barChartRaceTemplate.autoMapColumns(barChartRaceTemplate.sampleData);
    const prepared = barChartRaceTemplate.prepareData(barChartRaceTemplate.sampleData, mapping, cfg);

    const mockCtx = {
      getImageData: vi.fn((_x: number, _y: number, w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4).fill(128),
      })),
    } as unknown as CanvasRenderingContext2D;

    const renderSpy = vi.spyOn(barChartRaceTemplate, 'renderFrame').mockImplementation(() => {});
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => mockCtx),
    } as unknown as HTMLCanvasElement;
    const origCreate = document.createElement.bind(document);
    const createSpy = vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag === 'canvas') return fakeCanvas;
      return origCreate(tag);
    });
    const origWorker = globalThis.Worker;
    // @ts-expect-error testing missing Worker fallback
    globalThis.Worker = undefined;

    const progress: Array<[number, number]> = [];
    try {
      const blob = await exportGifAnimation({
        template: barChartRaceTemplate,
        prepared,
        config: cfg,
        width: 480,
        fps: 12,
        durationSec: 0.2,
        loop: true,
        onProgress: (cur, tot) => progress.push([cur, tot]),
      });
      expect(blob.type).toBe('image/gif');
      expect(progress).toEqual([
        [1, 2],
        [2, 2],
      ]);
    } finally {
      globalThis.Worker = origWorker;
      createSpy.mockRestore();
      renderSpy.mockRestore();
    }
  });

  it('throws descriptive error when neither WebCodecs nor MediaRecorder is available', async () => {
    const cfg = { ...barChartRaceTemplate.defaultConfig };
    const mapping = barChartRaceTemplate.autoMapColumns(barChartRaceTemplate.sampleData);
    const prepared = barChartRaceTemplate.prepareData(barChartRaceTemplate.sampleData, mapping, cfg);

    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({}) as CanvasRenderingContext2D),
    } as unknown as HTMLCanvasElement;
    const origCreate = document.createElement.bind(document);
    const createSpy = vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag === 'canvas') return fakeCanvas;
      return origCreate(tag);
    });

    try {
      await expect(
        exportVideoAnimation({
          template: barChartRaceTemplate,
          prepared,
          config: cfg,
          resolution: '720p',
          fps: 30,
          durationSec: 1,
        })
      ).rejects.toThrow(/does not support WebCodecs MP4 or MediaRecorder WebM/i);
    } finally {
      createSpy.mockRestore();
    }
  });

  it('rejects immediately on pre-aborted AbortSignal without spawning a GIF Worker', async () => {
    const cfg = { ...barChartRaceTemplate.defaultConfig };
    const mapping = barChartRaceTemplate.autoMapColumns(barChartRaceTemplate.sampleData);
    const prepared = barChartRaceTemplate.prepareData(barChartRaceTemplate.sampleData, mapping, cfg);

    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({}) as CanvasRenderingContext2D),
    } as unknown as HTMLCanvasElement;
    const origCreate = document.createElement.bind(document);
    const createSpy = vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag === 'canvas') return fakeCanvas;
      return origCreate(tag);
    });

    const workerCtor = vi.fn();
    const origWorker = globalThis.Worker;
    globalThis.Worker = workerCtor as unknown as typeof Worker;

    const ac = new AbortController();
    ac.abort();

    try {
      await expect(
        exportGifAnimation({
          template: barChartRaceTemplate,
          prepared,
          config: cfg,
          width: 480,
          fps: 12,
          durationSec: 0.2,
          loop: true,
          signal: ac.signal,
        })
      ).rejects.toThrow(/cancel/i);
      expect(workerCtor).not.toHaveBeenCalled();
    } finally {
      globalThis.Worker = origWorker;
      createSpy.mockRestore();
    }
  });

  it('terminates GIF Worker and rejects cleanly if renderFrame throws during export', async () => {
    const cfg = { ...barChartRaceTemplate.defaultConfig };
    const mapping = barChartRaceTemplate.autoMapColumns(barChartRaceTemplate.sampleData);
    const prepared = barChartRaceTemplate.prepareData(barChartRaceTemplate.sampleData, mapping, cfg);

    const renderSpy = vi.spyOn(barChartRaceTemplate, 'renderFrame').mockImplementation(() => {
      throw new Error('render boom');
    });
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({}) as CanvasRenderingContext2D),
    } as unknown as HTMLCanvasElement;
    const origCreate = document.createElement.bind(document);
    const createSpy = vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag === 'canvas') return fakeCanvas;
      return origCreate(tag);
    });

    const terminateSpy = vi.fn();
    class MockWorker {
      onmessage: ((ev: MessageEvent) => void) | null = null;
      onerror: ((ev: ErrorEvent) => void) | null = null;
      terminate = terminateSpy;
      postMessage = vi.fn((msg: { type: string }) => {
        if (msg.type === 'start') {
          queueMicrotask(() => {
            this.onmessage?.({ data: { type: 'ready' } } as MessageEvent);
          });
        }
      });
    }

    const origWorker = globalThis.Worker;
    globalThis.Worker = MockWorker as unknown as typeof Worker;

    try {
      await expect(
        exportGifAnimation({
          template: barChartRaceTemplate,
          prepared,
          config: cfg,
          width: 480,
          fps: 12,
          durationSec: 0.2,
          loop: true,
        })
      ).rejects.toThrow('render boom');
      expect(terminateSpy).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.Worker = origWorker;
      createSpy.mockRestore();
      renderSpy.mockRestore();
    }
  });

  it('stops MediaRecorder capture stream tracks and surfaces recorder errors in WebM fallback', async () => {
    const cfg = { ...barChartRaceTemplate.defaultConfig };
    const mapping = barChartRaceTemplate.autoMapColumns(barChartRaceTemplate.sampleData);
    const prepared = barChartRaceTemplate.prepareData(barChartRaceTemplate.sampleData, mapping, cfg);

    const trackStop = vi.fn();
    const fakeStream = {
      getTracks: () => [{ stop: trackStop }],
    } as unknown as MediaStream;

    const renderSpy = vi.spyOn(barChartRaceTemplate, 'renderFrame').mockImplementation(() => {});
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({}) as CanvasRenderingContext2D),
      captureStream: vi.fn(() => fakeStream),
    } as unknown as HTMLCanvasElement;
    const origCreate = document.createElement.bind(document);
    const createSpy = vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag === 'canvas') return fakeCanvas;
      return origCreate(tag);
    });

    class MockMediaRecorder {
      static isTypeSupported = vi.fn(() => false);
      state: 'inactive' | 'recording' = 'inactive';
      ondataavailable: ((ev: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: ((ev: { error?: Error }) => void) | null = null;
      constructor(_stream: MediaStream, public opts?: MediaRecorderOptions) {}
      start = vi.fn(() => {
        this.state = 'recording';
      });
      stop = vi.fn(() => {
        this.state = 'inactive';
        this.onerror?.({ error: new Error('webm failure') });
      });
    }

    const origMediaRecorder = globalThis.MediaRecorder;
    globalThis.MediaRecorder = MockMediaRecorder as unknown as typeof MediaRecorder;

    try {
      await expect(
        exportVideoAnimation({
          template: barChartRaceTemplate,
          prepared,
          config: cfg,
          resolution: '720p',
          fps: 30,
          durationSec: 0.05,
        })
      ).rejects.toThrow('webm failure');
      expect(trackStop).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.MediaRecorder = origMediaRecorder;
      createSpy.mockRestore();
      renderSpy.mockRestore();
    }
  });
});
