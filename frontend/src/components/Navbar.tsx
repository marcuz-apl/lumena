import { BarChart3, Compass, Layers, LogIn, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';
import { LanguageToggle } from './LanguageToggle';
import { ThemeToggle } from './ThemeToggle';

export function Navbar() {
  const { pathname } = useLocation();
  const { t } = useI18n();
  const [signInOpen, setSignInOpen] = useState(false);

  const linkCls = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
      active
        ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/20'
        : 'text-slate-600 hover:bg-sky-50 hover:text-sky-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-sky-300'
    }`;

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-sky-100 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
        <div className="mx-auto grid h-16 max-w-[1440px] grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 sm:px-6">
          {/* Left: Primary Navigation */}
          <nav aria-label="Primary" className="flex items-center gap-1 justify-self-start">
            <Link to="/" className={linkCls(pathname === '/')}>
              <Compass className="h-4 w-4" />
              <span className="hidden md:inline">{t.navShowcase}</span>
            </Link>
            <Link to="/templates" className={linkCls(pathname === '/templates')}>
              <Layers className="h-4 w-4" />
              <span className="hidden md:inline">{t.navTemplates}</span>
            </Link>
            <Link to="/studio/bar-chart-race" className={linkCls(pathname.startsWith('/studio'))}>
              <BarChart3 className="h-4 w-4" />
              <span className="hidden sm:inline">{t.navCreate}</span>
            </Link>
          </nav>

          {/* Center: Product Icon & Name */}
          <Link
            to="/"
            className="group flex items-center gap-2.5 justify-self-center font-bold tracking-tight text-slate-900 dark:text-white"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-500/30 transition group-hover:scale-105">
              <Sparkles className="h-4.5 w-4.5" />
            </span>
            <span className="text-xl tracking-tight text-slate-900 dark:text-white">Lumena</span>
            <span className="hidden rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-300 lg:inline">
              {t.badgeFree}
            </span>
          </Link>

          {/* Right: Sign In, Language (2nd rightmost), Theme (rightmost) */}
          <div className="flex items-center gap-2 justify-self-end">
            <button
              type="button"
              onClick={() => setSignInOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.navSignIn}</span>
            </button>
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>

      {signInOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sign In"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
          onClick={() => setSignInOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.navSignIn}</h2>
              <button
                type="button"
                onClick={() => setSignInOpen(false)}
                aria-label="Close sign in dialog"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Accounts, saved projects, public share links, and the <strong>50 MB</strong> registered upload tier arrive in <strong>Phase 2</strong>.
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Right now you can explore all showcases, drop files up to 10 MB privately in your browser, and export PNG, SVG, GIF, or MP4 for free—no account required.
            </p>
            <button
              type="button"
              onClick={() => setSignInOpen(false)}
              className="mt-5 w-full rounded-xl bg-sky-600 py-2 text-sm font-semibold text-white transition hover:bg-sky-500"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
