import type { ColumnMapping, DataTable } from '../../../types/data';
import type { HitResult, SharedTemplateConfig, TemplateDefinition, Viewport } from '../../../types/template';
import { fillMissingSeries, getWideTimeColumns, parseDelimitedText, wideToLongSeries } from '../../data/normalizer';
import { ANIMATION_CONFIG_SECTION, BASE_SHARED_CONFIG, SHARED_CONFIG_SECTIONS } from '../../primitives/configSchemas';
import { escapeXml, formatValue } from '../../primitives/format';
import { computePlotRect, drawEditorialFrame, renderEditorialFrameSvg } from '../../primitives/frame';
import { clamp01, lerp, sampleTimeIndex } from '../../primitives/motion';
import { createColorScale, getThemeColors } from '../../primitives/palettes';

export interface LineRaceConfig extends SharedTemplateConfig {
  strokeWidth: number;
  showPoints: boolean;
}

export interface LineSeries {
  entity: string;
  color: string;
  values: number[];
}

export interface LineRacePrepared {
  times: string[];
  series: LineSeries[];
  minVal: number;
  maxVal: number;
  legend: { label: string; color: string }[];
  error?: string;
}

const SAMPLE_CSV = [
  'Region,Quarter,Vaccinated_Pct',
  'Western Pacific,2020-Q4,0.4',
  'Western Pacific,2021-Q2,26.8',
  'Western Pacific,2021-Q4,74.5',
  'Western Pacific,2022-Q2,83.2',
  'Western Pacific,2023-Q2,87.4',
  'Americas,2020-Q4,0.3',
  'Americas,2021-Q2,31.0',
  'Americas,2021-Q4,63.2',
  'Americas,2022-Q2,71.1',
  'Americas,2023-Q2,74.9',
  'Europe,2020-Q4,0.2',
  'Europe,2021-Q2,32.5',
  'Europe,2021-Q4,61.8',
  'Europe,2022-Q2,67.4',
  'Europe,2023-Q2,70.1',
  'Africa,2020-Q4,0.0',
  'Africa,2021-Q2,2.1',
  'Africa,2021-Q4,10.8',
  'Africa,2022-Q2,21.5',
  'Africa,2023-Q2,32.7',
].join('\n');

function projectLinePoints(
  prepared: LineRacePrepared,
  config: LineRaceConfig,
  t: number,
  viewport: Viewport
) {
  const plot = computePlotRect(viewport, config, prepared.legend.length > 0);
  const innerX = plot.x + 48;
  const innerW = Math.max(80, plot.width - 150);
  const innerY = plot.y + 8;
  const innerH = Math.max(80, plot.height - 30);

  const effectiveT = config.variant === 'animated-race' ? clamp01(t) : 1;
  const n = prepared.times.length;
  const span = Math.max(1e-6, prepared.maxVal - prepared.minVal);
  const xForIdx = (idx: number) => (n <= 1 ? innerX : innerX + (idx / (n - 1)) * innerW);
  const yForVal = (val: number) => innerY + innerH - ((val - prepared.minVal) / span) * innerH;

  const exactStep = n <= 1 ? 0 : effectiveT * (n - 1);
  const fullIdx = Math.floor(exactStep);
  const frac = exactStep - fullIdx;

  const lines = prepared.series.map((s) => {
    const pts: { x: number; y: number; value: number; time: string }[] = [];
    for (let i = 0; i <= Math.min(fullIdx, n - 1); i++) {
      pts.push({ x: xForIdx(i), y: yForVal(s.values[i]), value: s.values[i], time: prepared.times[i] });
    }
    if (frac > 0 && fullIdx + 1 < n) {
      const val = lerp(s.values[fullIdx], s.values[fullIdx + 1], frac);
      pts.push({
        x: lerp(xForIdx(fullIdx), xForIdx(fullIdx + 1), frac),
        y: yForVal(val),
        value: val,
        time: prepared.times[fullIdx + 1],
      });
    }
    return { ...s, pts };
  });

  // Collision-aware end label Y positions
  const endpoints = lines
    .filter((l) => l.pts.length > 0)
    .map((l) => ({ entity: l.entity, color: l.color, last: l.pts[l.pts.length - 1], labelY: l.pts[l.pts.length - 1].y }))
    .sort((a, b) => a.labelY - b.labelY);
  for (let i = 1; i < endpoints.length; i++) {
    if (endpoints[i].labelY - endpoints[i - 1].labelY < 15) {
      endpoints[i].labelY = endpoints[i - 1].labelY + 15;
    }
  }

  return { plot, innerX, innerY, innerW, innerH, xForIdx, yForVal, lines, endpoints };
}

