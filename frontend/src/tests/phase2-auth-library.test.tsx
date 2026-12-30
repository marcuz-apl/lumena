import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../api/client';
import { Navbar } from '../components/Navbar';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { I18nProvider } from '../i18n/I18nContext';
import { AuthPage } from '../pages/AuthPage';
import { LibraryPage } from '../pages/LibraryPage';
import type {
  AuthResponse,
  StoryDetailResponse,
  StorySummaryRecord,
  UserDatasetRecord,
  VisualizationSummaryRecord,
} from '../types/api';

vi.mock('../api/client', async () => {
  const actual = await vi.importActual<typeof import('../api/client')>('../api/client');
  return {
    ...actual,
    apiClient: {
      ...actual.apiClient,
      getMe: vi.fn(),
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      listMyVisualizations: vi.fn(),
      deleteVisualization: vi.fn(),
      updateVisualization: vi.fn(),
      listMyStories: vi.fn(),
      createStory: vi.fn(),
      deleteStory: vi.fn(),
      updateStory: vi.fn(),
      listMyDatasets: vi.fn(),
      deleteDataset: vi.fn(),
    },
  };
});

const SAMPLE_AUTH: AuthResponse = {
  user: {
    id: 'u-1',
    email: 'ada@example.com',
    displayName: 'Ada Lovelace',
    role: 'user',
    storageUsedBytes: 5 * 1024 * 1024,
    createdAt: '2026-12-30T00:00:00Z',
  },
  quota: {
    maxFileBytes: 52428800,
    storageUsedBytes: 5 * 1024 * 1024,
    maxStorageBytes: 250 * 1024 * 1024,
    visualizationsUsed: 2,
    maxVisualizations: 100,
    storiesUsed: 1,
    maxStories: 50,
  },
};

const SAMPLE_VIZS: VisualizationSummaryRecord[] = [
  {
    id: 'v-1',
    slug: 'renewable-share-a1b2c3d4',
    title: 'Renewable Share 2025',
    subtitle: 'Global share',
    templateSlug: 'bar-chart-race',
    templateName: 'Bar Chart Race',
    category: 'races',
    datasetId: 'd-1',
    visibility: 'public',
    allowEmbed: true,
    forkedFromId: null,
    viewCount: 42,
    supportsAnimation: true,
    createdAt: '2026-12-30T00:00:00Z',
    updatedAt: '2026-12-30T01:00:00Z',
  },
];

const SAMPLE_STORIES: StorySummaryRecord[] = [
  {
    id: 's-1',
    slug: 'energy-transition-e5f6g7h8',
    title: 'Energy Transition Deck',
    description: 'Two slides on solar & wind',
    visibility: 'unlisted',
    allowEmbed: true,
    ownerId: 'u-1',
    viewCount: 11,
    slideCount: 3,
    createdAt: '2026-12-30T00:00:00Z',
    updatedAt: '2026-12-30T01:00:00Z',
  },
];

const SAMPLE_DATASETS: UserDatasetRecord[] = [
  {
    id: 'd-1',
    slug: 'clean-energy-csv',
    title: 'clean-energy.csv',
    description: null,
    sourceName: 'Upload',
    sourceUrl: null,
    fileFormat: 'csv',
    byteSize: 2 * 1024 * 1024,
    rowCount: 1200,
    columnSummary: [],
    visibility: 'private',
    referenceCount: 1,
    createdAt: '2026-12-30T00:00:00Z',
  },
];

const CREATED_STORY: StoryDetailResponse = {
  id: 's-2',
  slug: 'new-story-deadbeef',
  title: 'My New Story',
  description: null,
  visibility: 'private',
  allowEmbed: true,
  ownerId: 'u-1',
  viewCount: 0,
  isOwner: true,
  createdAt: '2026-12-30T02:00:00Z',
  updatedAt: '2026-12-30T02:00:00Z',
  slides: [],
};

function AuthProbe() {
  const { user, quota, loading, logout } = useAuth();
  if (loading) return <div>loading-auth</div>;
  return (
    <div>
      <span data-testid="user-name">{user ? user.displayName : 'guest'}</span>
      <span data-testid="quota-viz">{quota ? `${quota.visualizationsUsed}/${quota.maxVisualizations}` : 'none'}</span>
      {user && (
        <button type="button" onClick={() => void logout()}>
          do-logout
        </button>
      )}
    </div>
  );
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-path">{`${location.pathname}${location.search}`}</div>;
}

