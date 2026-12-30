import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../api/client';
import { Navbar } from '../components/Navbar';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { I18nProvider } from '../i18n/I18nContext';
import { AuthPage } from '../pages/AuthPage';
import type { AuthResponse } from '../types/api';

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
    },
  };
});

const SAMPLE_AUTH: AuthResponse = {
  user: {
    id: 'u-1',
    email: 'ada@example.com',
    displayName: 'Ada Lovelace',
    role: 'user',
    storageUsedBytes: 1024,
    createdAt: '2026-12-30T00:00:00Z',
  },
  quota: {
    maxFileBytes: 52428800,
    storageUsedBytes: 1024,
    maxStorageBytes: 262144000,
    visualizationsUsed: 2,
    maxVisualizations: 100,
    storiesUsed: 1,
    maxStories: 50,
  },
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
  return <div data-testid="location-path">{location.pathname}</div>;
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
