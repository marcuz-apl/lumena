import { ArrowDown, ArrowLeft, ArrowUp, ExternalLink, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { apiClient } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import type {
  ShowcaseSummary,
  StoryDetailResponse,
  Visibility,
  VisualizationSummaryRecord,
} from '../types/api';

interface SlideDraft {
  localId: string;
  visualizationId: string;
  headline: string;
  caption: string;
  timelineT: number;
  autoplay: boolean;
  configOverrides: Record<string, unknown>;
}

let draftCounter = 0;
function nextLocalId(): string {
  draftCounter += 1;
  return `draft-${draftCounter}`;
}

export function StoryEditorPage() {
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();

  const [story, setStory] = useState<StoryDetailResponse | null>(null);
  const [myVizs, setMyVizs] = useState<VisualizationSummaryRecord[]>([]);
  const [showcases, setShowcases] = useState<ShowcaseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Story metadata form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [allowEmbed, setAllowEmbed] = useState(true);
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaStatus, setMetaStatus] = useState<string | null>(null);

  // Slides builder state
  const [slides, setSlides] = useState<SlideDraft[]>([]);
  const [savingSlides, setSavingSlides] = useState(false);
  const [slidesStatus, setSlidesStatus] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !user || !slug) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    Promise.all([
      apiClient.getStory(slug),
      apiClient.listMyVisualizations(),
      apiClient.listShowcases(),
    ])
      .then(([storyRes, ownedRes, showcaseRes]) => {
        if (cancelled) return;
        setStory(storyRes);
        setTitle(storyRes.title);
        setDescription(storyRes.description ?? '');
        setVisibility(storyRes.visibility);
        setAllowEmbed(storyRes.allowEmbed);
        setSlides(
          storyRes.slides.map((s) => ({
            localId: s.id,
            visualizationId: s.visualizationId,
            headline: s.headline,
            caption: s.caption ?? '',
            timelineT: s.timelineT,
            autoplay: s.autoplay,
            configOverrides: s.configOverrides ?? {},
          }))
        );
        setMyVizs(ownedRes);
        setShowcases(showcaseRes);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load story');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, user, slug]);

  if (!authLoading && !user) {
    const nextPath = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(nextPath)}`} replace />;
  }

  if (authLoading || loading) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-12">
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
      </main>
    );
  }

  if (loadError || !story) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {loadError ?? 'Story not found'}
          </h1>
          <Link
            to="/library"
            className="mt-6 inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-500"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to My Library
          </Link>
        </div>
      </main>
    );
  }

  if (!story.isOwner) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            You do not have permission to edit this story.
          </h1>
          <Link
            to={`/stories/${story.slug}`}
            className="mt-6 inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-500"
          >
            View Story
          </Link>
        </div>
      </main>
    );
  }

  const defaultVizId = myVizs[0]?.id ?? showcases[0]?.id ?? '';

  const handleSaveMeta = async () => {
    setSavingMeta(true);
    setMetaStatus(null);
    setActionError(null);
    try {
      const updated = await apiClient.updateStory(story.slug, {
        title: title.trim() || story.title,
        description: description.trim() || null,
        visibility,
        allowEmbed,
      });
      setStory(updated);
      setMetaStatus('Story info saved.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update story');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleAddSlide = () => {
    setSlides((prev) => [
      ...prev,
      {
        localId: nextLocalId(),
        visualizationId: defaultVizId,
        headline: `Slide ${prev.length + 1}`,
        caption: '',
        timelineT: 1,
        autoplay: false,
        configOverrides: {},
      },
    ]);
    setSlidesStatus(null);
  };

  const updateSlide = (localId: string, patch: Partial<SlideDraft>) => {
    setSlides((prev) => prev.map((s) => (s.localId === localId ? { ...s, ...patch } : s)));
    setSlidesStatus(null);
  };

  const moveSlide = (idx: number, direction: -1 | 1) => {
    const nextIdx = idx + direction;
    setSlides((prev) => {
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
    setSlidesStatus(null);
  };

  const removeSlide = (localId: string) => {
    setSlides((prev) => prev.filter((s) => s.localId !== localId));
    setSlidesStatus(null);
  };

  const handleSaveSlides = async () => {
    setSavingSlides(true);
    setSlidesStatus(null);
    setActionError(null);
    try {
      const updated = await apiClient.replaceStorySlides(
        story.slug,
        slides.map((s) => ({
          visualizationId: s.visualizationId,
          headline: s.headline.trim() || 'Untitled Slide',
          caption: s.caption.trim() || null,
          timelineT: Math.max(0, Math.min(1, s.timelineT)),
          autoplay: s.autoplay,
          configOverrides: s.configOverrides,
        }))
      );
      setStory(updated);
      setSlides(
        updated.slides.map((s) => ({
          localId: s.id,
          visualizationId: s.visualizationId,
          headline: s.headline,
          caption: s.caption ?? '',
          timelineT: s.timelineT,
          autoplay: s.autoplay,
          configOverrides: s.configOverrides ?? {},
        }))
      );
      setSlidesStatus('Slides saved.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save slides');
    } finally {
      setSavingSlides(false);
    }
  };

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/library"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to My Library
          </Link>
          <h1 className="mt-1 font-serif text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Edit Data Story
          </h1>
        </div>

        <Link
          to={`/stories/${story.slug}`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ExternalLink className="h-4 w-4" />
          View Story
        </Link>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {actionError}
        </div>
      )}

      {/* Story Metadata Card */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Story Info
          </h2>
          {metaStatus && (
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {metaStatus}
            </span>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="story-title-input"
              className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Story Title
            </label>
            <input
              id="story-title-input"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setMetaStatus(null);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="story-visibility-select"
              className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Visibility
            </label>
            <select
              id="story-visibility-select"
              value={visibility}
              onChange={(e) => {
                setVisibility(e.target.value as Visibility);
                setMetaStatus(null);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="private">Private (only you)</option>
              <option value="unlisted">Unlisted (anyone with link)</option>
              <option value="public">Public</option>
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="story-description-input"
            className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            Description
          </label>
          <textarea
            id="story-description-input"
            rows={2}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setMetaStatus(null);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={allowEmbed}
              onChange={(e) => {
                setAllowEmbed(e.target.checked);
                setMetaStatus(null);
              }}
              className="h-4 w-4 rounded border-slate-300 accent-sky-600"
            />
            Allow embedding
          </label>

          <button
            type="button"
            onClick={() => void handleSaveMeta()}
            disabled={savingMeta}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-500 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            Save Story Info
          </button>
        </div>
      </section>

      {/* Slides Builder */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Slides ({slides.length})
            </h2>
            {slidesStatus && (
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                {slidesStatus}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAddSlide}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              Add Slide
            </button>
            <button
              type="button"
              onClick={() => void handleSaveSlides()}
              disabled={savingSlides}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-500 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              Save Slides
            </button>
          </div>
        </div>

        {slides.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
            No slides yet. Click &ldquo;Add Slide&rdquo; to start building your story.
          </div>
        ) : (
          <div className="space-y-4">
            {slides.map((slide, idx) => (
              <article
                key={slide.localId}
                className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase tabular-nums dark:text-slate-400">
                    Slide {idx + 1}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => moveSlide(idx, -1)}
                      disabled={idx === 0}
                      aria-label={`Move Up slide ${idx + 1}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                      Move Up
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSlide(idx, 1)}
                      disabled={idx === slides.length - 1}
                      aria-label={`Move Down slide ${idx + 1}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                      Move Down
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSlide(slide.localId)}
                      aria-label={`Remove slide ${idx + 1}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label
                      htmlFor={`slide-viz-${slide.localId}`}
                      className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      Visualization
                    </label>
                    <select
                      id={`slide-viz-${slide.localId}`}
                      value={slide.visualizationId}
                      onChange={(e) =>
                        updateSlide(slide.localId, { visualizationId: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {myVizs.length > 0 && (
                        <optgroup label="My Visualizations">
                          {myVizs.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.title}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {showcases.length > 0 && (
                        <optgroup label="Curated Showcases">
                          {showcases.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.title}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor={`slide-headline-${slide.localId}`}
                      className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      Headline
                    </label>
                    <input
                      id={`slide-headline-${slide.localId}`}
                      type="text"
                      value={slide.headline}
                      onChange={(e) => updateSlide(slide.localId, { headline: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor={`slide-caption-${slide.localId}`}
                    className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Caption
                  </label>
                  <textarea
                    id={`slide-caption-${slide.localId}`}
                    rows={2}
                    value={slide.caption}
                    onChange={(e) => updateSlide(slide.localId, { caption: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-6">
                  <div className="flex min-w-[220px] flex-1 items-center gap-3">
                    <label
                      htmlFor={`slide-t-${slide.localId}`}
                      className="text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      Timeline t
                    </label>
                    <input
                      id={`slide-t-${slide.localId}`}
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={slide.timelineT}
                      onChange={(e) =>
                        updateSlide(slide.localId, { timelineT: Number(e.target.value) })
                      }
                      className="flex-1 accent-sky-600"
                    />
                    <span className="w-10 text-right text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                      {slide.timelineT.toFixed(2)}
                    </span>
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={slide.autoplay}
                      onChange={(e) =>
                        updateSlide(slide.localId, { autoplay: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-slate-300 accent-sky-600"
                    />
                    Autoplay
                  </label>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
