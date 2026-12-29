import type { DataTable } from '../../types/data';
import { MAX_GUEST_UPLOAD_BYTES, parseDatasetBuffer } from './normalizer';

let requestId = 0;

async function readFileArrayBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file as ArrayBuffer.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file.'));
    reader.readAsArrayBuffer(file);
  });
}

export async function parseFileLocally(
  file: File,
  maxBytes: number = MAX_GUEST_UPLOAD_BYTES
): Promise<DataTable> {
  if (file.size > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024));
    throw new Error(
      `File exceeds the ${mb} MB guest upload limit. (50 MB uploads will be available for registered accounts in Phase 2.)`
    );
  }

  const buffer = await readFileArrayBuffer(file);

  if (typeof Worker === 'undefined') {
    return parseDatasetBuffer(buffer, file.name);
  }

  return new Promise<DataTable>((resolve, reject) => {
    const worker = new Worker(new URL('./dataWorker.ts', import.meta.url), { type: 'module' });
    const id = ++requestId;
    worker.onmessage = (event: MessageEvent<{ id: number; ok: boolean; table?: DataTable; error?: string }>) => {
      if (event.data.id !== id) return;
      worker.terminate();
      if (event.data.ok && event.data.table) {
        resolve(event.data.table);
      } else {
        reject(new Error(event.data.error ?? 'Unable to parse dataset.'));
      }
    };
    worker.onerror = (err) => {
      worker.terminate();
      reject(new Error(err.message || 'Data worker crashed while parsing file.'));
    };
    worker.postMessage({ id, buffer, filename: file.name }, [buffer]);
  });
}
