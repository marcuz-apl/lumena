import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../api/client';
import { EmbedLayout } from '../components/EmbedLayout';
import { ShareEmbedModal } from '../components/ShareEmbedModal';
import { EmbedVizPage } from '../pages/EmbedVizPage';
import { ShowcaseViewer } from '../pages/ShowcaseViewer';
import { StudioPage } from '../pages/StudioPage';
import type { UserRecord, VisualizationDetailResponse } from '../types/api';

const mockUseAuth = vi.fn();
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../api/client', async () => {
  const actual = await vi.importActual<typeof import('../api/client')>('../api/client');
  return {
    ...actual,
    apiClient: {
      ...actual.apiClient,
      getEmbedVisualization: vi.fn(),
      getEmbedStory: vi.fn(),
      getDatasetData: vi.fn(),
      getVisualization: vi.fn(),
      forkVisualization: vi.fn(),
      updateVisualization: vi.fn(),
      createVisualization: vi.fn(),
      uploadDataset: vi.fn(),
      recordVisit: vi.fn().mockResolvedValue(undefined),
    },
  };
});

beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

const SAMPLE_USER: UserRecord = {
  id: 'u1',
  email: 'alice@example.com',
  displayName: 'Alice',
  role: 'user',
  storageUsedBytes: 0,
  createdAt: '2026-12-30T00:00:00Z',
};

const SAMPLE_TABLE = {
  columns: [
    { name: 'Player', type: 'string' as const, samples: ['Lee Chang-ho'] },
    { name: 'Country', type: 'string' as const, samples: ['South Korea'] },
    { name: '1990', type: 'number' as const, samples: [1] },
    { name: '2000', type: 'number' as const, samples: [11] },
  ],
  rows: [{ Player: 'Lee Chang-ho', Country: 'South Korea', '1990': 1, '2000': 11 }],
  detectedShape: 'wide' as const,
};

function makeDetail(overrides: Partial<VisualizationDetailResponse> = {}): VisualizationDetailResponse {
  return {
    visualization: {
      id: 'v1',
      slug: 'go-champions',
      title: 'Go Champions',
      subtitle: 'Major international titles',
      templateSlug: 'bar-chart-race',
      datasetId: 'd1',
      columnMapping: { entity: 'Player', group: 'Country' },
      config: { palette: 'old-gold-navy', variant: 'horizontal-race', title: 'Go Champions' },
      thumbnailPath: null,
      isCurated: true,
      isFeatured: true,
      viewCount: 12,
      visibility: 'public',
      allowEmbed: true,
      forkedFromId: null,
      ownerId: null,
      createdAt: '2026-12-30T00:00:00Z',
      updatedAt: '2026-12-30T00:00:00Z',
      ...(overrides.visualization ?? {}),
    },
    dataset: {
      id: 'd1',
      slug: 'go-champions-ds',
      title: 'Go Champions DS',
      description: null,
      sourceName: 'Go4Go',
      sourceUrl: 'https://go4go.net',
      fileFormat: 'csv',
      byteSize: 200,
      rowCount: 1,
      columnSummary: [],
      visibility: 'curated',
      ...(overrides.dataset ?? {}),
    },
    template: {
      id: 1,
      slug: 'bar-chart-race',
      name: 'Bar Chart Race',
      category: 'races',
      description: 'Race',
      supportsAnimation: true,
      variants: [],
      defaultConfig: {},
      enabled: true,
      sortOrder: 1,
      ...(overrides.template ?? {}),
    },
    forkedFrom: overrides.forkedFrom ?? null,
    isOwner: overrides.isOwner ?? false,
  };
}

function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="location">{`${loc.pathname}${loc.search}`}</div>;
}

