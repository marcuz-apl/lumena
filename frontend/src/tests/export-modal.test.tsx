import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import { ExportModal } from '../components/studio/ExportModal';
import * as gifMod from '../engine/export/gif';
import * as mp4Mod from '../engine/export/mp4';
import * as pngSvgMod from '../engine/export/pngSvg';
import { barChartRaceTemplate } from '../engine/templates/bar-chart-race';
import { StudioPage } from '../pages/StudioPage';

vi.mock('../api/client', () => ({
  apiClient: { recordVisit: vi.fn().mockResolvedValue(undefined) },
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ExportModal', () => {
  it('switches between PNG, SVG, MP4, and GIF tabs and shows WebM fallback notice when WebCodecs is unavailable', () => {
    const cfg = barChartRaceTemplate.defaultConfig;
    const prepared = barChartRaceTemplate.prepareData(
      barChartRaceTemplate.sampleData,
      barChartRaceTemplate.autoMapColumns(barChartRaceTemplate.sampleData),
      cfg
    );

    render(
      <ExportModal
        open
        onClose={vi.fn()}
        template={barChartRaceTemplate}
        prepared={prepared}
        config={cfg}
        currentT={1}
        aspectRatio="16:9"
      />
    );

    expect(screen.getByRole('button', { name: 'PNG' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'MP4' }));
    expect(screen.getByText(/WebM fallback/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'GIF' }));
    expect(screen.getByLabelText('GIF Width')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'SVG' }));
    expect(screen.getByRole('button', { name: /Download SVG/i })).toBeTruthy();
  });

  it('exports PNG with selected scale/transparency and SVG, recording export_completed telemetry', async () => {
    const cfg = { ...barChartRaceTemplate.defaultConfig, title: 'Go Champions 2026' };
    const prepared = barChartRaceTemplate.prepareData(
      barChartRaceTemplate.sampleData,
      barChartRaceTemplate.autoMapColumns(barChartRaceTemplate.sampleData),
      cfg
    );

    const pngBlob = new Blob(['png'], { type: 'image/png' });
    const svgBlob = new Blob(['<svg />'], { type: 'image/svg+xml' });
    const pngSpy = vi.spyOn(pngSvgMod, 'exportPngBlob').mockResolvedValue(pngBlob);
    const svgSpy = vi.spyOn(pngSvgMod, 'exportSvgBlob').mockReturnValue(svgBlob);
    const dlSpy = vi.spyOn(pngSvgMod, 'downloadBlob').mockImplementation(() => {});

    render(
      <ExportModal
        open
        onClose={vi.fn()}
        template={barChartRaceTemplate}
        prepared={prepared}
        config={cfg}
        currentT={0.5}
        aspectRatio="1:1"
      />
    );

    fireEvent.change(screen.getByLabelText('PNG Scale'), { target: { value: '3' } });
    fireEvent.click(screen.getByLabelText('Transparent Background'));
    fireEvent.click(screen.getByRole('button', { name: /Download PNG/i }));

    await waitFor(() => {
      expect(pngSpy).toHaveBeenCalledWith(
        barChartRaceTemplate,
        prepared,
        cfg,
        0.5,
        { width: 1080, height: 1080 },
        { scale: 3, transparent: true }
      );
      expect(dlSpy).toHaveBeenCalledWith(pngBlob, 'go-champions-2026-3x.png');
    });

    fireEvent.click(screen.getByRole('button', { name: 'SVG' }));
    fireEvent.click(screen.getByRole('button', { name: /Download SVG/i }));

    await waitFor(() => {
      expect(svgSpy).toHaveBeenCalledWith(barChartRaceTemplate, prepared, cfg, 0.5, { width: 1080, height: 1080 });
      expect(dlSpy).toHaveBeenCalledWith(svgBlob, 'go-champions-2026.svg');
      expect(apiClient.recordVisit).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'export_completed',
          templateSlug: 'bar-chart-race',
        })
      );
    });
  });

  it('shows live frame progress during GIF export and aborts cleanly on Cancel Export', async () => {
    const cfg = barChartRaceTemplate.defaultConfig;
    const prepared = barChartRaceTemplate.prepareData(
      barChartRaceTemplate.sampleData,
      barChartRaceTemplate.autoMapColumns(barChartRaceTemplate.sampleData),
      cfg
    );

    let capturedSignal: AbortSignal | undefined;
    vi.spyOn(gifMod, 'exportGifAnimation').mockImplementation(
      (opts) =>
        new Promise((_resolve, reject) => {
          capturedSignal = opts.signal;
          opts.onProgress?.(3, 10);
          opts.signal?.addEventListener('abort', () => {
            reject(new Error('GIF export cancelled.'));
          });
        })
    );

    render(
      <ExportModal
        open
        onClose={vi.fn()}
        template={barChartRaceTemplate}
        prepared={prepared}
        config={cfg}
        currentT={1}
        aspectRatio="16:9"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'GIF' }));
    fireEvent.change(screen.getByLabelText('GIF Width'), { target: { value: '720' } });
    fireEvent.click(screen.getByRole('button', { name: /Download GIF/i }));

    await waitFor(() => {
      expect(screen.getByText(/Rendering frame 3 \/ 10/i)).toBeTruthy();
      expect(screen.getByText('30%')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Cancel Export/i }));
    expect(capturedSignal?.aborted).toBe(true);
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Cancel Export/i })).toBeNull();
    });
  });

  it('downloads WebM fallback extension when exportVideoAnimation returns webm', async () => {
    const cfg = { ...barChartRaceTemplate.defaultConfig, title: 'Video Export' };
    const prepared = barChartRaceTemplate.prepareData(
      barChartRaceTemplate.sampleData,
      barChartRaceTemplate.autoMapColumns(barChartRaceTemplate.sampleData),
      cfg
    );

    const webmBlob = new Blob(['webm'], { type: 'video/webm' });
    const videoSpy = vi.spyOn(mp4Mod, 'exportVideoAnimation').mockResolvedValue({
      blob: webmBlob,
      format: 'webm',
      usedFallback: true,
    });
    const dlSpy = vi.spyOn(pngSvgMod, 'downloadBlob').mockImplementation(() => {});

    render(
      <ExportModal
        open
        onClose={vi.fn()}
        template={barChartRaceTemplate}
        prepared={prepared}
        config={cfg}
        currentT={1}
        aspectRatio="16:9"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'MP4' }));
    fireEvent.click(screen.getByRole('button', { name: /Download MP4/i }));

    await waitFor(() => {
      expect(videoSpy).toHaveBeenCalled();
      expect(dlSpy).toHaveBeenCalledWith(webmBlob, 'video-export.webm');
    });
  });

  it('wires ExportModal into StudioPage when clicking Export in StudioTopBar', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    render(
      <MemoryRouter initialEntries={['/studio/bar-chart-race']}>
        <Routes>
          <Route path="/studio/:templateSlug" element={<StudioPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.queryByRole('dialog', { name: /Export visualization/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(screen.getByRole('dialog', { name: /Export visualization/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Close export modal/i }));
    expect(screen.queryByRole('dialog', { name: /Export visualization/i })).toBeNull();
  });

  it('keeps export #2 busy and progress intact if cancelled export #1 settles later, and disables tabs while busy', async () => {
    const cfg = barChartRaceTemplate.defaultConfig;
    const prepared = barChartRaceTemplate.prepareData(
      barChartRaceTemplate.sampleData,
      barChartRaceTemplate.autoMapColumns(barChartRaceTemplate.sampleData),
      cfg
    );

    let rejectFirst!: (err: Error) => void;
    let resolveSecond!: (blob: Blob) => void;
    let callCount = 0;

    vi.spyOn(gifMod, 'exportGifAnimation').mockImplementation((opts) => {
      callCount += 1;
      if (callCount === 1) {
        opts.onProgress?.(1, 10);
        return new Promise((_resolve, reject) => {
          rejectFirst = reject;
        });
      }
      opts.onProgress?.(4, 10);
      return new Promise((resolve) => {
        resolveSecond = resolve;
      });
    });
    const dlSpy = vi.spyOn(pngSvgMod, 'downloadBlob').mockImplementation(() => {});

    render(
      <ExportModal
        open
        onClose={vi.fn()}
        template={barChartRaceTemplate}
        prepared={prepared}
        config={cfg}
        currentT={1}
        aspectRatio="16:9"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'GIF' }));
    fireEvent.click(screen.getByRole('button', { name: /Download GIF/i }));

    await waitFor(() => {
      expect(screen.getByText(/Rendering frame 1 \/ 10/i)).toBeTruthy();
    });
    expect((screen.getByRole('button', { name: 'PNG' }) as HTMLButtonElement).disabled).toBe(true);

    // Cancel export #1 while its promise is still pending
    fireEvent.click(screen.getByRole('button', { name: /Cancel Export/i }));

    // Start export #2 before export #1 settles
    fireEvent.click(screen.getByRole('button', { name: /Download GIF/i }));
    await waitFor(() => {
      expect(screen.getByText(/Rendering frame 4 \/ 10/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /Cancel Export/i })).toBeTruthy();
    });

    // Export #1 settles late after cancellation
    rejectFirst(new Error('GIF export cancelled.'));
    await Promise.resolve();
    await Promise.resolve();

    // Export #2 must remain busy with its 4 / 10 progress intact
    expect(screen.getByRole('button', { name: /Cancel Export/i })).toBeTruthy();
    expect(screen.getByText(/Rendering frame 4 \/ 10/i)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'PNG' }) as HTMLButtonElement).disabled).toBe(true);

    // Finish export #2 cleanly
    const gifBlob = new Blob(['gif'], { type: 'image/gif' });
    resolveSecond(gifBlob);
    await waitFor(() => {
      expect(dlSpy).toHaveBeenCalledWith(gifBlob, 'east-asian-professional-go-champions.gif');
      expect(screen.queryByRole('button', { name: /Cancel Export/i })).toBeNull();
    });
  });

  it('syncs durationSec when reopened and clamps duration to 20s when switching from MP4 to GIF', () => {
    const cfg = { ...barChartRaceTemplate.defaultConfig, durationSec: 12 };
    const prepared = barChartRaceTemplate.prepareData(
      barChartRaceTemplate.sampleData,
      barChartRaceTemplate.autoMapColumns(barChartRaceTemplate.sampleData),
      cfg
    );

    const { rerender } = render(
      <ExportModal
        open
        onClose={vi.fn()}
        template={barChartRaceTemplate}
        prepared={prepared}
        config={cfg}
        currentT={1}
        aspectRatio="16:9"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'MP4' }));
    const mp4Slider = screen.getByRole('slider') as HTMLInputElement;
    fireEvent.change(mp4Slider, { target: { value: '25' } });
    expect(screen.getByText(/Duration \(seconds\): 25s/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'GIF' }));
    expect(screen.getByText(/Duration \(seconds\): 20s/i)).toBeTruthy();

    rerender(
      <ExportModal
        open={false}
        onClose={vi.fn()}
        template={barChartRaceTemplate}
        prepared={prepared}
        config={cfg}
        currentT={1}
        aspectRatio="16:9"
      />
    );
    rerender(
      <ExportModal
        open
        onClose={vi.fn()}
        template={barChartRaceTemplate}
        prepared={prepared}
        config={{ ...cfg, durationSec: 10 }}
        currentT={1}
        aspectRatio="16:9"
      />
    );

    expect(screen.getByText(/Duration \(seconds\): 10s/i)).toBeTruthy();
  });
});
