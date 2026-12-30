import { ArrowRight } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CanvasStage } from '../components/CanvasStage';
import { TEMPLATES } from '../engine/registry';
import type { CategoryId } from '../types/template';

const GROUPS: { id: CategoryId; title: string; subtitle: string }[] = [
  { id: 'races', title: 'Races & Time', subtitle: 'Animated rankings evolving across years or milestones' },
  { id: 'line-bar-pie', title: 'Line, Bar & Pie', subtitle: 'Multi-series trends, ranked comparisons, stacked bars, and donuts' },
  { id: 'relationships', title: 'Relationships', subtitle: 'Multi-dimensional scatter and Gapminder bubble stories' },
  { id: 'maps', title: 'Maps', subtitle: 'Natural Earth world choropleths with zoom and sequential ramps' },
  { id: 'hierarchies', title: 'Hierarchies', subtitle: 'Proportional treemaps and packed circle breakdowns' },
];

export function TemplatePicker() {
  const preparedBySlug = useMemo(
    () =>
      new Map(
        TEMPLATES.map((tpl) => {
          const mapping = tpl.autoMapColumns(tpl.sampleData);
          return [tpl.slug, tpl.prepareData(tpl.sampleData, mapping, tpl.defaultConfig)];
        })
      ),
    []
  );

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">Choose a Visualization Template</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Start with built-in sample data or drop your own CSV, TSV, JSON, or Excel workbook. Switch templates anytime without losing your data.
        </p>
      </div>

      <div className="mt-8 space-y-10">
        {GROUPS.map((group) => {
          const items = TEMPLATES.filter((t) => t.category === group.id);
          if (items.length === 0) return null;
          return (
            <section key={group.id}>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{group.title}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{group.subtitle}</p>
              <div className="mt-4 grid gap-6 md:grid-cols-2">
                {items.map((tpl) => {
                  const prepared = preparedBySlug.get(tpl.slug);
                  return (
                    <div key={tpl.slug} className="flex flex-col rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111827] dark:shadow-black/30">
                      <CanvasStage
                        template={tpl}
                        prepared={prepared}
                        config={tpl.defaultConfig}
                        compactHeight={220}
                        showPlaybackBar={false}
                      />
                      <div className="mt-4 flex items-start justify-between gap-4">
                        <div>
                          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{tpl.name}</h3>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{tpl.description}</p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {tpl.variants.map((v) => (
                              <span key={v.id} className="rounded bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                {v.label}
                              </span>
                            ))}
                          </div>
                        </div>
                        <Link
                          to={`/studio/${tpl.slug}`}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400"
                        >
                          Use Template
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
