import { ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import { apiClient } from '../api/client';
import { CanvasStage } from '../components/CanvasStage';
import { EmbedLayout } from '../components/EmbedLayout';
import { getTemplate } from '../engine/registry';
import type { StoryDetailResponse } from '../types/api';
import type { DataTable } from '../types/data';
import type { SharedTemplateConfig } from '../types/template';

function parseSlideHash(hash: string, maxSlides: number): number {
  const match = hash.match(/^#slide=(\d+)$/);
  if (!match) return 0;
  const idx = Number(match[1]) - 1;
  if (!Number.isFinite(idx) || idx < 0) return 0;
  return maxSlides > 0 ? Math.min(idx, maxSlides - 1) : 0;
}

export function EmbedStoryPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();

  const showControls = searchParams.get('controls') !== '0';
  const showWatermark = searchParams.get('watermark') !== '0';

  const datasetCacheRef = useRef<Map<string, DataTable>>(new Map());
  const [story, setStory] = useState<StoryDetailResponse | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeTable, setActiveTable] = useState<DataTable | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setStory(null);
    setActiveTable(null);
    setUnavailable(false);

    apiClient
      .getEmbedStory(slug)
      .then((res) => {
        if (cancelled) return;
        setStory(res);
        setActiveIndex(parseSlideHash(window.location.hash, res.slides.length));
      })
      .catch(() => {
        if (!cancelled) setUnavailable(true);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (!story) return;
    setActiveIndex(parseSlideHash(location.hash, story.slides.length));
  }, [location.hash, story]);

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

  const goToSlide = (nextIdx: number) => {
    if (!story || story.slides.length === 0) return;
    const bounded = Math.max(0, Math.min(story.slides.length - 1, nextIdx));
    setActiveIndex(bounded);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `#slide=${bounded + 1}`);
    }
  };

  if (unavailable) {
    return (
      <EmbedLayout showWatermark={showWatermark}>
        <div className="flex flex-1 items-center justify-center p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-slate-200 bg-slate-50 px-6 py-8 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Embedding is disabled or this item is unavailable.
            </p>
          </div>
        </div>
      </EmbedLayout>
    );
  }

  return (
    <EmbedLayout showWatermark={showWatermark}>
      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-3">
        {story && story.slides.length === 0 && (
          <div className="flex flex-1 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 p-8 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            This story has no slides yet.
          </div>
        )}

        {story && activeSlide && (
          <>
            <header className="px-1">
              <h1 className="text-base font-bold text-slate-900 sm:text-lg dark:text-slate-100">
                {activeSlide.headline}
              </h1>
              {activeSlide.caption && (
                <p className="mt-0.5 text-xs text-slate-600 sm:text-sm dark:text-slate-400">
                  {activeSlide.caption}
                </p>
              )}
            </header>

            <div className="flex-1">
              {activeSlide.inaccessible || !vizDetail ? (
                <div className="flex min-h-[280px] flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center dark:border-slate-800 dark:bg-slate-900">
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
                  showPlaybackBar={showControls}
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
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </button>

                <div className="flex items-center gap-1.5" role="tablist" aria-label="Story slides">
                  {story.slides.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      aria-selected={idx === activeIndex}
                      aria-label={`Slide ${idx + 1}: ${slide.headline}`}
                      onClick={() => goToSlide(idx)}
                      className={`h-2 rounded-full transition-all ${
                        idx === activeIndex
                          ? 'w-6 bg-sky-600 dark:bg-sky-400'
                          : 'w-2 bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-500'
                      }`}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => goToSlide(activeIndex + 1)}
                  disabled={activeIndex === story.slides.length - 1}
                  aria-label="Next slide"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </EmbedLayout>
  );
}
