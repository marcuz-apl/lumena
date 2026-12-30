import { Pause, Play, Repeat } from 'lucide-react';

interface PlaybackBarProps {
  playing: boolean;
  t: number;
  speed: number;
  loop: boolean;
  periodLabel?: string;
  onToggle: () => void;
  onSeek: (t: number) => void;
  onSpeedChange: (speed: number) => void;
  onLoopToggle: () => void;
}

const SPEEDS = [0.5, 1, 2, 4];

export function PlaybackBar({
  playing,
  t,
  speed,
  loop,
  periodLabel,
  onToggle,
  onSeek,
  onSpeedChange,
  onLoopToggle,
}: PlaybackBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs dark:border-slate-700/80 dark:bg-slate-900/90">
      <button
        type="button"
        onClick={onToggle}
        aria-label={playing ? 'Pause animation' : 'Play animation'}
        className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-sky-600 text-white shadow-sm transition hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400"
      >
        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-0.5" />}
      </button>

      <input
        type="range"
        aria-label="Animation timeline"
        min={0}
        max={1000}
        value={Math.round(t * 1000)}
        onChange={(e) => onSeek(Number(e.target.value) / 1000)}
        className="h-1.5 flex-1 cursor-pointer accent-sky-600 dark:accent-sky-400"
      />

      {periodLabel && (
        <span className="tabular-nums min-w-[54px] text-right text-sm font-semibold text-slate-800 dark:text-slate-100">
          {periodLabel}
        </span>
      )}

      <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onSpeedChange(s)}
            className={`tabular-nums rounded-md px-2 py-1 text-xs font-medium transition ${
              speed === s
                ? 'bg-white text-sky-700 shadow-2xs dark:bg-slate-700 dark:text-sky-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {s}x
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={onLoopToggle}
        aria-pressed={loop}
        aria-label="Toggle loop"
        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
          loop
            ? 'border-sky-500/50 bg-sky-50 text-sky-700 dark:border-sky-500/50 dark:bg-sky-500/15 dark:text-sky-300'
            : 'border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400'
        }`}
      >
        <Repeat className="h-3.5 w-3.5" />
        Loop
      </button>
    </div>
  );
}
