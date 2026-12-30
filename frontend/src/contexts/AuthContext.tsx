import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ApiError, apiClient } from '../api/client';
import type { AuthResponse, QuotaSummary, UserRecord } from '../types/api';

export interface AuthContextValue {
  user: UserRecord | null;
  quota: QuotaSummary | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthResponse>;
  register: (email: string, password: string, displayName: string) => Promise<AuthResponse>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  setQuota: (quota: QuotaSummary | null) => void;
}

const DEFAULT_AUTH_CONTEXT: AuthContextValue = {
  user: null,
  quota: null,
  loading: false,
  login: async () => {
    throw new Error('AuthProvider is not mounted.');
  },
  register: async () => {
    throw new Error('AuthProvider is not mounted.');
  },
  logout: async () => {
    // No-op when unmounted
  },
  refreshMe: async () => {
    // No-op when unmounted
  },
  setQuota: () => {
    // No-op when unmounted
  },
};

const AuthContext = createContext<AuthContextValue>(DEFAULT_AUTH_CONTEXT);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserRecord | null>(null);
  const [quota, setQuota] = useState<QuotaSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    try {
      const data = await apiClient.getMe();
      setUser(data.user);
      setQuota(data.quota);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        setQuota(null);
      } else {
        setUser(null);
        setQuota(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiClient.login(email, password);
    setUser(data.user);
    setQuota(data.quota);
    return data;
  }, []);

  const register = useCallback(async (email: string, password: string, displayName: string) => {
    const data = await apiClient.register(email, password, displayName);
    setUser(data.user);
    setQuota(data.quota);
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiClient.logout();
    } finally {
      setUser(null);
      setQuota(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, quota, loading, login, register, logout, refreshMe, setQuota }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
