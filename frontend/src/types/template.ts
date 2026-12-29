import type { ColumnMapping, DataTable, MissingValueMode } from './data';

export type CategoryId = 'races' | 'line-bar-pie' | 'maps' | 'relationships' | 'hierarchies';

export type PaletteId = 'editorial' | 'old-gold-navy' | 'okabe-ito' | 'viridis' | 'warm-sunset';
export type ThemeMode = 'light' | 'dark';
export type AspectRatioId = '16:9' | '1:1' | '9:16' | 'responsive';

export interface DataSlotSchema {
  key: string;
  label: string;
  required: boolean;
  acceptedTypes: ('string' | 'number' | 'date')[];
  description?: string;
}

export interface ConfigFieldSchema {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'boolean' | 'range';
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
}

export interface ConfigSectionSchema {
  id: string;
  title: string;
  fields: ConfigFieldSchema[];
}

export interface Viewport {
  width: number;
  height: number;
  dpr?: number;
}

export interface HitResult {
  id: string;
  title: string;
  subtitle?: string;
  metrics: { label: string; value: string }[];
  color?: string;
  x: number;
  y: number;
}

export interface SharedTemplateConfig {
  variant: string;
  title: string;
  subtitle: string;
  sourceName: string;
  palette: PaletteId;
  themeMode: ThemeMode;
  fontFamily: string;
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
  valuePrefix: string;
  valueSuffix: string;
  decimals: number;
  durationSec: number;
  missingMode: MissingValueMode;
  showLegend: boolean;
  showWatermark: boolean;
  [key: string]: unknown;
}

export interface TemplateDefinition<
  TPrepared = unknown,
  TConfig extends SharedTemplateConfig = SharedTemplateConfig,
> {
  slug: string;
  name: string;
  category: CategoryId;
  description: string;
  supportsAnimation: boolean;
  variants: { id: string; label: string }[];
  dataSchema: DataSlotSchema[];
  configSchema: ConfigSectionSchema[];
  defaultConfig: TConfig;
  sampleData: DataTable;

  autoMapColumns(table: DataTable): ColumnMapping;
  prepareData(table: DataTable, mapping: ColumnMapping, config: TConfig): TPrepared;
  renderFrame(
    ctx: CanvasRenderingContext2D,
    prepared: TPrepared,
    config: TConfig,
    t: number,
    viewport: Viewport
  ): void;
  renderSvg(prepared: TPrepared, config: TConfig, t: number, viewport: Viewport): string;
  hitTest(
    x: number,
    y: number,
    prepared: TPrepared,
    config: TConfig,
    t: number,
    viewport: Viewport
  ): HitResult | null;
  getCurrentPeriodLabel?(prepared: TPrepared, t: number): string;
}
