import type { SharedTemplateConfig, Viewport } from '../../types/template';
import { escapeXml } from './format';
import { getThemeColors } from './palettes';

export interface PlotRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LegendItem {
  label: string;
  color: string;
}

export function computePlotRect(viewport: Viewport, config: SharedTemplateConfig, hasLegend = false): PlotRect {
  const headerHeight = (config.title ? 34 : 0) + (config.subtitle ? 22 : 0) + (hasLegend && config.showLegend ? 26 : 0) + 18;
  const footerHeight = config.sourceName || config.showWatermark ? 30 : 12;
  const x = Math.max(12, config.marginLeft ?? 24);
  const y = headerHeight + Math.max(8, config.marginTop ?? 12);
  const right = Math.max(12, config.marginRight ?? 28);
  const bottom = footerHeight + Math.max(8, config.marginBottom ?? 16);
  return {
    x,
    y,
    width: Math.max(120, viewport.width - x - right),
    height: Math.max(100, viewport.height - y - bottom),
  };
}

export function drawEditorialFrame(
  ctx: CanvasRenderingContext2D,
  viewport: Viewport,
  config: SharedTemplateConfig,
  legendItems: LegendItem[] = [],
  transparentBg = false
): PlotRect {
  const theme = getThemeColors(config.themeMode);
  const font = config.fontFamily || 'Inter, system-ui, sans-serif';

  ctx.save();
  if (!transparentBg) {
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, viewport.width, viewport.height);
  } else {
    ctx.clearRect(0, 0, viewport.width, viewport.height);
  }

  const leftPad = Math.max(20, config.marginLeft ?? 24);
  let cursorY = 26;

  // Editorial accent rule
  ctx.fillStyle = theme.accent;
  ctx.fillRect(leftPad, 12, 36, 3);

  if (config.title) {
    ctx.fillStyle = theme.textPrimary;
    ctx.font = `700 20px ${font}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(config.title, leftPad, cursorY, viewport.width - leftPad * 2);
    cursorY += 28;
  }

  if (config.subtitle) {
    ctx.fillStyle = theme.textSecondary;
    ctx.font = `400 13px ${font}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(config.subtitle, leftPad, cursorY, viewport.width - leftPad * 2);
    cursorY += 20;
  }

  if (config.showLegend && legendItems.length > 0) {
    let lx = leftPad;
    ctx.font = `500 11.5px ${font}`;
    ctx.textBaseline = 'middle';
    const ly = cursorY + 10;
    for (const item of legendItems.slice(0, 8)) {
      const textW = ctx.measureText(item.label).width;
      if (lx + 16 + textW > viewport.width - 20) break;
      ctx.fillStyle = item.color;
      ctx.fillRect(lx, ly - 5, 10, 10);
      ctx.fillStyle = theme.textSecondary;
      ctx.fillText(item.label, lx + 14, ly);
      lx += 24 + textW;
    }
  }

  // Footer
  const footerY = viewport.height - 14;
  ctx.font = `400 11px ${font}`;
  ctx.textBaseline = 'bottom';
  if (config.sourceName) {
    ctx.fillStyle = theme.textMuted;
    ctx.textAlign = 'left';
    ctx.fillText(config.sourceName, leftPad, footerY);
  }
  if (config.showWatermark) {
    ctx.fillStyle = theme.textMuted;
    ctx.textAlign = 'right';
    ctx.fillText('Made with Lumena', viewport.width - 20, footerY);
  }
  ctx.restore();

  return computePlotRect(viewport, config, legendItems.length > 0);
}

export function renderEditorialFrameSvg(
  viewport: Viewport,
  config: SharedTemplateConfig,
  bodySvg: string,
  legendItems: LegendItem[] = []
): string {
  const theme = getThemeColors(config.themeMode);
  const font = escapeXml(config.fontFamily || 'Inter, system-ui, sans-serif');
  const leftPad = Math.max(20, config.marginLeft ?? 24);
  let cursorY = 42;
  const parts: string[] = [];

  parts.push(`<rect x="0" y="0" width="${viewport.width}" height="${viewport.height}" fill="${theme.bg}" />`);
  parts.push(`<rect x="${leftPad}" y="12" width="36" height="3" fill="${theme.accent}" />`);

  if (config.title) {
    parts.push(
      `<text x="${leftPad}" y="${cursorY}" fill="${theme.textPrimary}" font-family="${font}" font-size="20" font-weight="700">${escapeXml(config.title)}</text>`
    );
    cursorY += 24;
  }
  if (config.subtitle) {
    parts.push(
      `<text x="${leftPad}" y="${cursorY}" fill="${theme.textSecondary}" font-family="${font}" font-size="13">${escapeXml(config.subtitle)}</text>`
    );
    cursorY += 20;
  }
  if (config.showLegend && legendItems.length > 0) {
    let lx = leftPad;
    for (const item of legendItems.slice(0, 8)) {
      const approxW = item.label.length * 7 + 26;
      if (lx + approxW > viewport.width - 20) break;
      parts.push(`<rect x="${lx}" y="${cursorY - 8}" width="10" height="10" fill="${escapeXml(item.color)}" />`);
      parts.push(
        `<text x="${lx + 14}" y="${cursorY}" fill="${theme.textSecondary}" font-family="${font}" font-size="11.5">${escapeXml(item.label)}</text>`
      );
      lx += approxW;
    }
  }

  parts.push(bodySvg);

  const footerY = viewport.height - 12;
  if (config.sourceName) {
    parts.push(
      `<text x="${leftPad}" y="${footerY}" fill="${theme.textMuted}" font-family="${font}" font-size="11">${escapeXml(config.sourceName)}</text>`
    );
  }
  if (config.showWatermark) {
    parts.push(
      `<text x="${viewport.width - 20}" y="${footerY}" text-anchor="end" fill="${theme.textMuted}" font-family="${font}" font-size="11">Made with Lumena</text>`
    );
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${viewport.width}" height="${viewport.height}" viewBox="0 0 ${viewport.width} ${viewport.height}">${parts.join('')}</svg>`;
}