describe('Phase 2 ShareEmbedModal, EmbedLayout & EmbedVizPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: null,
      quota: null,
      loading: false,
      refreshMe: vi.fn().mockResolvedValue(undefined),
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('ShareEmbedModal renders share URL and builds responsive iframe snippet with aspect ratio and toggles', () => {
    render(
      <ShareEmbedModal
        isOpen={true}
        onClose={vi.fn()}
        kind="visualization"
        slug="go-champions"
        title="Go Champions"
        visibility="public"
        allowEmbed={true}
        isOwner={false}
      />
    );

    const shareInput = screen.getByDisplayValue(/\/v\/go-champions$/i) as HTMLInputElement;
    expect(shareInput).toBeTruthy();

    const snippetEl = screen.getByTestId('embed-snippet') as HTMLTextAreaElement;
    expect(snippetEl.value).toContain('<iframe');
    expect(snippetEl.value).toContain('/embed/go-champions');
    expect(snippetEl.value).toContain('padding-bottom:56.25%');

    // Switch aspect ratio to 4:3
    fireEvent.click(screen.getByRole('button', { name: '4:3' }));
    expect(snippetEl.value).toContain('padding-bottom:75%');

    // Switch aspect ratio to 1:1
    fireEvent.click(screen.getByRole('button', { name: '1:1' }));
    expect(snippetEl.value).toContain('padding-bottom:100%');

    // Switch aspect ratio to fixed
    fireEvent.click(screen.getByRole('button', { name: /fixed/i }));
    expect(snippetEl.value).toContain('height="520"');

    // Toggle controls off, watermark off, autoplay on
    fireEvent.click(screen.getByLabelText(/show playback controls/i));
    fireEvent.click(screen.getByLabelText(/show lumena watermark/i));
    fireEvent.click(screen.getByLabelText(/autoplay/i));

    expect(snippetEl.value).toContain('controls=0');
    expect(snippetEl.value).toContain('watermark=0');
    expect(snippetEl.value).toContain('autoplay=1');

    // Non-owner must NOT see visibility selector or allowEmbed checkbox
    expect(screen.queryByLabelText(/visibility/i)).toBeNull();
    expect(screen.queryByLabelText(/allow embedding/i)).toBeNull();
  });

  it('ShareEmbedModal shows visibility selector and allowEmbed checkbox only for owners and calls onUpdateSettings', async () => {
    const onUpdateSettings = vi.fn().mockResolvedValue(undefined);

    render(
      <ShareEmbedModal
        isOpen={true}
        onClose={vi.fn()}
        kind="story"
        slug="energy-shift-abc12345"
        title="Energy Shift"
        visibility="private"
        allowEmbed={true}
        isOwner={true}
        onUpdateSettings={onUpdateSettings}
      />
    );

    // Share URL uses /stories/:slug for stories
    expect(screen.getByDisplayValue(/\/stories\/energy-shift-abc12345$/i)).toBeTruthy();

    // Gentle warning when private
    expect(screen.getByText(/embeds won't load externally/i)).toBeTruthy();

    const visibilitySelect = screen.getByLabelText(/visibility/i) as HTMLSelectElement;
    fireEvent.change(visibilitySelect, { target: { value: 'unlisted' } });

    await waitFor(() => {
      expect(onUpdateSettings).toHaveBeenCalledWith({
        visibility: 'unlisted',
        allowEmbed: true,
      });
    });

    const allowEmbedCheckbox = screen.getByLabelText(/allow embedding/i) as HTMLInputElement;
    fireEvent.click(allowEmbedCheckbox);

    await waitFor(() => {
      expect(onUpdateSettings).toHaveBeenCalledWith({
        visibility: 'private',
        allowEmbed: false,
      });
    });
  });

  it('EmbedLayout renders children with watermark badge when showWatermark=true and omits it when false', () => {
    const { rerender } = render(
      <EmbedLayout showWatermark={true}>
        <div>Chart content</div>
      </EmbedLayout>
    );

    expect(screen.getByText('Chart content')).toBeTruthy();
    expect(screen.getByRole('link', { name: /powered by lumena/i })).toBeTruthy();
    expect(screen.queryByRole('navigation')).toBeNull();

    rerender(
      <EmbedLayout showWatermark={false}>
        <div>Chart content</div>
      </EmbedLayout>
    );

    expect(screen.getByText('Chart content')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /powered by lumena/i })).toBeNull();
  });

  it('EmbedVizPage renders calm unavailable notice when getEmbedVisualization rejects', async () => {
    vi.mocked(apiClient.getEmbedVisualization).mockRejectedValueOnce(new ApiError('Not found', 404));

    render(
      <MemoryRouter initialEntries={['/embed/private-chart']}>
        <Routes>
          <Route path="/embed/:slug" element={<EmbedVizPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/embedding is disabled or this item is unavailable/i)).toBeTruthy();
    });
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('ShowcaseViewer loads via getVisualization and displays Forked from attribution link', async () => {
    vi.mocked(apiClient.getVisualization).mockResolvedValueOnce(
      makeDetail({
        visualization: {
          ...makeDetail().visualization,
          slug: 'my-go-fork-1234',
          title: 'My Go Fork',
          forkedFromId: 'src-1',
        },
        forkedFrom: { id: 'src-1', slug: 'original-go-race', title: 'Original Go Race' },
      })
    );
    vi.mocked(apiClient.getDatasetData).mockResolvedValueOnce(SAMPLE_TABLE);

    render(
      <MemoryRouter initialEntries={['/v/my-go-fork-1234']}>
        <Routes>
          <Route path="/v/:slug" element={<ShowcaseViewer />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'My Go Fork' })).toBeTruthy();
    });
    expect(apiClient.getVisualization).toHaveBeenCalledWith('my-go-fork-1234');
    const attrLink = screen.getByRole('link', { name: /Original Go Race/i });
    expect(attrLink.getAttribute('href')).toBe('/v/original-go-race');
    expect(screen.getByText(/Forked from/i)).toBeTruthy();
  });

  it('ShowcaseViewer Fork button redirects guest to login and forks directly for signed-in user', async () => {
    vi.mocked(apiClient.getVisualization).mockResolvedValueOnce(makeDetail());
    vi.mocked(apiClient.getDatasetData).mockResolvedValueOnce(SAMPLE_TABLE);

    // Guest flow
    render(
      <MemoryRouter initialEntries={['/v/go-champions']}>
        <Routes>
          <Route path="/v/:slug" element={<ShowcaseViewer />} />
          <Route path="/login" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Fork$/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /^Fork$/i }));
    await waitFor(() => {
      expect(screen.getByTestId('location').textContent).toBe('/login?next=%2Fv%2Fgo-champions');
    });

    cleanup();

    // Authenticated flow
    const refreshMe = vi.fn().mockResolvedValue(undefined);
    mockUseAuth.mockReturnValue({ user: SAMPLE_USER, quota: null, loading: false, refreshMe });
    vi.mocked(apiClient.getVisualization).mockResolvedValueOnce(makeDetail());
    vi.mocked(apiClient.getDatasetData).mockResolvedValueOnce(SAMPLE_TABLE);
    vi.mocked(apiClient.forkVisualization).mockResolvedValueOnce(
      makeDetail({
        visualization: {
          ...makeDetail().visualization,
          id: 'v-fork',
          slug: 'go-champions-forked',
          title: 'Go Champions (Fork)',
        },
        isOwner: true,
      })
    );

    render(
      <MemoryRouter initialEntries={['/v/go-champions']}>
        <Routes>
          <Route path="/v/:slug" element={<ShowcaseViewer />} />
          <Route path="/studio/remix/:vizSlug" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Fork$/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /^Fork$/i }));

    await waitFor(() => {
      expect(apiClient.forkVisualization).toHaveBeenCalledWith('go-champions');
      expect(refreshMe).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('location').textContent).toBe('/studio/remix/go-champions-forked');
    });
  });

  it('ShowcaseViewer opens ShareEmbedModal when clicking Share & Embed', async () => {
    vi.mocked(apiClient.getVisualization).mockResolvedValueOnce(makeDetail({ isOwner: true }));
    vi.mocked(apiClient.getDatasetData).mockResolvedValueOnce(SAMPLE_TABLE);

    render(
      <MemoryRouter initialEntries={['/v/go-champions']}>
        <Routes>
          <Route path="/v/:slug" element={<ShowcaseViewer />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Share & Embed/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Share & Embed/i }));
    expect(screen.getByRole('dialog', { name: /Share and embed Go Champions/i })).toBeTruthy();
  });

  it('StudioPage Save redirects guest to /login with encoded current path', async () => {
    render(
      <MemoryRouter initialEntries={['/studio/bar-chart-race']}>
        <Routes>
          <Route path="/studio/:templateSlug" element={<StudioPage />} />
          <Route path="/login" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() => {
      expect(screen.getByTestId('location').textContent).toBe('/login?next=%2Fstudio%2Fbar-chart-race');
    });
  });

  it('StudioPage Save reuses existing datasetId when dataDirty is false (update for owner, create for non-owner)', async () => {
    const refreshMe = vi.fn().mockResolvedValue(undefined);
    mockUseAuth.mockReturnValue({ user: SAMPLE_USER, quota: null, loading: false, refreshMe });

    // Owner editing existing visualization
    vi.mocked(apiClient.getVisualization).mockResolvedValueOnce(
      makeDetail({
        visualization: { ...makeDetail().visualization, slug: 'my-owned-viz', title: 'My Owned Viz' },
        isOwner: true,
      })
    );
    vi.mocked(apiClient.getDatasetData).mockResolvedValueOnce(SAMPLE_TABLE);
    vi.mocked(apiClient.updateVisualization).mockResolvedValueOnce(
      makeDetail({
        visualization: { ...makeDetail().visualization, slug: 'my-owned-viz', title: 'Renamed Viz' },
        isOwner: true,
      })
    );

    render(
      <MemoryRouter initialEntries={['/studio/remix/my-owned-viz']}>
        <Routes>
          <Route path="/studio/remix/:vizSlug" element={<StudioPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect((screen.getByLabelText('Visualization title') as HTMLInputElement).value).toBe('My Owned Viz');
    });
    fireEvent.change(screen.getByLabelText('Visualization title'), { target: { value: 'Renamed Viz' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    await waitFor(() => {
      expect(apiClient.uploadDataset).not.toHaveBeenCalled();
      expect(apiClient.updateVisualization).toHaveBeenCalledWith(
        'my-owned-viz',
        expect.objectContaining({ title: 'Renamed Viz', datasetId: 'd1' })
      );
      expect(refreshMe).toHaveBeenCalledTimes(1);
    });

    cleanup();

    // Non-owner remixing curated showcase -> createVisualization without uploading dataset
    vi.mocked(apiClient.getVisualization).mockResolvedValueOnce(
      makeDetail({
        visualization: { ...makeDetail().visualization, slug: 'curated-viz', title: 'Curated Viz' },
        isOwner: false,
      })
    );
    vi.mocked(apiClient.getDatasetData).mockResolvedValueOnce(SAMPLE_TABLE);
    vi.mocked(apiClient.createVisualization).mockResolvedValueOnce(
      makeDetail({
        visualization: { ...makeDetail().visualization, slug: 'new-saved-viz', title: 'Curated Viz' },
        isOwner: true,
      })
    );

    render(
      <MemoryRouter initialEntries={['/studio/remix/curated-viz']}>
        <Routes>
          <Route path="/studio/remix/:vizSlug" element={<StudioPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect((screen.getByLabelText('Visualization title') as HTMLInputElement).value).toBe('Curated Viz');
    });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    await waitFor(() => {
      expect(apiClient.uploadDataset).not.toHaveBeenCalled();
      expect(apiClient.createVisualization).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Curated Viz', datasetId: 'd1' })
      );
    });
  });

  it('StudioPage Save uploads serialized CSV first when dataDirty is true', async () => {
    const refreshMe = vi.fn().mockResolvedValue(undefined);
    mockUseAuth.mockReturnValue({ user: SAMPLE_USER, quota: null, loading: false, refreshMe });

    vi.mocked(apiClient.getVisualization).mockResolvedValueOnce(
      makeDetail({
        visualization: { ...makeDetail().visualization, slug: 'my-owned-viz', title: 'My Owned Viz' },
        isOwner: true,
      })
    );
    vi.mocked(apiClient.getDatasetData).mockResolvedValueOnce(SAMPLE_TABLE);
    vi.mocked(apiClient.uploadDataset).mockResolvedValueOnce({
      dataset: {
        id: 'd-uploaded-2',
        slug: null,
        title: 'my-owned-viz',
        description: null,
        sourceName: null,
        sourceUrl: null,
        fileFormat: 'csv',
        byteSize: 120,
        rowCount: 1,
        columnSummary: [],
        visibility: 'private',
        referenceCount: 0,
        createdAt: '2026-12-30T00:00:00Z',
      },
      table: SAMPLE_TABLE,
      quota: {
        maxFileBytes: 52428800,
        storageUsedBytes: 120,
        maxStorageBytes: 262144000,
        visualizationsUsed: 1,
        maxVisualizations: 100,
        storiesUsed: 0,
        maxStories: 50,
      },
    });
    vi.mocked(apiClient.updateVisualization).mockResolvedValueOnce(
      makeDetail({
        visualization: {
          ...makeDetail().visualization,
          slug: 'my-owned-viz',
          title: 'My Owned Viz',
          datasetId: 'd-uploaded-2',
        },
        isOwner: true,
      })
    );

    render(
      <MemoryRouter initialEntries={['/studio/remix/my-owned-viz']}>
        <Routes>
          <Route path="/studio/remix/:vizSlug" element={<StudioPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect((screen.getByLabelText('Visualization title') as HTMLInputElement).value).toBe('My Owned Viz');
    });

    // Switch to Data tab and edit a cell -> marks dataDirty = true
    fireEvent.click(screen.getByRole('button', { name: /Data/i }));
    const firstCell = screen.getAllByRole('textbox', { name: /Cell 0-/i })[0];
    fireEvent.change(firstCell, { target: { value: 'Shin Jin-seo, "Jr"' } });

    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    await waitFor(() => {
      expect(apiClient.uploadDataset).toHaveBeenCalledTimes(1);
      expect(apiClient.updateVisualization).toHaveBeenCalledWith(
        'my-owned-viz',
        expect.objectContaining({ datasetId: 'd-uploaded-2' })
      );
    });

    const uploadedFile = vi.mocked(apiClient.uploadDataset).mock.calls[0][0];
    expect(uploadedFile.name).toMatch(/\.csv$/);
  });
});
