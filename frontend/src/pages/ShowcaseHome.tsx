import { ArrowRight, Eye, Play, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../api/client';
import { CanvasStage } from '../components/CanvasStage';
import { getTemplate } from '../engine/registry';
import type { ShowcaseDetail, ShowcaseSummary } from '../types/api';
import type { DataTable } from '../types/data';
import type { CategoryId, SharedTemplateConfig } from '../types/template';

const CATEGORIES: { id: 'all' | CategoryId; label: string }[] = [
  { id: 'all', label: 'All Showcases' },
  { id: 'races', label: 'Races & Time' },
  { id: 'line-bar-pie', label: 'Line / Bar / Pie' },
  { id: 'maps', label: 'Maps' },
  { id: 'relationships', label: 'Relationships' },
  { id: 'hierarchies', label: 'Hierarchies' },
];

export function ShowcaseHome() {
  const [showcases, setShowcases] = useState<ShowcaseSummary[]>([]);
  const [category, setCategory] = useState<'all' | CategoryId>('all');
  const [heroDetail, setHeroDetail] = useState<ShowcaseDetail | null>(null);
  const [heroTable, setHeroTable] = useState<DataTable | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiClient
      .listShowcases()
      .then((items) => {
        if (cancelled) return;
        setShowcases(items);
        const featured = items.find((i) => i.isFeatured) ?? items[0];
        if (featured) {
          return apiClient.getShowcase(featured.slug).then((detail) => {
            if (cancelled) return;
            setHeroDetail(detail);
            return apiClient.getDatasetData(detail.dataset.id).then((tbl) => {
              if (!cancelled) setHeroTable(tbl);
            });
          });
        }
      })
      .catch(() => {
        // Fallback to built-in sample data when offline
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(
    () => (category === 'all' ? showcases : showcases.filter((s) => s.category === category)),
    [showcases, category]
  );

  const heroTemplate = getTemplate(heroDetail?.visualization.templateSlug ?? 'bar-chart-race');
  const heroConfig = useMemo<SharedTemplateConfig>(
    () => ({ ...heroTemplate.defaultConfig, ...(heroDetail?.visualization.config ?? {}) }),
    [heroTemplate, heroDetail]
  );
  const heroPrepared = useMemo(() => {
    const tbl = heroTable ?? heroTemplate.sampleData;
    const mapping = heroTable && heroDetail ? heroDetail.visualization.columnMapping : heroTemplate.autoMapColumns(tbl);
    return heroTemplate.prepareData(tbl, mapping, heroConfig);
  }, [heroTemplate, heroTable, heroDetail, heroConfig]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <section className="grid gap-8 rounded-3xl border border-stone-200 bg-white p-6 shadow-sm lg:grid-cols-12 lg:p-8">
        <div className="flex flex-col justify-center lg:col-span-5">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#003057]/10 px-3 py-1 text-xs font-semibold text-[#003057]">
            <Sparkles className="h-3.5 w-3.5 text-[#B3A369]" />
            Featured Animated Showcase
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            {heroDetail?.visualization.title ?? 'East Asian Professional Go Champions (1980-2026)'}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            {heroDetail?.visualization.subtitle ??
              'Explore interactive and animated stories powered by curated open data—or drop in your own spreadsheet and export PNG, SVG, GIF, or MP4 for free.'}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to={`/v/${heroDetail?.visualization.slug ?? 'east-asian-go-champions-1980-2026'}`}
              className="inline-flex items-center gap-2 rounded-xl bg-[#003057] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#00457c]"
            >
              <Play className="h-4 w-4" />
              Watch Full Stage
            </Link>
            <Link
              to={`/studio/remix/${heroDetail?.visualization.slug ?? 'east-asian-go-champions-1980-2026'}`}
              className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-stone-50"
            >
              Remix with Your Data
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
        <div className="lg:col-span-7">
          <CanvasStage
            template={heroTemplate}
            prepared={heroPrepared}
            config={heroConfig}
            autoPlay
            compactHeight={360}
          />
        </div>
      </section>

      <section className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-bold text-slate-900">Curated Showcase Gallery</h2>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  category === cat.id
                    ? 'bg-[#003057] text-white'
                    : 'border border-stone-200 bg-white text-slate-700 hover:bg-stone-100'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs transition hover:border-[#003057]/40 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                  <span className="rounded-md bg-stone-100 px-2 py-0.5 text-slate-700">{item.templateName}</span>
                  <span className="tabular-nums inline-flex items-center gap-1">
                    <Eye className="h-3.5 w-3.5" />
                    {item.viewCount}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-bold text-slate-900">{item.title}</h3>
                {item.subtitle && <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.subtitle}</p>}
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-stone-100 pt-3">
                <span className="truncate text-[11px] text-slate-500">{item.sourceName ?? 'Curated Open Data'}</span>
                <div className="flex gap-2">
                  <Link
                    to={`/v/${item.slug}`}
                    className="rounded-lg bg-stone-100 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-stone-200"
                  >
                    Explore
                  </Link>
                  <Link
                    to={`/studio/remix/${item.slug}`}
                    className="rounded-lg bg-[#003057] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#00457c]"
                  >
                    Remix
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
