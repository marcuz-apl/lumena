import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { ConfigSectionSchema, SharedTemplateConfig } from '../../types/template';

interface InspectorPanelProps {
  variants: { id: string; label: string }[];
  configSchema: ConfigSectionSchema[];
  config: SharedTemplateConfig;
  onChange: (patch: Partial<SharedTemplateConfig>) => void;
}

export function InspectorPanel({ variants, configSchema, config, onChange }: InspectorPanelProps) {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    appearance: true,
    animation: true,
    race: true,
    lines: true,
    bubble: true,
    ranked: true,
    map: true,
    hierarchy: true,
  });

  const toggle = (id: string) => setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <aside className="w-full shrink-0 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827] lg:w-80 lg:border-l lg:border-t-0">
      <div className="border-b border-slate-200 p-4 dark:border-slate-800">
        <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Chart Variant
          <select
            aria-label="Chart variant"
            value={config.variant}
            onChange={(e) => onChange({ variant: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {configSchema.map((section) => {
          const isOpen = Boolean(openSections[section.id]);
          return (
            <div key={section.id}>
              <button
                type="button"
                onClick={() => toggle(section.id)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-slate-800 hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800/60"
              >
                <span>{section.title}</span>
                {isOpen ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
              </button>

              {isOpen && (
                <div className="space-y-3 px-4 pb-4">
                  {section.fields.map((field) => {
                    const val = config[field.key];
                    if (field.type === 'boolean') {
                      return (
                        <label key={field.key} className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300">
                          <span>{field.label}</span>
                          <input
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) => onChange({ [field.key]: e.target.checked })}
                            className="h-4 w-4 accent-sky-600 dark:accent-sky-400"
                          />
                        </label>
                      );
                    }
                    if (field.type === 'select') {
                      return (
                        <label key={field.key} className="block text-xs text-slate-700 dark:text-slate-300">
                          <span className="font-medium">{field.label}</span>
                          <select
                            value={String(val ?? '')}
                            onChange={(e) => onChange({ [field.key]: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          >
                            {field.options?.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    }
                    if (field.type === 'range') {
                      return (
                        <label key={field.key} className="block text-xs text-slate-700 dark:text-slate-300">
                          <div className="flex justify-between">
                            <span className="font-medium">{field.label}</span>
                            <span className="tabular-nums text-slate-500 dark:text-slate-400">{String(val ?? field.min ?? 0)}</span>
                          </div>
                          <input
                            type="range"
                            min={field.min}
                            max={field.max}
                            step={field.step ?? 1}
                            value={Number(val ?? field.min ?? 0)}
                            onChange={(e) => onChange({ [field.key]: Number(e.target.value) })}
                            className="mt-1 w-full accent-sky-600 dark:accent-sky-400"
                          />
                        </label>
                      );
                    }
                    if (field.type === 'number') {
                      return (
                        <label key={field.key} className="block text-xs text-slate-700 dark:text-slate-300">
                          <span className="font-medium">{field.label}</span>
                          <input
                            type="number"
                            min={field.min}
                            max={field.max}
                            step={field.step ?? 1}
                            value={Number(val ?? 0)}
                            onChange={(e) => onChange({ [field.key]: Number(e.target.value) })}
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                        </label>
                      );
                    }
                    return (
                      <label key={field.key} className="block text-xs text-slate-700 dark:text-slate-300">
                        <span className="font-medium">{field.label}</span>
                        <input
                          type="text"
                          value={String(val ?? '')}
                          onChange={(e) => onChange({ [field.key]: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
