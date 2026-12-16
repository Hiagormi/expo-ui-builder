/** CSS accepts intermediate weights, React Native's numeric weight literals use steps of 100. */
export function nativeFontWeight(value: string): string {
  const weight = String(value).trim().toLowerCase();
  if (weight === 'normal' || weight === 'bold') return weight;
  const named: Record<string, number> = { ultralight: 100, thin: 100, light: 300, regular: 400, medium: 500, semibold: 600, heavy: 800, black: 900 };
  const n = named[weight] ?? Number(weight);
  return n >= 1 && n <= 1000 ? String(Math.min(9, Math.max(1, Math.round(n / 100))) * 100) : '400';
}
