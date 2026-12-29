import { geoContains, geoNaturalEarth1, geoPath } from 'd3-geo';
import { interpolateRgbBasis } from 'd3-interpolate';
import { scaleSequential } from 'd3-scale';
import type { Feature, GeoJsonProperties, Geometry } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { SharedTemplateConfig, TemplateDefinition, Viewport } from '../../../types/template';
import { parseDelimitedText } from '../../data/normalizer';
import { BASE_SHARED_CONFIG, SHARED_CONFIG_SECTIONS } from '../../primitives/configSchemas';
import { escapeXml, formatValue } from '../../primitives/format';
import { computePlotRect, drawEditorialFrame, renderEditorialFrameSvg } from '../../primitives/frame';
import { clamp01, lerp, sampleTimeIndex } from '../../primitives/motion';
import { getThemeColors } from '../../primitives/palettes';
import { resolveCountryNumericId } from './isoMap';

export type GeoFeature = Feature<Geometry, GeoJsonProperties> & { id?: string | number };

export interface ChoroplethConfig extends SharedTemplateConfig {
  zoomLevel: number;
  centerLon: number;
  centerLat: number;
}

export interface ChoroplethPrepared {
  times: string[];
  valuesByTime: Map<string, { value: number; label: string }>[];
  minVal: number;
  maxVal: number;
  features: GeoFeature[];
  error?: string;
}

let cachedWorldFeatures: GeoFeature[] | null = null;
let geoLoadPromise: Promise<GeoFeature[]> | null = null;

export function setWorldGeoCache(features: GeoFeature[]): void {
  cachedWorldFeatures = features;
}

export function ensureWorldGeoLoaded(onReady?: () => void): GeoFeature[] {
  if (cachedWorldFeatures) return cachedWorldFeatures;
  if (!geoLoadPromise && typeof fetch !== 'undefined') {
    geoLoadPromise = fetch('/geo/world-110m.topojson')
      .then((res) => res.json())
      .then((topo: Topology<{ countries: GeometryCollection }>) => {
        const fc = feature(topo, topo.objects.countries);
        cachedWorldFeatures = (fc.features as GeoFeature[]) ?? [];
        onReady?.();
        return cachedWorldFeatures;
      })
      .catch(() => []);
  }
  return [];
}

const SAMPLE_CSV = [
  'ISO3,Country,Year,Renewable_Share_Pct',
  'NOR,Norway,2024,98.4',
  'ISL,Iceland,2024,99.9',
  'BRA,Brazil,2024,89.1',
  'CAN,Canada,2024,68.2',
  'DEU,Germany,2024,57.8',
  'CHN,China,2024,33.6',
  'USA,United States,2024,24.2',
  'IND,India,2024,22.8',
  'JPN,Japan,2024,26.1',
  'AUS,Australia,2024,39.4',
  'KEN,Kenya,2024,88.7',
].join('\n');

const VIRIDIS_STOPS = [
  '#440154', '#482878', '#3e4989', '#31688e', '#26828e',
  '#1f9e89', '#35b779', '#6ece58', '#b5de2b', '#fde725',
];
const YL_GN_BU_STOPS = [
  '#ffffd9', '#edf8b1', '#c7e9b4', '#7fcdbb', '#41b6c4',
  '#1d91c0', '#225ea8', '#253494', '#081d58',
];
const OR_RD_STOPS = [
  '#fff7ec', '#fee8c8', '#fdd49e', '#fdbb84', '#fc8d59',
  '#ef6548', '#d7301f', '#b30000', '#7f0000',
];

const interpolateViridis = interpolateRgbBasis(VIRIDIS_STOPS);
const interpolateYlGnBu = interpolateRgbBasis(YL_GN_BU_STOPS);
const interpolateOrRd = interpolateRgbBasis(OR_RD_STOPS);

function getColorInterpolator(palette: string) {
  if (palette === 'warm-sunset') return interpolateOrRd;
  if (palette === 'old-gold-navy' || palette === 'editorial') return interpolateYlGnBu;
  return interpolateViridis;
}

function buildMapProjection(prepared: ChoroplethPrepared, config: ChoroplethConfig, viewport: Viewport) {
  const plot = computePlotRect(viewport, config, false);
  const mapH = Math.max(80, plot.height - 28);
  const fc = { type: 'FeatureCollection' as const, features: prepared.features };
  const projection = geoNaturalEarth1();
  if (prepared.features.length > 0) {
    projection.fitExtent(
      [
        [plot.x + 6, plot.y + 4],
        [plot.x + plot.width - 6, plot.y + mapH],
      ],
      fc
    );
    const zoom = Math.max(1, Number(config.zoomLevel) || 1);
    if (zoom > 1) {
      projection.scale(projection.scale() * zoom);
    }
  }
  const colorScale = scaleSequential(getColorInterpolator(config.palette)).domain([
    prepared.minVal,
    Math.max(prepared.minVal + 1e-6, prepared.maxVal),
  ]);
  return { plot, mapH, projection, colorScale };
}

