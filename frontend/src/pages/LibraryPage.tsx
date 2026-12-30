import {
  BookOpen,
  Database,
  Eye,
  LayoutGrid,
  Pencil,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ApiError, apiClient } from '../api/client';
import { ShareEmbedModal } from '../components/ShareEmbedModal';
import { useAuth } from '../contexts/AuthContext';
import type {
  StorySummaryRecord,
  UserDatasetRecord,
  Visibility,
  VisualizationSummaryRecord,
} from '../types/api';

type LibraryTab = 'visualizations' | 'stories' | 'datasets';

interface ShareTarget {
  kind: 'visualization' | 'story';
  slug: string;
  title: string;
  visibility: Visibility;
  allowEmbed: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function QuotaBar({
  label,
  valueText,
  used,
  max,
}: {
  label: string;
  valueText: string;
  used: number;
  max: number;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  const barColor =
    max > 0 && used >= max
      ? 'bg-rose-500'
      : pct >= 85
        ? 'bg-amber-500'
        : 'bg-sky-600 dark:bg-sky-500';
  const textTone =
    max > 0 && used >= max
      ? 'text-rose-600 dark:text-rose-400'
      : pct >= 85
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-slate-600 dark:text-slate-300';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-700 dark:text-slate-200">{label}</span>
        <span className={`font-medium tabular-nums ${textTone}`}>{valueText}</span>
      </div>
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800"
        role="progressbar"
        aria-label={label}
        aria-valuenow={used}
        aria-valuemin={0}
        aria-valuemax={max}
      >
        <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function VisibilityPill({ visibility }: { visibility: Visibility }) {
  const styles: Record<Visibility, string> = {
    public: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
    unlisted: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60',
    private: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${styles[visibility]}`}
    >
      {visibility}
    </span>
  );
}

export function LibraryPage() {
  const { user, quota, loading: authLoading, refreshMe } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<LibraryTab>('visualizations');
  const [visualizations, setVisualizations] = useState<VisualizationSummaryRecord[]>([]);
  const [stories, setStories] = useState<StorySummaryRecord[]>([]);
  const [datasets, setDatasets] = useState<UserDatasetRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [showNewStory, setShowNewStory] = useState(false);
  const [newStoryTitle, setNewStoryTitle] = useState('');
  const [creatingStory, setCreatingStory] = useState(false);

  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null);

  const loadLibrary = useCallback(async () => {
    setDataLoading(true);
    setError(null);
    try {
      const [vizList, storyList, datasetList] = await Promise.all([
        apiClient.listMyVisualizations(),
        apiClient.listMyStories(),
        apiClient.listMyDatasets(),
      ]);
      setVisualizations(vizList);
      setStories(storyList);
      setDatasets(datasetList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load your library.');
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadLibrary();
    }
  }, [user, loadLibrary]);

  if (authLoading) {
    return (
      <main className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-6xl items-center justify-center px-4 py-16">
        <p className="text-sm text-slate-500 dark:text-slate-400">Loading your library…</p>
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/login?next=%2Flibrary" replace />;
  }

  const handleCreateStory = async (e: FormEvent) => {
    e.preventDefault();
    const title = newStoryTitle.trim();
    if (!title) return;
    setCreatingStory(true);
    setError(null);
    try {
      const created = await apiClient.createStory({ title, visibility: 'private' });
      await refreshMe();
      setNewStoryTitle('');
      setShowNewStory(false);
      navigate(`/stories/${created.slug}/edit`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create Data Story.');
    } finally {
      setCreatingStory(false);
    }
  };

  const handleDeleteViz = async (slug: string) => {
    setBusyKey(`viz:${slug}`);
    setError(null);
    try {
      await apiClient.deleteVisualization(slug);
      setVisualizations((prev) => prev.filter((item) => item.slug !== slug));
      await refreshMe();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete visualization.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteStory = async (slug: string) => {
    setBusyKey(`story:${slug}`);
    setError(null);
    try {
      await apiClient.deleteStory(slug);
      setStories((prev) => prev.filter((item) => item.slug !== slug));
      await refreshMe();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete Data Story.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteDataset = async (id: string) => {
    setBusyKey(`dataset:${id}`);
    setError(null);
    try {
      await apiClient.deleteDataset(id);
      setDatasets((prev) => prev.filter((item) => item.id !== id));
      await refreshMe();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete dataset.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateShareSettings = async (patch: { visibility: Visibility; allowEmbed: boolean }) => {
    if (!shareTarget) return;
    if (shareTarget.kind === 'visualization') {
      await apiClient.updateVisualization(shareTarget.slug, patch);
      setVisualizations((prev) =>
        prev.map((item) =>
          item.slug === shareTarget.slug ? { ...item, ...patch } : item
        )
      );
    } else {
      await apiClient.updateStory(shareTarget.slug, patch);
      setStories((prev) =>
        prev.map((item) =>
          item.slug === shareTarget.slug ? { ...item, ...patch } : item
        )
      );
    }
    setShareTarget((prev) => (prev ? { ...prev, ...patch } : null));
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            My Library
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage your saved visualizations, Data Stories, and uploaded datasets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/templates"
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-500"
          >
            <Plus className="h-3.5 w-3.5" />
            New Visualization
          </Link>
          <button
            type="button"
            onClick={() => setShowNewStory((open) => !open)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <BookOpen className="h-3.5 w-3.5" />
            New Data Story
          </button>
        </div>
      </div>

      {/* Inline New Data Story form */}
      {showNewStory && (
        <form
          onSubmit={(e) => void handleCreateStory(e)}
          className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-900/60 dark:bg-sky-950/30"
        >
          <input
            type="text"
            value={newStoryTitle}
            onChange={(e) => setNewStoryTitle(e.target.value)}
            placeholder="Story title (e.g., Q4 Energy Brief)"
            autoFocus
            required
            className="min-w-[220px] flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={creatingStory || !newStoryTitle.trim()}
            className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:opacity-60"
          >
            {creatingStory ? 'Creating…' : 'Create Story'}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowNewStory(false);
              setNewStoryTitle('');
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Error banner */}
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-rose-600 underline hover:text-rose-800 dark:text-rose-300"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Quota Meter */}
      {quota && (
        <section
          aria-label="Account Quotas"
          className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:grid-cols-3 dark:border-slate-800 dark:bg-[#111827]"
        >
          <QuotaBar
            label="Storage"
            valueText={`${formatBytes(quota.storageUsedBytes)} / ${formatBytes(quota.maxStorageBytes)}`}
            used={quota.storageUsedBytes}
            max={quota.maxStorageBytes}
          />
          <QuotaBar
            label="Visualizations"
            valueText={`${quota.visualizationsUsed} / ${quota.maxVisualizations}`}
            used={quota.visualizationsUsed}
            max={quota.maxVisualizations}
          />
          <QuotaBar
            label="Data Stories"
            valueText={`${quota.storiesUsed} / ${quota.maxStories}`}
            used={quota.storiesUsed}
            max={quota.maxStories}
          />
        </section>
      )}

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Library sections"
        className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800"
      >
        {(
          [
            { id: 'visualizations', label: 'Visualizations', count: visualizations.length, icon: LayoutGrid },
            { id: 'stories', label: 'Data Stories', count: stories.length, icon: BookOpen },
            { id: 'datasets', label: 'Datasets', count: datasets.length, icon: Database },
          ] as const
        ).map(({ id, label, count, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(id)}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                active
                  ? 'border-sky-600 text-sky-700 dark:border-sky-400 dark:text-sky-300'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {dataLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-400">
          Loading items…
        </div>
      ) : tab === 'visualizations' ? (
        visualizations.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-[#111827]">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No saved visualizations yet.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Pick a template to create your first interactive chart.
            </p>
            <Link
              to="/templates"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Browse Templates
            </Link>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-[#111827]">
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {visualizations.map((viz) => (
                <li
                  key={viz.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/v/${viz.slug}`}
                        className="truncate text-sm font-semibold text-slate-900 hover:text-sky-600 dark:text-white dark:hover:text-sky-400"
                      >
                        {viz.title}
                      </Link>
                      <VisibilityPill visibility={viz.visibility} />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <span>{viz.templateName}</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Eye className="h-3.5 w-3.5" />
                        {viz.viewCount} views
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      to={`/studio/remix/${viz.slug}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        setShareTarget({
                          kind: 'visualization',
                          slug: viz.slug,
                          title: viz.title,
                          visibility: viz.visibility,
                          allowEmbed: viz.allowEmbed,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${viz.title}`}
                      disabled={busyKey === `viz:${viz.slug}`}
                      onClick={() => void handleDeleteViz(viz.slug)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )
      ) : tab === 'stories' ? (
        stories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-[#111827]">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No Data Stories yet.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Combine saved visualizations into an ordered narrative slide deck.
            </p>
            <button
              type="button"
              onClick={() => setShowNewStory(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              <Plus className="h-3.5 w-3.5" />
              New Data Story
            </button>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-[#111827]">
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {stories.map((story) => (
                <li
                  key={story.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/stories/${story.slug}`}
                        className="truncate text-sm font-semibold text-slate-900 hover:text-sky-600 dark:text-white dark:hover:text-sky-400"
                      >
                        {story.title}
                      </Link>
                      <VisibilityPill visibility={story.visibility} />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums">
                        {story.slideCount} {story.slideCount === 1 ? 'slide' : 'slides'}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Eye className="h-3.5 w-3.5" />
                        {story.viewCount} views
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      to={`/stories/${story.slug}/edit`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Slides
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        setShareTarget({
                          kind: 'story',
                          slug: story.slug,
                          title: story.title,
                          visibility: story.visibility,
                          allowEmbed: story.allowEmbed,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${story.title}`}
                      disabled={busyKey === `story:${story.slug}`}
                      onClick={() => void handleDeleteStory(story.slug)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )
      ) : datasets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-[#111827]">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            No uploaded datasets yet.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Upload a CSV or Excel file inside Studio and save it to keep it here.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-[#111827]">
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {datasets.map((ds) => (
              <li
                key={ds.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {ds.title}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium uppercase text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {ds.fileFormat}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium tabular-nums text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-300">
                      {ds.referenceCount} {ds.referenceCount === 1 ? 'ref' : 'refs'}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    <span>{ds.rowCount.toLocaleString()} rows</span>
                    <span>{formatBytes(ds.byteSize)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label={`Delete ${ds.title}`}
                  disabled={busyKey === `dataset:${ds.id}`}
                  onClick={() => void handleDeleteDataset(ds.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {shareTarget && (
        <ShareEmbedModal
          isOpen
          onClose={() => setShareTarget(null)}
          kind={shareTarget.kind}
          slug={shareTarget.slug}
          title={shareTarget.title}
          visibility={shareTarget.visibility}
          allowEmbed={shareTarget.allowEmbed}
          isOwner
          onUpdateSettings={handleUpdateShareSettings}
        />
      )}
    </main>
  );
}
