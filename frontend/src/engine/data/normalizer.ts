import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { ColumnMeta, DataCell, DataRow, DataTable, MissingValueMode } from '../../types/data';

export const MAX_GUEST_UPLOAD_BYTES = 10 * 1024 * 1024;
export const YEAR_OR_PERIOD_RE =
  /^(1[5-9]\d{2}|20\d{2}|21\d{2})(?:[-/](?:0?[1-9]|1[0-2]|Q[1-4])(?:[-/](?:0?[1-9]|[12]\d|3[01]))?)?$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}(-\d{2})?$/;

export function coerceCell(value: unknown): DataCell {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean') return String(value);
  const text = String(value).trim();
  if (text === '') return null;
  const cleaned = text.replace(/,/g, '');
  if (/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(cleaned)) {
    const num = Number(cleaned);
    if (Number.isFinite(num)) return num;
  }
  return text;
}

export function inferColumnMeta(headers: string[], rows: DataRow[]): ColumnMeta[] {
  return headers.map((name) => {
    const nonNull = rows.map((r) => r[name]).filter((v): v is string | number => v !== null && v !== undefined);
    const samples = nonNull.slice(0, 3);
    let type: ColumnMeta['type'] = 'string';
    if (nonNull.length > 0 && nonNull.every((v) => typeof v === 'number')) {
      type = 'number';
    } else if (nonNull.length > 0 && nonNull.every((v) => typeof v === 'string' && ISO_DATE_RE.test(v))) {
      type = 'date';
    }
    return { name, type, samples };
  });
}

export function detectTableShape(columns: ColumnMeta[]): 'long' | 'wide' {
  const flags = columns.map((c) => c.type === 'number' && YEAR_OR_PERIOD_RE.test(c.name.trim()));
  let run = 0;
  let maxRun = 0;
  for (const f of flags) {
    run = f ? run + 1 : 0;
    if (run > maxRun) maxRun = run;
  }
  if (maxRun >= 3) return 'wide';
  const total = flags.filter(Boolean).length;
  if (columns.length >= 4 && total > columns.length / 2) return 'wide';
  return 'long';
}

export function getWideTimeColumns(table: DataTable): string[] {
  return table.columns
    .filter((c) => c.type === 'number' && YEAR_OR_PERIOD_RE.test(c.name.trim()))
    .map((c) => c.name);
}

