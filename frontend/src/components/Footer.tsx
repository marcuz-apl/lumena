import { Heart, Lock, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-sky-100 bg-white dark:border-slate-800 dark:bg-slate-900/70">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 md:grid-cols-12">
          <div className="md:col-span-5">
            <Link to="/" className="inline-flex items-center gap-2.5 font-bold text-slate-900">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm">
                <Sparkles className="h-4 w-4" />
              </span>
              <span className="text-lg tracking-tight">Lumena</span>
            </Link>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-600">
              A free, lightweight, open-to-the-world platform for interactive and animated data storytelling—created in tribute to the Georgia Tech MS in Data Analytics journey (2019–2022).
            </p>
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
              <Lock className="h-3.5 w-3.5" />
              Guest files (≤ 10 MB) stay local in your browser
            </p>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Explore</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li><Link to="/" className="transition hover:text-sky-600">Showcase Gallery</Link></li>
              <li><Link to="/templates" className="transition hover:text-sky-600">Template Picker</Link></li>
              <li><Link to="/v/east-asian-go-champions-1980-2026" className="transition hover:text-sky-600">Go Champions Race</Link></li>
              <li><Link to="/admin" className="transition hover:text-sky-600">Admin Preview</Link></li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Create</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li><Link to="/studio/bar-chart-race" className="transition hover:text-sky-600">Bar Chart Race Studio</Link></li>
              <li><Link to="/studio/line-chart-race" className="transition hover:text-sky-600">Line Chart Race</Link></li>
              <li><Link to="/studio/choropleth-map" className="transition hover:text-sky-600">World Choropleth Map</Link></li>
              <li><Link to="/studio/animated-bubble" className="transition hover:text-sky-600">Animated Bubble Chart</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Exports</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>PNG (1x / 2x / 3x)</li>
              <li>Scalable SVG</li>
              <li>MP4 / WebM Video</li>
              <li>Animated GIF</li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-6 text-xs text-slate-500">
          <p className="inline-flex items-center gap-1">
            Built with <Heart className="h-3.5 w-3.5 text-amber-500" /> as an open data visualization tribute · Georgia Tech OMS Analytics (2019–2022)
          </p>
          <p>100% Free · Client-Side Export · Privacy-First</p>
        </div>
      </div>
    </footer>
  );
}
