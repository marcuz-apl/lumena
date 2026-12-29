import type { ColumnMapping, DataTable } from '../../../types/data';
import type { HitResult, SharedTemplateConfig, TemplateDefinition, Viewport } from '../../../types/template';
import { fillMissingSeries, getWideTimeColumns, parseDelimitedText, wideToLongSeries } from '../../data/normalizer';
import { ANIMATION_CONFIG_SECTION, BASE_SHARED_CONFIG, SHARED_CONFIG_SECTIONS } from '../../primitives/configSchemas';
import { escapeXml, formatValue } from '../../primitives/format';
import { computePlotRect, drawEditorialFrame, renderEditorialFrameSvg } from '../../primitives/frame';
import { clamp01, easeInOutCubic, lerp, sampleTimeIndex } from '../../primitives/motion';
import { createColorScale, getThemeColors } from '../../primitives/palettes';

export interface BarRaceConfig extends SharedTemplateConfig {
  maxBars: number;
  barRadius: number;
}

export interface BarRaceEntitySeries {
  entity: string;
  group: string;
  color: string;
  values: number[];
  ranks: number[];
}

export interface BarRacePrepared {
  times: string[];
  entities: BarRaceEntitySeries[];
  legend: { label: string; color: string }[];
  error?: string;
}

interface PositionedBar {
  entity: string;
  group: string;
  color: string;
  value: number;
  rank: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

const SAMPLE_CSV = [
  'Player,Country,1988,1992,1996,2000,2004,2008,2012,2016,2020,2024,2026',
  'Lee Chang-ho,South Korea,0,1,5,11,16,17,17,17,17,17,17',
  'Lee Sedol,South Korea,0,0,0,0,3,9,14,14,14,14,14',
  'Cho Hun-hyun,South Korea,1,3,5,7,9,9,9,9,9,9,9',
  'Shin Jin-seo,South Korea,0,0,0,0,0,0,0,0,1,7,10',
  'Ke Jie,China,0,0,0,0,0,0,0,4,8,8,8',
  'Gu Li,China,0,0,0,0,0,3,7,8,8,8,8',
  'Cho Chikun,Japan,4,4,4,4,5,5,5,5,5,5,5',
].join('\n');

function extractSeries(table: DataTable, mapping: ColumnMapping, config: BarRaceConfig): {
  times: string[];
  raw: { entity: string; group: string; values: number[] }[];
  error?: string;
} {
  const entityCol = mapping.entity;
  if (!entityCol || !table.columns.some((c) => c.name === entityCol)) {
    return { times: [], raw: [], error: 'Bind an Entity column (e.g., Player or Country) in the Data tab.' };
  }

  const wideTimes = getWideTimeColumns(table);
  if (table.detectedShape === 'wide' || (wideTimes.length >= 2 && !mapping.time)) {
    const converted = wideToLongSeries(table, entityCol, mapping.group);
    if (converted.times.length === 0) {
      return { times: [], raw: [], error: 'No numeric period columns found for Wide bar chart race.' };
    }
    return {
      times: converted.times,
      raw: converted.entities.map((e) => ({
        entity: e.entity,
        group: e.group,
        values: fillMissingSeries(e.rawValues, config.missingMode),
      })),
    };
  }

  const timeCol = mapping.time;
  const valueCol = mapping.value;
  if (!timeCol || !valueCol) {
    return { times: [], raw: [], error: 'Bind Time and Value columns (or use Wide year columns) in the Data tab.' };
  }

  const timeSet: string[] = [];
  const entityMap = new Map<string, { group: string; byTime: Map<string, number> }>();
  for (const row of table.rows) {
    const entity = String(row[entityCol] ?? '').trim();
    const timeVal = String(row[timeCol] ?? '').trim();
    const num = typeof row[valueCol] === 'number' ? (row[valueCol] as number) : Number(row[valueCol]);
    if (!entity || !timeVal) continue;
    if (!timeSet.includes(timeVal)) timeSet.push(timeVal);
    if (!entityMap.has(entity)) {
      const grp = mapping.group ? String(row[mapping.group] ?? entity).trim() || entity : entity;
      entityMap.set(entity, { group: grp, byTime: new Map() });
    }
    if (Number.isFinite(num)) {
      entityMap.get(entity)!.byTime.set(timeVal, num);
    }
  }
  const times = [...timeSet].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const raw = Array.from(entityMap.entries()).map(([entity, info]) => ({
    entity,
    group: info.group,
    values: fillMissingSeries(
      times.map((tm) => (info.byTime.has(tm) ? info.byTime.get(tm)! : null)),
      config.missingMode
    ),
  }));
  if (times.length === 0 || raw.length === 0) {
    return { times: [], raw: [], error: 'Dataset has no valid numeric time-series rows.' };
  }
  return { times, raw };
}

function computeFrameBars(
  prepared: BarRacePrepared,
  config: BarRaceConfig,
  t: number,
  viewport: Viewport
): { bars: PositionedBar[]; maxVal: number; periodLabel: string; plot: ReturnType<typeof computePlotRect>; labelWidth: number; rowPitch: number } {
  const plot = computePlotRect(viewport, config, prepared.legend.length > 0);
  const labelWidth = Math.min(165, Math.max(95, plot.width * 0.22));
  if (prepared.times.length === 0 || prepared.entities.length === 0) {
    return { bars: [], maxVal: 1, periodLabel: '', plot, labelWidth, rowPitch: 24 };
  }

  const effectiveT = config.variant === 'ranked-snapshot' ? 1 : clamp01(t);
  const { lower, upper, alpha } = sampleTimeIndex(prepared.times.length, effectiveT);
  const eased = easeInOutCubic(alpha);
  const maxBars = Math.max(3, Math.min(30, Number(config.maxBars) || 12));

  const interpolated = prepared.entities.map((e) => ({
    entity: e.entity,
    group: e.group,
    color: e.color,
    value: lerp(e.values[lower] ?? 0, e.values[upper] ?? 0, alpha),
    rank: lerp(e.ranks[lower] ?? maxBars + 2, e.ranks[upper] ?? maxBars + 2, eased),
  }));

  const visible = interpolated
    .filter((b) => b.rank < maxBars + 0.85)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, maxBars + 1);

