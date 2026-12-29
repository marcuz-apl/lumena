import { BarChart3, Compass, Layers, Sparkles } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

export function Navbar() {
  const { pathname } = useLocation();
  const linkCls = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
      active
        ? 'bg-[#003057] text-white'
        : 'text-slate-700 hover:bg-stone-200/70 hover:text-slate-900'
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2 font-bold tracking-tight text-[#003057]">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#003057] text-[#B3A369]">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="text-lg">Lumena</span>
          <span className="hidden rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-900 sm:inline">
            Free Open Studio
          </span>
        </Link>
        <nav aria-label="Primary" className="flex items-center gap-1.5">
          <Link to="/" className={linkCls(pathname === '/')}>
            <Compass className="h-4 w-4" />
            Showcase
          </Link>
          <Link to="/templates" className={linkCls(pathname === '/templates')}>
            <Layers className="h-4 w-4" />
            Templates
          </Link>
          <Link to="/studio/bar-chart-race" className={linkCls(pathname.startsWith('/studio'))}>
            <BarChart3 className="h-4 w-4" />
            Create
          </Link>
        </nav>
      </div>
    </header>
  );
}
