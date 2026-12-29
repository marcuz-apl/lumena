import { arc, pie } from 'd3-shape';
import type { HitResult, SharedTemplateConfig, TemplateDefinition, Viewport } from '../../../types/template';
import { getWideTimeColumns, parseDelimitedText } from '../../data/normalizer';
import { BASE_SHARED_CONFIG, SHARED_CONFIG_SECTIONS } from '../../primitives/configSchemas';
import { escapeXml, formatValue } from '../../primitives/format';
import { computePlotRect, drawEditorialFrame, renderEditorialFrameSvg } from '../../primitives/frame';
import { easeInOutCubic } from '../../primitives/motion';
import { createColorScale, getThemeColors } from '../../primitives/palettes';

export interface RankedBarConfig extends SharedTemplateConfig {
  maxBars: number;
  sortOrder: 'desc' | 'asc' | 'none';
}

export interface RankedItem {
  entity: string;
  group: string;
  value: number;
  color: string;
}

export interface RankedBarPrepared {
  items: RankedItem[];
  total: number;
  legend: { label: string; color: string }[];
  error?: string;
}

const SAMPLE_CSV = [
  'Country,Continent,Total',
  'United States,Americas,2764',
  'Soviet Union / Russia,Europe,1431',
  'Great Britain,Europe,981',
  'France,Europe,815',
  'Germany,Europe,815',
  'China,Asia,727',
  'Italy,Europe,658',
  'Australia,Oceania,600',
].join('\n');

function buildItemHit(item: RankedItem, config: RankedBarConfig, x: number, y: number): HitResult {
  return {
    id: item.entity,
    title: item.entity,
    subtitle: item.group,
    color: item.color,
    metrics: [
      {
        label: 'Value',
        value: formatValue(item.value, {
          prefix: config.valuePrefix,
          suffix: config.valueSuffix,
          decimals: config.decimals,
        }),
      },
    ],
    x,
    y,
  };
}

