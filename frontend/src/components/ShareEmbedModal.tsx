import { AlertTriangle, Check, Copy, Link2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Visibility } from '../types/api';

type EmbedAspect = '16:9' | '4:3' | '1:1' | 'fixed';

interface ShareEmbedModalProps {
  isOpen: boolean;
  onClose: () => void;
  kind: 'visualization' | 'story';
  slug: string;
  title: string;
  visibility: Visibility;
  allowEmbed: boolean;
  isOwner: boolean;
  onUpdateSettings?: (patch: { visibility: Visibility; allowEmbed: boolean }) => Promise<void>;
}

const ASPECT_OPTIONS: { id: EmbedAspect; label: string; paddingBottom?: string; height?: number }[] = [
  { id: '16:9', label: '16:9', paddingBottom: '56.25%' },
  { id: '4:3', label: '4:3', paddingBottom: '75%' },
  { id: '1:1', label: '1:1', paddingBottom: '100%' },
  { id: 'fixed', label: 'Fixed (520px)', height: 520 },
];

export function ShareEmbedModal({
  isOpen,
  onClose,
  kind,
  slug,
  title,
  visibility,
  allowEmbed,
  isOwner,
  onUpdateSettings,
}: ShareEmbedModalProps) {
  const [aspect, setAspect] = useState<EmbedAspect>('16:9');
  const [showControls, setShowControls] = useState(true);
  const [showWatermark, setShowWatermark] = useState(true);
  const [autoplay, setAutoplay] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const sharePath = kind === 'story' ? `/stories/${slug}` : `/v/${slug}`;
  const shareUrl = `${origin}${sharePath}`;

  const embedUrl = useMemo(() => {
    const base = kind === 'story' ? `${origin}/embed/story/${slug}` : `${origin}/embed/${slug}`;
    const params = new URLSearchParams();
    if (!showControls) params.set('controls', '0');
    if (!showWatermark) params.set('watermark', '0');
    if (autoplay && kind === 'visualization') params.set('autoplay', '1');
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  }, [origin, kind, slug, showControls, showWatermark, autoplay]);

  const snippet = useMemo(() => {
    const safeTitle = title
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
    const option = ASPECT_OPTIONS.find((o) => o.id === aspect) ?? ASPECT_OPTIONS[0];
    if (option.id === 'fixed') {
      return `<iframe src="${embedUrl}" title="${safeTitle}" width="100%" height="${option.height}" style="border:0;border-radius:12px;" loading="lazy" allowfullscreen></iframe>`;
    }
    return `<div style="position:relative;width:100%;padding-bottom:${option.paddingBottom};height:0;overflow:hidden;border-radius:12px;"><iframe src="${embedUrl}" title="${safeTitle}" style="position:absolute;top:0;left:0;width:100%;height:100%;border:0;" loading="lazy" allowfullscreen></iframe></div>`;
  }, [aspect, embedUrl, title]);

  if (!isOpen) return null;

  const showExternalWarning = visibility === 'private' || !allowEmbed;

  const handleCopy = async (text: string, target: 'share' | 'embed') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
    if (target === 'share') {
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1800);
    } else {
      setCopiedEmbed(true);
      setTimeout(() => setCopiedEmbed(false), 1800);
    }
  };

  const updateSettings = async (patch: { visibility: Visibility; allowEmbed: boolean }) => {
    if (!onUpdateSettings) return;
    setSavingSettings(true);
    setSettingsError(null);
    try {
      await onUpdateSettings(patch);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Failed to update settings');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Share and embed ${title}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Share &amp; Embed
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* Share Link */}
          <div>
            <label
              htmlFor="share-url-input"
              className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-300"
            >
              Share Link
            </label>
            <div className="flex gap-2">
              <input
                id="share-url-input"
                type="text"
                readOnly
                value={shareUrl}
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:outline-2 focus:outline-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => void handleCopy(shareUrl, 'share')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                {copiedShare ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedShare ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          {/* Owner Settings */}
          {isOwner && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700/80 dark:bg-slate-800/50">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="share-visibility-select"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Visibility
                  </label>
                  <select
                    id="share-visibility-select"
                    value={visibility}
                    disabled={savingSettings}
                    onChange={(e) =>
                      void updateSettings({
                        visibility: e.target.value as Visibility,
                        allowEmbed,
                      })
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-2 focus:outline-sky-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="private">Private (only you)</option>
                    <option value="unlisted">Unlisted (anyone with link)</option>
                    <option value="public">Public</option>
                  </select>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={allowEmbed}
                    disabled={savingSettings}
                    onChange={(e) =>
                      void updateSettings({
                        visibility,
                        allowEmbed: e.target.checked,
                      })
                    }
                    className="h-4 w-4 rounded border-slate-300 accent-sky-600"
                  />
                  Allow embedding
                </label>
              </div>
              {settingsError && <p className="text-xs text-red-600 dark:text-red-400">{settingsError}</p>}
            </div>
          )}

          {showExternalWarning && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <p>
                {visibility === 'private'
                  ? "This item is private, so embeds won't load externally until you change visibility to Unlisted or Public."
                  : "Embedding is currently disabled, so embeds won't load externally."}
              </p>
            </div>
          )}

          {/* Embed Snippet Builder */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-300">
                Responsive iframe Embed
              </span>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {ASPECT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAspect(opt.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                      aspect === opt.id
                        ? 'bg-white text-sky-700 shadow-2xs dark:bg-slate-700 dark:text-sky-300'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showControls}
                  onChange={(e) => setShowControls(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 accent-sky-600"
                />
                Show playback controls
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showWatermark}
                  onChange={(e) => setShowWatermark(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 accent-sky-600"
                />
                Show Lumena watermark
              </label>
              {kind === 'visualization' && (
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={autoplay}
                    onChange={(e) => setAutoplay(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-sky-600"
                  />
                  Autoplay
                </label>
              )}
            </div>

            <textarea
              data-testid="embed-snippet"
              readOnly
              rows={4}
              value={snippet}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-800 focus:outline-2 focus:outline-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleCopy(snippet, 'embed')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400"
              >
                {copiedEmbed ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedEmbed ? 'Snippet Copied' : 'Copy Embed Code'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
