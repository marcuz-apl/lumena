import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../api/client';
import { EmbedLayout } from '../components/EmbedLayout';
import { ShareEmbedModal } from '../components/ShareEmbedModal';
import { EmbedVizPage } from '../pages/EmbedVizPage';

vi.mock('../api/client', async () => {
  const actual = await vi.importActual<typeof import('../api/client')>('../api/client');
  return {
    ...actual,
    apiClient: {
      ...actual.apiClient,
      getEmbedVisualization: vi.fn(),
      getEmbedStory: vi.fn(),
      getDatasetData: vi.fn(),
    },
  };
});

describe('Phase 2 ShareEmbedModal, EmbedLayout & EmbedVizPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
});
