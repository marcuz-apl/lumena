import { GIFEncoder, applyPalette, quantize } from 'gifenc';

interface GifWorkerStart {
  type: 'start';
  width: number;
  height: number;
  fps: number;
  loop: boolean;
}

interface GifWorkerFrame {
  type: 'frame';
  rgba: Uint8ClampedArray;
  index: number;
}

interface GifWorkerFinish {
  type: 'finish';
}

type GifWorkerMsg = GifWorkerStart | GifWorkerFrame | GifWorkerFinish;

let encoder: ReturnType<typeof GIFEncoder> | null = null;
let cfg = { width: 480, height: 270, delay: 67, repeat: 0 };

self.onmessage = (event: MessageEvent<GifWorkerMsg>) => {
  const msg = event.data;
  if (msg.type === 'start') {
    encoder = GIFEncoder();
    cfg = {
      width: msg.width,
      height: msg.height,
      delay: Math.round(1000 / Math.max(1, msg.fps)),
      repeat: msg.loop ? 0 : -1,
    };
    self.postMessage({ type: 'ready' });
  } else if (msg.type === 'frame' && encoder) {
    const palette = quantize(msg.rgba, 256);
    const indexBuf = applyPalette(msg.rgba, palette);
    encoder.writeFrame(indexBuf, cfg.width, cfg.height, {
      palette,
      delay: cfg.delay,
      repeat: cfg.repeat,
    });
    self.postMessage({ type: 'encoded', index: msg.index });
  } else if (msg.type === 'finish' && encoder) {
    encoder.finish();
    const bytes = encoder.bytes();
    const copy = new Uint8Array(bytes);
    self.postMessage({ type: 'done', buffer: copy.buffer }, [copy.buffer]);
    encoder = null;
  }
};
