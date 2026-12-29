import { afterEach, describe, expect, it, vi } from 'vitest';
import { escapeXml, formatValue } from '../engine/primitives/format';
import { computePlotRect, drawEditorialFrame, renderEditorialFrameSvg } from '../engine/primitives/frame';
import { clamp01, easeInOutCubic, lerp, sampleTimeIndex } from '../engine/primitives/motion';
import { createColorScale, getPaletteColors, getThemeColors } from '../engine/primitives/palettes';
import { ANIMATION_CONFIG_SECTION, BASE_SHARED_CONFIG, SHARED_CONFIG_SECTIONS } from '../engine/primitives/configSchemas';
import { PlaybackController } from '../engine/primitives/playback';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Engine primitives', () => {
  it('provides colorblind-safe Okabe-Ito and Old Gold & Navy palettes', () => {
    expect(getPaletteColors('okabe-ito')).toContain('#E69F00');
    expect(getPaletteColors('old-gold-navy')).toContain('#003057');
    const colorOf = createColorScale(['South Korea', 'China', 'Japan'], 'old-gold-navy');
    expect(colorOf('South Korea')).not.toBe(colorOf('China'));
    expect(colorOf('South Korea')).toBe(colorOf('South Korea'));
    expect(colorOf('Unknown Country')).toBeTruthy();

    const light = getThemeColors('light');
    const dark = getThemeColors('dark');
    expect(light.bg).toBe('#FFFFFF');
    expect(dark.bg).toBe('#0F172A');
  });

  it('formats numbers with compact notation and escapes SVG XML safely', () => {
    expect(formatValue(1_250_000, { decimals: 1, compact: true })).toBe('1.3M');
    expect(formatValue(2_500_000_000, { decimals: 1, compact: true })).toBe('2.5B');
    expect(formatValue(15_400, { decimals: 1, compact: true })).toBe('15.4K');
    expect(formatValue(42.5, { prefix: '$', suffix: 'B', decimals: 1 })).toBe('$42.5B');
    expect(formatValue(Number.NaN)).toBe('—');
    expect(escapeXml(`<script>"a & b's"</script>`)).toBe('&lt;script&gt;&quot;a &amp; b&apos;s&quot;&lt;/script&gt;');
  });

  it('interpolates timeline indices and renders escaped SVG editorial frame', () => {
    expect(clamp01(-0.5)).toBe(0);
    expect(clamp01(1.5)).toBe(1);
    expect(clamp01(Number.NaN)).toBe(0);
    expect(lerp(10, 20, 0.25)).toBe(12.5);
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
    expect(sampleTimeIndex(5, 0.5)).toEqual({ lower: 2, upper: 2, alpha: 0 });
    expect(sampleTimeIndex(1, 0.5)).toEqual({ lower: 0, upper: 0, alpha: 0 });

    const rect = computePlotRect({ width: 1000, height: 600 }, BASE_SHARED_CONFIG);
    expect(rect.width).toBeGreaterThan(700);

    const svg = renderEditorialFrameSvg(
      { width: 800, height: 500 },
      { ...BASE_SHARED_CONFIG, title: 'A & B <Test>', showWatermark: true },
      '<rect x="0" y="0" width="10" height="10" />'
    );
    expect(svg).toContain('A &amp; B &lt;Test&gt;');
    expect(svg).toContain('Made with Lumena');
    expect(SHARED_CONFIG_SECTIONS.length).toBe(4);
    expect(ANIMATION_CONFIG_SECTION.id).toBe('animation');
  });

  it('controls playback progress, speed, and loop state', () => {
    const events: number[] = [];
    const ctrl = new PlaybackController({
      durationSec: 10,
      onChange: (state) => events.push(state.t),
    });
    ctrl.seek(0.4);
    ctrl.setSpeed(2);
    ctrl.setLoop(true);
    ctrl.setDuration(0.1);
    expect(ctrl.getState()).toMatchObject({ t: 0.4, speed: 2, loop: true, playing: false, durationSec: 0.5 });
    expect(events).toContain(0.4);
    ctrl.destroy();
  });

  it('draws editorial frame on canvas and escapes SVG legend and source metadata', () => {
    const fillTexts: string[] = [];
    let cleared = false;
    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      fillRect: vi.fn(),
      clearRect: vi.fn(() => {
        cleared = true;
      }),
      fillText: vi.fn((text: string) => {
        fillTexts.push(text);
      }),
      measureText: vi.fn((text: string) => ({ width: text.length * 7 })),
      fillStyle: '',
      font: '',
      textBaseline: 'alphabetic',
      textAlign: 'left',
    } as unknown as CanvasRenderingContext2D;

    const plot = drawEditorialFrame(
      mockCtx,
      { width: 800, height: 500 },
      { ...BASE_SHARED_CONFIG, title: 'Chart', subtitle: 'Sub', sourceName: 'Src', showWatermark: true },
      [{ label: 'Alpha', color: '#003057' }],
      true
    );
    expect(cleared).toBe(true);
    expect(plot.width).toBeGreaterThan(600);
    expect(fillTexts).toEqual(['Chart', 'Sub', 'Alpha', 'Src', 'Made with Lumena']);

    const darkSvg = renderEditorialFrameSvg(
      { width: 800, height: 500 },
      { ...BASE_SHARED_CONFIG, themeMode: 'dark', sourceName: 'OECD & UN', showWatermark: false },
      '<g />',
      [{ label: 'A & B', color: '#E69F00' }]
    );
    expect(darkSvg).toContain('fill="#0F172A"');
    expect(darkSvg).toContain('OECD &amp; UN');
    expect(darkSvg).toContain('A &amp; B');
    expect(darkSvg).not.toContain('Made with Lumena');
  });

  it('advances playback via requestAnimationFrame and handles non-looping completion', () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    const ctrl = new PlaybackController({
      durationSec: 1,
      loop: false,
      endHoldSec: 0.05,
      onChange: () => {},
    });

    ctrl.toggle();
    expect(ctrl.getState().playing).toBe(true);
    expect(rafCallbacks).toHaveLength(1);

    // Simulate frame ticks in 0.1s steps until t reaches 1 and hold expires
    let ts = 0;
    for (let i = 0; i < 15 && rafCallbacks.length > 0; i++) {
      const cb = rafCallbacks.shift()!;
      cb(ts);
      ts += 100;
    }

    expect(ctrl.getState().t).toBe(1);
    expect(ctrl.getState().playing).toBe(false);
    ctrl.destroy();
  });
});
