import { BarChart3, Compass, Layers, LogIn, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';
import { LanguageToggle } from './LanguageToggle';
import { ThemeToggle } from './ThemeToggle';

type AuthMode = 'signin' | 'forgot' | 'signup';

export function Navbar() {
  const { pathname } = useLocation();
  const { t } = useI18n();
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!authOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuthOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [authOpen]);

  const openAuth = () => {
    setAuthMode('signin');
    setAuthNotice(null);
    setAuthOpen(true);
  };

  const switchMode = (next: AuthMode) => {
    setAuthMode(next);
    setAuthNotice(null);
  };

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (authMode === 'forgot') {
      setAuthNotice('Password reset emails will be enabled when accounts launch in Phase 2.');
    } else if (authMode === 'signup') {
      setAuthNotice('Account registration (with the 50 MB upload tier) launches in Phase 2. You can use Lumena free right now with up to 10 MB local files!');
    } else {
      setAuthNotice('Account sign-in launches in Phase 2. Explore all showcases and export PNG/SVG/GIF/MP4 free today with no account needed.');
    }
  };

  const linkCls = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
      active
        ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/20'
        : 'text-slate-600 hover:bg-sky-50 hover:text-sky-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-sky-300'
    }`;

  const inputCls =
    'mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white';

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
              onClick={openAuth}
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

      {authOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={authMode === 'forgot' ? 'Forgot Password' : authMode === 'signup' ? 'Sign Up' : t.navSignIn}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
          onClick={() => setAuthOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {authMode === 'forgot' ? 'Forgot Password' : authMode === 'signup' ? 'Sign Up' : t.navSignIn}
              </h2>
              <button
                type="button"
                onClick={() => setAuthOpen(false)}
                aria-label="Close sign in dialog"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3.5">
              {authMode === 'signup' && (
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Name
                  <input type="text" required placeholder="Your name" className={inputCls} />
                </label>
              )}

              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Email
                <input type="email" required placeholder="you@example.com" className={inputCls} />
              </label>

              {authMode !== 'forgot' && (
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Password
                  <input type="password" required placeholder="••••••••" className={inputCls} />
                </label>
              )}

              {authMode === 'signin' && (
                <div className="flex items-center justify-between pt-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="font-semibold text-sky-600 hover:underline dark:text-sky-400"
                  >
                    Forgot Password?
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="font-semibold text-sky-600 hover:underline dark:text-sky-400"
                  >
                    Sign Up
                  </button>
                </div>
              )}

              {authNotice && (
                <p
                  role="status"
                  className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs leading-relaxed text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200"
                >
                  {authNotice}
                </p>
              )}

              <button
                type="submit"
                className="w-full rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:from-sky-500 hover:to-blue-500"
              >
                {authMode === 'forgot'
                  ? 'Send Reset Link'
                  : authMode === 'signup'
                    ? 'Create Account'
                    : t.navSignIn}
              </button>
            </form>

            {authMode !== 'signin' && (
              <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="font-semibold text-sky-600 hover:underline dark:text-sky-400"
                >
                  Back to {t.navSignIn}
                </button>
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
