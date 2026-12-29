import { clamp01 } from './motion';

export interface PlaybackState {
  t: number;
  playing: boolean;
  speed: number;
  loop: boolean;
  durationSec: number;
}

export interface PlaybackOptions {
  durationSec?: number;
  loop?: boolean;
  speed?: number;
  initialT?: number;
  endHoldSec?: number;
  onChange: (state: PlaybackState) => void;
}

export class PlaybackController {
  private t: number;
  private playing = false;
  private speed: number;
  private loop: boolean;
  private durationSec: number;
  private endHoldSec: number;
  private holdElapsed = 0;
  private rafId: number | null = null;
  private lastTs: number | null = null;
  private onChange: (state: PlaybackState) => void;

  constructor(opts: PlaybackOptions) {
    this.durationSec = Math.max(0.5, opts.durationSec ?? 12);
    this.loop = opts.loop ?? true;
    this.speed = opts.speed ?? 1;
    this.t = clamp01(opts.initialT ?? 0);
    this.endHoldSec = opts.endHoldSec ?? 1.2;
    this.onChange = opts.onChange;
  }

  getState(): PlaybackState {
    return {
      t: this.t,
      playing: this.playing,
      speed: this.speed,
      loop: this.loop,
      durationSec: this.durationSec,
    };
  }

  private emit() {
    this.onChange(this.getState());
  }

  private tick = (ts: number) => {
    if (!this.playing) return;
    if (this.lastTs === null) {
      this.lastTs = ts;
    }
    const dtSec = Math.min(0.1, (ts - this.lastTs) / 1000);
    this.lastTs = ts;

    if (this.t >= 1) {
      this.holdElapsed += dtSec;
      if (this.holdElapsed >= this.endHoldSec) {
        if (this.loop) {
          this.t = 0;
          this.holdElapsed = 0;
        } else {
          this.playing = false;
          this.emit();
          return;
        }
      }
    } else {
      this.t = clamp01(this.t + (dtSec * this.speed) / this.durationSec);
      if (this.t >= 1) this.holdElapsed = 0;
    }

    this.emit();
    this.rafId = requestAnimationFrame(this.tick);
  };

  play() {
    if (this.playing) return;
    if (this.t >= 1) this.t = 0;
    this.playing = true;
    this.lastTs = null;
    this.holdElapsed = 0;
    this.emit();
    if (typeof requestAnimationFrame !== 'undefined') {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  pause() {
    this.playing = false;
    if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.lastTs = null;
    this.emit();
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  seek(t: number) {
    this.t = clamp01(t);
    this.holdElapsed = 0;
    this.emit();
  }

  setSpeed(speed: number) {
    this.speed = speed;
    this.emit();
  }

  setLoop(loop: boolean) {
    this.loop = loop;
    this.emit();
  }

  setDuration(durationSec: number) {
    this.durationSec = Math.max(0.5, durationSec);
    this.emit();
  }

  destroy() {
    this.pause();
  }
}
