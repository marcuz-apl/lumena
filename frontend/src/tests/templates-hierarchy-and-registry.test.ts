import { describe, expect, it } from 'vitest';
import { parseDelimitedText } from '../engine/data/normalizer';
import { getTemplate, listTemplates, switchTemplatePreservingContext } from '../engine/registry';
import { rankedBarTemplate } from '../engine/templates/ranked-bar';
import { treemapHierarchyTemplate } from '../engine/templates/treemap-hierarchy';

describe('Hierarchy, Ranked Bar & Central Registry', () => {
  it('treemap-hierarchy renders both squarified-treemap and packed-circles SVGs and hit-tests', () => {
    const table = parseDelimitedText(
      'Region,Country,GDP\nAsia,China,18530\nAsia,Japan,4110\nEurope,Germany,4590\nAmericas,USA,28780',
      ','
    );
    const mapping = treemapHierarchyTemplate.autoMapColumns(table);
    const vp = { width: 880, height: 520 };

    const treeCfg = { ...treemapHierarchyTemplate.defaultConfig, variant: 'squarified-treemap' };
    const prep = treemapHierarchyTemplate.prepareData(table, mapping, treeCfg);
    const treeSvg0 = treemapHierarchyTemplate.renderSvg(prep, treeCfg, 0, vp);
    const treeSvgHalf = treemapHierarchyTemplate.renderSvg(prep, treeCfg, 0.5, vp);
    const treeSvg1 = treemapHierarchyTemplate.renderSvg(prep, treeCfg, 1, vp);
    expect(treeSvg1).toContain('USA');
    expect(treeSvg0).toBe(treeSvgHalf);
    expect(treeSvgHalf).toBe(treeSvg1);

    const packCfg = { ...treemapHierarchyTemplate.defaultConfig, variant: 'packed-circles' };
    expect(treemapHierarchyTemplate.renderSvg(prep, packCfg, 1, vp)).toContain('<circle');

    // Hit-test inside plot center should hit a leaf in treemap mode and outside should return null
    const miss = treemapHierarchyTemplate.hitTest(-10, -10, prep, treeCfg, 1, vp);
    expect(miss).toBeNull();
    const hit = treemapHierarchyTemplate.hitTest(200, 260, prep, treeCfg, 1, vp);
    expect(hit).not.toBeNull();
    expect(hit?.metrics[1].label).toBe('Share');
  });

  it('treemap-hierarchy handles single row, ties, negative/missing values, and escapes XML', () => {
    const singleTable = parseDelimitedText('Item,Value\nAlpha & <Beta>,100', ',');
    const singleMap = treemapHierarchyTemplate.autoMapColumns(singleTable);
    expect(singleMap.entity).toBe('Item');
    expect(singleMap.value).toBe('Value');
    const singlePrep = treemapHierarchyTemplate.prepareData(
      singleTable,
      singleMap,
      treemapHierarchyTemplate.defaultConfig
    );
    expect(singlePrep.total).toBe(100);
    const svg = treemapHierarchyTemplate.renderSvg(
      singlePrep,
      treemapHierarchyTemplate.defaultConfig,
      0.5,
      { width: 880, height: 520 }
    );
    expect(svg).toContain('Alpha &amp; &lt;Beta&gt;');

    const badTable = parseDelimitedText('Group,Item,Value\nA,Neg,-50\nA,Empty,\nB,Zero,0', ',');
    const badPrep = treemapHierarchyTemplate.prepareData(
      badTable,
      treemapHierarchyTemplate.autoMapColumns(badTable),
      treemapHierarchyTemplate.defaultConfig
    );
    expect(badPrep.total).toBe(0);
    expect(badPrep.error).toBeTruthy();

    const tiesTable = parseDelimitedText('Group,Item,Value\nG1,X,50\nG2,Y,50', ',');
    const tiesPrep = treemapHierarchyTemplate.prepareData(
      tiesTable,
      treemapHierarchyTemplate.autoMapColumns(tiesTable),
      treemapHierarchyTemplate.defaultConfig
    );
    expect(tiesPrep.total).toBe(100);
  });

  it('ranked-bar renders horizontal, vertical, stacked, and donut variants cleanly', () => {
    const table = parseDelimitedText(
      'Country,Continent,Total\nUSA,Americas,2764\nChina,Asia,727\nGreat Britain,Europe,981',
      ','
    );
    const mapping = rankedBarTemplate.autoMapColumns(table);
    const vp = { width: 880, height: 500 };

    for (const variant of ['horizontal-bar', 'vertical-column', 'stacked-bar', 'donut-pie']) {
      const cfg = { ...rankedBarTemplate.defaultConfig, variant };
      const prep = rankedBarTemplate.prepareData(table, mapping, cfg);
      const svg0 = rankedBarTemplate.renderSvg(prep, cfg, 0, vp);
      const svgHalf = rankedBarTemplate.renderSvg(prep, cfg, 0.5, vp);
      const svg1 = rankedBarTemplate.renderSvg(prep, cfg, 1, vp);
      expect(svg1).toContain('<svg');
      expect(svg1).toContain('USA');
      expect(svg0).toBe(svgHalf);
      expect(svgHalf).toBe(svg1);
    }

    const hCfg = { ...rankedBarTemplate.defaultConfig, variant: 'horizontal-bar' };
    const hPrep = rankedBarTemplate.prepareData(table, mapping, hCfg);
    expect(rankedBarTemplate.hitTest(150, 200, hPrep, hCfg, 1, vp)?.id).toBe('USA');
    expect(rankedBarTemplate.hitTest(-5, -5, hPrep, hCfg, 1, vp)).toBeNull();

    const vCfg = { ...rankedBarTemplate.defaultConfig, variant: 'vertical-column' };
    const vPrep = rankedBarTemplate.prepareData(table, mapping, vCfg);
    expect(rankedBarTemplate.hitTest(150, 200, vPrep, vCfg, 1, vp)?.id).toBe('USA');
  });

  it('ranked-bar handles wide auto-mapping, single row, ties, negative/missing values, and XML escaping', () => {
    const wideTable = parseDelimitedText('Country,2020,2021\nAlpha,10,20\nBeta,15,20', ',');
    const wideMap = rankedBarTemplate.autoMapColumns(wideTable);
    expect(wideMap.entity).toBe('Country');
    expect(wideMap.value).toBe('2021');

    const singleTable = parseDelimitedText('Name,Score\nOnly <One>,-12\nMissing,', ',');
    const singlePrep = rankedBarTemplate.prepareData(
      singleTable,
      rankedBarTemplate.autoMapColumns(singleTable),
      rankedBarTemplate.defaultConfig
    );
    expect(singlePrep.items).toHaveLength(1);
    const svg = rankedBarTemplate.renderSvg(
      singlePrep,
      rankedBarTemplate.defaultConfig,
      1,
      { width: 880, height: 500 }
    );
    expect(svg).toContain('Only &lt;One&gt;');
  });

  it('registry lists all 6 templates and preserves shared settings when switching templates', () => {
    expect(listTemplates()).toHaveLength(6);
    expect(listTemplates('hierarchies').map((t) => t.slug)).toEqual(['treemap-hierarchy']);
    expect(getTemplate('bar-chart-race').slug).toBe('bar-chart-race');
    expect(getTemplate('non-existent-slug').slug).toBe('bar-chart-race');

    const switched = switchTemplatePreservingContext(
      'ranked-bar',
      getTemplate('bar-chart-race').sampleData,
      {
        title: 'Custom Go Title',
        subtitle: 'Preserved subtitle',
        palette: 'okabe-ito',
        themeMode: 'dark',
      }
    );
    expect(switched.template.slug).toBe('ranked-bar');
    expect(switched.config.title).toBe('Custom Go Title');
    expect(switched.config.palette).toBe('okabe-ito');
    expect(switched.config.themeMode).toBe('dark');
    expect(switched.mapping.entity).toBe('Player');
  });
});
