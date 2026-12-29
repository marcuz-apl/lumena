import { describe, expect, it, vi } from 'vitest';
import { parseDelimitedText } from '../engine/data/normalizer';
import { barChartRaceTemplate } from '../engine/templates/bar-chart-race';
import { lineChartRaceTemplate } from '../engine/templates/line-chart-race';

function createMockCanvasCtx() {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    fillRect: vi.fn(),
    clearRect: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn((text: string) => ({ width: text.length * 7 })),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    roundRect: vi.fn(),
    arc: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    globalAlpha: 1,
    font: '',
    textBaseline: 'alphabetic',
    textAlign: 'left',
  } as unknown as CanvasRenderingContext2D;
}

describe('Race templates (bar-chart-race & line-chart-race)', () => {
  it('bar-chart-race auto-maps wide tables, handles ties/single-row edge cases, renders deterministic SVG, and hit-tests', () => {
    const wide = parseDelimitedText(
      [
        'Player,Country,1980,1982,1984',
        'Lee Chang-ho,South Korea,0,2,5',
        'Cho Chikun,Japan,2,2,4',
        'Ke Jie,China,-1,1,6',
      ].join('\n'),
      ','
    );
    const mapping = barChartRaceTemplate.autoMapColumns(wide);
    expect(mapping.entity).toBe('Player');
    expect(mapping.group).toBe('Country');

    const cfg = { ...barChartRaceTemplate.defaultConfig, title: 'Go Race <Test>' };
    const prepared = barChartRaceTemplate.prepareData(wide, mapping, cfg);
    expect(prepared.times).toEqual(['1980', '1982', '1984']);

    const vp = { width: 900, height: 540 };
    const svg0 = barChartRaceTemplate.renderSvg(prepared, cfg, 0, vp);
    const svgHalf = barChartRaceTemplate.renderSvg(prepared, cfg, 0.5, vp);
    const svg1 = barChartRaceTemplate.renderSvg(prepared, cfg, 1, vp);
    expect(svg0).toContain('Go Race &lt;Test&gt;');
    expect(svgHalf).toContain('<rect');
    expect(svg1).toContain('Ke Jie');
    expect(svg1).toBe(barChartRaceTemplate.renderSvg(prepared, cfg, 1, vp));
    expect(svg0).toBe(barChartRaceTemplate.renderSvg(prepared, cfg, 0, vp));
    expect(svgHalf).toBe(barChartRaceTemplate.renderSvg(prepared, cfg, 0.5, vp));

    const hit = barChartRaceTemplate.hitTest(260, 150, prepared, cfg, 1, vp);
    expect(hit).not.toBeNull();
    expect(hit?.title).toBeTruthy();

    // Out-of-bounds hitTest returns null
    expect(barChartRaceTemplate.hitTest(5, 5, prepared, cfg, 1, vp)).toBeNull();

    // Single-row edge case does not throw
    const single = parseDelimitedText('Player,1980,1981,1982\nSolo,1,2,3', ',');
    const singlePrep = barChartRaceTemplate.prepareData(single, barChartRaceTemplate.autoMapColumns(single), cfg);
    expect(barChartRaceTemplate.renderSvg(singlePrep, cfg, 0.5, vp)).toContain('Solo');
  });

  it('bar-chart-race supports long tables, missing values, ranked-snapshot, period labels, and canvas rendering', () => {
    const long = parseDelimitedText(
      [
        'Entity,Year,Score',
        'Alpha,2020,10',
        'Alpha,2022,30',
        'Beta,2020,',
        'Beta,2021,20',
        'Beta,2022,25',
      ].join('\n'),
      ','
    );
    const mapping = barChartRaceTemplate.autoMapColumns(long);
    expect(mapping).toMatchObject({ entity: 'Entity', time: 'Year', value: 'Score' });

    const cfg = { ...barChartRaceTemplate.defaultConfig, variant: 'ranked-snapshot', missingMode: 'interpolate' as const };
    const prepared = barChartRaceTemplate.prepareData(long, mapping, cfg);
    expect(prepared.times).toEqual(['2020', '2021', '2022']);
    expect(barChartRaceTemplate.getCurrentPeriodLabel?.(prepared, 0.5)).toBe('2021');

    const vp = { width: 900, height: 540 };
    expect(barChartRaceTemplate.renderSvg(prepared, cfg, 0, vp)).toBe(
      barChartRaceTemplate.renderSvg(prepared, cfg, 1, vp)
    );

    const ctx = createMockCanvasCtx();
    barChartRaceTemplate.renderFrame(ctx, prepared, cfg, 0.5, vp);
    expect(ctx.roundRect).toHaveBeenCalled();

    const invalidPrep = barChartRaceTemplate.prepareData(long, {}, cfg);
    expect(invalidPrep.error).toBeTruthy();
  });

  it('line-chart-race supports long tables, area variant, deterministic SVG, and hitTest', () => {
    const longTable = parseDelimitedText(
      [
        'Region,Quarter,Vaccinated_Pct',
        'Europe,2021-Q1,10',
        'Europe,2021-Q2,45',
        'Europe,2021-Q4,70',
        'Asia,2021-Q1,5',
        'Asia,2021-Q2,35',
        'Asia,2021-Q4,80',
      ].join('\n'),
      ','
    );
    const mapping = lineChartRaceTemplate.autoMapColumns(longTable);
    expect(mapping).toMatchObject({ entity: 'Region', time: 'Quarter', value: 'Vaccinated_Pct' });

    const cfg = { ...lineChartRaceTemplate.defaultConfig, variant: 'area' };
    const prepared = lineChartRaceTemplate.prepareData(longTable, mapping, cfg);
    const vp = { width: 900, height: 520 };

    const svg0 = lineChartRaceTemplate.renderSvg(prepared, cfg, 0, vp);
    const svgMid = lineChartRaceTemplate.renderSvg(prepared, cfg, 0.5, vp);
    const svg1 = lineChartRaceTemplate.renderSvg(prepared, cfg, 1, vp);
    expect(svg0).toContain('<svg');
    expect(svgMid).toContain('<path');
    expect(svg1).toContain('Asia');
    expect(svg0).toBe(lineChartRaceTemplate.renderSvg(prepared, cfg, 0, vp));
    expect(svgMid).toBe(lineChartRaceTemplate.renderSvg(prepared, cfg, 0.5, vp));
    expect(svg1).toBe(lineChartRaceTemplate.renderSvg(prepared, cfg, 1, vp));

    // Hit-test near final endpoint and out-of-bounds
    const matchCircle = svg1.match(/<circle cx="([\d.]+)" cy="([\d.]+)"/);
    expect(matchCircle).not.toBeNull();
    const cx = Number(matchCircle![1]);
    const cy = Number(matchCircle![2]);
    const hit = lineChartRaceTemplate.hitTest(cx + 3, cy - 3, prepared, cfg, 1, vp);
    expect(hit).not.toBeNull();
    expect(hit?.metrics[0]?.label).toBe('Value');
    expect(lineChartRaceTemplate.hitTest(0, 0, prepared, cfg, 1, vp)).toBeNull();
  });

  it('line-chart-race handles wide tables, single-row, negative values, animated-race, and canvas rendering', () => {
    const wide = parseDelimitedText(
      [
        'Series,2020,2021,2022',
        'Delta,-5,0,10',
      ].join('\n'),
      ','
    );
    const mapping = lineChartRaceTemplate.autoMapColumns(wide);
    expect(mapping.entity).toBe('Series');

    const cfg = { ...lineChartRaceTemplate.defaultConfig, variant: 'animated-race' };
    const prepared = lineChartRaceTemplate.prepareData(wide, mapping, cfg);
    expect(prepared.minVal).toBe(-5);
    expect(prepared.maxVal).toBe(10);
    expect(lineChartRaceTemplate.getCurrentPeriodLabel?.(prepared, 0)).toBe('2020');

    const vp = { width: 800, height: 480 };
    const ctx = createMockCanvasCtx();
    lineChartRaceTemplate.renderFrame(ctx, prepared, cfg, 0.5, vp);
    expect(ctx.stroke).toHaveBeenCalled();

    const svgMid = lineChartRaceTemplate.renderSvg(prepared, cfg, 0.5, vp);
    expect(svgMid).toContain('Delta');
  });
});
