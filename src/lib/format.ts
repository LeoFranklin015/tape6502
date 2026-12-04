/** Large live counts: full digits below a million, then 1.40M / 4.18B. Never use for scores, prizes or bonds. */
export function formatCount(n: number | bigint): string {
  const v = Number(n);
  if (v < 1e6) return Math.round(v).toLocaleString('en-US');
  const [d, u] = v < 1e9 ? [1e6, 'M'] : [1e9, 'B'];
  return `${(v / d).toFixed(2).replace(/\.?0+$/, '')}${u}`;
}
