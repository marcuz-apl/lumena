import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import type { DataTable } from '../types/data';
import type { SharedTemplateConfig, TemplateDefinition } from '../types/template';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiClient', () => {
  it('fetches showcases with query parameters and handles errors cleanly', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => [
        {
          id: '1',
          slug: 'east-asian-go-champions-1980-2026',
          title: 'Go Champions',
          subtitle: null,
          templateSlug: 'bar-chart-race',
          templateName: 'Bar Chart Race',
          category: 'races',
          datasetId: 'ds-1',
          sourceName: 'Wikipedia',
          isFeatured: true,
          viewCount: 5,
          supportsAnimation: true,
        },
      ],
    });
    vi.stubGlobal('fetch', fetchMock);

    const list = await apiClient.listShowcases({ category: 'races', featured: true });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/showcases?category=races&featured=true', {
      credentials: 'same-origin',
    });
    expect(list).toHaveLength(1);
    expect(list[0].slug).toBe('east-asian-go-champions-1980-2026');

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 413,
      json: async () => ({ detail: 'File too large' }),
    });
    await expect(apiClient.getShowcase('missing')).rejects.toThrow('File too large');
  });

  it('calls health, templates, showcases without params, dataset data, parse, and swallows telemetry errors', async () => {
    const sampleTable: DataTable = {
      columns: [{ name: 'Entity', type: 'string', samples: ['Alpha'] }],
      rows: [{ Entity: 'Alpha' }],
      detectedShape: 'long',
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'ok', brandName: 'Lumena' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => [] })
      .mockResolvedValueOnce({ ok: true, json: async () => [] })
      .mockResolvedValueOnce({ ok: true, json: async () => sampleTable })
      .mockResolvedValueOnce({ ok: true, json: async () => sampleTable })
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => {
          throw new Error('invalid json');
        },
      })
      .mockRejectedValueOnce(new Error('network down'));

    vi.stubGlobal('fetch', fetchMock);

    const health = await apiClient.getHealth();
    expect(health.brandName).toBe('Lumena');
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/v1/health', { credentials: 'same-origin' });

    await apiClient.listTemplates();
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/v1/templates', { credentials: 'same-origin' });

    await apiClient.listShowcases();
    expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/v1/showcases', { credentials: 'same-origin' });

    const data = await apiClient.getDatasetData('ds/1');
    expect(data.detectedShape).toBe('long');
    expect(fetchMock).toHaveBeenNthCalledWith(4, '/api/v1/datasets/ds%2F1/data', {
      credentials: 'same-origin',
    });

    const file = new File(['a,b\n1,2'], 'sample.csv', { type: 'text/csv' });
    await apiClient.parseDatasetOnServer(file);
    const parseCall = fetchMock.mock.calls[4];
    expect(parseCall[0]).toBe('/api/v1/datasets/parse');
    expect(parseCall[1].method).toBe('POST');
    expect(parseCall[1].body).toBeInstanceOf(FormData);

    await expect(apiClient.getHealth()).rejects.toThrow('Request failed (500)');

    await expect(
      apiClient.recordVisit({ eventType: 'page_view', path: '/', referrer: 'https://example.com' })
    ).resolves.toBeUndefined();
  });

  it('exposes TemplateDefinition type contract cleanly', () => {
    const partialCheck: Pick<TemplateDefinition<unknown, SharedTemplateConfig>, 'slug' | 'category'> = {
      slug: 'bar-chart-race',
      category: 'races',
    };
    expect(partialCheck.slug).toBe('bar-chart-race');
  });
});
