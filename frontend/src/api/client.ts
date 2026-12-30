import type {
  AdminOverviewResponse,
  AuthResponse,
  DatasetUploadResponse,
  DataTableResponse,
  HealthResponse,
  QuotaSummary,
  ShowcaseDetail,
  ShowcaseSummary,
  StoryCreatePayload,
  StoryDetailResponse,
  StorySlideInput,
  StorySummaryRecord,
  StoryUpdatePayload,
  TemplateRecord,
  UserDatasetRecord,
  VisitEventPayload,
  VisualizationCreatePayload,
  VisualizationDetailResponse,
  VisualizationSummaryRecord,
  VisualizationUpdatePayload,
} from '../types/api';

export class ApiError extends Error {
  status: number;
  quota?: QuotaSummary;

  constructor(message: string, status: number, quota?: QuotaSummary) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.quota = quota;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...init,
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let quota: QuotaSummary | undefined;
    try {
      const err = (await response.json()) as {
        detail?: string | { message?: string; detail?: string; quota?: QuotaSummary };
        quota?: QuotaSummary;
      };
      if (typeof err.detail === 'string') {
        message = err.detail;
      } else if (err.detail && typeof err.detail === 'object') {
        message = err.detail.detail ?? err.detail.message ?? message;
        if (err.detail.quota) quota = err.detail.quota;
      }
      if (err.quota) quota = err.quota;
    } catch {
      // Fallback to HTTP status message
    }
    throw new ApiError(message, response.status, quota);
  }
  return (await response.json()) as T;
}

