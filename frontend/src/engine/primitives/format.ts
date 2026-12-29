export interface FormatValueOptions {
  prefix?: string;
  suffix?: string;
  decimals?: number;
  compact?: boolean;
}

export function formatValue(value: number, opts: FormatValueOptions = {}): string {
  if (!Number.isFinite(value)) return '—';
  const { prefix = '', suffix = '', decimals = 1, compact = false } = opts;
  const abs = Math.abs(value);
  let body: string;

  if (compact && abs >= 1_000_000_000) {
    body = `${(value / 1_000_000_000).toFixed(decimals)}B`;
  } else if (compact && abs >= 1_000_000) {
    body = `${(value / 1_000_000).toFixed(decimals)}M`;
  } else if (compact && abs >= 10_000) {
    body = `${(value / 1_000).toFixed(decimals)}K`;
  } else if (Number.isInteger(value) && decimals === 0) {
    body = value.toLocaleString('en-US');
  } else {
    body = value.toLocaleString('en-US', {
      minimumFractionDigits: Number.isInteger(value) && decimals <= 1 && !compact ? 0 : decimals,
      maximumFractionDigits: decimals,
    });
  }
  return `${prefix}${body}${suffix}`;
}

export function escapeXml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
