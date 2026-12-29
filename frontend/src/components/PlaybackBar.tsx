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
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 bg-white px-4 py-2.5 shadow-xs">
      <button
        type="button"
        onClick={onToggle}
        aria-label={playing ? 'Pause animation' : 'Play animation'}
        className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#003057] text-white transition hover:bg-[#00457c]"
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
        className="h-1.5 flex-1 cursor-pointer accent-[#003057]"
      />

      {periodLabel && (
        <span className="tabular-nums min-w-[54px] text-right text-sm font-semibold text-slate-800">
          {periodLabel}
        </span>
      )}

      <div className="flex items-center gap-1 rounded-lg bg-stone-100 p-0.5">
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onSpeedChange(s)}
            className={`tabular-nums rounded-md px-2 py-1 text-xs font-medium transition ${
              speed === s ? 'bg-white text-[#003057] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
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
          loop ? 'border-[#003057] bg-[#003057]/10 text-[#003057]' : 'border-stone-200 text-slate-500'
        }`}
      >
        <Repeat className="h-3.5 w-3.5" />
        Loop
      </button>
    </div>
  );
}
