import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiClient } from '../api/client';
import { CanvasStage } from '../components/CanvasStage';
import { DataStage } from '../components/studio/DataStage';
import { ExportModal } from '../components/studio/ExportModal';
import { InspectorPanel } from '../components/studio/InspectorPanel';
import { StudioTopBar } from '../components/studio/StudioTopBar';
import { getTemplate, switchTemplatePreservingContext } from '../engine/registry';
import type { ColumnMapping, DataTable } from '../types/data';
import type { AspectRatioId, SharedTemplateConfig } from '../types/template';

export function StudioPage() {
  const { templateSlug, vizSlug } = useParams<{ templateSlug?: string; vizSlug?: string }>();
  const initialTemplate = getTemplate(templateSlug ?? 'bar-chart-race');

  const [activeSlug, setActiveSlug] = useState(initialTemplate.slug);
  const [table, setTable] = useState<DataTable>(initialTemplate.sampleData);
  const [mapping, setMapping] = useState<ColumnMapping>(() => initialTemplate.autoMapColumns(initialTemplate.sampleData));
  const [config, setConfig] = useState<SharedTemplateConfig>(() => ({ ...initialTemplate.defaultConfig }));
  const [mode, setMode] = useState<'preview' | 'data'>('preview');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioId>('16:9');
  const [currentT, setCurrentT] = useState(1);
  const [exportOpen, setExportOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);

    if (vizSlug) {
      apiClient
        .getShowcase(vizSlug)
        .then((detail) => {
          if (cancelled) return;
          const tpl = getTemplate(detail.visualization.templateSlug);
          setActiveSlug(tpl.slug);
          setConfig({ ...tpl.defaultConfig, ...detail.visualization.config });
          setMapping(detail.visualization.columnMapping);
          apiClient.recordVisit({
            eventType: 'studio_open',
            path: `/studio/remix/${vizSlug}`,
            vizSlug,
            templateSlug: tpl.slug,
          });
          return apiClient.getDatasetData(detail.dataset.id).then((loadedTable) => {
            if (!cancelled) setTable(loadedTable);
          });
        })
        .catch((err: unknown) => {
          if (!cancelled) {
            setLoadError(err instanceof Error ? err.message : 'Unable to load visualization.');
          }
        });
    } else if (templateSlug) {
      const tpl = getTemplate(templateSlug);
      setActiveSlug(tpl.slug);
      setTable(tpl.sampleData);
      setMapping(tpl.autoMapColumns(tpl.sampleData));
      setConfig({ ...tpl.defaultConfig });
      apiClient.recordVisit({ eventType: 'studio_open', path: `/studio/${tpl.slug}`, templateSlug: tpl.slug });
    }

    return () => {
      cancelled = true;
    };
  }, [templateSlug, vizSlug]);

  const template = getTemplate(activeSlug);
  const prepared = useMemo(() => template.prepareData(table, mapping, config), [template, table, mapping, config]);

  const handleSwitchTemplate = (nextSlug: string) => {
    const switched = switchTemplatePreservingContext(nextSlug, table, config);
    setActiveSlug(switched.template.slug);
    setMapping(switched.mapping);
    setConfig(switched.config);
  };

  const handleTableChange = (nextTable: DataTable) => {
    setTable(nextTable);
    setMapping(template.autoMapColumns(nextTable));
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-[1440px] flex-col">
      <StudioTopBar
        title={config.title}
        onTitleChange={(title) => setConfig((prev) => ({ ...prev, title }))}
        mode={mode}
        onModeChange={setMode}
        templateSlug={activeSlug}
        onSwitchTemplate={handleSwitchTemplate}
        aspectRatio={aspectRatio}
        onAspectRatioChange={setAspectRatio}
        onOpenExport={() => setExportOpen(true)}
      />

      {loadError && (
        <div role="alert" className="mx-4 mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
          {loadError}
        </div>
      )}

      <div className="flex flex-1 flex-col lg:flex-row">
        <main className="flex-1 p-4 sm:p-6">
          {mode === 'preview' ? (
            <CanvasStage
              template={template}
              prepared={prepared}
              config={config}
              aspectRatio={aspectRatio}
              onTChange={setCurrentT}
              onFixData={() => setMode('data')}
            />
          ) : (
            <DataStage
              table={table}
              mapping={mapping}
              dataSchema={template.dataSchema}
              onTableChange={handleTableChange}
              onMappingChange={setMapping}
            />
          )}
        </main>

        <InspectorPanel
          variants={template.variants}
          configSchema={template.configSchema}
          config={config}
          onChange={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
        />
      </div>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        template={template}
        prepared={prepared}
        config={config}
        currentT={currentT}
        aspectRatio={aspectRatio}
      />
    </div>
  );
}
