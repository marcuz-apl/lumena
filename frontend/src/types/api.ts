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

export type Visibility = 'private' | 'unlisted' | 'public';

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
  visibility?: Visibility;
  allowEmbed?: boolean;
  forkedFromId?: string | null;
  ownerId?: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface UserRecord {
  id: string;
  email: string;
  displayName: string;
  role: string;
  storageUsedBytes: number;
  createdAt: string;
}

export interface QuotaSummary {
  maxFileBytes: number;
  storageUsedBytes: number;
  maxStorageBytes: number;
  visualizationsUsed: number;
  maxVisualizations: number;
  storiesUsed: number;
  maxStories: number;
}

export interface AuthResponse {
  user: UserRecord;
  quota: QuotaSummary;
}

export interface UserDatasetRecord extends DatasetRecord {
  referenceCount: number;
  createdAt: string;
}

export interface DatasetUploadResponse {
  dataset: UserDatasetRecord;
  table: DataTable;
  quota: QuotaSummary;
}

export interface ForkedFromRecord {
  id: string;
  slug: string;
  title: string;
}

export interface VisualizationSummaryRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  templateSlug: string;
  templateName: string;
  category: CategoryId;
  datasetId: string;
  visibility: Visibility;
  allowEmbed: boolean;
  forkedFromId: string | null;
  viewCount: number;
  supportsAnimation: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VisualizationDetailResponse {
  visualization: VisualizationRecord;
  dataset: DatasetRecord;
  template: TemplateRecord;
  forkedFrom: ForkedFromRecord | null;
  isOwner: boolean;
}

export interface VisualizationCreatePayload {
  title: string;
  subtitle?: string | null;
  templateSlug: string;
  datasetId: string;
  columnMapping: ColumnMapping;
  config: Record<string, unknown>;
  visibility?: Visibility;
  allowEmbed?: boolean;
}

export interface VisualizationUpdatePayload {
  title?: string;
  subtitle?: string | null;
  templateSlug?: string;
  datasetId?: string;
  columnMapping?: ColumnMapping;
  config?: Record<string, unknown>;
  visibility?: Visibility;
  allowEmbed?: boolean;
}

export interface StorySummaryRecord {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  visibility: Visibility;
  allowEmbed: boolean;
  ownerId: string;
  viewCount: number;
  slideCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface StorySlideInput {
  visualizationId: string;
  headline: string;
  caption?: string | null;
  timelineT?: number;
  autoplay?: boolean;
  configOverrides?: Record<string, unknown>;
}

export interface StorySlideRecord {
  id: string;
  sortOrder: number;
  visualizationId: string;
  headline: string;
  caption: string | null;
  timelineT: number;
  autoplay: boolean;
  configOverrides: Record<string, unknown>;
  inaccessible: boolean;
  visualization: VisualizationDetailResponse | null;
}

export interface StoryDetailResponse {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  visibility: Visibility;
  allowEmbed: boolean;
  ownerId: string;
  viewCount: number;
  isOwner: boolean;
  createdAt: string;
  updatedAt: string;
  slides: StorySlideRecord[];
}

export interface StoryCreatePayload {
  title: string;
  description?: string | null;
  visibility?: Visibility;
  allowEmbed?: boolean;
}

export interface StoryUpdatePayload {
  title?: string;
  description?: string | null;
  visibility?: Visibility;
  allowEmbed?: boolean;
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
