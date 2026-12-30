import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CanvasStage } from '../components/CanvasStage';
import { Navbar } from '../components/Navbar';
import { barChartRaceTemplate } from '../engine/templates/bar-chart-race';
import { treemapHierarchyTemplate } from '../engine/templates/treemap-hierarchy';
import { ShowcaseHome } from '../pages/ShowcaseHome';
import { ShowcaseViewer } from '../pages/ShowcaseViewer';
import { TemplatePicker } from '../pages/TemplatePicker';

beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

vi.mock('../api/client', () => ({
  apiClient: {
    listShowcases: vi.fn().mockResolvedValue([
      {
        id: 'v1',
        slug: 'east-asian-go-champions-1980-2026',
        title: 'East Asian Professional Go Champions (1980-2026)',
        subtitle: 'Major international titles',
        templateSlug: 'bar-chart-race',
        templateName: 'Bar Chart Race',
        category: 'races',
        datasetId: 'd1',
        sourceName: 'Wikipedia / Go4Go',
        isFeatured: true,
        viewCount: 12,
        supportsAnimation: true,
      },
      {
        id: 'v2',
        slug: 'world-gdp-by-region-and-country',
        title: 'World GDP by Region & Country',
        subtitle: 'Nominal GDP',
        templateSlug: 'treemap-hierarchy',
        templateName: 'Treemap & Packed Circles',
        category: 'hierarchies',
        datasetId: 'd2',
        sourceName: 'IMF',
        isFeatured: false,
        viewCount: 4,
        supportsAnimation: false,
      },
    ]),
    getVisualization: vi.fn().mockResolvedValue({
      visualization: {
        id: 'v1',
        slug: 'east-asian-go-champions-1980-2026',
        title: 'East Asian Professional Go Champions (1980-2026)',
        subtitle: 'Major international titles',
        templateSlug: 'bar-chart-race',
        datasetId: 'd1',
        columnMapping: { entity: 'Player', group: 'Country' },
        config: { palette: 'old-gold-navy', variant: 'horizontal-race' },
        thumbnailPath: null,
        isCurated: true,
        isFeatured: true,
        viewCount: 13,
        visibility: 'public',
        allowEmbed: true,
        forkedFromId: null,
        ownerId: null,
        createdAt: '2026-12-29T00:00:00Z',
        updatedAt: '2026-12-29T00:00:00Z',
      },
      dataset: {
        id: 'd1',
        slug: 'go-champions-1980-2026',
        title: 'Go Champions',
        description: null,
        sourceName: 'Wikipedia / Go4Go',
        sourceUrl: 'https://en.wikipedia.org',
        fileFormat: 'csv',
        byteSize: 500,
        rowCount: 2,
        columnSummary: [],
        visibility: 'curated',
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
      },
      forkedFrom: null,
      isOwner: false,
    }),
    getDatasetData: vi.fn().mockResolvedValue({
      columns: [
        { name: 'Player', type: 'string', samples: ['Lee Chang-ho'] },
        { name: 'Country', type: 'string', samples: ['South Korea'] },
        { name: '1990', type: 'number', samples: [1] },
        { name: '2000', type: 'number', samples: [11] },
        { name: '2010', type: 'number', samples: [17] },
      ],
      rows: [{ Player: 'Lee Chang-ho', Country: 'South Korea', '1990': 1, '2000': 11, '2010': 17 }],
      detectedShape: 'wide',
    }),
    recordVisit: vi.fn().mockResolvedValue(undefined),
  },
}));

