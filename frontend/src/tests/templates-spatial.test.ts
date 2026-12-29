import { describe, expect, it, vi } from 'vitest';
import { parseDelimitedText } from '../engine/data/normalizer';
import { animatedBubbleTemplate } from '../engine/templates/animated-bubble';
import { choroplethMapTemplate, setWorldGeoCache } from '../engine/templates/choropleth-map';
import { resolveCountryNumericId } from '../engine/templates/choropleth-map/isoMap';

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
    rect: vi.fn(),
    clip: vi.fn(),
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

describe('Spatial & relationship templates (animated-bubble & choropleth-map)', () => {
  it('animated-bubble interpolates across years on log X scale and hit-tests bubbles', () => {
    const table = parseDelimitedText(
      [
        'Country,Region,Year,GDP,LifeExp,Pop',
        'Japan,Asia,1960,6400,67.7,93',
        'Japan,Asia,2025,47800,84.8,123',
        'Brazil,Americas,1960,3600,54.2,72',
        'Brazil,Americas,2025,18200,76.2,216',
      ].join('\n'),
      ','
    );
    const mapping = animatedBubbleTemplate.autoMapColumns(table);
    expect(mapping.entity).toBe('Country');
    expect(mapping.group).toBe('Region');
    expect(mapping.time).toBe('Year');
    expect(mapping.x).toBe('GDP');
    expect(mapping.y).toBe('LifeExp');
    expect(mapping.size).toBe('Pop');

    const cfg = { ...animatedBubbleTemplate.defaultConfig, xScale: 'log' as const };
    const prep = animatedBubbleTemplate.prepareData(table, mapping, cfg);
    const vp = { width: 900, height: 540 };

    const svg0 = animatedBubbleTemplate.renderSvg(prep, cfg, 0, vp);
    const svgHalf = animatedBubbleTemplate.renderSvg(prep, cfg, 0.5, vp);
    const svg1 = animatedBubbleTemplate.renderSvg(prep, cfg, 1, vp);
    expect(svg0).toContain('1960');
    expect(svgHalf).toContain('<circle');
    expect(svg1).toContain('2025');
    expect(svg0).toBe(animatedBubbleTemplate.renderSvg(prep, cfg, 0, vp));
    expect(svgHalf).toBe(animatedBubbleTemplate.renderSvg(prep, cfg, 0.5, vp));
    expect(svg1).toBe(animatedBubbleTemplate.renderSvg(prep, cfg, 1, vp));
    expect(animatedBubbleTemplate.getCurrentPeriodLabel?.(prep, 1)).toBe('2025');

    // Hit-test an actual rendered bubble center parsed from SVG
    const circleMatch = svg1.match(/<circle cx="([\d.-]+)" cy="([\d.-]+)" r="([\d.-]+)"/);
    expect(circleMatch).not.toBeNull();
    const cx = Number(circleMatch![1]);
    const cy = Number(circleMatch![2]);
    const hit = animatedBubbleTemplate.hitTest(cx, cy, prep, cfg, 1, vp);
    expect(hit).not.toBeNull();
    expect(hit?.metrics.length).toBe(3);

    // Out-of-bounds hitTest returns null
    expect(animatedBubbleTemplate.hitTest(2, 2, prep, cfg, 1, vp)).toBeNull();
  });

  it('animated-bubble handles edge cases: single row, negative linear values, static-scatter, missing bindings, XSS & canvas', () => {
    const vp = { width: 800, height: 480 };

    // Missing bindings returns error gracefully
    const emptyPrep = animatedBubbleTemplate.prepareData(
      animatedBubbleTemplate.sampleData,
      {},
      animatedBubbleTemplate.defaultConfig
    );
    expect(emptyPrep.error).toBeTruthy();
    expect(animatedBubbleTemplate.hitTest(100, 100, emptyPrep, animatedBubbleTemplate.defaultConfig, 0, vp)).toBeNull();

    // Single row with negative values on linear scale + XSS chars
    const single = parseDelimitedText(
      'Entity,Group,X,Y,Size\n<Node&1>,A&B,-50,-10,25',
      ','
    );
    const singleMap = animatedBubbleTemplate.autoMapColumns(single);
    const linearCfg = {
      ...animatedBubbleTemplate.defaultConfig,
      variant: 'static-scatter',
      xScale: 'linear' as const,
      title: 'Scatter <X>',
    };
    const singlePrep = animatedBubbleTemplate.prepareData(single, singleMap, linearCfg);
    expect(singlePrep.xDomain[0]).toBeLessThan(singlePrep.xDomain[1]);
    const svg0 = animatedBubbleTemplate.renderSvg(singlePrep, linearCfg, 0, vp);
    const svg1 = animatedBubbleTemplate.renderSvg(singlePrep, linearCfg, 1, vp);
    expect(svg0).toBe(svg1);
    expect(svg0).toContain('&lt;Node&amp;1&gt;');
    expect(svg0).toContain('Scatter &lt;X&gt;');

    const ctx = createMockCanvasCtx();
    animatedBubbleTemplate.renderFrame(ctx, singlePrep, linearCfg, 0.5, vp);
    expect(ctx.arc).toHaveBeenCalled();
    expect(ctx.fillText).toHaveBeenCalled();
  });

  it('choropleth-map resolves ISO-3 & country names, ignores unknown codes safely, renders SVG, and hit-tests', () => {
    expect(resolveCountryNumericId('NOR')).toBe('578');
    expect(resolveCountryNumericId('Japan')).toBe('392');
    expect(resolveCountryNumericId(4)).toBe('004');
    expect(resolveCountryNumericId('UNKNOWN_XYZ')).toBeNull();
    expect(resolveCountryNumericId(null)).toBeNull();

    setWorldGeoCache([
      {
        type: 'Feature',
        id: '578',
        properties: { name: 'Norway' },
        geometry: {
          type: 'Polygon',
          coordinates: [[[5, 58], [5, 68], [15, 68], [15, 58], [5, 58]]],
        },
      },
      {
        type: 'Feature',
        id: '392',
        properties: { name: 'Japan' },
        geometry: {
          type: 'Polygon',
          coordinates: [[[135, 32], [135, 38], [142, 38], [142, 32], [135, 32]]],
        },
      },
    ]);

    const table = parseDelimitedText(
      'ISO3,Country,Year,Renewable\nNOR,Norway,2024,98.4\nZZZ,Atlantis,2024,50.0',
      ','
    );
    const mapping = choroplethMapTemplate.autoMapColumns(table);
    expect(mapping.region).toBe('ISO3');
    expect(mapping.value).toBe('Renewable');

    const cfg = choroplethMapTemplate.defaultConfig;
    const prep = choroplethMapTemplate.prepareData(table, mapping, cfg);
    const vp = { width: 900, height: 500 };

    const svg0 = choroplethMapTemplate.renderSvg(prep, cfg, 0, vp);
    const svgHalf = choroplethMapTemplate.renderSvg(prep, cfg, 0.5, vp);
    const svg1 = choroplethMapTemplate.renderSvg(prep, cfg, 1, vp);
    expect(svg1).toContain('<path');
    expect(svg1).toContain('Global Renewable Electricity Share');
    expect(svg0).toBe(choroplethMapTemplate.renderSvg(prep, cfg, 0, vp));
    expect(svgHalf).toBe(choroplethMapTemplate.renderSvg(prep, cfg, 0.5, vp));
    expect(svg1).toBe(choroplethMapTemplate.renderSvg(prep, cfg, 1, vp));

    // Scan viewport for Norway and Japan hit-tests and verify both valid hits and out-of-bounds null
    let norwayHit = null;
    let japanHit = null;
    for (let px = 40; px < 860 && (!norwayHit || !japanHit); px += 10) {
      for (let py = 80; py < 450 && (!norwayHit || !japanHit); py += 10) {
        const res = choroplethMapTemplate.hitTest(px, py, prep, cfg, 1, vp);
        if (res?.id === '578' && !norwayHit) norwayHit = res;
        if (res?.id === '392' && !japanHit) japanHit = res;
      }
    }
    expect(norwayHit).not.toBeNull();
    expect(norwayHit?.title).toBe('Norway');
    expect(norwayHit?.metrics[0]?.value).toContain('98');
    expect(japanHit).not.toBeNull();
    expect(japanHit?.metrics[0]?.value).toBe('No data');

    expect(choroplethMapTemplate.hitTest(5, 5, prep, cfg, 1, vp)).toBeNull();
  });

  it('choropleth-map handles time-slider, dark mode, zoom, missing bindings, single/negative values, and canvas render', () => {
    setWorldGeoCache([
      {
        type: 'Feature',
        id: '578',
        properties: { name: 'Norway' },
        geometry: {
          type: 'Polygon',
          coordinates: [[[5, 58], [5, 68], [15, 68], [15, 58], [5, 58]]],
        },
      },
    ]);

    const vp = { width: 800, height: 480 };
    const missingPrep = choroplethMapTemplate.prepareData(
      choroplethMapTemplate.sampleData,
      {},
      choroplethMapTemplate.defaultConfig
    );
    expect(missingPrep.error).toBeTruthy();

    const multiYear = parseDelimitedText(
      'ISO3,Country,Year,Metric\nNOR,Norway,2020,-5.2\nNOR,Norway,2024,42.5',
      ','
    );
    const cfg = {
      ...choroplethMapTemplate.defaultConfig,
      variant: 'world-time-slider',
      themeMode: 'dark' as const,
      zoomLevel: 1.5,
      title: 'Map <Dark & Zoom>',
    };
    const prep = choroplethMapTemplate.prepareData(multiYear, choroplethMapTemplate.autoMapColumns(multiYear), cfg);
    expect(choroplethMapTemplate.getCurrentPeriodLabel?.(prep, 0)).toBe('2020');
    expect(choroplethMapTemplate.getCurrentPeriodLabel?.(prep, 1)).toBe('2024');

    const svg0 = choroplethMapTemplate.renderSvg(prep, cfg, 0, vp);
    const svg1 = choroplethMapTemplate.renderSvg(prep, cfg, 1, vp);
    expect(svg0).toContain('Map &lt;Dark &amp; Zoom&gt;');
    expect(svg0).not.toBe(svg1);

    const ctx = createMockCanvasCtx();
    choroplethMapTemplate.renderFrame(ctx, prep, cfg, 0.5, vp);
    expect(ctx.fillRect).toHaveBeenCalled();
    expect(ctx.fill).toHaveBeenCalled();
  });
});
