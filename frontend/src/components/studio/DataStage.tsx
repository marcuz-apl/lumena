import { useVirtualizer } from '@tanstack/react-virtual';
import { ClipboardPaste, FileSpreadsheet, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { buildDataTable, coerceCell, parseDelimitedText } from '../../engine/data/normalizer';
import { parseFileLocally } from '../../engine/data/workerClient';
import type { ColumnMapping, DataTable } from '../../types/data';
import type { DataSlotSchema } from '../../types/template';

interface DataStageProps {
  table: DataTable;
  mapping: ColumnMapping;
  dataSchema: DataSlotSchema[];
  onTableChange: (next: DataTable) => void;
  onMappingChange: (next: ColumnMapping) => void;
}

export function DataStage({ table, mapping, dataSchema, onTableChange, onMappingChange }: DataStageProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const virtualizer = useVirtualizer({
    count: table.rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 34,
    overscan: 12,
  });

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    try {
      const next = await parseFileLocally(file);
      onTableChange(next);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to parse file.');
    }
  };

  const handleCellChange = (rowIdx: number, colName: string, rawVal: string) => {
    const nextRows = table.rows.map((r, i) => (i === rowIdx ? { ...r, [colName]: coerceCell(rawVal) } : r));
    onTableChange(
      buildDataTable(
        table.columns.map((c) => c.name),
        nextRows
      )
    );
  };

  const applyPastedText = () => {
    setUploadError(null);
    try {
      const next = parseDelimitedText(pasteText);
      onTableChange(next);
      setPasteMode(false);
      setPasteText('');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not parse pasted spreadsheet text.');
    }
  };

  const virtualItems = virtualizer.getVirtualItems();
  const renderedRows =
    virtualItems.length > 0
      ? virtualItems
      : table.rows.slice(0, 20).map((_, idx) => ({ index: idx, start: idx * 34, size: 34 }));

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Upload & Paste Toolbar */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void handleFile(e.dataTransfer.files[0]);
        }}
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3 dark:border-slate-700 dark:bg-[#111827]"
      >
        <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
          <FileSpreadsheet className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          <span>
            Drop <strong>.csv, .tsv, .json, .xlsx</strong> (up to 10 MB — parsed privately in your browser)
          </span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {table.detectedShape} format · {table.rows.length} rows
          </span>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.json,.xlsx"
            aria-label="Upload dataset file"
            className="hidden"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload File
          </button>
          <button
            type="button"
            onClick={() => setPasteMode((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
            Paste from Sheets
          </button>
        </div>
      </div>

      {uploadError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
          {uploadError}
        </div>
      )}

      {pasteMode && (
        <div className="rounded-xl border border-stone-200 bg-white p-3">
          <textarea
            rows={4}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder="Paste CSV or tab-separated rows copied from Excel / Google Sheets..."
            className="w-full rounded-lg border border-stone-200 p-2 font-mono text-xs"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setPasteMode(false)} className="rounded-lg px-3 py-1 text-xs text-slate-600">
              Cancel
            </button>
            <button
              type="button"
              onClick={applyPastedText}
              className="rounded-lg bg-[#003057] px-3 py-1 text-xs font-semibold text-white"
            >
              Load Pasted Data
            </button>
          </div>
        </div>
      )}

      {/* Column Binding Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#111827]">
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Column Bindings</p>
        <div className="flex flex-wrap gap-3">
          {dataSchema.map((slot) => (
            <label key={slot.key} className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {slot.label}
                {slot.required && <span className="text-red-500"> *</span>}
              </span>
              <select
                aria-label={`Bind ${slot.label}`}
                value={mapping[slot.key] ?? ''}
                onChange={(e) => onMappingChange({ ...mapping, [slot.key]: e.target.value || undefined })}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="">— Unbound —</option>
                {table.columns.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name} ({c.type})
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </div>

      {/* Virtualized Data Grid */}
      <div className="flex-1 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0f172a]">
        <div ref={scrollRef} className="h-[420px] overflow-auto">
          <div className="min-w-max">
            <div className="sticky top-0 z-10 flex border-b border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
              <div className="w-12 shrink-0 border-r border-slate-200 px-2 py-2 text-center dark:border-slate-800">#</div>
              {table.columns.map((col) => (
                <div key={col.name} className="w-36 shrink-0 truncate border-r border-slate-200 px-2.5 py-2 dark:border-slate-800">
                  {col.name}
                </div>
              ))}
            </div>
            <div style={{ height: `${virtualizer.getTotalSize()}px`, position: 'relative' }}>
              {renderedRows.map((vRow) => {
                const row = table.rows[vRow.index];
                if (!row) return null;
                return (
                  <div
                    key={vRow.index}
                    style={{ transform: `translateY(${vRow.start}px)`, height: `${vRow.size}px` }}
                    className="absolute left-0 top-0 flex w-full border-b border-slate-100 text-xs dark:border-slate-800/80"
                  >
                    <div className="tabular-nums w-12 shrink-0 border-r border-slate-100 bg-slate-50 px-2 py-1.5 text-center text-slate-400 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-500">
                      {vRow.index + 1}
                    </div>
                    {table.columns.map((col) => (
                      <div key={col.name} className="w-36 shrink-0 border-r border-slate-100 dark:border-slate-800/80">
                        <input
                          aria-label={`Cell ${vRow.index}-${col.name}`}
                          type="text"
                          value={row[col.name] === null || row[col.name] === undefined ? '' : String(row[col.name])}
                          onChange={(e) => handleCellChange(vRow.index, col.name, e.target.value)}
                          className="h-full w-full bg-transparent px-2 py-1 text-xs text-slate-800 focus:bg-sky-50 focus:outline-none dark:text-slate-100 dark:focus:bg-sky-950/60"
                        />
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
