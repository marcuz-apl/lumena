import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../api/client';
import { StoryEditorPage } from '../pages/StoryEditorPage';
import { StoryViewerPage } from '../pages/StoryViewerPage';
import type {
  ShowcaseSummary,
  StoryDetailResponse,
  StorySlideRecord,
  UserRecord,
  VisualizationDetailResponse,
  VisualizationSummaryRecord,
} from '../types/api';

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
      getStory: vi.fn(),
      updateStory: vi.fn(),
      replaceStorySlides: vi.fn(),
      listMyVisualizations: vi.fn(),
      listShowcases: vi.fn(),
      getDatasetData: vi.fn(),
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

function makeVizDetail(overrides: Partial<VisualizationDetailResponse> = {}): VisualizationDetailResponse {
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

function makeSlide(overrides: Partial<StorySlideRecord> = {}): StorySlideRecord {
  const viz = overrides.visualization === undefined ? makeVizDetail() : overrides.visualization;
  return {
    id: 's1',
    sortOrder: 0,
    visualizationId: 'v1',
    headline: 'Slide One Headline',
    caption: 'First slide caption text.',
    timelineT: 0.5,
    autoplay: false,
    configOverrides: {},
    inaccessible: false,
    ...overrides,
    visualization: viz,
  };
}

function makeStory(overrides: Partial<StoryDetailResponse> = {}): StoryDetailResponse {
  return {
    id: 'st1',
    slug: 'energy-shift',
    title: 'Global Energy Shift',
    description: 'From coal to solar across three decades.',
    visibility: 'public',
    allowEmbed: true,
    ownerId: 'u1',
    viewCount: 42,
    isOwner: false,
    createdAt: '2026-12-30T00:00:00Z',
    updatedAt: '2026-12-30T00:00:00Z',
    slides: [
      makeSlide({ id: 's1', sortOrder: 0, headline: 'Slide One Headline', caption: 'First caption' }),
      makeSlide({ id: 's2', sortOrder: 1, headline: 'Slide Two Headline', caption: 'Second caption' }),
    ],
    ...overrides,
  };
}

const OWNED_VIZ_LIST: VisualizationSummaryRecord[] = [
  {
    id: 'v-owned-1',
    slug: 'my-solar-race',
    title: 'My Solar Race',
    subtitle: null,
    templateSlug: 'bar-chart-race',
    templateName: 'Bar Chart Race',
    category: 'races',
    datasetId: 'd-owned-1',
    visibility: 'private',
    allowEmbed: true,
    forkedFromId: null,
    viewCount: 3,
    supportsAnimation: true,
    createdAt: '2026-12-30T00:00:00Z',
    updatedAt: '2026-12-30T00:00:00Z',
  },
];

const CURATED_SHOWCASES: ShowcaseSummary[] = [
  {
    id: 'v1',
    slug: 'go-champions',
    title: 'Go Champions',
    subtitle: 'Titles over time',
    templateSlug: 'bar-chart-race',
    templateName: 'Bar Chart Race',
    category: 'races',
    datasetId: 'd1',
    sourceName: 'Go4Go',
    isFeatured: true,
    viewCount: 100,
    supportsAnimation: true,
  },
];

function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="location">{`${loc.pathname}${loc.search}${loc.hash}`}</div>;
}

