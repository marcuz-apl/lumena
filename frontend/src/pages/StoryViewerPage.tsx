import { ArrowLeft, ChevronLeft, ChevronRight, Lock, Pencil, Share2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { apiClient } from '../api/client';
import { CanvasStage } from '../components/CanvasStage';
import { ShareEmbedModal } from '../components/ShareEmbedModal';
import { getTemplate } from '../engine/registry';
import type { StoryDetailResponse, Visibility } from '../types/api';
import type { DataTable } from '../types/data';
import type { SharedTemplateConfig } from '../types/template';

function parseSlideHash(hash: string, maxSlides: number): number {
  const match = hash.match(/^#slide=(\d+)$/);
  if (!match) return 0;
  const idx = Number(match[1]) - 1;
  if (!Number.isFinite(idx) || idx < 0) return 0;
  return maxSlides > 0 ? Math.min(idx, maxSlides - 1) : 0;
}

export function StoryViewerPage() {
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();

  const datasetCacheRef = useRef<Map<string, DataTable>>(new Map());
  const storyLengthRef = useRef(0);
  const locationHashRef = useRef(location.hash);
  locationHashRef.current = location.hash;
  const [story, setStory] = useState<StoryDetailResponse | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeTable, setActiveTable] = useState<DataTable | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  // Fetch story once per slug (never include location.hash here)
  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setStory(null);
    setActiveTable(null);
    setUnavailable(false);

    apiClient
      .getStory(slug)
      .then((res) => {
        if (cancelled) return;
        storyLengthRef.current = res.slides.length;
        setStory(res);
        setActiveIndex(parseSlideHash(locationHashRef.current || window.location.hash, res.slides.length));
      })
      .catch(() => {
        if (!cancelled) setUnavailable(true);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Sync location.hash (#slide=N) to activeIndex without resetting on metadata updates
  useEffect(() => {
    if (storyLengthRef.current === 0) return;
    setActiveIndex(parseSlideHash(location.hash, storyLengthRef.current));
  }, [location.hash]);

  const goToSlide = useCallback(
    (nextIdx: number) => {
      if (!story || story.slides.length === 0) return;
      const bounded = Math.max(0, Math.min(story.slides.length - 1, nextIdx));
      setActiveIndex(bounded);
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', `#slide=${bounded + 1}`);
      }
    },
    [story]
  );

  // Keyboard shortcuts (ArrowRight / ArrowLeft), ignoring form controls
  useEffect(() => {
    if (!story || story.slides.length <= 1) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          return;
        }
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToSlide(activeIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToSlide(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [story, activeIndex, goToSlide]);

  const activeSlide = story?.slides[activeIndex] ?? null;

  useEffect(() => {
    if (!activeSlide || activeSlide.inaccessible || !activeSlide.visualization) {
      setActiveTable(null);
      return;
    }

    const datasetId = activeSlide.visualization.dataset.id;
    const cached = datasetCacheRef.current.get(datasetId);
    if (cached) {
      setActiveTable(cached);
      return;
    }

    let cancelled = false;
    setActiveTable(null);
    apiClient
      .getDatasetData(datasetId)
      .then((tbl) => {
        datasetCacheRef.current.set(datasetId, tbl);
        if (!cancelled) setActiveTable(tbl);
      })
      .catch(() => {
        if (!cancelled) setActiveTable(null);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSlide]);

  const vizDetail = activeSlide?.visualization ?? null;
  const template = getTemplate(vizDetail?.visualization.templateSlug ?? 'bar-chart-race');
  const config = useMemo<SharedTemplateConfig>(
    () => ({
      ...template.defaultConfig,
      ...(vizDetail?.visualization.config ?? {}),
      ...(activeSlide?.configOverrides ?? {}),
    }),
    [template, vizDetail, activeSlide]
  );

  const prepared = useMemo(() => {
    if (!activeTable || !vizDetail) {
      return template.prepareData(template.sampleData, template.autoMapColumns(template.sampleData), config);
    }
    return template.prepareData(activeTable, vizDetail.visualization.columnMapping, config);
  }, [template, activeTable, vizDetail, config]);

  const handleUpdateSettings = async (patch: { visibility: Visibility; allowEmbed: boolean }) => {
    if (!story) return;
    const updated = await apiClient.updateStory(story.slug, patch);
    setStory(updated);
  };

  if (unavailable) {
    return (
      <main className="mx-auto max-w-4xl px-6 py-16 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Story not found or is private
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            This data story may have been removed or restricted by its owner.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-500"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Showcase
          </Link>
        </div>
      </main>
    );
  }

  if (!story) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-12">
        <div className="h-[460px] animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Showcase
          </Link>
          <h1 className="font-serif text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {story.title}
          </h1>
          {story.description && (
            <p className="max-w-3xl text-sm text-slate-600 dark:text-slate-400">
              {story.description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {story.isOwner && (
            <Link
              to={`/stories/${story.slug}/edit`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Pencil className="h-4 w-4" />
              Edit Slides
            </Link>
          )}
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Share2 className="h-4 w-4" />
            Share &amp; Embed
          </button>
        </div>
      </div>

      {story.slides.length === 0 ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center dark:border-slate-700 dark:bg-slate-900/60">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            This story has no slides yet.
          </p>
          {story.isOwner && (
            <Link
              to={`/stories/${story.slug}/edit`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-500"
            >
              <Pencil className="h-4 w-4" />
              Edit Slides
            </Link>
          )}
        </div>
      ) : (
        activeSlide && (
          <section className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                    {activeSlide.headline}
                  </h2>
                  {activeSlide.caption && (
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                      {activeSlide.caption}
                    </p>
                  )}
                </div>
                <span className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                  Slide {activeIndex + 1} of {story.slides.length}
                </span>
              </div>

              {activeSlide.inaccessible || !vizDetail ? (
                <div className="flex min-h-[320px] flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-8 text-center dark:border-slate-800 dark:bg-slate-950/40">
                  <Lock className="h-6 w-6 text-slate-400" />
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    This slide&apos;s visualization is private
                  </p>
                </div>
              ) : (
                <CanvasStage
                  key={`${activeSlide.id}-${activeSlide.timelineT}`}
                  template={template}
                  prepared={prepared}
                  config={config}
                  autoPlay={activeSlide.autoplay}
                  showPlaybackBar={true}
                  externalT={activeSlide.autoplay ? undefined : activeSlide.timelineT}
                  aspectRatio="16:9"
                />
              )}
            </div>

            {story.slides.length > 1 && (
              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => goToSlide(activeIndex - 1)}
                  disabled={activeIndex === 0}
                  aria-label="Previous slide"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </button>

                <div className="flex items-center gap-2" role="tablist" aria-label="Story slides">
                  {story.slides.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      aria-selected={idx === activeIndex}
                      aria-label={`Slide ${idx + 1}: ${slide.headline}`}
                      onClick={() => goToSlide(idx)}
                      className={`h-2.5 rounded-full transition-all ${
                        idx === activeIndex
                          ? 'w-7 bg-sky-600 dark:bg-sky-400'
                          : 'w-2.5 bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-500'
                      }`}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => goToSlide(activeIndex + 1)}
                  disabled={activeIndex === story.slides.length - 1}
                  aria-label="Next slide"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </section>
        )
      )}

      <ShareEmbedModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        kind="story"
        slug={story.slug}
        title={story.title}
        visibility={story.visibility}
        allowEmbed={story.allowEmbed}
        isOwner={story.isOwner}
        onUpdateSettings={story.isOwner ? handleUpdateSettings : undefined}
      />
    </main>
  );
}