  const maxVal = Math.max(1e-6, ...visible.map((v) => Math.max(0, v.value)));
  const barAreaX = plot.x + labelWidth + 10;
  const barAreaW = Math.max(80, plot.width - labelWidth - 88);
  const rowPitch = plot.height / Math.min(maxBars, Math.max(1, prepared.entities.length));
  const barH = Math.max(10, Math.min(38, rowPitch * 0.72));

  const bars: PositionedBar[] = visible.map((item) => {
    const ratio = Math.max(0, item.value) / maxVal;
    const y = plot.y + item.rank * rowPitch + (rowPitch - barH) / 2;
    return {
      ...item,
      x: barAreaX,
      y,
      w: Math.max(2, ratio * barAreaW),
      h: barH,
    };
  });

  const periodLabel = prepared.times[Math.round(lerp(lower, upper, alpha))] ?? prepared.times[0];
  return { bars, maxVal, periodLabel, plot, labelWidth, rowPitch };
}

export const barChartRaceTemplate: TemplateDefinition<BarRacePrepared, BarRaceConfig> = {
  slug: 'bar-chart-race',
  name: 'Bar Chart Race',
  category: 'races',
  description: 'Animate shifting rankings over time with smooth overtaking motion and a bold period watermark.',
  supportsAnimation: true,
  variants: [
    { id: 'horizontal-race', label: 'Horizontal Race' },
    { id: 'ranked-snapshot', label: 'Ranked Snapshot' },
  ],
  dataSchema: [
    { key: 'entity', label: 'Entity / Label', required: true, acceptedTypes: ['string'] },
    { key: 'group', label: 'Group / Color', required: false, acceptedTypes: ['string'] },
    { key: 'time', label: 'Time (Long format)', required: false, acceptedTypes: ['string', 'date', 'number'] },
    { key: 'value', label: 'Value (Long format)', required: false, acceptedTypes: ['number'] },
  ],
  configSchema: [
    ...SHARED_CONFIG_SECTIONS,
    ANIMATION_CONFIG_SECTION,
    {
      id: 'race',
      title: 'Race Layout',
      fields: [
        { key: 'maxBars', label: 'Visible Bars (max 30)', type: 'range', min: 4, max: 30, step: 1 },
        { key: 'barRadius', label: 'Bar Corner Radius', type: 'range', min: 0, max: 12, step: 1 },
      ],
    },
  ],
  defaultConfig: {
    ...BASE_SHARED_CONFIG,
    variant: 'horizontal-race',
    title: 'East Asian Professional Go Champions',
    subtitle: 'Cumulative major international titles',
    palette: 'old-gold-navy',
    maxBars: 12,
    barRadius: 4,
    durationSec: 14,
  },
  sampleData: parseDelimitedText(SAMPLE_CSV, ','),

  autoMapColumns(table) {
    const strCols = table.columns.filter((c) => c.type === 'string');
    const numCols = table.columns.filter((c) => c.type === 'number');
    const dateCols = table.columns.filter((c) => c.type === 'date');
    const entity = strCols[0]?.name ?? table.columns[0]?.name;
    const group = strCols[1]?.name;
    if (table.detectedShape === 'wide' || getWideTimeColumns(table).length >= 3) {
      return { entity, group };
    }
    const time =
      dateCols[0]?.name ??
      table.columns.find((c) => /year|date|quarter|month|time|period/i.test(c.name))?.name ??
      strCols[1]?.name;
    const value = numCols.find((c) => c.name !== time)?.name ?? numCols[0]?.name;
    return { entity, group: group !== time ? group : undefined, time, value };
  },

  prepareData(table, mapping, config) {
    const extracted = extractSeries(table, mapping, config);
    if (extracted.error) {
      return { times: [], entities: [], legend: [], error: extracted.error };
    }
    const groups = Array.from(new Set(extracted.raw.map((r) => r.group)));
    const colorOf = createColorScale(groups, config.palette);
    const nTimes = extracted.times.length;
    const rankArrays = extracted.raw.map(() => new Array<number>(nTimes).fill(0));

    for (let ti = 0; ti < nTimes; ti++) {
      const order = extracted.raw
        .map((r, idx) => ({ idx, val: r.values[ti] ?? 0, name: r.entity }))
        .sort((a, b) => b.val - a.val || a.name.localeCompare(b.name));
      order.forEach((entry, rank) => {
        rankArrays[entry.idx][ti] = rank;
      });
    }

    const entities: BarRaceEntitySeries[] = extracted.raw.map((r, idx) => ({
      entity: r.entity,
      group: r.group,
      color: colorOf(r.group),
      values: r.values,
      ranks: rankArrays[idx],
    }));

    const legend = groups.length > 1 && groups.length <= 10 ? groups.map((g) => ({ label: g, color: colorOf(g) })) : [];
    return { times: extracted.times, entities, legend };
  },

  getCurrentPeriodLabel(prepared, t) {
    if (prepared.times.length === 0) return '';
    const effectiveT = clamp01(t);
    const { lower, upper, alpha } = sampleTimeIndex(prepared.times.length, effectiveT);
    return prepared.times[Math.round(lerp(lower, upper, alpha))] ?? '';
  },

  renderFrame(ctx, prepared, config, t, viewport) {
    const transparent = Boolean((config as Record<string, unknown>).__transparentBg);
    const plot = drawEditorialFrame(ctx, viewport, config, prepared.legend, transparent);
    const theme = getThemeColors(config.themeMode);
    const font = config.fontFamily || 'Inter, system-ui, sans-serif';
    if (prepared.error || prepared.entities.length === 0) return;

    const { bars, maxVal, periodLabel, labelWidth } = computeFrameBars(prepared, config, t, viewport);
    const barAreaX = plot.x + labelWidth + 10;
    const barAreaW = Math.max(80, plot.width - labelWidth - 88);

    ctx.save();
    // Vertical gridlines
    ctx.strokeStyle = theme.gridLine;
    ctx.lineWidth = 1;
    ctx.font = `500 10.5px ${font}`;
    ctx.fillStyle = theme.textMuted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (let i = 0; i <= 4; i++) {
      const gx = barAreaX + (barAreaW * i) / 4;
      ctx.beginPath();
      ctx.moveTo(gx, plot.y);
      ctx.lineTo(gx, plot.y + plot.height);
      ctx.stroke();
      ctx.fillText(formatValue((maxVal * i) / 4, { decimals: 0, compact: true }), gx, plot.y - 3);
    }

    // Period watermark
    if (periodLabel) {
      ctx.fillStyle = theme.watermark;
      ctx.font = `800 ${Math.min(72, Math.max(36, Math.round(plot.height * 0.17)))}px ${font}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(periodLabel, plot.x + plot.width - 8, plot.y + plot.height - 6);
    }

    const r = Math.max(0, Number(config.barRadius) || 0);
    for (const bar of bars) {
      if (bar.y > plot.y + plot.height + 10) continue;
      ctx.fillStyle = bar.color;
      ctx.beginPath();
      ctx.roundRect(bar.x, bar.y, bar.w, bar.h, [0, r, r, 0]);
      ctx.fill();

      ctx.fillStyle = theme.textPrimary;
      ctx.font = `600 12px ${font}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(bar.entity, bar.x - 10, bar.y + bar.h / 2, labelWidth);

      ctx.fillStyle = theme.textSecondary;
      ctx.font = `600 11.5px ${font}`;
      ctx.textAlign = 'left';
      const valText = formatValue(bar.value, {
        prefix: config.valuePrefix,
        suffix: config.valueSuffix,
        decimals: config.decimals,
      });
      ctx.fillText(valText, bar.x + bar.w + 8, bar.y + bar.h / 2);
    }
    ctx.restore();
  },

  renderSvg(prepared, config, t, viewport) {
    const theme = getThemeColors(config.themeMode);
    const font = escapeXml(config.fontFamily || 'Inter, system-ui, sans-serif');
    const { bars, periodLabel, plot } = computeFrameBars(prepared, config, t, viewport);
    const parts: string[] = [];

    if (periodLabel) {
      parts.push(
        `<text x="${plot.x + plot.width - 8}" y="${plot.y + plot.height - 8}" text-anchor="end" fill="${theme.watermark}" font-family="${font}" font-size="56" font-weight="800">${escapeXml(periodLabel)}</text>`
      );
    }
    for (const bar of bars) {
      const valText = formatValue(bar.value, {
        prefix: config.valuePrefix,
        suffix: config.valueSuffix,
        decimals: config.decimals,
      });
      parts.push(
        `<rect x="${bar.x.toFixed(1)}" y="${bar.y.toFixed(1)}" width="${bar.w.toFixed(1)}" height="${bar.h.toFixed(1)}" rx="${Number(config.barRadius) || 0}" fill="${escapeXml(bar.color)}" />`
      );
      parts.push(
        `<text x="${(bar.x - 10).toFixed(1)}" y="${(bar.y + bar.h / 2 + 4).toFixed(1)}" text-anchor="end" fill="${theme.textPrimary}" font-family="${font}" font-size="12" font-weight="600">${escapeXml(bar.entity)}</text>`
      );
      parts.push(
        `<text x="${(bar.x + bar.w + 8).toFixed(1)}" y="${(bar.y + bar.h / 2 + 4).toFixed(1)}" fill="${theme.textSecondary}" font-family="${font}" font-size="11.5" font-weight="600">${escapeXml(valText)}</text>`
      );
    }
    return renderEditorialFrameSvg(viewport, config, parts.join(''), prepared.legend);
  },

  hitTest(x, y, prepared, config, t, viewport): HitResult | null {
    const { bars, periodLabel, rowPitch } = computeFrameBars(prepared, config, t, viewport);
    for (const bar of bars) {
      const hitPad = Math.max(2, Math.min(10, (rowPitch - bar.h) / 2));
      if (x >= bar.x - 140 && x <= bar.x + bar.w + 70 && y >= bar.y - hitPad && y <= bar.y + bar.h + hitPad) {
        return {
          id: bar.entity,
          title: bar.entity,
          subtitle: `${bar.group} · ${periodLabel}`,
          color: bar.color,
          metrics: [
            {
              label: 'Value',
              value: formatValue(bar.value, {
                prefix: config.valuePrefix,
                suffix: config.valueSuffix,
                decimals: config.decimals,
              }),
            },
            { label: 'Rank', value: `#${Math.round(bar.rank) + 1}` },
          ],
          x: bar.x + bar.w,
          y: bar.y + bar.h / 2,
        };
      }
    }
    return null;
  },
};
