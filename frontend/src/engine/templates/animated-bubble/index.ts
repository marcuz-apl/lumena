import { scaleLinear, scaleLog, scaleSqrt } from 'd3-scale';
import type { HitResult, SharedTemplateConfig, TemplateDefinition, Viewport } from '../../../types/template';
import { parseDelimitedText } from '../../data/normalizer';
import { ANIMATION_CONFIG_SECTION, BASE_SHARED_CONFIG, SHARED_CONFIG_SECTIONS } from '../../primitives/configSchemas';
import { escapeXml, formatValue } from '../../primitives/format';
import { computePlotRect, drawEditorialFrame, renderEditorialFrameSvg } from '../../primitives/frame';
import { clamp01, lerp, sampleTimeIndex } from '../../primitives/motion';
import { createColorScale, getThemeColors } from '../../primitives/palettes';

export interface BubbleConfig extends SharedTemplateConfig {
  xScale: 'linear' | 'log';
  maxRadius: number;
  showLabels: boolean;
}

export interface BubbleFrameItem {
  entity: string;
  group: string;
  color: string;
  xVal: number;
  yVal: number;
  sizeVal: number;
}

export interface BubblePrepared {
  times: string[];
  frames: Map<string, BubbleFrameItem>[];
  xDomain: [number, number];
  yDomain: [number, number];
  sizeDomain: [number, number];
  xLabel: string;
  yLabel: string;
  legend: { label: string; color: string }[];
  error?: string;
}

const SAMPLE_CSV = [
  'Country,Region,Year,GDP_Per_Capita,Life_Expectancy,Population',
  'United States,Americas,1960,18500,69.8,180.7',
  'Japan,Asia,1960,6400,67.7,93.2',
  'China,Asia,1960,900,43.7,667.1',
  'India,Asia,1960,1050,41.4,449.5',
  'Brazil,Americas,1960,3600,54.2,72.2',
  'Nigeria,Africa,1960,1750,37.0,45.1',
  'United States,Americas,2000,45900,76.6,282.2',
  'Japan,Asia,2000,34200,81.1,126.8',
  'China,Asia,2000,3700,71.4,1262.6',
  'India,Asia,2000,2550,62.5,1056.6',
  'Brazil,Americas,2000,10800,70.1,175.8',
  'Nigeria,Africa,2000,2450,46.6,122.9',
  'United States,Americas,2025,74200,79.1,341.0',
  'Japan,Asia,2025,47800,84.8,123.5',
  'China,Asia,2025,22100,78.6,1408.0',
  'India,Asia,2025,9400,71.8,1442.0',
  'Brazil,Americas,2025,18200,76.2,216.5',
  'Nigeria,Africa,2025,5600,54.8,232.0',
].join('\n');

function computeBubbles(prepared: BubblePrepared, config: BubbleConfig, t: number, viewport: Viewport) {
  const plot = computePlotRect(viewport, config, prepared.legend.length > 0);
  const innerX = plot.x + 54;
  const innerY = plot.y + 8;
  const innerW = Math.max(100, plot.width - 74);
  const innerH = Math.max(90, plot.height - 40);

  const effectiveT = config.variant === 'static-scatter' ? 1 : clamp01(t);
  const { lower, upper, alpha } = sampleTimeIndex(prepared.times.length, effectiveT);
  const useLog = config.xScale === 'log' && prepared.xDomain[0] > 0;
  const xScale = (useLog ? scaleLog() : scaleLinear()).domain(prepared.xDomain).range([innerX, innerX + innerW]);
  const yScale = scaleLinear().domain(prepared.yDomain).range([innerY + innerH, innerY]);
  const rScale = scaleSqrt()
    .domain(prepared.sizeDomain)
    .range([6, Math.max(14, Number(config.maxRadius) || 34)]);

  const lowerMap = prepared.frames[lower] ?? new Map<string, BubbleFrameItem>();
  const upperMap = prepared.frames[upper] ?? lowerMap;
  const bubbles: (BubbleFrameItem & { cx: number; cy: number; r: number })[] = [];

  for (const [key, itemA] of lowerMap.entries()) {
    const itemB = upperMap.get(key) ?? itemA;
    const xVal = lerp(itemA.xVal, itemB.xVal, alpha);
    const yVal = lerp(itemA.yVal, itemB.yVal, alpha);
    const sizeVal = lerp(itemA.sizeVal, itemB.sizeVal, alpha);
    bubbles.push({
      ...itemA,
      xVal,
      yVal,
      sizeVal,
      cx: xScale(useLog ? Math.max(prepared.xDomain[0], xVal) : xVal),
      cy: yScale(yVal),
      r: rScale(Math.max(0, sizeVal)),
    });
  }
  bubbles.sort((a, b) => b.r - a.r);

  const periodLabel = prepared.times[Math.round(lerp(lower, upper, alpha))] ?? '';
  return { plot, innerX, innerY, innerW, innerH, xScale, yScale, bubbles, periodLabel };
}

