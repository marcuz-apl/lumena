import { Moon, Sun, SunMoon } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';

const LABELS = {
  auto: 'Auto (7am–7pm light)',
  light: 'Light',
  dark: 'Dark',
} as const;

export function ThemeToggle() {
  const { preference, resolved, cycle } = useTheme();
  const Icon = preference === 'auto' ? SunMoon : preference === 'light' ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={cycle}
      title={`Theme: ${LABELS[preference]} (currently ${resolved}). Click to cycle.`}
      aria-label={`Theme mode: ${preference} (${resolved}). Click to switch.`}
      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:text-sky-300"
    >
      <Icon className="h-3.5 w-3.5" />
      <span className="hidden capitalize sm:inline">{preference}</span>
    </button>
  );
}
