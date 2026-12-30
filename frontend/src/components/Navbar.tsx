import { BarChart3, Compass, Layers, Sparkles } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';
import { LanguageToggle } from './LanguageToggle';
import { ThemeToggle } from './ThemeToggle';

export function Navbar() {
  const { pathname } = useLocation();
  const { t } = useI18n();
  const linkCls = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
      active
        ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/20'
        : 'text-slate-600 hover:bg-sky-50 hover:text-sky-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-sky-300'
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-sky-100 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6">
        <Link to="/" className="group flex items-center gap-2.5 font-bold tracking-tight text-slate-900 dark:text-white">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-500/30 transition group-hover:scale-105">
            <Sparkles className="h-4.5 w-4.5" />
          </span>
          <div className="flex items-center gap-2">
            <span className="text-xl tracking-tight text-slate-900 dark:text-white">Lumena</span>
            <span className="hidden rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-300 sm:inline">
              {t.badgeFree}
            </span>
          </div>
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-1.5">
          <Link to="/" className={linkCls(pathname === '/')}>
            <Compass className="h-4 w-4" />
            <span className="hidden sm:inline">{t.navShowcase}</span>
          </Link>
          <Link to="/templates" className={linkCls(pathname === '/templates')}>
            <Layers className="h-4 w-4" />
            <span className="hidden sm:inline">{t.navTemplates}</span>
          </Link>
          <Link to="/studio/bar-chart-race" className={linkCls(pathname.startsWith('/studio'))}>
            <BarChart3 className="h-4 w-4" />
            <span>{t.navCreate}</span>
          </Link>
          <LanguageToggle />
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
