import type { ColumnMapping, DataTable } from '../types/data';
import type { CategoryId, SharedTemplateConfig, TemplateDefinition } from '../types/template';
import { animatedBubbleTemplate } from './templates/animated-bubble';
import { barChartRaceTemplate } from './templates/bar-chart-race';
import { choroplethMapTemplate } from './templates/choropleth-map';
import { lineChartRaceTemplate } from './templates/line-chart-race';
import { rankedBarTemplate } from './templates/ranked-bar';
import { treemapHierarchyTemplate } from './templates/treemap-hierarchy';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const TEMPLATES: TemplateDefinition<any, any>[] = [
  barChartRaceTemplate,
  lineChartRaceTemplate,
  animatedBubbleTemplate,
  choroplethMapTemplate,
  treemapHierarchyTemplate,
  rankedBarTemplate,
];

export function listTemplates(category?: CategoryId) {
  return category ? TEMPLATES.filter((t) => t.category === category) : TEMPLATES;
}

export function getTemplate(slug: string) {
  return TEMPLATES.find((t) => t.slug === slug) ?? barChartRaceTemplate;
}

export function switchTemplatePreservingContext(
  targetSlug: string,
  table: DataTable,
  prevConfig: Partial<SharedTemplateConfig>
): {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  template: TemplateDefinition<any, any>;
  mapping: ColumnMapping;
  config: SharedTemplateConfig;
} {
  const template = getTemplate(targetSlug);
  const mapping = template.autoMapColumns(table);
  const config: SharedTemplateConfig = {
    ...template.defaultConfig,
    title: prevConfig.title ?? template.defaultConfig.title,
    subtitle: prevConfig.subtitle ?? template.defaultConfig.subtitle,
    sourceName: prevConfig.sourceName ?? template.defaultConfig.sourceName,
    palette: prevConfig.palette ?? template.defaultConfig.palette,
    themeMode: prevConfig.themeMode ?? template.defaultConfig.themeMode,
    fontFamily: prevConfig.fontFamily ?? template.defaultConfig.fontFamily,
    showWatermark: prevConfig.showWatermark ?? template.defaultConfig.showWatermark,
  };
  return { template, mapping, config };
}
