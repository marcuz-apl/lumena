import { BarChart3, Compass, FolderKanban, Layers, LogIn, LogOut, Sparkles } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { LanguageToggle } from './LanguageToggle';
import { ThemeToggle } from './ThemeToggle';

export function Navbar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { user, logout } = useAuth();

  const handleSignOut = async () => {
    await logout();
    if (pathname === '/library' || pathname.endsWith('/edit')) {
      navigate('/');
    }
  };

  const linkCls = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
      active
        ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/20'
        : 'text-slate-600 hover:bg-sky-50 hover:text-sky-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-sky-300'
    }`;

  return (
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

        {/* Right: Auth, Language (2nd rightmost), Theme (rightmost) */}
        <div className="flex items-center gap-2 justify-self-end">
          {user ? (
            <>
              <Link
                to="/library"
                className={linkCls(pathname === '/library')}
              >
                <FolderKanban className="h-4 w-4" />
                <span className="hidden sm:inline">{t.myLibrary}</span>
              </Link>
              <span className="hidden max-w-[120px] truncate text-xs font-semibold text-slate-600 dark:text-slate-300 lg:inline">
                {user.displayName}
              </span>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                aria-label={t.signOut}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.signOut}</span>
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.navSignIn}</span>
            </Link>
          )}
          <LanguageToggle />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
