import { Globe, Heart, Linkedin, Lock, Mail, Sparkles, Twitter, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';

type FooterModal = 'disclaimer' | 'tribute' | null;

export function Footer() {
  const { t } = useI18n();
  const [modal, setModal] = useState<FooterModal>(null);
  const year = new Date().getFullYear();

  useEffect(() => {
    if (!modal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModal(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [modal]);

  const socialBtnCls =
    'inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:border-sky-300 hover:text-sky-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-sky-500/60 dark:hover:text-sky-300';

  return (
    <>
      <footer className="mt-16 border-t border-sky-100 bg-white dark:border-slate-800 dark:bg-slate-900/70">
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6">
          <div className="grid gap-8 md:grid-cols-12">
            <div className="md:col-span-5">
              <Link to="/" className="inline-flex items-center gap-2.5 font-bold text-slate-900 dark:text-white">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm">
                  <Sparkles className="h-4 w-4" />
                </span>
                <span className="text-lg tracking-tight">Lumena</span>
              </Link>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {t.footerTagline}
              </p>
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Lock className="h-3.5 w-3.5" />
                {t.footerPrivacyBadge}
              </p>
            </div>

            <div className="md:col-span-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">{t.footerExplore}</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
                <li><Link to="/" className="transition hover:text-sky-600 dark:hover:text-sky-300">{t.galleryTitle}</Link></li>
                <li><Link to="/templates" className="transition hover:text-sky-600 dark:hover:text-sky-300">{t.navTemplates}</Link></li>
                <li><Link to="/v/east-asian-go-champions-1980-2026" className="transition hover:text-sky-600 dark:hover:text-sky-300">Go Champions Race</Link></li>
                <li><Link to="/admin" className="transition hover:text-sky-600 dark:hover:text-sky-300">{t.footerAdminPreview}</Link></li>
              </ul>
            </div>

            <div className="md:col-span-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">{t.footerCreate}</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
                <li><Link to="/studio/bar-chart-race" className="transition hover:text-sky-600 dark:hover:text-sky-300">Bar Chart Race Studio</Link></li>
                <li><Link to="/studio/line-chart-race" className="transition hover:text-sky-600 dark:hover:text-sky-300">Line Chart Race</Link></li>
                <li><Link to="/studio/choropleth-map" className="transition hover:text-sky-600 dark:hover:text-sky-300">World Choropleth Map</Link></li>
                <li><Link to="/studio/animated-bubble" className="transition hover:text-sky-600 dark:hover:text-sky-300">Animated Bubble Chart</Link></li>
              </ul>
            </div>

            <div className="md:col-span-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">{t.footerExports}</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
                <li>PNG (1x / 2x / 3x)</li>
                <li>Scalable SVG</li>
                <li>MP4 / WebM Video</li>
                <li>Animated GIF</li>
              </ul>
            </div>
          </div>

          {/* Bottom Bar: Left (Disclaimer, Tribute) | Center (Copyright) | Right (4 Social Icons) */}
          <div className="mt-10 grid grid-cols-1 items-center gap-4 border-t border-slate-100 pt-6 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400 md:grid-cols-[1fr_auto_1fr]">
            <div className="flex items-center justify-center gap-4 md:justify-self-start">
              <button
                type="button"
                onClick={() => setModal('disclaimer')}
                className="font-semibold text-slate-600 transition hover:text-sky-600 dark:text-slate-300 dark:hover:text-sky-300"
              >
                Disclaimer
              </button>
              <button
                type="button"
                onClick={() => setModal('tribute')}
                className="inline-flex items-center gap-1 font-semibold text-slate-600 transition hover:text-sky-600 dark:text-slate-300 dark:hover:text-sky-300"
              >
                <Heart className="h-3.5 w-3.5 text-amber-500" />
                Tribute
              </button>
            </div>

            <p className="text-center md:justify-self-center">
              © {year} Lumena, Powered by <strong className="font-semibold text-slate-700 dark:text-slate-200">Alfazen Inc.</strong>, All rights reserved.
            </p>

            <div className="flex items-center justify-center gap-2 md:justify-self-end">
              <a href="https://alfazen.ca" target="_blank" rel="noreferrer" aria-label="Website" title="Website" className={socialBtnCls}>
                <Globe className="h-3.5 w-3.5" />
              </a>
              <a href="mailto:hello@alfazen.ca" aria-label="Email" title="Email" className={socialBtnCls}>
                <Mail className="h-3.5 w-3.5" />
              </a>
              <a href="https://www.linkedin.com" target="_blank" rel="noreferrer" aria-label="LinkedIn" title="LinkedIn" className={socialBtnCls}>
                <Linkedin className="h-3.5 w-3.5" />
              </a>
              <a href="https://x.com" target="_blank" rel="noreferrer" aria-label="Twitter / X" title="Twitter / X" className={socialBtnCls}>
                <Twitter className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      </footer>

      {modal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={modal === 'disclaimer' ? 'Disclaimer' : 'Tribute'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-[#111827]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-50">
                {modal === 'tribute' && <Heart className="h-4 w-4 text-amber-500" />}
                {modal === 'disclaimer' ? 'Disclaimer' : 'Tribute'}
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Close dialog"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modal === 'disclaimer' ? (
              <div className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                <p>
                  Curated showcase datasets are compiled from public sources (including Wikipedia / Go4Go, WHO, World Bank, IMF, IOC, and Our World in Data) for educational and illustrative storytelling.
                </p>
                <p>
                  Visualizations are provided “as is” without warranty of completeness or accuracy. Please verify figures against original primary sources before citing them in formal publications.
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                <p>
                  {t.footerTribute}
                </p>
                <p>
                  Lumena was built to honor the resilience of completing a Master of Science in Data Analytics at Georgia Tech during the 2019–2022 COVID-19 era—and to give everyone a joyful, open tool for turning numbers into stories.
                </p>
                <p className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-center text-xs font-semibold text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200">
                  100% Free · Client-Side Export · Privacy-First
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setModal(null)}
              className="mt-5 w-full rounded-xl bg-sky-600 py-2 text-sm font-semibold text-white transition hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