export const lineChartRaceTemplate: TemplateDefinition<LineRacePrepared, LineRaceConfig> = {
  slug: 'line-chart-race',
  name: 'Line Chart Race',
  category: 'line-bar-pie',
  description: 'Reveal multi-series trajectories over time with direct end-of-line labels and optional area shading.',
  supportsAnimation: true,
  variants: [
    { id: 'animated-race', label: 'Animated Race' },
    { id: 'multi-line', label: 'Multi-Line' },
    { id: 'area', label: 'Area' },
  ],
  dataSchema: [
    { key: 'entity', label: 'Series / Entity', required: true, acceptedTypes: ['string'] },
    { key: 'time', label: 'Time / Period', required: false, acceptedTypes: ['string', 'date', 'number'] },
    { key: 'value', label: 'Value', required: false, acceptedTypes: ['number'] },
  ],
  configSchema: [
    ...SHARED_CONFIG_SECTIONS,
    ANIMATION_CONFIG_SECTION,
    {
      id: 'lines',
      title: 'Line Styling',
      fields: [
        { key: 'strokeWidth', label: 'Line Width', type: 'range', min: 1, max: 6, step: 0.5 },
        { key: 'showPoints', label: 'Show Data Points', type: 'boolean' },
      ],
    },
  ],
  defaultConfig: {
    ...BASE_SHARED_CONFIG,
    variant: 'animated-race',
    title: 'Global COVID-19 Vaccination Milestones',
    subtitle: 'Complete primary vaccination coverage (%) by WHO region',
    palette: 'okabe-ito',
    valueSuffix: '%',
    strokeWidth: 3,
    showPoints: true,
    missingMode: 'interpolate',
    durationSec: 10,
  },
  sampleData: parseDelimitedText(SAMPLE_CSV, ','),

  autoMapColumns(table) {
    const strCols = table.columns.filter((c) => c.type === 'string');
    const numCols = table.columns.filter((c) => c.type === 'number');
    const dateCols = table.columns.filter((c) => c.type === 'date');
    const entity = strCols[0]?.name ?? table.columns[0]?.name;
    if (table.detectedShape === 'wide' || getWideTimeColumns(table).length >= 3) {
      return { entity };
    }
    const time =
      dateCols[0]?.name ??
      table.columns.find((c) => /year|date|quarter|month|time|period/i.test(c.name))?.name ??
      strCols[1]?.name;
    const value = numCols.find((c) => c.name !== time)?.name ?? numCols[0]?.name;
    return { entity, time, value };
  },

  prepareData(table, mapping, config) {
    const entityCol = mapping.entity;
    if (!entityCol) return { times: [], series: [], minVal: 0, maxVal: 1, legend: [], error: 'Bind a Series column.' };

    let times: string[] = [];
    let rawSeries: { entity: string; values: number[] }[] = [];

    if (table.detectedShape === 'wide' || (getWideTimeColumns(table).length >= 2 && !mapping.time)) {
      const conv = wideToLongSeries(table, entityCol);
      times = conv.times;
      rawSeries = conv.entities.slice(0, 12).map((e) => ({
        entity: e.entity,
        values: fillMissingSeries(e.rawValues, config.missingMode),
      }));
    } else {
      const timeCol = mapping.time;
      const valueCol = mapping.value;
      if (!timeCol || !valueCol) {
        return { times: [], series: [], minVal: 0, maxVal: 1, legend: [], error: 'Bind Time and Value columns.' };
      }
      const timeSet: string[] = [];
      const byEntity = new Map<string, Map<string, number>>();
      for (const row of table.rows) {
        const ent = String(row[entityCol] ?? '').trim();
        const tm = String(row[timeCol] ?? '').trim();
        const val = typeof row[valueCol] === 'number' ? (row[valueCol] as number) : Number(row[valueCol]);
        if (!ent || !tm) continue;
        if (!timeSet.includes(tm)) timeSet.push(tm);
        if (!byEntity.has(ent)) byEntity.set(ent, new Map());
        if (Number.isFinite(val)) byEntity.get(ent)!.set(tm, val);
      }
      times = [...timeSet].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      rawSeries = Array.from(byEntity.entries())
        .slice(0, 12)
        .map(([entity, map]) => ({
          entity,
          values: fillMissingSeries(
            times.map((tm) => (map.has(tm) ? map.get(tm)! : null)),
            config.missingMode
          ),
        }));
    }

    if (times.length === 0 || rawSeries.length === 0) {
      return { times: [], series: [], minVal: 0, maxVal: 1, legend: [], error: 'No plottable line series found.' };
    }
    const colorOf = createColorScale(rawSeries.map((s) => s.entity), config.palette);
    const allVals = rawSeries.flatMap((s) => s.values);
    const minVal = Math.min(0, ...allVals);
    const maxVal = Math.max(minVal + 1, ...allVals);
    const series = rawSeries.map((s) => ({ ...s, color: colorOf(s.entity) }));
    return {
      times,
      series,
      minVal,
      maxVal,
      legend: series.map((s) => ({ label: s.entity, color: s.color })),
    };
  },

  getCurrentPeriodLabel(prepared, t) {
    if (prepared.times.length === 0) return '';
    const { lower, upper, alpha } = sampleTimeIndex(prepared.times.length, t);
    return prepared.times[Math.round(lerp(lower, upper, alpha))] ?? '';
  },

  renderFrame(ctx, prepared, config, t, viewport) {
    const transparent = Boolean((config as Record<string, unknown>).__transparentBg);
    drawEditorialFrame(ctx, viewport, config, prepared.legend, transparent);
    if (prepared.error || prepared.series.length === 0) return;
    const theme = getThemeColors(config.themeMode);
    const font = config.fontFamily || 'Inter, system-ui, sans-serif';
    const { innerX, innerY, innerW, innerH, xForIdx, lines, endpoints } = projectLinePoints(prepared, config, t, viewport);

    ctx.save();
    ctx.strokeStyle = theme.gridLine;
    ctx.fillStyle = theme.textMuted;
    ctx.font = `500 10.5px ${font}`;
    for (let i = 0; i <= 4; i++) {
      const y = innerY + (innerH * i) / 4;
      const val = lerp(prepared.maxVal, prepared.minVal, i / 4);
      ctx.beginPath();
      ctx.moveTo(innerX, y);
      ctx.lineTo(innerX + innerW, y);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatValue(val, { decimals: 0, compact: true }), innerX - 8, y);
    }

    // X-axis ticks
    const tickStride = Math.max(1, Math.ceil(prepared.times.length / 6));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = 0; i < prepared.times.length; i += tickStride) {
      ctx.fillText(prepared.times[i], xForIdx(i), innerY + innerH + 8);
    }

    for (const line of lines) {
      if (line.pts.length === 0) continue;
      if (config.variant === 'area' && line.pts.length > 1) {
        ctx.beginPath();
        ctx.moveTo(line.pts[0].x, innerY + innerH);
        for (const p of line.pts) ctx.lineTo(p.x, p.y);
        ctx.lineTo(line.pts[line.pts.length - 1].x, innerY + innerH);
        ctx.closePath();
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = line.color;
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      ctx.strokeStyle = line.color;
      ctx.lineWidth = Number(config.strokeWidth) || 3;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      line.pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      if (config.showPoints) {
        const last = line.pts[line.pts.length - 1];
        ctx.fillStyle = line.color;
        ctx.beginPath();
        ctx.arc(last.x, last.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `600 11.5px ${font}`;
    for (const ep of endpoints) {
      ctx.fillStyle = ep.color;
      const valStr = formatValue(ep.last.value, {
        prefix: config.valuePrefix,
        suffix: config.valueSuffix,
        decimals: config.decimals,
      });
      ctx.fillText(`${ep.entity} (${valStr})`, ep.last.x + 8, ep.labelY);
    }
    ctx.restore();
  },

  renderSvg(prepared, config, t, viewport) {
    const theme = getThemeColors(config.themeMode);
    const font = escapeXml(config.fontFamily || 'Inter, system-ui, sans-serif');
    const { innerY, innerH, lines, endpoints } = projectLinePoints(prepared, config, t, viewport);
    const parts: string[] = [];

    for (const line of lines) {
      if (line.pts.length === 0) continue;
      const d = line.pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      if (config.variant === 'area' && line.pts.length > 1) {
        const areaD = `${d} L${line.pts[line.pts.length - 1].x.toFixed(1)},${(innerY + innerH).toFixed(1)} L${line.pts[0].x.toFixed(1)},${(innerY + innerH).toFixed(1)} Z`;
        parts.push(`<path d="${areaD}" fill="${escapeXml(line.color)}" fill-opacity="0.16" />`);
      }
      parts.push(`<path d="${d}" fill="none" stroke="${escapeXml(line.color)}" stroke-width="${Number(config.strokeWidth) || 3}" stroke-linecap="round" stroke-linejoin="round" />`);
    }
    for (const ep of endpoints) {
      const valStr = formatValue(ep.last.value, {
        prefix: config.valuePrefix,
        suffix: config.valueSuffix,
        decimals: config.decimals,
      });
      parts.push(`<circle cx="${ep.last.x.toFixed(1)}" cy="${ep.last.y.toFixed(1)}" r="4" fill="${escapeXml(ep.color)}" />`);
      parts.push(
        `<text x="${(ep.last.x + 8).toFixed(1)}" y="${(ep.labelY + 4).toFixed(1)}" fill="${theme.textPrimary}" font-family="${font}" font-size="11.5" font-weight="600">${escapeXml(`${ep.entity} (${valStr})`)}</text>`
      );
    }
    return renderEditorialFrameSvg(viewport, config, parts.join(''), prepared.legend);
  },

  hitTest(x, y, prepared, config, t, viewport) {
    const { lines } = projectLinePoints(prepared, config, t, viewport);
    let best: { dist: number; hit: HitResult } | null = null;
    for (const line of lines) {
      for (const p of line.pts) {
        const dist = Math.hypot(x - p.x, y - p.y);
        if (dist <= 18 && (!best || dist < best.dist)) {
          best = {
            dist,
            hit: {
              id: `${line.entity}-${p.time}`,
              title: line.entity,
              subtitle: p.time,
              color: line.color,
              metrics: [
                {
                  label: 'Value',
                  value: formatValue(p.value, {
                    prefix: config.valuePrefix,
                    suffix: config.valueSuffix,
                    decimals: config.decimals,
                  }),
                },
              ],
              x: p.x,
              y: p.y,
            },
          };
        }
      }
    }
    return best?.hit ?? null;
  },
};
