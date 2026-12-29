import { parseDatasetBuffer } from './normalizer';

interface ParseRequest {
  id: number;
  buffer: ArrayBuffer;
  filename: string;
}

self.onmessage = (event: MessageEvent<ParseRequest>) => {
  const { id, buffer, filename } = event.data;
  try {
    const table = parseDatasetBuffer(buffer, filename);
    self.postMessage({ id, ok: true, table });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to parse file.',
    });
  }
};