export const apiClient = {
  getHealth(): Promise<HealthResponse> {
    return requestJson<HealthResponse>('/api/v1/health');
  },

  getAdminOverview(): Promise<AdminOverviewResponse> {
    return requestJson<AdminOverviewResponse>('/api/v1/admin/overview');
  },

  // --- Auth ---
  register(email: string, password: string, displayName: string): Promise<AuthResponse> {
    return requestJson<AuthResponse>('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, displayName }),
    });
  },

  login(email: string, password: string): Promise<AuthResponse> {
    return requestJson<AuthResponse>('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>('/api/v1/auth/logout', { method: 'POST' });
  },

  getMe(): Promise<AuthResponse> {
    return requestJson<AuthResponse>('/api/v1/auth/me');
  },

  // --- Templates & Showcases ---
  listTemplates(): Promise<TemplateRecord[]> {
    return requestJson<TemplateRecord[]>('/api/v1/templates');
  },

  listShowcases(params?: { category?: string; featured?: boolean }): Promise<ShowcaseSummary[]> {
    const query = new URLSearchParams();
    if (params?.category) query.set('category', params.category);
    if (params?.featured !== undefined) query.set('featured', String(params.featured));
    const qs = query.toString();
    return requestJson<ShowcaseSummary[]>(`/api/v1/showcases${qs ? `?${qs}` : ''}`);
  },

  getShowcase(slug: string): Promise<ShowcaseDetail> {
    return requestJson<ShowcaseDetail>(`/api/v1/showcases/${encodeURIComponent(slug)}`);
  },

  // --- Datasets ---
  getDatasetData(datasetId: string): Promise<DataTableResponse> {
    return requestJson<DataTableResponse>(`/api/v1/datasets/${encodeURIComponent(datasetId)}/data`);
  },

  parseDatasetOnServer(file: File): Promise<DataTableResponse> {
    const body = new FormData();
    body.append('file', file);
    return requestJson<DataTableResponse>('/api/v1/datasets/parse', { method: 'POST', body });
  },

  uploadDataset(file: File): Promise<DatasetUploadResponse> {
    const body = new FormData();
    body.append('file', file);
    return requestJson<DatasetUploadResponse>('/api/v1/datasets/upload', { method: 'POST', body });
  },

  listMyDatasets(): Promise<UserDatasetRecord[]> {
    return requestJson<UserDatasetRecord[]>('/api/v1/datasets/mine');
  },

  deleteDataset(datasetId: string): Promise<{ deleted: boolean; id: string }> {
    return requestJson<{ deleted: boolean; id: string }>(
      `/api/v1/datasets/${encodeURIComponent(datasetId)}`,
      { method: 'DELETE' }
    );
  },

  // --- Visualizations ---
  listMyVisualizations(): Promise<VisualizationSummaryRecord[]> {
    return requestJson<VisualizationSummaryRecord[]>('/api/v1/visualizations/mine');
  },

  createVisualization(payload: VisualizationCreatePayload): Promise<VisualizationDetailResponse> {
    return requestJson<VisualizationDetailResponse>('/api/v1/visualizations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  getVisualization(slug: string): Promise<VisualizationDetailResponse> {
    return requestJson<VisualizationDetailResponse>(
      `/api/v1/visualizations/${encodeURIComponent(slug)}`
    );
  },

  updateVisualization(
    slug: string,
    payload: VisualizationUpdatePayload
  ): Promise<VisualizationDetailResponse> {
    return requestJson<VisualizationDetailResponse>(
      `/api/v1/visualizations/${encodeURIComponent(slug)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
  },

  deleteVisualization(slug: string): Promise<{ deleted: boolean; slug: string }> {
    return requestJson<{ deleted: boolean; slug: string }>(
      `/api/v1/visualizations/${encodeURIComponent(slug)}`,
      { method: 'DELETE' }
    );
  },

  forkVisualization(slug: string): Promise<VisualizationDetailResponse> {
    return requestJson<VisualizationDetailResponse>(
      `/api/v1/visualizations/${encodeURIComponent(slug)}/fork`,
      { method: 'POST' }
    );
  },

  // --- Data Stories ---
  listPublicStories(limit?: number): Promise<StorySummaryRecord[]> {
    const qs = limit !== undefined ? `?limit=${encodeURIComponent(String(limit))}` : '';
    return requestJson<StorySummaryRecord[]>(`/api/v1/stories/public${qs}`);
  },

  listMyStories(): Promise<StorySummaryRecord[]> {
    return requestJson<StorySummaryRecord[]>('/api/v1/stories/mine');
  },

  createStory(payload: StoryCreatePayload): Promise<StoryDetailResponse> {
    return requestJson<StoryDetailResponse>('/api/v1/stories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  getStory(slug: string): Promise<StoryDetailResponse> {
    return requestJson<StoryDetailResponse>(`/api/v1/stories/${encodeURIComponent(slug)}`);
  },

  updateStory(slug: string, payload: StoryUpdatePayload): Promise<StoryDetailResponse> {
    return requestJson<StoryDetailResponse>(`/api/v1/stories/${encodeURIComponent(slug)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  deleteStory(slug: string): Promise<{ deleted: boolean; slug: string }> {
    return requestJson<{ deleted: boolean; slug: string }>(
      `/api/v1/stories/${encodeURIComponent(slug)}`,
      { method: 'DELETE' }
    );
  },

  replaceStorySlides(slug: string, slides: StorySlideInput[]): Promise<StoryDetailResponse> {
    return requestJson<StoryDetailResponse>(
      `/api/v1/stories/${encodeURIComponent(slug)}/slides`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slides }),
      }
    );
  },

  // --- Embeds ---
  getEmbedVisualization(slug: string): Promise<VisualizationDetailResponse> {
    return requestJson<VisualizationDetailResponse>(`/api/v1/embed/${encodeURIComponent(slug)}`);
  },

  getEmbedStory(slug: string): Promise<StoryDetailResponse> {
    return requestJson<StoryDetailResponse>(`/api/v1/embed/story/${encodeURIComponent(slug)}`);
  },

  async recordVisit(payload: VisitEventPayload): Promise<void> {
    try {
      await fetch('/api/v1/events/visit', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      // Telemetry failures never interrupt user experience
    }
  },
};