export const animatedBubbleTemplate: TemplateDefinition<BubblePrepared, BubbleConfig> = {
  slug: 'animated-bubble',
  name: 'Animated Bubble Chart',
  category: 'relationships',
  description: 'Explore multi-variable relationships across X, Y, bubble size, and time in Gapminder style.',
  supportsAnimation: true,
  variants: [
    { id: 'gapminder-bubble', label: 'Gapminder Time Bubble' },
    { id: 'static-scatter', label: 'Static Scatter' },
  ],
  dataSchema: [
    { key: 'entity', label: 'Entity / Label', required: true, acceptedTypes: ['string'] },
    { key: 'x', label: 'X Axis Value', required: true, acceptedTypes: ['number'] },
    { key: 'y', label: 'Y Axis Value', required: true, acceptedTypes: ['number'] },
    { key: 'size', label: 'Bubble Size', required: false, acceptedTypes: ['number'] },
    { key: 'group', label: 'Group / Color', required: false, acceptedTypes: ['string'] },
    { key: 'time', label: 'Time / Year', required: false, acceptedTypes: ['number', 'string', 'date'] },
  ],
  configSchema: [
    ...SHARED_CONFIG_SECTIONS,
    ANIMATION_CONFIG_SECTION,
    {
      id: 'bubble',
      title: 'Axes & Bubbles',
      fields: [
        {
          key: 'xScale',
          label: 'X Axis Scale',
          type: 'select',
          options: [
            { value: 'log', label: 'Logarithmic' },
            { value: 'linear', label: 'Linear' },
          ],
        },
        { key: 'maxRadius', label: 'Max Bubble Radius', type: 'range', min: 14, max: 56, step: 2 },
        { key: 'showLabels', label: 'Show Entity Labels', type: 'boolean' },
      ],
    },
  ],
  defaultConfig: {
    ...BASE_SHARED_CONFIG,
    variant: 'gapminder-bubble',
    title: 'Health vs. Wealth Across Nations',
    subtitle: 'GDP per capita vs. life expectancy sized by population',
    palette: 'editorial',
    xScale: 'log',
    maxRadius: 34,
    showLabels: true,
    durationSec: 12,
  },
  sampleData: parseDelimitedText(SAMPLE_CSV, ','),

  autoMapColumns(table) {
    const strCols = table.columns.filter((c) => c.type === 'string');
    const numCols = table.columns.filter((c) => c.type === 'number');
    const time = table.columns.find((c) => /year|date|time|period/i.test(c.name))?.name;
    const metricNums = numCols.filter((c) => c.name !== time);
    return {
      entity: strCols[0]?.name ?? table.columns[0]?.name,
      group: strCols[1]?.name,
      time,
      x: metricNums[0]?.name ?? numCols[0]?.name,
      y: metricNums[1]?.name ?? numCols[1]?.name ?? numCols[0]?.name,
      size: metricNums[2]?.name,
    };
  },

  prepareData(table, mapping, config) {
    const { entity, x, y, size, group, time } = mapping;
    if (!entity || !x || !y) {
      return {
        times: [],
        frames: [],
        xDomain: [1, 10],
        yDomain: [0, 10],
        sizeDomain: [0, 1],
        xLabel: '',
        yLabel: '',
        legend: [],
        error: 'Bind Entity, X Axis, and Y Axis columns in the Data tab.',
      };
    }

    const groups = new Set<string>();
    const timeOrder: string[] = [];
    const byTime = new Map<string, Map<string, BubbleFrameItem>>();
    const xs: number[] = [];
    const ys: number[] = [];
    const sizes: number[] = [];

    for (const row of table.rows) {
      const name = String(row[entity] ?? '').trim();
      const xv = Number(row[x]);
      const yv = Number(row[y]);
      if (!name || !Number.isFinite(xv) || !Number.isFinite(yv)) continue;
      const sv = size ? Number(row[size]) : 10;
      const grp = group ? String(row[group] ?? name).trim() || name : 'All';
      const tm = time ? String(row[time] ?? 'All').trim() : 'All';
      groups.add(grp);
      if (!timeOrder.includes(tm)) timeOrder.push(tm);
      xs.push(xv);
      ys.push(yv);
      sizes.push(Number.isFinite(sv) && sv > 0 ? sv : 1);
      if (!byTime.has(tm)) byTime.set(tm, new Map());
      byTime.get(tm)!.set(name, {
        entity: name,
        group: grp,
        color: '',
        xVal: xv,
        yVal: yv,
        sizeVal: Number.isFinite(sv) && sv > 0 ? sv : 1,
      });
    }

    if (xs.length === 0) {
      return {
        times: [],
        frames: [],
        xDomain: [1, 10],
        yDomain: [0, 10],
        sizeDomain: [0, 1],
        xLabel: x,
        yLabel: y,
        legend: [],
        error: 'No valid numeric X/Y rows found.',
      };
    }

    const colorOf = createColorScale(Array.from(groups), config.palette);
    const times = [...timeOrder].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const frames = times.map((tm) => {
      const map = byTime.get(tm) ?? new Map<string, BubbleFrameItem>();
      const colored = new Map<string, BubbleFrameItem>();
      for (const [k, item] of map.entries()) colored.set(k, { ...item, color: colorOf(item.group) });
      return colored;
    });

    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const logMinX = Math.max(1, minX * 0.8);
    const xDomain: [number, number] =
      config.xScale === 'log'
        ? [logMinX, Math.max(logMinX + 1, maxX * 1.1)]
        : [minX - Math.max(1, (maxX - minX) * 0.1), maxX + Math.max(1, (maxX - minX) * 0.1)];

    return {
      times,
      frames,
      xDomain,
      yDomain: [Math.min(minY, minY - (maxY - minY) * 0.1), maxY + Math.max(1, (maxY - minY) * 0.08)],
      sizeDomain: [0, Math.max(1, ...sizes)],
      xLabel: x,
      yLabel: y,
      legend: Array.from(groups).map((g) => ({ label: g, color: colorOf(g) })),
    };
  },

  getCurrentPeriodLabel(prepared, t) {
    if (prepared.times.length === 0) return '';
    const { lower, upper, alpha } = sampleTimeIndex(prepared.times.length, clamp01(t));
    return prepared.times[Math.round(lerp(lower, upper, alpha))] ?? '';
  },

  renderFrame(ctx, prepared, config, t, viewport) {
    const transparent = Boolean((config as Record<string, unknown>).__transparentBg);
    drawEditorialFrame(ctx, viewport, config, prepared.legend, transparent);
    if (prepared.error || prepared.times.length === 0) return;

    const theme = getThemeColors(config.themeMode);
    const font = config.fontFamily || 'Inter, system-ui, sans-serif';
    const { innerX, innerY, innerW, innerH, xScale, yScale, bubbles, periodLabel } = computeBubbles(
      prepared,
      config,
      t,
      viewport
    );

    ctx.save();
    ctx.strokeStyle = theme.gridLine;
    ctx.fillStyle = theme.textMuted;
    ctx.font = `500 10.5px ${font}`;

    for (const tick of yScale.ticks(5)) {
      const y = yScale(tick);
      ctx.beginPath();
      ctx.moveTo(innerX, y);
      ctx.lineTo(innerX + innerW, y);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatValue(tick, { decimals: 0, compact: true }), innerX - 8, y);
    }

    for (const tick of xScale.ticks(5)) {
      const x = xScale(tick);
      ctx.beginPath();
      ctx.moveTo(x, innerY);
      ctx.lineTo(x, innerY + innerH);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(formatValue(tick, { decimals: 0, compact: true }), x, innerY + innerH + 6);
    }

    if (periodLabel && periodLabel !== 'All') {
      ctx.fillStyle = theme.watermark;
      ctx.font = `800 64px ${font}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(periodLabel, innerX + innerW - 8, innerY + innerH - 8);
    }

    for (const b of bubbles) {
      ctx.beginPath();
      ctx.arc(b.cx, b.cy, b.r, 0, Math.PI * 2);
      ctx.fillStyle = b.color;
      ctx.globalAlpha = 0.78;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = theme.bg;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (config.showLabels && b.r >= 10) {
        ctx.fillStyle = theme.textPrimary;
        ctx.font = `600 11px ${font}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(b.entity, b.cx, b.cy - b.r - 3);
      }
    }
    ctx.restore();
  },

  renderSvg(prepared, config, t, viewport) {
    if (prepared.error || prepared.times.length === 0) {
      return renderEditorialFrameSvg(viewport, config, '', prepared.legend);
    }
    const theme = getThemeColors(config.themeMode);
    const font = escapeXml(config.fontFamily || 'Inter, system-ui, sans-serif');
    const { innerX, innerY, innerW, innerH, bubbles, periodLabel } = computeBubbles(prepared, config, t, viewport);
    const parts: string[] = [];

    if (periodLabel && periodLabel !== 'All') {
      parts.push(
        `<text x="${(innerX + innerW - 8).toFixed(1)}" y="${(innerY + innerH - 8).toFixed(1)}" text-anchor="end" fill="${theme.watermark}" font-family="${font}" font-size="60" font-weight="800">${escapeXml(periodLabel)}</text>`
      );
    }
    for (const b of bubbles) {
      parts.push(
        `<circle cx="${b.cx.toFixed(1)}" cy="${b.cy.toFixed(1)}" r="${b.r.toFixed(1)}" fill="${escapeXml(b.color)}" fill-opacity="0.78" stroke="${theme.bg}" stroke-width="1.5" />`
      );
      if (config.showLabels && b.r >= 10) {
        parts.push(
          `<text x="${b.cx.toFixed(1)}" y="${(b.cy - b.r - 4).toFixed(1)}" text-anchor="middle" fill="${theme.textPrimary}" font-family="${font}" font-size="11" font-weight="600">${escapeXml(b.entity)}</text>`
        );
      }
    }
    return renderEditorialFrameSvg(viewport, config, parts.join(''), prepared.legend);
  },

  hitTest(x, y, prepared, config, t, viewport): HitResult | null {
    if (prepared.error || prepared.times.length === 0) return null;
    const { bubbles, periodLabel } = computeBubbles(prepared, config, t, viewport);
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      if (Math.hypot(x - b.cx, y - b.cy) <= Math.max(8, b.r + 3)) {
        return {
          id: b.entity,
          title: b.entity,
          subtitle: periodLabel !== 'All' ? `${b.group} · ${periodLabel}` : b.group,
          color: b.color,
          metrics: [
            { label: prepared.xLabel, value: formatValue(b.xVal, { decimals: 1, compact: true }) },
            { label: prepared.yLabel, value: formatValue(b.yVal, { decimals: 1 }) },
            { label: 'Size', value: formatValue(b.sizeVal, { decimals: 1, compact: true }) },
          ],
          x: b.cx,
          y: b.cy,
        };
      }
    }
    return null;
  },
};
