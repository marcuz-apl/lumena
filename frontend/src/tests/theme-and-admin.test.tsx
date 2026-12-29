import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { nextThemePreference, resolveThemeByHour } from '../hooks/useTheme';
import { AdminPage } from '../pages/AdminPage';

vi.mock('../api/client', () => ({
  apiClient: {
    getAdminOverview: vi.fn().mockResolvedValue({
      readOnly: true,
      brandName: 'Lumena',
      version: '0.1.0',
      dbDialect: 'sqlite',
      maxGuestUploadMb: 10,
      maxUserUploadMb: 50,
      counts: { templates: 6, showcases: 6, datasets: 6, visitLogs: 2, totalViews: 15 },
      eventsByType: { showcase_view: 2 },
      templates: [
        { slug: 'bar-chart-race', name: 'Bar Chart Race', category: 'races', enabled: true, supportsAnimation: true, sortOrder: 1 },
      ],
      showcases: [
        { slug: 'east-asian-go-champions-1980-2026', title: 'Go Champions', templateSlug: 'bar-chart-race', isFeatured: true, viewCount: 15, sourceName: 'Wikipedia' },
      ],
      recentVisits: [
        { id: 1, eventType: 'showcase_view', path: '/v/east-asian-go-champions-1980-2026', vizSlug: 'east-asian-go-champions-1980-2026', templateSlug: 'bar-chart-race', sessionHashShort: 'abcdef123456', createdAt: '2026-12-29T18:00:00Z' },
      ],
    }),
  },
}));

describe('Theme auto/light/dark & AdminPage', () => {
  it('resolves auto theme to light from 7am to 7pm and dark otherwise, and cycles auto -> light -> dark -> auto', () => {
    expect(resolveThemeByHour(new Date(2026, 11, 29, 7, 0))).toBe('light');
    expect(resolveThemeByHour(new Date(2026, 11, 29, 18, 59))).toBe('light');
    expect(resolveThemeByHour(new Date(2026, 11, 29, 19, 0))).toBe('dark');
    expect(resolveThemeByHour(new Date(2026, 11, 29, 6, 59))).toBe('dark');

    expect(nextThemePreference('auto')).toBe('light');
    expect(nextThemePreference('light')).toBe('dark');
    expect(nextThemePreference('dark')).toBe('auto');
  });

  it('renders read-only Admin Overview with stats, templates, showcases, and anonymized visit logs', async () => {
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByText('Admin Overview')).toBeTruthy());
    expect(screen.getByText('Read-Only Preview')).toBeTruthy();
    expect(screen.getByText('Bar Chart Race')).toBeTruthy();
    expect(screen.getByText('Go Champions')).toBeTruthy();
    expect(screen.getByText('abcdef123456')).toBeTruthy();
  });
});
