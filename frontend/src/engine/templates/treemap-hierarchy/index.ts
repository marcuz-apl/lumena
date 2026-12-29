import { hierarchy, pack, treemap } from 'd3-hierarchy';
import type { HierarchyCircularNode, HierarchyRectangularNode } from 'd3-hierarchy';
import type { HitResult, SharedTemplateConfig, TemplateDefinition, Viewport } from '../../../types/template';
import { parseDelimitedText } from '../../data/normalizer';
import { BASE_SHARED_CONFIG, SHARED_CONFIG_SECTIONS } from '../../primitives/configSchemas';
import { escapeXml, formatValue } from '../../primitives/format';
import { computePlotRect, drawEditorialFrame, renderEditorialFrameSvg } from '../../primitives/frame';
import { createColorScale, getThemeColors } from '../../primitives/palettes';

export interface HierarchyNodeData {
  name: string;
  group?: string;
  value?: number;
  color?: string;
  children?: HierarchyNodeData[];
}

export interface TreemapPrepared {
  rootData: HierarchyNodeData;
  total: number;
  legend: { label: string; color: string }[];
  error?: string;
}

const SAMPLE_CSV = [
  'Region,Country,GDP_Billions_USD',
  'North America,United States,28780',
  'North America,Canada,2240',
  'North America,Mexico,1840',
  'Asia-Pacific,China,18530',
  'Asia-Pacific,Japan,4110',
  'Asia-Pacific,India,3940',
  'Europe,Germany,4590',
  'Europe,United Kingdom,3500',
  'Europe,France,3130',
  'South America,Brazil,2330',
].join('\n');

function computeLayout(prepared: TreemapPrepared, config: SharedTemplateConfig, viewport: Viewport) {
  const plot = computePlotRect(viewport, config, prepared.legend.length > 0);
  const root = hierarchy<HierarchyNodeData>(prepared.rootData)
    .sum((d) => Math.max(0, d.value ?? 0))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

  if (config.variant === 'packed-circles') {
    const packed = pack<HierarchyNodeData>().size([plot.width, plot.height]).padding(6)(root);
    return { plot, mode: 'pack' as const, packed };
  }
  const laidOut = treemap<HierarchyNodeData>()
    .size([plot.width, plot.height])
    .paddingTop(18)
    .paddingInner(3)
    .paddingOuter(4)(root);
  return { plot, mode: 'treemap' as const, laidOut };
}

function buildLeafHit(
  leaf: HierarchyCircularNode<HierarchyNodeData> | HierarchyRectangularNode<HierarchyNodeData>,
  total: number,
  config: SharedTemplateConfig,
  x: number,
  y: number
): HitResult {
  const share = ((leaf.value ?? 0) / total) * 100;
  return {
    id: leaf.data.name,
    title: leaf.data.name,
    subtitle: leaf.data.group,
    color: leaf.data.color,
    metrics: [
      {
        label: 'Value',
        value: formatValue(leaf.value ?? 0, {
          prefix: config.valuePrefix,
          suffix: config.valueSuffix,
          decimals: config.decimals,
        }),
      },
      { label: 'Share', value: `${share.toFixed(1)}%` },
    ],
    x,
    y,
  };
}

