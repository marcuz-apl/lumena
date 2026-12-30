import { CopyPlus, Download, Eye, Save, Table2 } from 'lucide-react';
import { TEMPLATES } from '../../engine/registry';
import type { AspectRatioId } from '../../types/template';

interface StudioTopBarProps {
  title: string;
  onTitleChange: (title: string) => void;
  mode: 'preview' | 'data';
  onModeChange: (mode: 'preview' | 'data') => void;
  templateSlug: string;
  onSwitchTemplate: (slug: string) => void;
  aspectRatio: AspectRatioId;
  onAspectRatioChange: (ratio: AspectRatioId) => void;
  onOpenExport: () => void;
  onSave?: () => void;
  onSaveAsCopy?: () => void;
  saving?: boolean;
  isExistingOwned?: boolean;
}

export function StudioTopBar({
  title,
  onTitleChange,
  mode,
  onModeChange,
  templateSlug,
  onSwitchTemplate,
  aspectRatio,
  onAspectRatioChange,
  onOpenExport,
  onSave,
  onSaveAsCopy,
  saving = false,
  isExistingOwned = false,
}: StudioTopBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-[#111827]">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <input
          aria-label="Visualization title"
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          className="min-w-[180px] max-w-sm flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-bold text-slate-900 hover:border-slate-200 focus:border-sky-500 focus:outline-none dark:text-slate-100 dark:hover:border-slate-700"
        />

        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => onModeChange('preview')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              mode === 'preview'
                ? 'bg-white text-sky-700 shadow-2xs dark:bg-slate-700 dark:text-sky-300'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Preview
          </button>
          <button
            type="button"
            onClick={() => onModeChange('data')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              mode === 'data'
                ? 'bg-white text-sky-700 shadow-2xs dark:bg-slate-700 dark:text-sky-300'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Data
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Switch template"
          value={templateSlug}
          onChange={(e) => onSwitchTemplate(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          {TEMPLATES.map((t) => (
            <option key={t.slug} value={t.slug}>
              {t.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Aspect ratio"
          value={aspectRatio}
          onChange={(e) => onAspectRatioChange(e.target.value as AspectRatioId)}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <option value="16:9">16:9 Widescreen</option>
          <option value="1:1">1:1 Square</option>
          <option value="9:16">9:16 Vertical</option>
          <option value="responsive">Responsive</option>
        </select>

        {onSave && (
          <button
            type="button"
            disabled={saving}
            onClick={onSave}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save'}
          </button>
        )}

        {isExistingOwned && onSaveAsCopy && (
          <button
            type="button"
            disabled={saving}
            onClick={onSaveAsCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <CopyPlus className="h-3.5 w-3.5" />
            Save Copy
          </button>
        )}

        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400"
        >
          <Download className="h-3.5 w-3.5" />
          Export
        </button>
      </div>
    </div>
  );
}
