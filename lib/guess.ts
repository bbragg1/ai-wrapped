/**
 * Choices for a "guess the number" card: the real value plus two believable decoys.
 * Where the answer sits (lowest, middle or highest) varies with the value, so the order
 * gives nothing away; choices are returned in ascending order. Deterministic: no randomness,
 * so the same stats always show the same choices.
 */
export function guessOptions(actual: number): number[] {
  const a = Math.max(1, Math.round(actual));
  const nice = (n: number) => {
    if (n < 10) return Math.round(n);
    const p = 10 ** (Math.floor(Math.log10(n)) - 1); // two significant digits
    return Math.round(n / p) * p;
  };
  // Decoy pairs as multiples of the answer: answer highest, in the middle, or lowest.
  const patterns: [number, number][] = [[0.3, 0.55], [0.4, 2.5], [1.8, 3.5]];
  for (let k = 0; k < 3; k++) {
    const [f1, f2] = patterns[(a + k) % 3];
    const d1 = nice(a * f1);
    const d2 = nice(a * f2);
    // Decoys must be whole, positive, and clearly apart from the answer and each other.
    const apart = (x: number, y: number) => Math.abs(x - y) >= Math.max(1, 0.25 * Math.max(x, y));
    if (d1 >= 1 && d2 >= 1 && apart(d1, a) && apart(d2, a) && apart(d1, d2)) return [a, d1, d2].sort((x, y) => x - y);
  }
  return [a, a * 2, a * 4];
}
