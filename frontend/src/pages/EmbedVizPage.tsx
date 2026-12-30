import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { apiClient } from '../api/client';
import { CanvasStage } from '../components/CanvasStage';
import { EmbedLayout } from '../components/EmbedLayout';
import { getTemplate } from '../engine/registry';
import type { VisualizationDetailResponse } from '../types/api';
import type { DataTable } from '../types/data';
import type { SharedTemplateConfig } from '../types/template';

export function EmbedVizPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();

  const showControls = searchParams.get('controls') !== '0';
  const showWatermark = searchParams.get('watermark') !== '0';
  const autoPlay = searchParams.get('autoplay') === '1';
  const tParam = searchParams.get('t');
  const parsedT = useMemo(() => {
    if (tParam === null) return undefined;
    const n = Number(tParam);
    if (!Number.isFinite(n)) return undefined;
    return Math.max(0, Math.min(1, n));
  }, [tParam]);

  const [detail, setDetail] = useState<VisualizationDetailResponse | null>(null);
  const [table, setTable] = useState<DataTable | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setDetail(null);
    setTable(null);
    setUnavailable(false);

    apiClient
      .getEmbedVisualization(slug)
      .then((res) => {
        if (cancelled) return;
        setDetail(res);
        return apiClient.getDatasetData(res.dataset.id).then((tbl) => {
          if (!cancelled) setTable(tbl);
        });
      })
      .catch(() => {
        if (!cancelled) setUnavailable(true);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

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
      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-center">
        {detail && (
          <CanvasStage
            template={template}
            prepared={prepared}
            config={config}
            autoPlay={autoPlay}
            showPlaybackBar={showControls}
            externalT={!autoPlay ? parsedT : undefined}
            aspectRatio="16:9"
          />
        )}
      </div>
    </EmbedLayout>
  );
}
