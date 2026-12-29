import type { ColumnMapping, ColumnMeta, DataTable } from './data';
import type { CategoryId } from './template';

export interface HealthResponse {
  status: string;
  brandName: string;
  version: string;
  dbDialect: 'sqlite' | 'postgresql' | 'mariadb';
  maxGuestUploadMb: number;
  maxUserUploadMb: number;
}

export interface TemplateRecord {
  id: number;
  slug: string;
  name: string;
  category: CategoryId;
  description: string;
  supportsAnimation: boolean;
  variants: { id: string; label: string }[];
  defaultConfig: Record<string, unknown>;
  enabled: boolean;
  sortOrder: number;
}

export interface ShowcaseSummary {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  templateSlug: string;
  templateName: string;
  category: CategoryId;
  datasetId: string;
  sourceName: string | null;
  isFeatured: boolean;
  viewCount: number;
  supportsAnimation: boolean;
}

export interface DatasetRecord {
  id: string;
  slug: string | null;
  title: string;
  description: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  fileFormat: string;
  byteSize: number;
  rowCount: number;
  columnSummary: ColumnMeta[];
  visibility: string;
}

export interface VisualizationRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  templateSlug: string;
  datasetId: string;
  columnMapping: ColumnMapping;
  config: Record<string, unknown>;
  thumbnailPath: string | null;
  isCurated: boolean;
  isFeatured: boolean;
  viewCount: number;
  createdAt: string;
}

export interface ShowcaseDetail {
  visualization: VisualizationRecord;
  dataset: DatasetRecord;
  template: TemplateRecord;
}

export type VisitEventType = 'page_view' | 'showcase_view' | 'studio_open' | 'export_completed';

export interface VisitEventPayload {
  eventType: VisitEventType;
  path: string;
  vizSlug?: string;
  templateSlug?: string;
  referrer?: string;
}

export type DataTableResponse = DataTable;

export interface AdminOverviewResponse {
  readOnly: boolean;
  brandName: string;
  version: string;
  dbDialect: 'sqlite' | 'postgresql' | 'mariadb';
  maxGuestUploadMb: number;
  maxUserUploadMb: number;
  counts: {
    templates: number;
    showcases: number;
    datasets: number;
    visitLogs: number;
    totalViews: number;
  };
  eventsByType: Record<string, number>;
  templates: {
    slug: string;
    name: string;
    category: string;
    enabled: boolean;
    supportsAnimation: boolean;
    sortOrder: number;
  }[];
  showcases: {
    slug: string;
    title: string;
    templateSlug: string;
    isFeatured: boolean;
    viewCount: number;
    sourceName: string | null;
  }[];
  recentVisits: {
    id: number;
    eventType: string;
    path: string;
    vizSlug: string | null;
    templateSlug: string | null;
    sessionHashShort: string | null;
    createdAt: string;
  }[];
}
