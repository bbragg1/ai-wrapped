/**
 * Choices for a "guess the number" card: the real value plus two believable decoys.
 * Decoys are exact-looking numbers (no rounding to 2,700 next to a real 1,063) and fairly close
 * to the answer, so they can't be told apart by shape. Where the answer sits (lowest, middle
 * or highest) varies with the value, so the order gives nothing away; choices are returned in
 * ascending order. Deterministic: the same stats always show the same choices.
 */
export function guessOptions(actual: number): number[] {
  const a = Math.max(1, Math.round(actual));
  // Small per-value wobble (about ±4%) so decoys get irregular last digits.
  const h = Math.imul(a, 2654435761) >>> 0;
  const wobble = (shift: number) => 1 + (((h >>> shift) % 81) - 40) / 1000;
  // Decoy pairs as multiples of the answer: answer highest, in the middle, or lowest.
  const patterns: [number, number][] = [[0.5, 0.72], [0.68, 1.5], [1.4, 1.95]];
  const apart = (x: number, y: number) => Math.abs(x - y) >= Math.max(1, 0.2 * Math.max(x, y));
  for (let k = 0; k < 3; k++) {
    const [f1, f2] = patterns[(a + k) % 3];
    const d1 = Math.round(a * f1 * wobble(0));
    const d2 = Math.round(a * f2 * wobble(8));
    if (d1 >= 1 && d2 >= 1 && apart(d1, a) && apart(d2, a) && apart(d1, d2)) return [a, d1, d2].sort((x, y) => x - y);
  }
  return [a, a * 2, a * 3];
}
