import type {
  AdminOverviewResponse,
  DataTableResponse,
  HealthResponse,
  ShowcaseDetail,
  ShowcaseSummary,
  TemplateRecord,
  VisitEventPayload,
} from '../types/api';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const err = (await response.json()) as { detail?: string };
      if (err.detail) message = err.detail;
    } catch {
      // Fallback to HTTP status message
    }
    throw new Error(message);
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

  getDatasetData(datasetId: string): Promise<DataTableResponse> {
    return requestJson<DataTableResponse>(`/api/v1/datasets/${encodeURIComponent(datasetId)}/data`);
  },

  parseDatasetOnServer(file: File): Promise<DataTableResponse> {
    const body = new FormData();
    body.append('file', file);
    return requestJson<DataTableResponse>('/api/v1/datasets/parse', { method: 'POST', body });
  },

  async recordVisit(payload: VisitEventPayload): Promise<void> {
    try {
      await fetch('/api/v1/events/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      // Telemetry failures never interrupt user experience
    }
  },
};
