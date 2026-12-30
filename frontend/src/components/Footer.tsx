import { Globe, Heart, Linkedin, Mail, Twitter, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';

type FooterModal = 'disclaimer' | 'tribute' | null;

export function Footer() {
  const { t } = useI18n();
  const { pathname } = useLocation();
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

  const handleContactClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (pathname === '/') {
      const target = document.getElementById('contact');
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  const socialBtnCls =
    'inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:border-sky-300 hover:text-sky-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-sky-500/60 dark:hover:text-sky-300';

  return (
    <>
      <footer className="mt-8 border-t border-sky-100 bg-white/90 dark:border-slate-800 dark:bg-slate-900/80">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-center gap-3 px-4 py-4 text-xs text-slate-500 dark:text-slate-400 sm:px-6 md:grid-cols-[1fr_auto_1fr]">
          {/* Left: Disclaimer, Tribute, Contact */}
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
            <Link
              to="/#contact"
              onClick={handleContactClick}
              className="font-semibold text-slate-600 transition hover:text-sky-600 dark:text-slate-300 dark:hover:text-sky-300"
            >
              Contact
            </Link>
          </div>

          {/* Center: Copyright */}
          <p className="text-center md:justify-self-center">
            © {year} Lumena, Powered by{' '}
            <strong className="font-semibold text-slate-700 dark:text-slate-200">Alfazen Inc.</strong>, All rights reserved.
          </p>

          {/* Right: 4 Social Icons */}
          <div className="flex items-center justify-center gap-2 md:justify-self-end">
            <a href="https://alfazen.org" target="_blank" rel="noreferrer" aria-label="Alfazen Website" title="https://alfazen.org" className={socialBtnCls}>
              <Globe className="h-3.5 w-3.5" />
            </a>
            <a href="mailto:info@alfazen.org" aria-label="Email info@alfazen.org" title="info@alfazen.org" className={socialBtnCls}>
              <Mail className="h-3.5 w-3.5" />
            </a>
            <a href="https://www.linkedin.com/in/marcuszou" target="_blank" rel="noreferrer" aria-label="LinkedIn" title="LinkedIn /in/marcuszou" className={socialBtnCls}>
              <Linkedin className="h-3.5 w-3.5" />
            </a>
            <a href="https://x.com/marcuszou" target="_blank" rel="noreferrer" aria-label="Twitter / X" title="Twitter / X @marcuszou" className={socialBtnCls}>
              <Twitter className="h-3.5 w-3.5" />
            </a>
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
                <p>{t.footerTribute}</p>
                <p>
                  Lumena was built to honor the resilience of completing a Master of Science in Data Analytics at Georgia Tech during the 2019–2022 COVID-19 era—and to give everyone a joyful, open tool for turning numbers into stories.
                </p>
                <p className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-center text-xs font-semibold text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200">
                  Lumena v{__APP_VERSION__} · 100% Free · Client-Side Export · Privacy-First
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
