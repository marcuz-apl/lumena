import type { PaletteId, ThemeMode } from '../../types/template';

export const PALETTES: Record<PaletteId, { label: string; colors: string[] }> = {
  editorial: {
    label: 'Editorial Classic',
    colors: ['#1D4ED8', '#D97706', '#059669', '#DC2626', '#7C3AED', '#0891B2', '#DB2777', '#4F46E5'],
  },
  'old-gold-navy': {
    label: 'Old Gold & Navy',
    colors: ['#003057', '#B3A369', '#1E6B7B', '#C85A32', '#54585A', '#4B7F52', '#8B5E3C', '#2B59C3'],
  },
  'okabe-ito': {
    label: 'Okabe-Ito (Colorblind-Safe)',
    colors: ['#E69F00', '#56B4E9', '#009E73', '#0072B2', '#D55E00', '#CC79A7', '#F0E442', '#333333'],
  },
  viridis: {
    label: 'Viridis (Perceptual)',
    colors: ['#440154', '#414487', '#2A788E', '#22A884', '#7AD151', '#FDE725', '#3B528B', '#5EC962'],
  },
  'warm-sunset': {
    label: 'Warm Sunset',
    colors: ['#9B2226', '#CA6702', '#EE9B00', '#0A9396', '#005F73', '#BB3E03', '#AE2012', '#94D2BD'],
  },
};

export interface ThemeTokens {
  bg: string;
  surface: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  gridLine: string;
  accent: string;
  watermark: string;
}

export function getPaletteColors(id: PaletteId = 'editorial'): string[] {
  return (PALETTES[id] ?? PALETTES.editorial).colors;
}

export function getThemeColors(mode: ThemeMode = 'light'): ThemeTokens {
  if (mode === 'dark') {
    return {
      bg: '#0F172A',
      surface: '#1E293B',
      textPrimary: '#F8FAFC',
      textSecondary: '#CBD5E1',
      textMuted: '#94A3B8',
      gridLine: 'rgba(148, 163, 184, 0.2)',
      accent: '#B3A369',
      watermark: 'rgba(148, 163, 184, 0.14)',
    };
  }
  return {
    bg: '#FFFFFF',
    surface: '#F8FAFC',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    gridLine: 'rgba(15, 23, 42, 0.1)',
    accent: '#003057',
    watermark: 'rgba(15, 23, 42, 0.08)',
  };
}

export function createColorScale(keys: string[], paletteId: PaletteId): (key: string) => string {
  const colors = getPaletteColors(paletteId);
  const map = new Map<string, string>();
  let idx = 0;
  for (const key of keys) {
    if (!map.has(key)) {
      map.set(key, colors[idx % colors.length]);
      idx++;
    }
  }
  return (key: string) => {
    const existing = map.get(key);
    if (existing) return existing;
    const assigned = colors[idx % colors.length];
    idx++;
    map.set(key, assigned);
    return assigned;
  };
}
