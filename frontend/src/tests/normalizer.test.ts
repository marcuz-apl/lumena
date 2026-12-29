import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  coerceCell,
  detectTableShape,
  fillMissingSeries,
  getWideTimeColumns,
  inferColumnMeta,
  MAX_GUEST_UPLOAD_BYTES,
  parseDatasetBuffer,
  parseDelimitedText,
  wideToLongSeries,
} from '../engine/data/normalizer';
import { parseFileLocally } from '../engine/data/workerClient';

describe('Data normalizer & local parser', () => {
  it('detects wide format CSV and converts to ordered series', () => {
    const csv = [
      'Player,Country,1980,1982,1984',
      'Cho Chikun,Japan,1,,3',
      'Lee Chang-ho,South Korea,0,0,1',
    ].join('\n');
    const table = parseDelimitedText(csv, ',');
    expect(table.detectedShape).toBe('wide');
    expect(getWideTimeColumns(table)).toEqual(['1980', '1982', '1984']);

    const series = wideToLongSeries(table, 'Player', 'Country');
    expect(series.times).toEqual(['1980', '1982', '1984']);
    expect(series.entities[0].rawValues).toEqual([1, null, 3]);
  });

  it('fills missing values according to carry-forward, interpolate, and zero modes', () => {
    const raw = [10, null, null, 40, null];
    expect(fillMissingSeries(raw, 'carry-forward')).toEqual([10, 10, 10, 40, 40]);
    expect(fillMissingSeries(raw, 'interpolate')).toEqual([10, 20, 30, 40, 40]);
    expect(fillMissingSeries(raw, 'zero')).toEqual([10, 0, 0, 40, 0]);
  });

  it('parses JSON array buffers and enforces guest 10 MB upload ceiling', async () => {
    const jsonBytes = new TextEncoder().encode(
      JSON.stringify([
        { Country: 'USA', Value: 100 },
        { Country: 'Japan', Value: 80 },
      ])
    );
    const parsed = parseDatasetBuffer(jsonBytes.buffer, 'data.json');
    expect(parsed.detectedShape).toBe('long');
    expect(parsed.rows).toHaveLength(2);

    const oversized = new File([new Uint8Array(1024 * 1024 + 10)], 'huge.csv', { type: 'text/csv' });
    await expect(parseFileLocally(oversized, 1024 * 1024)).rejects.toThrow(/10 MB|limit/i);
  });

  it('coerces numbers, formatted numbers, booleans, and blanks properly', () => {
    expect(coerceCell('1,234.5')).toBe(1234.5);
    expect(coerceCell('  ')).toBeNull();
    expect(coerceCell(NaN)).toBeNull();
    expect(coerceCell(true)).toBe('true');
    expect(coerceCell('-42e2')).toBe(-4200);
    expect(MAX_GUEST_UPLOAD_BYTES).toBe(10 * 1024 * 1024);
  });

  it('parses TSV and XLSX buffers and rejects unsupported extensions', async () => {
    const tsv = 'Entity\tYear\tValue\nAlpha\t2020\t12\nBeta\t2021\t15';
    const tsvBuf = new TextEncoder().encode(tsv);
    const tsvTable = parseDatasetBuffer(tsvBuf.buffer, 'sample.tsv');
    expect(tsvTable.detectedShape).toBe('long');
    expect(tsvTable.rows).toHaveLength(2);

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Name', '2000', '2001', '2002'],
      ['A', 1, 2, 3],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    const xlsxBytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const xlsxTable = parseDatasetBuffer(xlsxBytes, 'wide.xlsx');
    expect(xlsxTable.detectedShape).toBe('wide');
    expect(xlsxTable.rows[0]['2001']).toBe(2);

    expect(() => parseDatasetBuffer(new ArrayBuffer(4), 'bad.xml')).toThrow(/Unsupported file extension/i);

    const validFile = new File([new TextEncoder().encode('A,B\n1,2')], 'ok.csv', { type: 'text/csv' });
    const localTable = await parseFileLocally(validFile);
    expect(localTable.rows).toEqual([{ A: 1, B: 2 }]);
  });

  it('handles edge cases in fillMissingSeries, inferColumnMeta, and detectTableShape', () => {
    expect(fillMissingSeries([], 'interpolate')).toEqual([]);
    expect(fillMissingSeries([null, null], 'interpolate')).toEqual([0, 0]);
    expect(fillMissingSeries([null, 5, null, 15], 'interpolate')).toEqual([5, 5, 10, 15]);
    expect(fillMissingSeries([null, 5, null], 'carry-forward')).toEqual([0, 5, 5]);

    const cols = inferColumnMeta(['Name', 'When', 'Score'], [
      { Name: 'A', When: '2020-01-01', Score: 10 },
      { Name: 'B', When: '2020-02-01', Score: 20 },
    ]);
    expect(cols.map((c) => c.type)).toEqual(['string', 'date', 'number']);
    expect(detectTableShape(cols)).toBe('long');
  });
});
