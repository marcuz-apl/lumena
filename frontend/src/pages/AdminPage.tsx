import { Activity, Database, Eye, Layers, ShieldCheck, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../api/client';
import type { AdminOverviewResponse } from '../types/api';

export function AdminPage() {
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiClient
      .getAdminOverview()
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Failed to load admin overview: {error}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Read-Only Preview
          </span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Admin Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Live database health, templates, showcase views, and anonymized visitor activity. Editing and user management unlock with authentication in Phases 2–3.
          </p>
        </div>
        {data && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
            <Database className="h-4 w-4" />
            <span>{data.dbDialect.toUpperCase()} · v{data.version} · Guest {data.maxGuestUploadMb} MB / User {data.maxUserUploadMb} MB</span>
          </div>
        )}
      </div>

      {data && (
        <>
          <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Templates', value: data.counts.templates, icon: Layers },
              { label: 'Curated Showcases', value: data.counts.showcases, icon: Sparkles },
              { label: 'Total Views', value: data.counts.totalViews, icon: Eye },
              { label: 'Visit Log Events', value: data.counts.visitLogs, icon: Activity },
            ].map(({ label, value, icon: Icon }) => (
              <div
                key={label}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span>{label}</span>
                  <Icon className="h-4 w-4 text-sky-600" />
                </div>
                <p className="tabular-nums mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">{value}</p>
              </div>
            ))}
          </section>

          <section className="mt-8 grid gap-6 lg:grid-cols-2">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Templates</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">Name</th>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5">Animated</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.templates.map((t) => (
                      <tr key={t.slug}>
                        <td className="px-4 py-2.5 font-semibold text-slate-800 dark:text-slate-100">{t.name}</td>
                        <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{t.category}</td>
                        <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{t.supportsAnimation ? 'Yes' : 'No'}</td>
                        <td className="px-4 py-2.5">
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            {t.enabled ? 'Enabled' : 'Disabled'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Curated Showcases</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">Title</th>
                      <th className="px-4 py-2.5">Template</th>
                      <th className="px-4 py-2.5 text-right">Views</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.showcases.map((sc) => (
                      <tr key={sc.slug}>
                        <td className="px-4 py-2.5 font-semibold text-slate-800 dark:text-slate-100">
                          <Link to={`/v/${sc.slug}`} className="hover:text-sky-600">
                            {sc.title}
                          </Link>
                          {sc.isFeatured && (
                            <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Hero
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{sc.templateSlug}</td>
                        <td className="tabular-nums px-4 py-2.5 text-right font-semibold text-slate-700 dark:text-slate-200">
                          {sc.viewCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Recent Anonymized Visit Logs (no raw IPs)</h2>
              <div className="flex flex-wrap gap-2 text-[11px]">
                {Object.entries(data.eventsByType).map(([ev, cnt]) => (
                  <span key={ev} className="tabular-nums rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {ev}: {cnt}
                  </span>
                ))}
              </div>
            </div>
            {data.recentVisits.length === 0 ? (
              <p className="px-5 py-6 text-xs text-slate-500 dark:text-slate-400">
                No visit events recorded yet. Open a showcase or export a chart to see anonymized telemetry here.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">Event</th>
                      <th className="px-4 py-2.5">Path</th>
                      <th className="px-4 py-2.5">Template</th>
                      <th className="px-4 py-2.5">Session Hash</th>
                      <th className="px-4 py-2.5">Time (UTC)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.recentVisits.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-2 font-semibold text-sky-700 dark:text-sky-300">{log.eventType}</td>
                        <td className="px-4 py-2 font-mono text-[11px] text-slate-700 dark:text-slate-300">{log.path}</td>
                        <td className="px-4 py-2 text-slate-600 dark:text-slate-300">{log.templateSlug ?? '—'}</td>
                        <td className="px-4 py-2 font-mono text-[11px] text-slate-500">{log.sessionHashShort ?? '—'}</td>
                        <td className="tabular-nums px-4 py-2 text-slate-500">{new Date(log.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
