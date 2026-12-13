import type { Provider } from "./parsers/types";

/*
 * There is no public per-user usage data, so the "top X%" figure is MODELED and
 * the UI always labels it "estimated".
 *
 * Model: yearly user messages ~ LogNormal(ln(median), sigma). Usage is heavy-tailed:
 * most accounts send a handful of prompts and a small group sends thousands.
 * Rough anchors (public figures, 2025): ChatGPT reported ~800M weekly users and
 * ~2.5B prompts/day, i.e. a *mean* of ~20+ prompts/user/week. That mean is dominated by power
 * users, so the median account sits far lower. We pick a median of ~150 prompts/year
 * and a wide sigma so that ~5,000+/year lands in roughly the top 2%.
 * Claude's audience skews toward heavier, work-focused use, so its median is set higher.
 * Tune these constants freely; they are deliberately simple.
 */
export const USAGE_MODEL: Record<Provider, { median: number; sigma: number }> = {
  chatgpt: { median: 150, sigma: 1.6 },
  claude: { median: 220, sigma: 1.5 },
};

// Abramowitz & Stegun 7.1.26 approximation of erf.
function erf(x: number): number {
  const s = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-a * a);
  return s * y;
}

const normalCdf = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));

/** Returns "top X%" (smaller = heavier user), clamped to [0.1, 99]. */
export function topPercent(provider: Provider, messagesPerYear: number): number {
  const { median, sigma } = USAGE_MODEL[provider];
  if (messagesPerYear <= 0) return 99;
  const z = (Math.log(messagesPerYear) - Math.log(median)) / sigma;
  const top = (1 - normalCdf(z)) * 100;
  return Math.min(99, Math.max(0.1, top));
}

export function formatTopPercent(p: number): string {
  if (p < 1) return p.toFixed(1);
  return String(Math.max(1, Math.round(p)));
}