export function wideToLongSeries(
  table: DataTable,
  entityCol: string,
  groupCol?: string
): {
  times: string[];
  entities: { entity: string; group: string; rawValues: (number | null)[] }[];
} {
  const times = getWideTimeColumns(table);
  const entities = table.rows
    .map((row) => {
      const entity = String(row[entityCol] ?? '').trim();
      if (!entity) return null;
      const group = groupCol ? String(row[groupCol] ?? entity).trim() || entity : entity;
      const rawValues = times.map((t) => {
        const cell = row[t];
        return typeof cell === 'number' && Number.isFinite(cell) ? cell : null;
      });
      return { entity, group, rawValues };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
  return { times, entities };
}

export function fillMissingSeries(values: (number | null)[], mode: MissingValueMode): number[] {
  const n = values.length;
  if (n === 0) return [];
  if (mode === 'zero') {
    return values.map((v) => (v === null ? 0 : v));
  }
  if (mode === 'carry-forward') {
    let last = 0;
    return values.map((v) => {
      if (v !== null) {
        last = v;
        return v;
      }
      return last;
    });
  }
  // Linear interpolation with edge carry
  const out = new Array<number>(n).fill(0);
  const knownIndices: number[] = [];
  for (let i = 0; i < n; i++) {
    if (values[i] !== null) knownIndices.push(i);
  }
  if (knownIndices.length === 0) return out;
  for (let i = 0; i < knownIndices[0]; i++) out[i] = values[knownIndices[0]] as number;
  for (let i = knownIndices[knownIndices.length - 1]; i < n; i++) {
    out[i] = values[knownIndices[knownIndices.length - 1]] as number;
  }
  for (let k = 0; k < knownIndices.length - 1; k++) {
    const a = knownIndices[k];
    const b = knownIndices[k + 1];
    const va = values[a] as number;
    const vb = values[b] as number;
    out[a] = va;
    for (let i = a + 1; i < b; i++) {
      const ratio = (i - a) / (b - a);
      out[i] = va + (vb - va) * ratio;
    }
  }
  return out;
}

export function buildDataTable(headers: string[], rows: DataRow[]): DataTable {
  const cleanHeaders = headers.map((h, i) => h.trim() || `Column_${i + 1}`);
  const columns = inferColumnMeta(cleanHeaders, rows);
  return {
    columns,
    rows,
    detectedShape: detectTableShape(columns),
  };
}

export function parseDelimitedText(text: string, delimiter?: ',' | '\t'): DataTable {
  const result = Papa.parse<string[]>(text.trim(), {
    delimiter: delimiter ?? '',
    skipEmptyLines: true,
  });
  const grid = result.data.filter((r) => r.some((cell) => String(cell ?? '').trim() !== ''));
  if (grid.length < 2) {
    throw new Error('Dataset must include a header row and at least one data row.');
  }
  const headers = grid[0].map((h, i) => String(h ?? '').trim() || `Column_${i + 1}`);
  const rows: DataRow[] = grid.slice(1).map((raw) => {
    const row: DataRow = {};
    for (let i = 0; i < headers.length; i++) {
      row[headers[i]] = coerceCell(raw[i]);
    }
    return row;
  });
  return buildDataTable(headers, rows);
}

export function parseDatasetBuffer(buffer: ArrayBuffer, filename: string): DataTable {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'csv') {
    return parseDelimitedText(new TextDecoder('utf-8').decode(buffer), ',');
  }
  if (ext === 'tsv') {
    return parseDelimitedText(new TextDecoder('utf-8').decode(buffer), '\t');
  }
  if (ext === 'json') {
    const parsed = JSON.parse(new TextDecoder('utf-8').decode(buffer)) as unknown;
    const records = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { rows?: unknown[] }).rows)
        ? (parsed as { rows: unknown[] }).rows
        : null;
    if (!records || records.length === 0) {
      throw new Error('JSON must be a non-empty array of objects or { rows: [...] }.');
    }
    const headers: string[] = [];
    for (const item of records) {
      if (item && typeof item === 'object') {
        for (const key of Object.keys(item as Record<string, unknown>)) {
          if (!headers.includes(key)) headers.push(key);
        }
      }
    }
    const rows: DataRow[] = records.map((item) => {
      const rec = (item ?? {}) as Record<string, unknown>;
      const row: DataRow = {};
      for (const h of headers) row[h] = coerceCell(rec[h]);
      return row;
    });
    return buildDataTable(headers, rows);
  }
  if (ext === 'xlsx' || ext === 'xls') {
    const wb = XLSX.read(buffer, { type: 'array' });
    const firstSheet = wb.SheetNames[0];
    if (!firstSheet) throw new Error('Excel file contains no sheets.');
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[firstSheet], { header: 1 });
    const nonEmpty = matrix.filter(
      (r) => Array.isArray(r) && r.some((c) => c !== null && c !== undefined && String(c).trim() !== '')
    );
    if (nonEmpty.length < 2) throw new Error('Excel sheet must have a header row and at least one data row.');
    const headers = nonEmpty[0].map((h, i) => String(h ?? '').trim() || `Column_${i + 1}`);
    const rows: DataRow[] = nonEmpty.slice(1).map((r) => {
      const row: DataRow = {};
      for (let i = 0; i < headers.length; i++) row[headers[i]] = coerceCell(r[i]);
      return row;
    });
    return buildDataTable(headers, rows);
  }
  throw new Error(`Unsupported file extension '.${ext}'. Supported: .csv, .tsv, .json, .xlsx`);
}
