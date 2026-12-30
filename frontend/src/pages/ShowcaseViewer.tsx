import { ArrowLeft, ExternalLink, Eye, GitFork, Share2, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { apiClient } from '../api/client';
import { CanvasStage } from '../components/CanvasStage';
import { ShareEmbedModal } from '../components/ShareEmbedModal';
import { useAuth } from '../contexts/AuthContext';
import { getTemplate } from '../engine/registry';
import type { Visibility, VisualizationDetailResponse } from '../types/api';
import type { DataTable } from '../types/data';
import type { SharedTemplateConfig } from '../types/template';

export function ShowcaseViewer() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, refreshMe } = useAuth();
  const [detail, setDetail] = useState<VisualizationDetailResponse | null>(null);
  const [table, setTable] = useState<DataTable | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [forking, setForking] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setDetail(null);
    setTable(null);
    setError(null);
    setActionError(null);
    apiClient
      .getVisualization(slug)
      .then((res) => {
        if (cancelled) return;
        setDetail(res);
        apiClient.recordVisit({
          eventType: 'showcase_view',
          path: `/v/${slug}`,
          vizSlug: slug,
          templateSlug: res.visualization.templateSlug,
        });
        return apiClient.getDatasetData(res.dataset.id).then((tbl) => {
          if (!cancelled) setTable(tbl);
        });
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const handleFork = async () => {
    if (!slug) return;
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(location.pathname)}`);
      return;
    }
    setForking(true);
    setActionError(null);
    try {
      const forked = await apiClient.forkVisualization(slug);
      await refreshMe();
      navigate(`/studio/remix/${forked.visualization.slug}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to fork visualization.');
    } finally {
      setForking(false);
    }
  };

  const handleUpdateShareSettings = async (patch: { visibility: Visibility; allowEmbed: boolean }) => {
    if (!slug) return;
    const updated = await apiClient.updateVisualization(slug, patch);
    setDetail(updated);
  };

  const template = getTemplate(detail?.visualization.templateSlug ?? 'bar-chart-race');
  const config = useMemo<SharedTemplateConfig>(
    () => ({ ...template.defaultConfig, ...(detail?.visualization.config ?? {}) }),
    [template, detail]
  );
  const prepared = useMemo(() => {
    if (!table || !detail) {
      return template.prepareData(template.sampleData, template.autoMapColumns(template.sampleData), config);
    }
    return template.prepareData(table, detail.visualization.columnMapping, config);
  }, [template, table, detail, config]);

  if (error) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12">
        <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>
        <Link to="/" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#003057]">
          <ArrowLeft className="h-4 w-4" /> Back to Showcase
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
          <ArrowLeft className="h-4 w-4" />
          Back to Gallery
        </Link>
        <div className="flex flex-wrap items-center gap-2.5">
          {detail && (
            <span className="tabular-nums inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Eye className="h-3.5 w-3.5" />
              {detail.visualization.viewCount} views
            </span>
          )}
          {detail && (
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Share2 className="h-4 w-4" />
              Share &amp; Embed
            </button>
          )}
          <button
            type="button"
            disabled={forking || !detail}
            onClick={() => void handleFork()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-stone-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <GitFork className="h-4 w-4" />
            {forking ? 'Forking...' : 'Fork'}
          </button>
          <Link
            to={`/studio/remix/${slug}`}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400"
          >
            <Wand2 className="h-4 w-4" />
            Remix with Your Data
          </Link>
        </div>
      </div>

      {actionError && (
        <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
          {actionError}
        </div>
      )}

      <CanvasStage template={template} prepared={prepared} config={config} autoPlay aspectRatio="16:9" />

      {detail && (
        <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">{detail.visualization.title}</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{detail.visualization.subtitle}</p>
            {detail.forkedFrom && (
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <GitFork className="h-3.5 w-3.5" />
                Forked from{' '}
                <Link
                  to={`/v/${detail.forkedFrom.slug}`}
                  className="font-semibold text-sky-700 hover:underline dark:text-sky-400"
                >
                  {detail.forkedFrom.title}
                </Link>
              </p>
            )}
          </div>
          {detail.dataset.sourceUrl && (
            <a
              href={detail.dataset.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Source: {detail.dataset.sourceName}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </section>
      )}

      {detail && (
        <ShareEmbedModal
          isOpen={shareOpen}
          onClose={() => setShareOpen(false)}
          kind="visualization"
          slug={detail.visualization.slug}
          title={detail.visualization.title}
          visibility={detail.visualization.visibility ?? 'public'}
          allowEmbed={detail.visualization.allowEmbed ?? true}
          isOwner={detail.isOwner}
          onUpdateSettings={detail.isOwner ? handleUpdateShareSettings : undefined}
        />
      )}
    </main>
  );
}