describe('ShowcaseHome, ShowcaseViewer & TemplatePicker', () => {
  it('renders featured Go Champions hero and filters showcases by category', async () => {
    render(
      <MemoryRouter>
        <ShowcaseHome />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText(/East Asian Professional Go Champions/i).length).toBeGreaterThan(0);
    });
    expect(screen.getByText(/World GDP by Region/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Hierarchies' }));
    expect(screen.getByText(/World GDP by Region/i)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /East Asian Professional Go Champions/i, level: 3 })).toBeNull();
  });

  it('renders ShowcaseViewer with playback controls, source link, and visit recording', async () => {
    render(
      <MemoryRouter initialEntries={['/v/east-asian-go-champions-1980-2026']}>
        <Routes>
          <Route path="/v/:slug" element={<ShowcaseViewer />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /East Asian Professional Go Champions/i })).toBeTruthy();
    });
    expect(screen.getByText(/13 views/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Source: Wikipedia \/ Go4Go/i })).toBeTruthy();
    expect(screen.getByRole('slider', { name: /Animation timeline/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /2x/i })).toBeTruthy();
  });

  it('lists all 6 Flagship templates grouped by narrative category', () => {
    render(
      <MemoryRouter>
        <TemplatePicker />
      </MemoryRouter>
    );
    expect(screen.getByText('Bar Chart Race')).toBeTruthy();
    expect(screen.getByText('Line Chart Race')).toBeTruthy();
    expect(screen.getByText('Animated Bubble Chart')).toBeTruthy();
    expect(screen.getByText('World Choropleth Map')).toBeTruthy();
    expect(screen.getByText('Treemap & Packed Circles')).toBeTruthy();
    expect(screen.getByText('Ranked Bar, Column & Donut')).toBeTruthy();
  });

  it('renders CanvasStage error banner with Fix in Data Tab action and supports keyboard playback shortcuts', () => {
    const onFixData = vi.fn();
    const onTChange = vi.fn();
    const invalidPrepared = barChartRaceTemplate.prepareData(
      barChartRaceTemplate.sampleData,
      {},
      barChartRaceTemplate.defaultConfig
    );
    render(
      <CanvasStage
        template={barChartRaceTemplate}
        prepared={invalidPrepared}
        config={barChartRaceTemplate.defaultConfig}
        onFixData={onFixData}
        onTChange={onTChange}
      />
    );

    expect(screen.getByText('Data Mapping Required')).toBeTruthy();
    expect(screen.getByText(/Bind an Entity column/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fix in Data Tab' }));
    expect(onFixData).toHaveBeenCalledTimes(1);

    const stage = screen.getByRole('img');
    fireEvent.keyDown(stage, { code: 'ArrowLeft' });
    expect(onTChange).toHaveBeenCalledWith(0.95);
    fireEvent.keyDown(stage, { code: 'Space' });
    expect(screen.getByRole('button', { name: 'Pause animation' })).toBeTruthy();
  });

  it('renders Navbar navigation links', () => {
    render(
      <MemoryRouter initialEntries={['/templates']}>
        <Navbar />
      </MemoryRouter>
    );
    expect(screen.getByRole('link', { name: /Showcase/i }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: /Templates/i }).getAttribute('href')).toBe('/templates');
    expect(screen.getByRole('link', { name: /Create/i }).getAttribute('href')).toBe('/studio/bar-chart-race');
  });

  it('resets playback state cleanly when CanvasStage switches from animated to static template', () => {
    const barPrepared = barChartRaceTemplate.prepareData(
      barChartRaceTemplate.sampleData,
      barChartRaceTemplate.autoMapColumns(barChartRaceTemplate.sampleData),
      barChartRaceTemplate.defaultConfig
    );
    const treemapPrepared = treemapHierarchyTemplate.prepareData(
      treemapHierarchyTemplate.sampleData,
      treemapHierarchyTemplate.autoMapColumns(treemapHierarchyTemplate.sampleData),
      treemapHierarchyTemplate.defaultConfig
    );
    const fakeCtx = { save: vi.fn(), restore: vi.fn(), scale: vi.fn() } as unknown as CanvasRenderingContext2D;
    const ctxSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fakeCtx);
    const barRenderSpy = vi.spyOn(barChartRaceTemplate, 'renderFrame').mockImplementation(() => {});
    const treeRenderSpy = vi.spyOn(treemapHierarchyTemplate, 'renderFrame').mockImplementation(() => {});

    const barConfig = { ...barChartRaceTemplate.defaultConfig, durationSec: 12 };
    const treeConfig = { ...treemapHierarchyTemplate.defaultConfig, durationSec: 12 };

    try {
      const { rerender } = render(
        <CanvasStage
          template={barChartRaceTemplate}
          prepared={barPrepared}
          config={barConfig}
          autoPlay
        />
      );
      expect(screen.getByRole('button', { name: 'Pause animation' })).toBeTruthy();
      expect((screen.getByRole('slider', { name: /Animation timeline/i }) as HTMLInputElement).value).toBe('0');

      treeRenderSpy.mockClear();
      rerender(
        <CanvasStage
          template={treemapHierarchyTemplate}
          prepared={treemapPrepared}
          config={treeConfig}
          autoPlay
        />
      );
      expect(treeRenderSpy).toHaveBeenCalled();
      expect(treeRenderSpy.mock.calls[treeRenderSpy.mock.calls.length - 1][3]).toBe(1);

      rerender(
        <CanvasStage
          template={barChartRaceTemplate}
          prepared={barPrepared}
          config={barConfig}
          autoPlay={false}
        />
      );
      expect(screen.getByRole('button', { name: 'Play animation' })).toBeTruthy();
      expect((screen.getByRole('slider', { name: /Animation timeline/i }) as HTMLInputElement).value).toBe('1000');
    } finally {
      barRenderSpy.mockRestore();
      treeRenderSpy.mockRestore();
      ctxSpy.mockReturnValue(null);
    }
  });
});
