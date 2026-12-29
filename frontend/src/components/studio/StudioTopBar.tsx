import { Download, Eye, Table2 } from 'lucide-react';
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
}: StudioTopBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 py-2.5">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <input
          aria-label="Visualization title"
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          className="min-w-[180px] max-w-sm flex-1 rounded-lg border border-transparent px-2 py-1 text-sm font-bold text-slate-900 hover:border-stone-200 focus:border-[#003057] focus:outline-none"
        />

        <div className="inline-flex rounded-lg bg-stone-100 p-0.5">
          <button
            type="button"
            onClick={() => onModeChange('preview')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              mode === 'preview' ? 'bg-white text-[#003057] shadow-2xs' : 'text-slate-600'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Preview
          </button>
          <button
            type="button"
            onClick={() => onModeChange('data')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              mode === 'data' ? 'bg-white text-[#003057] shadow-2xs' : 'text-slate-600'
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
          className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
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
          className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
        >
          <option value="16:9">16:9 Widescreen</option>
          <option value="1:1">1:1 Square</option>
          <option value="9:16">9:16 Vertical</option>
          <option value="responsive">Responsive</option>
        </select>

        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#003057] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#00457c]"
        >
          <Download className="h-3.5 w-3.5" />
          Export
        </button>
      </div>
    </div>
  );
}
