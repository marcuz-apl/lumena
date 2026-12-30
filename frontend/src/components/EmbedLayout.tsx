import type { ReactNode } from 'react';

interface EmbedLayoutProps {
  children: ReactNode;
  showWatermark?: boolean;
}

export function EmbedLayout({ children, showWatermark = true }: EmbedLayoutProps) {
  return (
    <div className="relative flex min-h-screen flex-col bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="flex flex-1 flex-col p-3 sm:p-4">{children}</div>
      {showWatermark && (
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="fixed right-3 bottom-3 z-30 inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/90 px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-xs backdrop-blur-xs transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:text-sky-300"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-sky-500" aria-hidden="true" />
          Powered by Lumena
        </a>
      )}
    </div>
  );
}
