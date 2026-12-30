import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { apiClient } from '../api/client';
import { CanvasStage } from '../components/CanvasStage';
import { DataStage } from '../components/studio/DataStage';
import { ExportModal } from '../components/studio/ExportModal';
import { InspectorPanel } from '../components/studio/InspectorPanel';
import { StudioTopBar } from '../components/studio/StudioTopBar';
import { useAuth } from '../contexts/AuthContext';
import { getTemplate, switchTemplatePreservingContext } from '../engine/registry';
import type { ColumnMapping, DataTable } from '../types/data';
import type { AspectRatioId, SharedTemplateConfig } from '../types/template';

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeDataTableToCsv(table: DataTable): string {
  const headers = table.columns.map((c) => c.name);
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of table.rows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h])).join(','));
  }
  return lines.join('\n');
}

function toSafeCsvFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${slug || 'dataset'}.csv`;
}

export function StudioPage() {
  const { templateSlug, vizSlug } = useParams<{ templateSlug?: string; vizSlug?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, refreshMe } = useAuth();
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

  const [activeDatasetId, setActiveDatasetId] = useState<string | null>(null);
  const [ownedVizSlug, setOwnedVizSlug] = useState<string | null>(null);
  const [dataDirty, setDataDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveBanner, setSaveBanner] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    setSaveBanner(null);

    if (vizSlug) {
      apiClient
        .getVisualization(vizSlug)
        .then((detail) => {
          if (cancelled) return;
          const tpl = getTemplate(detail.visualization.templateSlug);
          setActiveSlug(tpl.slug);
          setConfig({
            ...tpl.defaultConfig,
            ...detail.visualization.config,
            title: detail.visualization.title || (detail.visualization.config.title as string) || tpl.defaultConfig.title,
          });
          setMapping(detail.visualization.columnMapping);
          setActiveDatasetId(detail.dataset.id);
          setOwnedVizSlug(detail.isOwner ? detail.visualization.slug : null);
          setDataDirty(false);
          apiClient.recordVisit({
            eventType: 'studio_open',
            path: `/studio/remix/${vizSlug}`,
            vizSlug,
            templateSlug: tpl.slug,
          });
          return apiClient.getDatasetData(detail.dataset.id).then((loadedTable) => {
            if (!cancelled) {
              setTable(loadedTable);
              setDataDirty(false);
            }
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
      setActiveDatasetId(null);
      setOwnedVizSlug(null);
      setDataDirty(true);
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
    setDataDirty(true);
  };

  const handleSave = async (asCopy = false) => {
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(location.pathname)}`);
      return;
    }

    setSaving(true);
    setSaveBanner(null);
    try {
      let targetDatasetId = activeDatasetId;
      if (dataDirty || !targetDatasetId) {
        const csv = serializeDataTableToCsv(table);
        const file = new File([csv], toSafeCsvFilename(config.title), { type: 'text/csv' });
        const uploaded = await apiClient.uploadDataset(file);
        targetDatasetId = uploaded.dataset.id;
        setActiveDatasetId(targetDatasetId);
        setDataDirty(false);
      }

      const payload = {
        title: config.title.trim() || 'Untitled Visualization',
        subtitle: config.subtitle ?? null,
        templateSlug: activeSlug,
        datasetId: targetDatasetId,
        columnMapping: mapping,
        config: config as unknown as Record<string, unknown>,
      };

      if (ownedVizSlug && !asCopy) {
        await apiClient.updateVisualization(ownedVizSlug, payload);
        setDataDirty(false);
        await refreshMe();
        setSaveBanner({ kind: 'success', message: 'Changes saved.' });
      } else {
        const created = await apiClient.createVisualization({ ...payload, visibility: 'private' });
        setOwnedVizSlug(created.visualization.slug);
        setDataDirty(false);
        await refreshMe();
        setSaveBanner({ kind: 'success', message: 'Saved to My Library.' });
        navigate(`/studio/remix/${created.visualization.slug}`, { replace: true });
      }
    } catch (err) {
      setSaveBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to save visualization.',
      });
    } finally {
      setSaving(false);
    }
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
        onSave={() => void handleSave(false)}
        onSaveAsCopy={() => void handleSave(true)}
        saving={saving}
        isExistingOwned={Boolean(ownedVizSlug)}
      />

      {loadError && (
        <div role="alert" className="mx-4 mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
          {loadError}
        </div>
      )}

      {saveBanner && (
        <div
          role={saveBanner.kind === 'error' ? 'alert' : 'status'}
          className={`mx-4 mt-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            saveBanner.kind === 'error'
              ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-200'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200'
          }`}
        >
          {saveBanner.message}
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
