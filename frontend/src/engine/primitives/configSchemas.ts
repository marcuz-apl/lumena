import type { ConfigSectionSchema, SharedTemplateConfig } from '../../types/template';

export const BASE_SHARED_CONFIG: SharedTemplateConfig = {
  variant: 'default',
  title: 'Untitled Visualization',
  subtitle: '',
  sourceName: '',
  palette: 'editorial',
  themeMode: 'light',
  fontFamily: 'Inter, system-ui, sans-serif',
  marginTop: 12,
  marginRight: 28,
  marginBottom: 16,
  marginLeft: 24,
  valuePrefix: '',
  valueSuffix: '',
  decimals: 1,
  durationSec: 12,
  missingMode: 'carry-forward',
  showLegend: true,
  showWatermark: true,
};

export const SHARED_CONFIG_SECTIONS: ConfigSectionSchema[] = [
  {
    id: 'appearance',
    title: 'Palette & Theme',
    fields: [
      {
        key: 'palette',
        label: 'Color Palette',
        type: 'select',
        options: [
          { value: 'editorial', label: 'Editorial Classic' },
          { value: 'old-gold-navy', label: 'Old Gold & Navy' },
          { value: 'okabe-ito', label: 'Okabe-Ito (Colorblind-Safe)' },
          { value: 'viridis', label: 'Viridis' },
          { value: 'warm-sunset', label: 'Warm Sunset' },
        ],
      },
      {
        key: 'themeMode',
        label: 'Theme Mode',
        type: 'select',
        options: [
          { value: 'light', label: 'Editorial Light' },
          { value: 'dark', label: 'Midnight Dark' },
        ],
      },
      { key: 'showLegend', label: 'Show Legend', type: 'boolean' },
    ],
  },
  {
    id: 'typography',
    title: 'Typography & Formatting',
    fields: [
      {
        key: 'fontFamily',
        label: 'Font Family',
        type: 'select',
        options: [
          { value: 'Inter, system-ui, sans-serif', label: 'Sans (Editorial)' },
          { value: 'Georgia, serif', label: 'Serif (Publication)' },
          { value: 'ui-monospace, SFMono-Regular, monospace', label: 'Monospace' },
        ],
      },
      { key: 'valuePrefix', label: 'Value Prefix', type: 'text' },
      { key: 'valueSuffix', label: 'Value Suffix', type: 'text' },
      { key: 'decimals', label: 'Decimal Places', type: 'number', min: 0, max: 4, step: 1 },
    ],
  },
  {
    id: 'layout',
    title: 'Layout & Margins',
    fields: [
      { key: 'marginTop', label: 'Top Margin', type: 'range', min: 4, max: 80, step: 4 },
      { key: 'marginRight', label: 'Right Margin', type: 'range', min: 12, max: 120, step: 4 },
      { key: 'marginBottom', label: 'Bottom Margin', type: 'range', min: 8, max: 80, step: 4 },
      { key: 'marginLeft', label: 'Left Margin', type: 'range', min: 12, max: 140, step: 4 },
    ],
  },
  {
    id: 'header',
    title: 'Header & Source Footer',
    fields: [
      { key: 'title', label: 'Chart Title', type: 'text' },
      { key: 'subtitle', label: 'Subtitle', type: 'text' },
      { key: 'sourceName', label: 'Source Attribution', type: 'text' },
      { key: 'showWatermark', label: 'Show "Made with Lumena" Footer', type: 'boolean' },
    ],
  },
];

export const ANIMATION_CONFIG_SECTION: ConfigSectionSchema = {
  id: 'animation',
  title: 'Animation & Timing',
  fields: [
    { key: 'durationSec', label: 'Duration (seconds)', type: 'range', min: 2, max: 30, step: 1 },
    {
      key: 'missingMode',
      label: 'Missing Value Behavior',
      type: 'select',
      options: [
        { value: 'carry-forward', label: 'Carry Forward' },
        { value: 'interpolate', label: 'Linear Interpolate' },
        { value: 'zero', label: 'Treat as Zero' },
      ],
    },
  ],
};