describe('Phase 2 StoryViewerPage & StoryEditorPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, '', '/');
    mockUseAuth.mockReturnValue({
      user: null,
      quota: null,
      loading: false,
      refreshMe: vi.fn().mockResolvedValue(undefined),
    });
    vi.mocked(apiClient.getDatasetData).mockResolvedValue(SAMPLE_TABLE);
  });

  afterEach(() => {
    cleanup();
  });

  it('StoryViewerPage renders slides with Prev/Next, progress dots, and ArrowRight/ArrowLeft shortcuts', async () => {
    vi.mocked(apiClient.getStory).mockResolvedValueOnce(makeStory());

    render(
      <MemoryRouter initialEntries={['/stories/energy-shift']}>
        <Routes>
          <Route path="/stories/:slug" element={<StoryViewerPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Slide One Headline' })).toBeTruthy();
    });
    expect(screen.getByText('First caption')).toBeTruthy();

    const prevBtn = screen.getByRole('button', { name: /previous slide/i }) as HTMLButtonElement;
    const nextBtn = screen.getByRole('button', { name: /next slide/i }) as HTMLButtonElement;
    expect(prevBtn.disabled).toBe(true);
    expect(nextBtn.disabled).toBe(false);

    // Click Next button
    fireEvent.click(nextBtn);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Slide Two Headline' })).toBeTruthy();
    });
    expect(nextBtn.disabled).toBe(true);
    expect(prevBtn.disabled).toBe(false);

    // ArrowLeft goes back to slide 1
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Slide One Headline' })).toBeTruthy();
    });

    // ArrowRight moves forward to slide 2
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Slide Two Headline' })).toBeTruthy();
    });

    // Progress dot selects slide 1
    fireEvent.click(screen.getByRole('tab', { name: /slide 1/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Slide One Headline' })).toBeTruthy();
    });

    // getStory called only once despite hash changes
    expect(apiClient.getStory).toHaveBeenCalledTimes(1);
    expect(apiClient.getStory).toHaveBeenCalledWith('energy-shift');
  });

  it('StoryViewerPage ignores ArrowRight/ArrowLeft when focus is inside an input', async () => {
    vi.mocked(apiClient.getStory).mockResolvedValueOnce(makeStory());

    render(
      <MemoryRouter initialEntries={['/stories/energy-shift']}>
        <input aria-label="Search box" />
        <Routes>
          <Route path="/stories/:slug" element={<StoryViewerPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Slide One Headline' })).toBeTruthy();
    });

    const input = screen.getByLabelText('Search box');
    fireEvent.keyDown(input, { key: 'ArrowRight' });
    expect(screen.getByRole('heading', { name: 'Slide One Headline' })).toBeTruthy();
  });

  it('StoryViewerPage syncs initial slide from #slide=2', async () => {
    vi.mocked(apiClient.getStory).mockResolvedValueOnce(makeStory());

    render(
      <MemoryRouter initialEntries={['/stories/energy-shift#slide=2']}>
        <Routes>
          <Route path="/stories/:slug" element={<StoryViewerPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Slide Two Headline' })).toBeTruthy();
    });
    expect(screen.getByText('Second caption')).toBeTruthy();
  });

  it('StoryViewerPage renders clean placeholder notice for inaccessible slide without crashing', async () => {
    vi.mocked(apiClient.getStory).mockResolvedValueOnce(
      makeStory({
        slides: [
          makeSlide({
            id: 's-priv',
            sortOrder: 0,
            headline: 'Restricted Insight',
            caption: 'This chart is private.',
            inaccessible: true,
            visualization: null,
          }),
        ],
      })
    );

    render(
      <MemoryRouter initialEntries={['/stories/energy-shift']}>
        <Routes>
          <Route path="/stories/:slug" element={<StoryViewerPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/This slide's visualization is private/i)).toBeTruthy();
    });
    expect(screen.getByRole('heading', { name: 'Restricted Insight' })).toBeTruthy();
  });

  it('StoryViewerPage renders empty story placeholder with Edit Slides link when isOwner is true', async () => {
    vi.mocked(apiClient.getStory).mockResolvedValueOnce(
      makeStory({ isOwner: true, slides: [] })
    );

    render(
      <MemoryRouter initialEntries={['/stories/energy-shift']}>
        <Routes>
          <Route path="/stories/:slug" element={<StoryViewerPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/no slides yet/i)).toBeTruthy();
    });
    const editLinks = screen.getAllByRole('link', { name: /Edit Slides/i });
    expect(editLinks.length).toBeGreaterThanOrEqual(1);
    expect(editLinks[0].getAttribute('href')).toBe('/stories/energy-shift/edit');
  });

  it('StoryViewerPage Share & Embed button opens ShareEmbedModal', async () => {
    vi.mocked(apiClient.getStory).mockResolvedValueOnce(makeStory({ isOwner: true }));

    render(
      <MemoryRouter initialEntries={['/stories/energy-shift']}>
        <Routes>
          <Route path="/stories/:slug" element={<StoryViewerPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Share & Embed/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Share & Embed/i }));
    expect(screen.getByRole('dialog', { name: /Share and embed Global Energy Shift/i })).toBeTruthy();
    expect(screen.getByDisplayValue(/\/stories\/energy-shift$/i)).toBeTruthy();
  });

  it('StoryViewerPage renders calm unavailable state when getStory rejects', async () => {
    vi.mocked(apiClient.getStory).mockRejectedValueOnce(new ApiError('Not found', 404));

    render(
      <MemoryRouter initialEntries={['/stories/missing-story']}>
        <Routes>
          <Route path="/stories/:slug" element={<StoryViewerPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/story not found or is private/i)).toBeTruthy();
    });
  });

  it('StoryEditorPage redirects guest to /login with next path', async () => {
    mockUseAuth.mockReturnValue({
      user: null,
      quota: null,
      loading: false,
      refreshMe: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={['/stories/energy-shift/edit']}>
        <Routes>
          <Route path="/stories/:slug/edit" element={<StoryEditorPage />} />
          <Route path="/login" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('location').textContent).toBe(
        '/login?next=%2Fstories%2Fenergy-shift%2Fedit'
      );
    });
  });

  it('StoryEditorPage shows unavailable notice when signed-in user is not the owner', async () => {
    mockUseAuth.mockReturnValue({
      user: SAMPLE_USER,
      quota: null,
      loading: false,
      refreshMe: vi.fn(),
    });
    vi.mocked(apiClient.getStory).mockResolvedValueOnce(makeStory({ isOwner: false }));
    vi.mocked(apiClient.listMyVisualizations).mockResolvedValueOnce(OWNED_VIZ_LIST);
    vi.mocked(apiClient.listShowcases).mockResolvedValueOnce(CURATED_SHOWCASES);

    render(
      <MemoryRouter initialEntries={['/stories/energy-shift/edit']}>
        <Routes>
          <Route path="/stories/:slug/edit" element={<StoryEditorPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/do not have permission to edit this story/i)).toBeTruthy();
    });
  });

  it('StoryEditorPage supports adding, editing, reordering, removing slides and saving via replaceStorySlides', async () => {
    mockUseAuth.mockReturnValue({
      user: SAMPLE_USER,
      quota: null,
      loading: false,
      refreshMe: vi.fn(),
    });
    vi.mocked(apiClient.getStory).mockResolvedValueOnce(
      makeStory({
        isOwner: true,
        slides: [
          makeSlide({
            id: 's1',
            sortOrder: 0,
            visualizationId: 'v1',
            headline: 'Initial Slide',
            caption: 'Initial caption',
            timelineT: 0.25,
            autoplay: false,
          }),
        ],
      })
    );
    vi.mocked(apiClient.listMyVisualizations).mockResolvedValueOnce(OWNED_VIZ_LIST);
    vi.mocked(apiClient.listShowcases).mockResolvedValueOnce(CURATED_SHOWCASES);
    vi.mocked(apiClient.replaceStorySlides).mockImplementationOnce(async (_slug, slides) =>
      makeStory({
        isOwner: true,
        slides: slides.map((s, idx) =>
          makeSlide({
            id: `saved-${idx}`,
            sortOrder: idx,
            visualizationId: s.visualizationId,
            headline: s.headline,
            caption: s.caption ?? null,
            timelineT: s.timelineT ?? 1,
            autoplay: s.autoplay ?? false,
          })
        ),
      })
    );

    render(
      <MemoryRouter initialEntries={['/stories/energy-shift/edit']}>
        <Routes>
          <Route path="/stories/:slug/edit" element={<StoryEditorPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('Initial Slide')).toBeTruthy();
    });

    // Add a second slide
    fireEvent.click(screen.getByRole('button', { name: /Add Slide/i }));
    const headlines = screen.getAllByLabelText(/Headline/i) as HTMLInputElement[];
    expect(headlines.length).toBe(2);

    fireEvent.change(headlines[1], { target: { value: 'Second Slide' } });
    const captions = screen.getAllByLabelText(/Caption/i) as HTMLTextAreaElement[];
    fireEvent.change(captions[1], { target: { value: 'Details on slide two' } });

    const vizSelects = screen.getAllByLabelText(/Visualization/i) as HTMLSelectElement[];
    fireEvent.change(vizSelects[1], { target: { value: 'v-owned-1' } });

    const autoplayChecks = screen.getAllByLabelText(/Autoplay/i) as HTMLInputElement[];
    fireEvent.click(autoplayChecks[1]);

    // Move second slide up so order becomes [Second Slide, Initial Slide]
    const moveUpButtons = screen.getAllByRole('button', { name: /Move Up/i });
    fireEvent.click(moveUpButtons[1]);

    // Save Slides
    fireEvent.click(screen.getByRole('button', { name: /Save Slides/i }));

    await waitFor(() => {
      expect(apiClient.replaceStorySlides).toHaveBeenCalledWith('energy-shift', [
        expect.objectContaining({
          visualizationId: 'v-owned-1',
          headline: 'Second Slide',
          caption: 'Details on slide two',
          autoplay: true,
        }),
        expect.objectContaining({
          visualizationId: 'v1',
          headline: 'Initial Slide',
          caption: 'Initial caption',
          timelineT: 0.25,
          autoplay: false,
        }),
      ]);
    });

    // Remove first slide and save again
    const removeButtons = screen.getAllByRole('button', { name: /Remove/i });
    fireEvent.click(removeButtons[0]);
    expect(screen.getAllByLabelText(/Headline/i).length).toBe(1);
  });

  it('StoryEditorPage updates story metadata via updateStory', async () => {
    mockUseAuth.mockReturnValue({
      user: SAMPLE_USER,
      quota: null,
      loading: false,
      refreshMe: vi.fn(),
    });
    vi.mocked(apiClient.getStory).mockResolvedValueOnce(makeStory({ isOwner: true }));
    vi.mocked(apiClient.listMyVisualizations).mockResolvedValueOnce(OWNED_VIZ_LIST);
    vi.mocked(apiClient.listShowcases).mockResolvedValueOnce(CURATED_SHOWCASES);
    vi.mocked(apiClient.updateStory).mockResolvedValueOnce(
      makeStory({ isOwner: true, title: 'Updated Title', visibility: 'unlisted', allowEmbed: false })
    );

    render(
      <MemoryRouter initialEntries={['/stories/energy-shift/edit']}>
        <Routes>
          <Route path="/stories/:slug/edit" element={<StoryEditorPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/Story Title/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Story Title/i), { target: { value: 'Updated Title' } });
    fireEvent.change(screen.getByLabelText(/Visibility/i), { target: { value: 'unlisted' } });
    fireEvent.click(screen.getByLabelText(/Allow embedding/i));
    fireEvent.click(screen.getByRole('button', { name: /Save Story Info/i }));

    await waitFor(() => {
      expect(apiClient.updateStory).toHaveBeenCalledWith('energy-shift', {
        title: 'Updated Title',
        description: 'From coal to solar across three decades.',
        visibility: 'unlisted',
        allowEmbed: false,
      });
    });
  });
});
