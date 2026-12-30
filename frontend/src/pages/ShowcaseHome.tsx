import { ArrowRight, Download, Eye, Layers, Lock, Play, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../api/client';
import { CanvasStage } from '../components/CanvasStage';
import { getTemplate } from '../engine/registry';
import { useI18n } from '../i18n/I18nContext';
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
  const { t } = useI18n();
  const [showcases, setShowcases] = useState<ShowcaseSummary[]>([]);
  const [category, setCategory] = useState<'all' | CategoryId>('all');
  const [heroDetail, setHeroDetail] = useState<ShowcaseDetail | null>(null);
  const [heroTable, setHeroTable] = useState<DataTable | null>(null);
  const [contactSent, setContactSent] = useState(false);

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
    <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:py-10">
      {/* Bright Luminous Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-sky-200/80 bg-gradient-to-br from-white via-sky-50/70 to-amber-50/60 p-6 shadow-md shadow-sky-900/5 dark:border-slate-700/70 dark:bg-gradient-to-br dark:from-slate-900/95 dark:via-[#111c33] dark:to-[#172033] dark:shadow-2xl dark:shadow-black/40 lg:grid lg:grid-cols-12 lg:gap-10 lg:p-10">
        <div className="flex flex-col justify-center lg:col-span-5">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-sky-200 bg-white px-3 py-1 text-xs font-semibold text-sky-700 shadow-2xs dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300">
            <Sparkles className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
            {t.heroBadge}
          </span>

          <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-slate-900 dark:text-slate-50 sm:text-4xl lg:text-[2.6rem]">
            {heroDetail?.visualization.title ?? 'East Asian Professional Go Champions (1980-2026)'}
          </h1>

          <p className="mt-3.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
            {heroDetail?.visualization.subtitle ??
              'Turn spreadsheets into luminous, animated data stories. Explore curated open datasets or bring your own CSV/XLSX and export PNG, SVG, GIF, or MP4 for free.'}
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to={`/v/${heroDetail?.visualization.slug ?? 'east-asian-go-champions-1980-2026'}`}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-sky-600/25 transition hover:from-sky-500 hover:to-blue-500 dark:from-sky-500 dark:to-blue-500 dark:shadow-sky-500/25 dark:hover:from-sky-400 dark:hover:to-blue-400"
            >
              <Play className="h-4 w-4" />
              {t.heroWatchFull}
            </Link>
            <Link
              to={`/studio/remix/${heroDetail?.visualization.slug ?? 'east-asian-go-champions-1980-2026'}`}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 shadow-2xs transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:hover:border-sky-500/60 dark:hover:bg-slate-800 dark:hover:text-sky-300"
            >
              {t.heroRemixData}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-7 grid grid-cols-3 gap-3 border-t border-sky-200/70 pt-5 text-xs text-slate-600 dark:border-slate-700/70 dark:text-slate-300">
            <div className="flex items-center gap-1.5 font-medium">
              <Layers className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
              <span>{t.heroStatTemplates}</span>
            </div>
            <div className="flex items-center gap-1.5 font-medium">
              <Lock className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{t.heroStatPrivacy}</span>
            </div>
            <div className="flex items-center gap-1.5 font-medium">
              <Download className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{t.heroStatExport}</span>
            </div>
          </div>
        </div>

        <div className="mt-8 lg:col-span-7 lg:mt-0">
          <div className="rounded-2xl bg-white p-2 shadow-lg shadow-sky-900/10 ring-1 ring-sky-100 dark:bg-slate-900/80 dark:shadow-2xl dark:shadow-black/40 dark:ring-slate-700/80">
            <CanvasStage
              template={heroTemplate}
              prepared={heroPrepared}
              config={heroConfig}
              autoPlay
              compactHeight={370}
            />
          </div>
        </div>
      </section>

      {/* Curated Showcase Gallery */}
      <section className="mt-12">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t.galleryTitle}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.gallerySubtitle}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all' as const, label: t.catAll },
              { id: 'races' as const, label: t.catRaces },
              { id: 'line-bar-pie' as const, label: t.catLineBarPie },
              { id: 'maps' as const, label: t.catMaps },
              { id: 'relationships' as const, label: t.catRelationships },
              { id: 'hierarchies' as const, label: t.catHierarchies },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  category === cat.id
                    ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/20 dark:bg-sky-500 dark:shadow-sky-500/20'
                    : 'border border-slate-200 bg-white text-slate-600 hover:border-sky-200 hover:bg-sky-50 hover:text-sky-700 dark:border-slate-700/80 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:border-sky-500/50 dark:hover:bg-slate-800 dark:hover:text-sky-300'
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
              className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md hover:shadow-sky-900/5 dark:border-slate-800 dark:bg-[#111827] dark:shadow-black/30 dark:hover:border-sky-500/50 dark:hover:bg-[#131d31]"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span className="rounded-full bg-sky-50 px-2.5 py-0.5 font-semibold text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                    {item.templateName}
                  </span>
                  <span className="tabular-nums inline-flex items-center gap-1">
                    <Eye className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                    {item.viewCount}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-bold text-slate-900 transition group-hover:text-sky-700 dark:text-slate-100 dark:group-hover:text-sky-300">
                  {item.title}
                </h3>
                {item.subtitle && <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{item.subtitle}</p>}
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 dark:border-slate-800">
                <span className="truncate text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  {item.sourceName ?? 'Curated Open Data'}
                </span>
                <div className="flex gap-2">
                  <Link
                    to={`/v/${item.slug}`}
                    className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {t.btnExplore}
                  </Link>
                  <Link
                    to={`/studio/remix/${item.slug}`}
                    className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400"
                  >
                    {t.btnRemix}
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Landing-Page-Only Inline Contact Form + Calgary Google Maps (footer-alfazen: 50:50 square cards) */}
      <section id="contact" className="mx-auto mt-12 grid max-w-4xl grid-cols-1 gap-6 md:grid-cols-2">
        <div className="flex aspect-square flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">Contact Us</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Questions, dataset suggestions, or collaboration ideas? Reach Alfazen Inc. in Calgary, Alberta.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setContactSent(true);
            }}
            className="mt-4 flex flex-1 flex-col gap-3"
          >
            <input
              type="text"
              required
              aria-label="Your name"
              placeholder="Your name"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <input
              type="email"
              required
              aria-label="Your email"
              placeholder="you@example.com"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <textarea
              required
              aria-label="Message"
              placeholder="How can we help?"
              className="w-full flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            {contactSent && (
              <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                Thanks for reaching out! You can also email us directly at info@alfazen.org.
              </p>
            )}
            <button
              type="submit"
              className="w-full rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400"
            >
              Send Message
            </button>
          </form>
        </div>

        <div className="aspect-square overflow-hidden rounded-3xl border border-slate-200/80 shadow-xs dark:border-slate-800">
          <iframe
            title="Alfazen location map — Calgary, AB"
            src="https://maps.google.com/maps?q=Calgary,+AB,+Canada&t=&z=11&ie=UTF8&iwloc=&output=embed"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="h-full w-full border-0"
          />
        </div>
      </section>
    </main>
  );
}