export const rankedBarTemplate: TemplateDefinition<RankedBarPrepared, RankedBarConfig> = {
  slug: 'ranked-bar',
  name: 'Ranked Bar, Column & Donut',
  category: 'line-bar-pie',
  description: 'Compare categories cleanly across horizontal bars, vertical columns, stacked bars, or donut rings.',
  supportsAnimation: true,
  variants: [
    { id: 'horizontal-bar', label: 'Horizontal Bar' },
    { id: 'vertical-column', label: 'Vertical Column' },
    { id: 'stacked-bar', label: 'Stacked Bar' },
    { id: 'donut-pie', label: 'Donut / Pie' },
  ],
  dataSchema: [
    { key: 'entity', label: 'Category', required: true, acceptedTypes: ['string'] },
    { key: 'value', label: 'Value', required: true, acceptedTypes: ['number'] },
    { key: 'group', label: 'Group / Color', required: false, acceptedTypes: ['string'] },
  ],
  configSchema: [
    ...SHARED_CONFIG_SECTIONS,
    {
      id: 'ranked',
      title: 'Ranking Options',
      fields: [
        { key: 'maxBars', label: 'Visible Items', type: 'range', min: 3, max: 30, step: 1 },
        {
          key: 'sortOrder',
          label: 'Sort Order',
          type: 'select',
          options: [
            { value: 'desc', label: 'Highest First' },
            { value: 'asc', label: 'Lowest First' },
            { value: 'none', label: 'Data Order' },
          ],
        },
      ],
    },
  ],
  defaultConfig: {
    ...BASE_SHARED_CONFIG,
    variant: 'horizontal-bar',
    title: 'All-Time Summer Olympic Medal Leaders',
    subtitle: 'Cumulative medals across modern Summer Games',
    palette: 'old-gold-navy',
    maxBars: 12,
    sortOrder: 'desc',
    durationSec: 3,
  },
  sampleData: parseDelimitedText(SAMPLE_CSV, ','),

  autoMapColumns(table) {
    const strCols = table.columns.filter((c) => c.type === 'string');
    const numCols = table.columns.filter((c) => c.type === 'number');
    const wideTimes = getWideTimeColumns(table);
    const value = wideTimes.length > 0 ? wideTimes[wideTimes.length - 1] : numCols[numCols.length - 1]?.name;
    return {
      entity: strCols[0]?.name ?? table.columns[0]?.name,
      group: strCols[1]?.name,
      value,
    };
  },

  prepareData(table, mapping, config) {
    const { entity, value, group } = mapping;
    if (!entity || !value) {
      return { items: [], total: 0, legend: [], error: 'Bind Category and Value columns in the Data tab.' };
    }
    const raw: { entity: string; group: string; value: number }[] = [];
    for (const row of table.rows) {
      const name = String(row[entity] ?? '').trim();
      const rawVal = row[value];
      if (rawVal === null || rawVal === undefined || rawVal === '') continue;
      const num = Number(rawVal);
      if (!name || !Number.isFinite(num)) continue;
      const grp = group ? String(row[group] ?? name).trim() || name : name;
      raw.push({ entity: name, group: grp, value: num });
    }
    if (raw.length === 0) return { items: [], total: 0, legend: [], error: 'No numeric rows found.' };

    if (config.sortOrder === 'desc') raw.sort((a, b) => b.value - a.value);
    else if (config.sortOrder === 'asc') raw.sort((a, b) => a.value - b.value);

    const sliced = raw.slice(0, Math.max(3, Math.min(30, Number(config.maxBars) || 12)));
    const groups = Array.from(new Set(sliced.map((r) => r.group)));
    const colorOf = createColorScale(groups, config.palette);
    const items = sliced.map((r) => ({ ...r, color: colorOf(r.group) }));
    const total = items.reduce((acc, it) => acc + Math.max(0, it.value), 0);
    const legend = groups.length <= 10 ? groups.map((g) => ({ label: g, color: colorOf(g) })) : [];
    return { items, total, legend };
  },

  renderFrame(ctx, prepared, config, t, viewport) {
    const transparent = Boolean((config as Record<string, unknown>).__transparentBg);
    const plot = drawEditorialFrame(ctx, viewport, config, prepared.legend, transparent);
    if (prepared.error || prepared.items.length === 0) return;

    const theme = getThemeColors(config.themeMode);
    const font = config.fontFamily || 'Inter, system-ui, sans-serif';
    const ease = t <= 0 ? 1 : easeInOutCubic(Math.min(1, t));
    const maxVal = Math.max(1e-6, ...prepared.items.map((i) => Math.max(0, i.value)));

    ctx.save();
    if (config.variant === 'donut-pie') {
      const cx = plot.x + plot.width / 2;
      const cy = plot.y + plot.height / 2;
      const radius = Math.min(plot.width, plot.height) * 0.38;
      const innerR = radius * 0.52;
      const slices = pie<RankedItem>().value((d) => Math.max(0, d.value)).sort(null)(prepared.items);
      for (const s of slices) {
        const start = s.startAngle - Math.PI / 2;
        const end = start + (s.endAngle - s.startAngle) * ease;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, start, end);
        ctx.arc(cx, cy, innerR, end, start, true);
        ctx.closePath();
        ctx.fillStyle = s.data.color;
        ctx.fill();
        ctx.strokeStyle = theme.bg;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.fillStyle = theme.textPrimary;
      ctx.font = `700 18px ${font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        formatValue(prepared.total, {
          prefix: config.valuePrefix,
          suffix: config.valueSuffix,
          decimals: 0,
          compact: true,
        }),
        cx,
        cy
      );
    } else if (config.variant === 'stacked-bar') {
      const barY = plot.y + plot.height * 0.36;
      const barH = Math.min(72, plot.height * 0.28);
      let cursorX = plot.x;
      for (const item of prepared.items) {
        const w = (Math.max(0, item.value) / Math.max(1e-6, prepared.total)) * plot.width * ease;
        ctx.fillStyle = item.color;
        ctx.fillRect(cursorX, barY, w, barH);
        if (w > 48) {
          ctx.fillStyle = '#FFFFFF';
          ctx.font = `600 11px ${font}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(item.entity, cursorX + w / 2, barY + barH / 2, w - 8);
        }
        cursorX += w;
      }
    } else if (config.variant === 'vertical-column') {
      const colPitch = plot.width / prepared.items.length;
      const colW = Math.max(12, colPitch * 0.66);
      const baseY = plot.y + plot.height - 28;
      const usableH = Math.max(60, plot.height - 48);
      prepared.items.forEach((item, idx) => {
        const h = (Math.max(0, item.value) / maxVal) * usableH * ease;
        const x = plot.x + idx * colPitch + (colPitch - colW) / 2;
        const y = baseY - h;
        ctx.fillStyle = item.color;
        ctx.fillRect(x, y, colW, h);
        ctx.fillStyle = theme.textPrimary;
        ctx.font = `600 10.5px ${font}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(item.entity, x + colW / 2, baseY + 6, colPitch - 4);
        ctx.fillStyle = theme.textSecondary;
        ctx.textBaseline = 'bottom';
        ctx.fillText(formatValue(item.value, { decimals: 0, compact: true }), x + colW / 2, y - 4);
      });
    } else {
      const labelW = Math.min(165, plot.width * 0.24);
      const barX = plot.x + labelW + 10;
      const barAreaW = Math.max(80, plot.width - labelW - 84);
      const pitch = plot.height / prepared.items.length;
      const barH = Math.max(10, Math.min(34, pitch * 0.7));
      prepared.items.forEach((item, idx) => {
        const y = plot.y + idx * pitch + (pitch - barH) / 2;
        const w = (Math.max(0, item.value) / maxVal) * barAreaW * ease;
        ctx.fillStyle = item.color;
        ctx.fillRect(barX, y, w, barH);
        ctx.fillStyle = theme.textPrimary;
        ctx.font = `600 12px ${font}`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.entity, barX - 10, y + barH / 2, labelW);
        ctx.fillStyle = theme.textSecondary;
        ctx.textAlign = 'left';
        ctx.fillText(
          formatValue(item.value, {
            prefix: config.valuePrefix,
            suffix: config.valueSuffix,
            decimals: config.decimals,
          }),
          barX + w + 8,
          y + barH / 2
        );
      });
    }
    ctx.restore();
  },

  renderSvg(prepared, config, _t, viewport) {
    const plot = computePlotRect(viewport, config, prepared.legend.length > 0);
    const theme = getThemeColors(config.themeMode);
    const font = escapeXml(config.fontFamily || 'Inter, system-ui, sans-serif');
    if (prepared.error || prepared.items.length === 0) {
      return renderEditorialFrameSvg(viewport, config, '', prepared.legend);
    }
    const maxVal = Math.max(1e-6, ...prepared.items.map((i) => Math.max(0, i.value)));
    const parts: string[] = [];

    if (config.variant === 'donut-pie') {
      const cx = plot.x + plot.width / 2;
      const cy = plot.y + plot.height / 2;
      const radius = Math.min(plot.width, plot.height) * 0.38;
      const arcGen = arc<{ startAngle: number; endAngle: number }>()
        .innerRadius(radius * 0.52)
        .outerRadius(radius);
      const slices = pie<RankedItem>().value((d) => Math.max(0, d.value)).sort(null)(prepared.items);
      for (const s of slices) {
        const d = arcGen(s) ?? '';
        parts.push(
          `<path transform="translate(${cx.toFixed(1)},${cy.toFixed(1)})" d="${d}" fill="${escapeXml(s.data.color)}" stroke="${theme.bg}" stroke-width="2"><title>${escapeXml(s.data.entity)}</title></path>`
        );
      }
      parts.push(
        `<text x="${cx.toFixed(1)}" y="${(cy + 6).toFixed(1)}" text-anchor="middle" fill="${theme.textPrimary}" font-family="${font}" font-size="16" font-weight="700">${escapeXml(prepared.items[0]?.entity ?? '')}</text>`
      );
    } else if (config.variant === 'stacked-bar') {
      const barY = plot.y + plot.height * 0.36;
      const barH = Math.min(72, plot.height * 0.28);
      let cursorX = plot.x;
      for (const item of prepared.items) {
        const w = (Math.max(0, item.value) / Math.max(1e-6, prepared.total)) * plot.width;
        parts.push(
          `<rect x="${cursorX.toFixed(1)}" y="${barY.toFixed(1)}" width="${w.toFixed(1)}" height="${barH.toFixed(1)}" fill="${escapeXml(item.color)}" />`
        );
        parts.push(
          `<text x="${(cursorX + w / 2).toFixed(1)}" y="${(barY + barH / 2 + 4).toFixed(1)}" text-anchor="middle" fill="#FFFFFF" font-family="${font}" font-size="11">${escapeXml(item.entity)}</text>`
        );
        cursorX += w;
      }
    } else if (config.variant === 'vertical-column') {
      const colPitch = plot.width / Math.max(1, prepared.items.length);
      const colW = Math.max(12, colPitch * 0.66);
      const baseY = plot.y + plot.height - 28;
      const usableH = Math.max(60, plot.height - 48);
      prepared.items.forEach((item, idx) => {
        const h = (Math.max(0, item.value) / maxVal) * usableH;
        const x = plot.x + idx * colPitch + (colPitch - colW) / 2;
        const y = baseY - h;
        parts.push(
          `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${colW.toFixed(1)}" height="${h.toFixed(1)}" fill="${escapeXml(item.color)}" />`
        );
        parts.push(
          `<text x="${(x + colW / 2).toFixed(1)}" y="${(baseY + 14).toFixed(1)}" text-anchor="middle" fill="${theme.textPrimary}" font-family="${font}" font-size="10.5">${escapeXml(item.entity)}</text>`
        );
      });
    } else {
      const labelW = Math.min(165, plot.width * 0.24);
      const barX = plot.x + labelW + 10;
      const barAreaW = Math.max(80, plot.width - labelW - 84);
      const pitch = plot.height / Math.max(1, prepared.items.length);
      const barH = Math.max(10, Math.min(34, pitch * 0.7));
      prepared.items.forEach((item, idx) => {
        const y = plot.y + idx * pitch + (pitch - barH) / 2;
        const w = (Math.max(0, item.value) / maxVal) * barAreaW;
        parts.push(
          `<rect x="${barX.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${barH.toFixed(1)}" fill="${escapeXml(item.color)}" />`
        );
        parts.push(
          `<text x="${(barX - 10).toFixed(1)}" y="${(y + barH / 2 + 4).toFixed(1)}" text-anchor="end" fill="${theme.textPrimary}" font-family="${font}" font-size="12" font-weight="600">${escapeXml(item.entity)}</text>`
        );
      });
    }
    return renderEditorialFrameSvg(viewport, config, parts.join(''), prepared.legend);
  },

  hitTest(x, y, prepared, config, _t, viewport) {
    if (prepared.error || prepared.items.length === 0) return null;
    const plot = computePlotRect(viewport, config, prepared.legend.length > 0);
    if (config.variant === 'horizontal-bar') {
      const pitch = plot.height / prepared.items.length;
      const idx = Math.floor((y - plot.y) / pitch);
      if (idx >= 0 && idx < prepared.items.length && x >= plot.x && x <= plot.x + plot.width) {
        return buildItemHit(prepared.items[idx], config, x, y);
      }
    }
    if (config.variant === 'vertical-column') {
      const pitch = plot.width / prepared.items.length;
      const idx = Math.floor((x - plot.x) / pitch);
      if (idx >= 0 && idx < prepared.items.length && y >= plot.y && y <= plot.y + plot.height) {
        return buildItemHit(prepared.items[idx], config, x, y);
      }
    }
    return null;
  },
};