describe('Phase 2 AuthContext, AuthPage & Navbar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('AuthContext hydrates guest cleanly on 401 from /api/v1/auth/me', async () => {
    vi.mocked(apiClient.getMe).mockRejectedValueOnce(new ApiError('Unauthorized', 401));

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => expect(screen.getByTestId('user-name').textContent).toBe('guest'));
    expect(screen.getByTestId('quota-viz').textContent).toBe('none');
  });

  it('AuthContext hydrates signed-in user + quota on 200 and clears state on logout()', async () => {
    vi.mocked(apiClient.getMe).mockResolvedValueOnce(SAMPLE_AUTH);
    vi.mocked(apiClient.logout).mockResolvedValueOnce({ ok: true });

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => expect(screen.getByTestId('user-name').textContent).toBe('Ada Lovelace'));
    expect(screen.getByTestId('quota-viz').textContent).toBe('2/100');

    fireEvent.click(screen.getByRole('button', { name: 'do-logout' }));
    await waitFor(() => expect(screen.getByTestId('user-name').textContent).toBe('guest'));
    expect(apiClient.logout).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('quota-viz').textContent).toBe('none');
  });

  it('AuthPage login mode submits email/password and redirects to safe ?next=', async () => {
    vi.mocked(apiClient.getMe).mockRejectedValueOnce(new ApiError('Unauthorized', 401));
    vi.mocked(apiClient.login).mockResolvedValueOnce(SAMPLE_AUTH);

    render(
      <I18nProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/login?next=/library']}>
            <Routes>
              <Route path="/login" element={<AuthPage mode="login" />} />
              <Route path="/library" element={<LocationProbe />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </I18nProvider>
    );

    await waitFor(() => expect(screen.getByLabelText(/email/i)).toBeTruthy());
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'secret1234' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => expect(apiClient.login).toHaveBeenCalledWith('ada@example.com', 'secret1234'));
    await waitFor(() => expect(screen.getByTestId('location-path').textContent).toBe('/library'));
  });

  it('AuthPage register mode validates password >= 8 chars client-side and calls register', async () => {
    vi.mocked(apiClient.getMe).mockRejectedValueOnce(new ApiError('Unauthorized', 401));
    vi.mocked(apiClient.register).mockResolvedValueOnce(SAMPLE_AUTH);

    render(
      <I18nProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/register']}>
            <Routes>
              <Route path="/register" element={<AuthPage mode="register" />} />
              <Route path="/library" element={<LocationProbe />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </I18nProvider>
    );

    await waitFor(() => expect(screen.getByLabelText(/display name/i)).toBeTruthy());
    fireEvent.change(screen.getByLabelText(/display name/i), { target: { value: 'Ada Lovelace' } });
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(apiClient.register).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/8/);

    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'longenough123' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() =>
      expect(apiClient.register).toHaveBeenCalledWith('ada@example.com', 'longenough123', 'Ada Lovelace')
    );
    await waitFor(() => expect(screen.getByTestId('location-path').textContent).toBe('/library'));
  });

  it('Navbar renders Sign In link when guest, and My Library + displayName + Sign Out when signed in', async () => {
    vi.mocked(apiClient.getMe).mockRejectedValueOnce(new ApiError('Unauthorized', 401));

    const { unmount } = render(
      <I18nProvider>
        <AuthProvider>
          <MemoryRouter>
            <Navbar />
          </MemoryRouter>
        </AuthProvider>
      </I18nProvider>
    );

    const signInLink = await screen.findByRole('link', { name: /sign in/i });
    expect(signInLink.getAttribute('href')).toBe('/login');
    expect(screen.queryByRole('link', { name: /my library/i })).toBeNull();
    unmount();

    vi.mocked(apiClient.getMe).mockResolvedValueOnce(SAMPLE_AUTH);
    vi.mocked(apiClient.logout).mockResolvedValueOnce({ ok: true });

    render(
      <I18nProvider>
        <AuthProvider>
          <MemoryRouter>
            <Navbar />
          </MemoryRouter>
        </AuthProvider>
      </I18nProvider>
    );

    await waitFor(() => expect(screen.getByText('Ada Lovelace')).toBeTruthy());
    const libLink = screen.getByRole('link', { name: /my library/i });
    expect(libLink.getAttribute('href')).toBe('/library');
    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));
    await waitFor(() => expect(apiClient.logout).toHaveBeenCalledTimes(1));
  });
});