function selectTimeIndex(prepared: ChoroplethPrepared, config: ChoroplethConfig, t: number): number {
  if (config.variant === 'world-time-slider' && prepared.valuesByTime.length > 1) {
    return Math.round(clamp01(t) * (prepared.valuesByTime.length - 1));
  }
  return Math.max(0, prepared.valuesByTime.length - 1);
}

export const choroplethMapTemplate: TemplateDefinition<ChoroplethPrepared, ChoroplethConfig> = {
  slug: 'choropleth-map',
  name: 'World Choropleth Map',
  category: 'maps',
  description: 'Shade countries with a sequential color ramp on bundled Natural Earth geometry.',
  supportsAnimation: true,
  variants: [
    { id: 'world-static', label: 'World Natural Earth' },
    { id: 'world-time-slider', label: 'Time-Slider Choropleth' },
  ],
  dataSchema: [
    { key: 'region', label: 'Country / ISO-3 Code', required: true, acceptedTypes: ['string'] },
    { key: 'value', label: 'Metric Value', required: true, acceptedTypes: ['number'] },
    { key: 'entity', label: 'Display Name', required: false, acceptedTypes: ['string'] },
    { key: 'time', label: 'Year / Period', required: false, acceptedTypes: ['number', 'string', 'date'] },
  ],
  configSchema: [
    ...SHARED_CONFIG_SECTIONS,
    {
      id: 'map',
      title: 'Map Controls',
      fields: [{ key: 'zoomLevel', label: 'Zoom Level', type: 'range', min: 1, max: 4, step: 0.25 }],
    },
  ],
  defaultConfig: {
    ...BASE_SHARED_CONFIG,
    variant: 'world-static',
    title: 'Global Renewable Electricity Share by Country',
    subtitle: 'Percentage of electricity generated from renewable sources',
    palette: 'viridis',
    valueSuffix: '%',
    zoomLevel: 1,
    centerLon: 0,
    centerLat: 15,
    durationSec: 8,
  },
  sampleData: parseDelimitedText(SAMPLE_CSV, ','),

  autoMapColumns(table) {
    const strCols = table.columns.filter((c) => c.type === 'string');
    const numCols = table.columns.filter((c) => c.type === 'number');
    const region = strCols.find((c) => /iso|code|country|region|nation/i.test(c.name))?.name ?? strCols[0]?.name;
    const entity = strCols.find((c) => c.name !== region && /country|name/i.test(c.name))?.name ?? region;
    const time = table.columns.find((c) => /year|date|time|period/i.test(c.name))?.name;
    const value = numCols.find((c) => c.name !== time)?.name ?? numCols[0]?.name;
    return { region, entity, value, time };
  },

  prepareData(table, mapping) {
    const features = ensureWorldGeoLoaded();
    const { region, value, entity, time } = mapping;
    if (!region || !value) {
      return {
        times: [],
        valuesByTime: [],
        minVal: 0,
        maxVal: 100,
        features,
        error: 'Bind Country/ISO-3 and Metric Value columns in the Data tab.',
      };
    }

    const timeOrder: string[] = [];
    const maps = new Map<string, Map<string, { value: number; label: string }>>();
    const allVals: number[] = [];

    for (const row of table.rows) {
      const id = resolveCountryNumericId(row[region]) ?? (entity ? resolveCountryNumericId(row[entity]) : null);
      const num = Number(row[value]);
      if (!id || !Number.isFinite(num)) continue;
      const tm = time ? String(row[time] ?? 'Latest') : 'Latest';
      const label = String((entity ? row[entity] : row[region]) ?? id);
      if (!timeOrder.includes(tm)) timeOrder.push(tm);
      if (!maps.has(tm)) maps.set(tm, new Map());
      maps.get(tm)!.set(id, { value: num, label });
      allVals.push(num);
    }

    const times = [...timeOrder].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return {
      times: times.length > 0 ? times : ['Latest'],
      valuesByTime: times.length > 0 ? times.map((tm) => maps.get(tm) ?? new Map()) : [new Map()],
      minVal: allVals.length ? Math.min(...allVals) : 0,
      maxVal: allVals.length ? Math.max(...allVals) : 100,
      features,
    };
  },

  getCurrentPeriodLabel(prepared, t) {
    if (prepared.times.length <= 1) return prepared.times[0] ?? '';
    const { lower, upper, alpha } = sampleTimeIndex(prepared.times.length, clamp01(t));
    return prepared.times[Math.round(lerp(lower, upper, alpha))] ?? '';
  },

  renderFrame(ctx, prepared, config, t, viewport) {
    const transparent = Boolean((config as Record<string, unknown>).__transparentBg);
    drawEditorialFrame(ctx, viewport, config, [], transparent);
    const theme = getThemeColors(config.themeMode);
    const font = config.fontFamily || 'Inter, system-ui, sans-serif';
    if (prepared.error) return;

    const features = prepared.features.length > 0 ? prepared.features : ensureWorldGeoLoaded();
    const effective = { ...prepared, features };
    const { plot, mapH, projection, colorScale } = buildMapProjection(effective, config, viewport);
    const path = geoPath(projection, ctx);

    const idx = selectTimeIndex(prepared, config, t);
    const valueMap = prepared.valuesByTime[idx] ?? new Map();

    ctx.save();
    ctx.beginPath();
    ctx.rect(plot.x, plot.y, plot.width, mapH);
    ctx.clip();

    for (const feat of features) {
      const fid = String(feat.id ?? '').padStart(3, '0');
      const entry = valueMap.get(fid);
      ctx.beginPath();
      path(feat);
      ctx.fillStyle = entry ? colorScale(entry.value) : config.themeMode === 'dark' ? '#1E293B' : '#E2E8F0';
      ctx.fill();
      ctx.strokeStyle = config.themeMode === 'dark' ? '#0F172A' : '#FFFFFF';
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }
    ctx.restore();

    // Sequential color ramp legend
    const legW = Math.min(220, plot.width * 0.36);
    const legX = plot.x + 8;
    const legY = plot.y + mapH + 10;
    for (let i = 0; i < 40; i++) {
      const frac = i / 39;
      ctx.fillStyle = colorScale(lerp(prepared.minVal, prepared.maxVal, frac));
      ctx.fillRect(legX + (legW * i) / 40, legY, legW / 40 + 1, 8);
    }
    ctx.fillStyle = theme.textMuted;
    ctx.font = `500 10px ${font}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(
      formatValue(prepared.minVal, { prefix: config.valuePrefix, suffix: config.valueSuffix, decimals: 0 }),
      legX,
      legY + 10
    );
    ctx.textAlign = 'right';
    ctx.fillText(
      formatValue(prepared.maxVal, { prefix: config.valuePrefix, suffix: config.valueSuffix, decimals: 0 }),
      legX + legW,
      legY + 10
    );
  },

  renderSvg(prepared, config, t, viewport) {
    if (prepared.error) {
      return renderEditorialFrameSvg(viewport, config, '');
    }
    const features = prepared.features.length > 0 ? prepared.features : ensureWorldGeoLoaded();
    const effective = { ...prepared, features };
    const { projection, colorScale } = buildMapProjection(effective, config, viewport);
    const path = geoPath(projection);
    const idx = selectTimeIndex(prepared, config, t);
    const valueMap = prepared.valuesByTime[idx] ?? new Map();
    const emptyFill = config.themeMode === 'dark' ? '#1E293B' : '#E2E8F0';
    const stroke = config.themeMode === 'dark' ? '#0F172A' : '#FFFFFF';

    const paths = features
      .map((feat) => {
        const d = path(feat);
        if (!d) return '';
        const fid = String(feat.id ?? '').padStart(3, '0');
        const entry = valueMap.get(fid);
        const fill = entry ? colorScale(entry.value) : emptyFill;
        return `<path d="${d}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="0.6" />`;
      })
      .join('');
    return renderEditorialFrameSvg(viewport, config, paths);
  },

  hitTest(x, y, prepared, config, t, viewport) {
    if (prepared.error) return null;
    const features = prepared.features.length > 0 ? prepared.features : ensureWorldGeoLoaded();
    if (features.length === 0) return null;
    const { plot, mapH, projection, colorScale } = buildMapProjection({ ...prepared, features }, config, viewport);
    if (x < plot.x || x > plot.x + plot.width || y < plot.y || y > plot.y + mapH) return null;
    const lonLat = projection.invert?.([x, y]);
    if (!lonLat) return null;

    const idx = selectTimeIndex(prepared, config, t);
    const valueMap = prepared.valuesByTime[idx] ?? new Map();

    for (const feat of features) {
      if (geoContains(feat, lonLat)) {
        const fid = String(feat.id ?? '').padStart(3, '0');
        const entry = valueMap.get(fid);
        const name = entry?.label ?? String(feat.properties?.name ?? `Country ${fid}`);
        return {
          id: fid,
          title: name,
          subtitle: prepared.times[idx] ?? '',
          color: entry ? colorScale(entry.value) : '#94A3B8',
          metrics: [
            {
              label: 'Value',
              value: entry
                ? formatValue(entry.value, {
                    prefix: config.valuePrefix,
                    suffix: config.valueSuffix,
                    decimals: config.decimals,
                  })
                : 'No data',
            },
          ],
          x,
          y,
        };
      }
    }
    return null;
  },
};
