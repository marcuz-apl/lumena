import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import { StudioPage } from '../pages/StudioPage';

beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

vi.mock('../api/client', () => ({
  apiClient: {
    getVisualization: vi.fn(),
    getDatasetData: vi.fn(),
    recordVisit: vi.fn().mockResolvedValue(undefined),
  },
}));

describe('StudioPage workspace', () => {
  it('switches between Preview and Data tabs, edits a cell inline, and preserves data when switching templates', () => {
    render(
      <MemoryRouter initialEntries={['/studio/bar-chart-race']}>
        <Routes>
          <Route path="/studio/:templateSlug" element={<StudioPage />} />
        </Routes>
      </MemoryRouter>
    );

    // Edit title in top bar
    const titleInput = screen.getByLabelText('Visualization title') as HTMLInputElement;
    fireEvent.change(titleInput, { target: { value: 'My Go Title' } });

    // Switch to Data tab
    fireEvent.click(screen.getByRole('button', { name: /Data/i }));
    expect(screen.getByText(/Column Bindings/i)).toBeTruthy();

    // Edit first cell
    const cellInputs = screen.getAllByRole('textbox', { name: /Cell 0-/i }) as HTMLInputElement[];
    fireEvent.change(cellInputs[0], { target: { value: 'Edited Player' } });
    expect(cellInputs[0].value).toBe('Edited Player');

    // Switch template -> preserves title and edited dataset
    const templateSelect = screen.getByLabelText('Switch template') as HTMLSelectElement;
    fireEvent.change(templateSelect, { target: { value: 'ranked-bar' } });
    expect((screen.getByLabelText('Visualization title') as HTMLInputElement).value).toBe('My Go Title');
    expect((screen.getAllByRole('textbox', { name: /Cell 0-/i })[0] as HTMLInputElement).value).toBe('Edited Player');
  });

  it('pastes delimited data, updates column bindings, and updates inspector settings', () => {
    render(
      <MemoryRouter initialEntries={['/studio/bar-chart-race']}>
        <Routes>
          <Route path="/studio/:templateSlug" element={<StudioPage />} />
        </Routes>
      </MemoryRouter>
    );

    // Inspector variant & collapsible section interaction
    const variantSelect = screen.getByLabelText('Chart variant') as HTMLSelectElement;
    expect(variantSelect.value).toBe('horizontal-race');
    fireEvent.change(variantSelect, { target: { value: 'ranked-snapshot' } });
    expect(variantSelect.value).toBe('ranked-snapshot');

    // Switch to Data tab, paste CSV rows, and rebind a column
    fireEvent.click(screen.getByRole('button', { name: /Data/i }));
    fireEvent.click(screen.getByRole('button', { name: /Paste from Sheets/i }));

    const textarea = screen.getByPlaceholderText(/Paste CSV or tab-separated rows/i);
    fireEvent.change(textarea, {
      target: { value: 'Country,Region,2020,2021,2022\nJapan,Asia,10,20,30' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Load Pasted Data/i }));

    expect((screen.getAllByRole('textbox', { name: /Cell 0-/i })[0] as HTMLInputElement).value).toBe('Japan');

    const groupSelect = screen.getByLabelText('Bind Group / Color') as HTMLSelectElement;
    fireEvent.change(groupSelect, { target: { value: 'Region' } });
    expect(groupSelect.value).toBe('Region');
  });

  it('loads remix visualization from apiClient on /studio/remix/:vizSlug', async () => {
    vi.mocked(apiClient.getVisualization).mockResolvedValueOnce({
      visualization: {
        id: 'v1',
        slug: 'east-asian-go-champions-1980-2026',
        title: 'Remixed Go Champions',
        subtitle: 'International titles',
        templateSlug: 'bar-chart-race',
        datasetId: 'd1',
        columnMapping: { entity: 'Player', group: 'Country' },
        config: { palette: 'old-gold-navy', variant: 'horizontal-race', title: 'Remixed Go Champions' },
        thumbnailPath: null,
        isCurated: true,
        isFeatured: true,
        viewCount: 10,
        visibility: 'public',
        allowEmbed: true,
        forkedFromId: null,
        ownerId: null,
        createdAt: '2026-12-29T00:00:00Z',
        updatedAt: '2026-12-29T00:00:00Z',
      },
      dataset: {
        id: 'd1',
        slug: 'go-champions',
        title: 'Go Champions',
        description: null,
        sourceName: 'Go4Go',
        sourceUrl: null,
        fileFormat: 'csv',
        byteSize: 200,
        rowCount: 1,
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
    });
    vi.mocked(apiClient.getDatasetData).mockResolvedValueOnce({
      columns: [
        { name: 'Player', type: 'string', samples: ['Lee Chang-ho'] },
        { name: 'Country', type: 'string', samples: ['South Korea'] },
        { name: '1990', type: 'number', samples: [1] },
        { name: '2000', type: 'number', samples: [11] },
        { name: '2010', type: 'number', samples: [17] },
      ],
      rows: [{ Player: 'Lee Chang-ho', Country: 'South Korea', '1990': 1, '2000': 11, '2010': 17 }],
      detectedShape: 'wide',
    });

    render(
      <MemoryRouter initialEntries={['/studio/remix/east-asian-go-champions-1980-2026']}>
        <Routes>
          <Route path="/studio/remix/:vizSlug" element={<StudioPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect((screen.getByLabelText('Visualization title') as HTMLInputElement).value).toBe('Remixed Go Champions');
    });
    expect(apiClient.recordVisit).toHaveBeenCalledWith({
      eventType: 'studio_open',
      path: '/studio/remix/east-asian-go-champions-1980-2026',
      vizSlug: 'east-asian-go-champions-1980-2026',
      templateSlug: 'bar-chart-race',
    });
  });
});