describe('Phase 2 LibraryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  function mockAuthenticatedLibrary() {
    vi.mocked(apiClient.getMe).mockResolvedValue(SAMPLE_AUTH);
    vi.mocked(apiClient.listMyVisualizations).mockResolvedValue(SAMPLE_VIZS);
    vi.mocked(apiClient.listMyStories).mockResolvedValue(SAMPLE_STORIES);
    vi.mocked(apiClient.listMyDatasets).mockResolvedValue(SAMPLE_DATASETS);
  }

  it('redirects unauthenticated visitor from /library to /login?next=%2Flibrary', async () => {
    vi.mocked(apiClient.getMe).mockRejectedValueOnce(new ApiError('Unauthorized', 401));

    render(
      <I18nProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/library']}>
            <Routes>
              <Route path="/library" element={<LibraryPage />} />
              <Route path="/login" element={<LocationProbe />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </I18nProvider>
    );

    await waitFor(() =>
      expect(screen.getByTestId('location-path').textContent).toBe('/login?next=%2Flibrary')
    );
  });

  it('displays live Quota Meter bars for storage, visualizations, and data stories', async () => {
    mockAuthenticatedLibrary();

    render(
      <I18nProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/library']}>
            <Routes>
              <Route path="/library" element={<LibraryPage />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </I18nProvider>
    );

    await waitFor(() => expect(screen.getByText('My Library')).toBeTruthy());
    expect(screen.getByText('5.0 MB / 250.0 MB')).toBeTruthy();
    expect(screen.getByText('2 / 100')).toBeTruthy();
    expect(screen.getByText('1 / 50')).toBeTruthy();
  });

  it('switches tabs between Visualizations, Data Stories, and Datasets', async () => {
    mockAuthenticatedLibrary();

    render(
      <I18nProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/library']}>
            <Routes>
              <Route path="/library" element={<LibraryPage />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </I18nProvider>
    );

    await waitFor(() => expect(screen.getByText('Renewable Share 2025')).toBeTruthy());

    fireEvent.click(screen.getByRole('tab', { name: /data stories/i }));
    expect(screen.getByText('Energy Transition Deck')).toBeTruthy();
    expect(screen.getByText(/3 slides/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /datasets/i }));
    expect(screen.getByText('clean-energy.csv')).toBeTruthy();
    expect(screen.getByText(/1 ref/i)).toBeTruthy();
  });

  it('creates a new Data Story via createStory and navigates to /stories/<slug>/edit', async () => {
    mockAuthenticatedLibrary();
    vi.mocked(apiClient.createStory).mockResolvedValueOnce(CREATED_STORY);

    render(
      <I18nProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/library']}>
            <Routes>
              <Route path="/library" element={<LibraryPage />} />
              <Route path="/stories/:slug/edit" element={<LocationProbe />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </I18nProvider>
    );

    await waitFor(() => expect(screen.getByText('My Library')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /new data story/i }));

    const titleInput = screen.getByPlaceholderText(/story title/i);
    fireEvent.change(titleInput, { target: { value: 'My New Story' } });
    fireEvent.click(screen.getByRole('button', { name: /create story/i }));

    await waitFor(() =>
      expect(apiClient.createStory).toHaveBeenCalledWith({
        title: 'My New Story',
        visibility: 'private',
      })
    );
    await waitFor(() =>
      expect(screen.getByTestId('location-path').textContent).toBe(
        '/stories/new-story-deadbeef/edit'
      )
    );
  });

  it('displays 409 error banner without removing row when deleting a referenced dataset', async () => {
    mockAuthenticatedLibrary();
    vi.mocked(apiClient.deleteDataset).mockRejectedValueOnce(
      new ApiError('Dataset is still referenced by 1 visualization.', 409)
    );

    render(
      <I18nProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/library']}>
            <Routes>
              <Route path="/library" element={<LibraryPage />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </I18nProvider>
    );

    await waitFor(() => expect(screen.getByText('My Library')).toBeTruthy());
    fireEvent.click(screen.getByRole('tab', { name: /datasets/i }));
    await waitFor(() => expect(screen.getByText('clean-energy.csv')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /delete clean-energy\.csv/i }));

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toMatch(/referenced by 1 visualization/i)
    );
    expect(screen.getByText('clean-energy.csv')).toBeTruthy();
  });
});
