import type { SharedTemplateConfig, TemplateDefinition, Viewport } from '../../types/template';

export function exportSvgBlob<TPrepared, TConfig extends SharedTemplateConfig>(
  template: TemplateDefinition<TPrepared, TConfig>,
  prepared: TPrepared,
  config: TConfig,
  t: number,
  viewport: Viewport
): Blob {
  const svg = template.renderSvg(prepared, config, t, viewport);
  return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
}

export async function exportPngBlob<TPrepared, TConfig extends SharedTemplateConfig>(
  template: TemplateDefinition<TPrepared, TConfig>,
  prepared: TPrepared,
  config: TConfig,
  t: number,
  viewport: Viewport,
  opts: { scale: 1 | 2 | 3; transparent: boolean }
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width * opts.scale);
  canvas.height = Math.round(viewport.height * opts.scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to acquire 2D context for PNG export.');

  ctx.save();
  ctx.scale(opts.scale, opts.scale);
  const renderCfg = { ...config, __transparentBg: opts.transparent } as TConfig;
  template.renderFrame(ctx, prepared, renderCfg, t, viewport);
  ctx.restore();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Canvas failed to encode PNG blob.'));
    }, 'image/png');
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
