export function clamp01(t: number): number {
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.min(1, t));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function sampleTimeIndex(
  totalSteps: number,
  t: number
): { lower: number; upper: number; alpha: number } {
  if (totalSteps <= 1) return { lower: 0, upper: 0, alpha: 0 };
  const exact = clamp01(t) * (totalSteps - 1);
  const lower = Math.floor(exact);
  const upper = Math.min(totalSteps - 1, Math.ceil(exact));
  const alpha = exact - lower;
  return { lower, upper, alpha };
}
