const UNITS: [number, string][] = [
  [1e16, '京'],
  [1e12, '兆'],
  [1e8, '亿'],
  [1e4, '万'],
];

function trim(x: number, digits: number): string {
  let s = x.toFixed(digits);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s;
}

/** Formats inflated numbers with Chinese units: 12345 -> "1.23万", 3e9 -> "30亿". */
export function fmt(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  if (a < 1e4) return sign + Math.floor(a).toString();
  if (a >= 1e20) return sign + a.toExponential(2).replace('e+', 'e');
  for (const [v, u] of UNITS) {
    if (a >= v) {
      const x = a / v;
      return sign + trim(x, x >= 1000 ? 0 : x >= 100 ? 0 : x >= 10 ? 1 : 2) + u;
    }
  }
  return sign + Math.floor(a).toString();
}
