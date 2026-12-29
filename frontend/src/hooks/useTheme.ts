import { useEffect, useState } from 'react';

export type ThemePreference = 'auto' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'lumena-theme-preference';
const ORDER: ThemePreference[] = ['auto', 'light', 'dark'];

export function resolveThemeByHour(date: Date = new Date()): ResolvedTheme {
  const hour = date.getHours();
  return hour >= 7 && hour < 19 ? 'light' : 'dark';
}

export function resolveTheme(pref: ThemePreference, date: Date = new Date()): ResolvedTheme {
  return pref === 'auto' ? resolveThemeByHour(date) : pref;
}

export function nextThemePreference(pref: ThemePreference): ThemePreference {
  const idx = ORDER.indexOf(pref);
  return ORDER[(idx + 1) % ORDER.length];
}

function readStoredPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'auto') return raw;
  } catch {
    // Ignore storage errors
  }
  return 'auto';
}

export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(readStoredPreference);
  const [resolved, setResolved] = useState<ResolvedTheme>(() => resolveTheme(readStoredPreference()));

  useEffect(() => {
    const apply = () => {
      const next = resolveTheme(preference);
      setResolved(next);
      document.documentElement.classList.toggle('dark', next === 'dark');
    };
    apply();
    try {
      window.localStorage.setItem(STORAGE_KEY, preference);
    } catch {
      // Ignore storage errors
    }
    if (preference !== 'auto') return;
    const timer = window.setInterval(apply, 60_000);
    return () => window.clearInterval(timer);
  }, [preference]);

  const cycle = () => setPreference((prev) => nextThemePreference(prev));

  return { preference, resolved, setPreference, cycle };
}