export const treemapHierarchyTemplate: TemplateDefinition<TreemapPrepared, SharedTemplateConfig> = {
  slug: 'treemap-hierarchy',
  name: 'Treemap & Packed Circles',
  category: 'hierarchies',
  description: 'Display nested proportional parts-of-a-whole with clear group headers and hover share breakdowns.',
  supportsAnimation: false,
  variants: [
    { id: 'squarified-treemap', label: 'Squarified Treemap' },
    { id: 'packed-circles', label: 'Packed Circles' },
  ],
  dataSchema: [
    { key: 'entity', label: 'Item / Leaf', required: true, acceptedTypes: ['string'] },
    { key: 'value', label: 'Size Value', required: true, acceptedTypes: ['number'] },
    { key: 'group', label: 'Parent Group', required: false, acceptedTypes: ['string'] },
  ],
  configSchema: [...SHARED_CONFIG_SECTIONS],
  defaultConfig: {
    ...BASE_SHARED_CONFIG,
    variant: 'squarified-treemap',
    title: 'World GDP by Region & Country',
    subtitle: 'Nominal GDP in billions USD',
    palette: 'warm-sunset',
    valuePrefix: '$',
    valueSuffix: 'B',
  },
  sampleData: parseDelimitedText(SAMPLE_CSV, ','),

  autoMapColumns(table) {
    const strCols = table.columns.filter((c) => c.type === 'string');
    const numCols = table.columns.filter((c) => c.type === 'number');
    if (strCols.length >= 2) {
      return { group: strCols[0].name, entity: strCols[1].name, value: numCols[0]?.name };
    }
    return { entity: strCols[0]?.name ?? table.columns[0]?.name, value: numCols[0]?.name };
  },

  prepareData(table, mapping, config) {
    const { entity, value, group } = mapping;
    if (!entity || !value) {
      return {
        rootData: { name: 'Root', children: [] },
        total: 0,
        legend: [],
        error: 'Bind Item and Size Value columns.',
      };
    }
    const grouped = new Map<string, HierarchyNodeData[]>();
    let total = 0;
    for (const row of table.rows) {
      const name = String(row[entity] ?? '').trim();
      const rawVal = row[value];
      if (rawVal === null || rawVal === undefined || rawVal === '') continue;
      const num = Number(rawVal);
      if (!name || !Number.isFinite(num) || num <= 0) continue;
      const grp = group ? String(row[group] ?? 'Other').trim() || 'Other' : 'All';
      if (!grouped.has(grp)) grouped.set(grp, []);
      grouped.get(grp)!.push({ name, group: grp, value: num });
      total += num;
    }
    if (total <= 0) {
      return {
        rootData: { name: 'Root', children: [] },
        total: 0,
        legend: [],
        error: 'Provide positive numeric values.',
      };
    }
    const groups = Array.from(grouped.keys());
    const colorOf = createColorScale(groups, config.palette);
    const children: HierarchyNodeData[] = groups.map((grp) => ({
      name: grp,
      color: colorOf(grp),
      children: grouped.get(grp)!.map((leaf) => ({ ...leaf, color: colorOf(grp) })),
    }));
    return {
      rootData: { name: 'Total', children },
      total,
      legend: groups.map((g) => ({ label: g, color: colorOf(g) })),
    };
  },

  renderFrame(ctx, prepared, config, _t, viewport) {
    const transparent = Boolean((config as Record<string, unknown>).__transparentBg);
    drawEditorialFrame(ctx, viewport, config, prepared.legend, transparent);
    if (prepared.error || prepared.total <= 0) return;

    const theme = getThemeColors(config.themeMode);
    const font = config.fontFamily || 'Inter, system-ui, sans-serif';
    const layout = computeLayout(prepared, config, viewport);

    ctx.save();
    if (layout.mode === 'pack') {
      for (const node of layout.packed.descendants().slice(1)) {
        const cx = layout.plot.x + node.x;
        const cy = layout.plot.y + node.y;
        ctx.beginPath();
        ctx.arc(cx, cy, node.r, 0, Math.PI * 2);
        if (node.children) {
          ctx.fillStyle = node.data.color ?? theme.accent;
          ctx.globalAlpha = 0.14;
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = node.data.color ?? theme.accent;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else {
          ctx.fillStyle = node.data.color ?? theme.accent;
          ctx.fill();
          if (node.r >= 22) {
            ctx.fillStyle = '#FFFFFF';
            ctx.font = `600 11px ${font}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(node.data.name, cx, cy, node.r * 1.7);
          }
        }
      }
    } else {
      for (const groupNode of layout.laidOut.children ?? []) {
        const gx = layout.plot.x + groupNode.x0;
        const gy = layout.plot.y + groupNode.y0;
        const gw = groupNode.x1 - groupNode.x0;
        const gh = groupNode.y1 - groupNode.y0;
        ctx.fillStyle = theme.surface;
        ctx.fillRect(gx, gy, gw, gh);
        if (gw > 50) {
          ctx.fillStyle = theme.textSecondary;
          ctx.font = `700 11px ${font}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(groupNode.data.name, gx + 4, gy + 3, gw - 8);
        }
      }
      for (const leaf of layout.laidOut.leaves()) {
        const lx = layout.plot.x + leaf.x0;
        const ly = layout.plot.y + leaf.y0;
        const lw = Math.max(0, leaf.x1 - leaf.x0);
        const lh = Math.max(0, leaf.y1 - leaf.y0);
        ctx.fillStyle = leaf.data.color ?? theme.accent;
        ctx.fillRect(lx, ly, lw, lh);
        if (lw > 46 && lh > 26) {
          ctx.fillStyle = '#FFFFFF';
          ctx.font = `600 11.5px ${font}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(leaf.data.name, lx + 6, ly + 6, lw - 12);
          if (lh > 42) {
            ctx.font = `400 10.5px ${font}`;
            ctx.fillText(
              formatValue(leaf.value ?? 0, {
                prefix: config.valuePrefix,
                suffix: config.valueSuffix,
                decimals: config.decimals,
                compact: true,
              }),
              lx + 6,
              ly + 22,
              lw - 12
            );
          }
        }
      }
    }
    ctx.restore();
  },

  renderSvg(prepared, config, _t, viewport) {
    const font = escapeXml(config.fontFamily || 'Inter, system-ui, sans-serif');
    if (prepared.error || prepared.total <= 0) {
      return renderEditorialFrameSvg(viewport, config, '', prepared.legend);
    }
    const layout = computeLayout(prepared, config, viewport);
    const parts: string[] = [];

    if (layout.mode === 'pack') {
      for (const node of layout.packed.descendants().slice(1)) {
        const cx = layout.plot.x + node.x;
        const cy = layout.plot.y + node.y;
        const fill = escapeXml(node.data.color ?? '#003057');
        if (node.children) {
          parts.push(
            `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${node.r.toFixed(1)}" fill="${fill}" fill-opacity="0.14" stroke="${fill}" stroke-width="1.5" />`
          );
        } else {
          parts.push(
            `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${node.r.toFixed(1)}" fill="${fill}" />`
          );
          if (node.r >= 20) {
            parts.push(
              `<text x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}" text-anchor="middle" fill="#FFFFFF" font-family="${font}" font-size="11" font-weight="600">${escapeXml(node.data.name)}</text>`
            );
          }
        }
      }
    } else {
      for (const leaf of layout.laidOut.leaves()) {
        const lx = layout.plot.x + leaf.x0;
        const ly = layout.plot.y + leaf.y0;
        const lw = Math.max(0, leaf.x1 - leaf.x0);
        const lh = Math.max(0, leaf.y1 - leaf.y0);
        parts.push(
          `<rect x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" width="${lw.toFixed(1)}" height="${lh.toFixed(1)}" fill="${escapeXml(leaf.data.color ?? '#003057')}" />`
        );
        if (lw > 46 && lh > 26) {
          parts.push(
            `<text x="${(lx + 6).toFixed(1)}" y="${(ly + 18).toFixed(1)}" fill="#FFFFFF" font-family="${font}" font-size="11.5" font-weight="600">${escapeXml(leaf.data.name)}</text>`
          );
        }
      }
    }
    return renderEditorialFrameSvg(viewport, config, parts.join(''), prepared.legend);
  },

  hitTest(x, y, prepared, config, _t, viewport) {
    if (prepared.error || prepared.total <= 0) return null;
    const layout = computeLayout(prepared, config, viewport);
    if (layout.mode === 'pack') {
      for (const leaf of layout.packed.leaves()) {
        const cx = layout.plot.x + leaf.x;
        const cy = layout.plot.y + leaf.y;
        if (Math.hypot(x - cx, y - cy) <= leaf.r) {
          return buildLeafHit(leaf, prepared.total, config, cx, cy);
        }
      }
      return null;
    }
    for (const leaf of layout.laidOut.leaves()) {
      const lx = layout.plot.x + leaf.x0;
      const ly = layout.plot.y + leaf.y0;
      const rx = layout.plot.x + leaf.x1;
      const by = layout.plot.y + leaf.y1;
      if (x >= lx && x <= rx && y >= ly && y <= by) {
        return buildLeafHit(leaf, prepared.total, config, (lx + rx) / 2, (ly + by) / 2);
      }
    }
    return null;
  },
};
