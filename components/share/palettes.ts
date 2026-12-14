/**
 * Colorways for the share image. All use the same diagonal three-stop gradient as the
 * original (Sunset), dark at the top-left where the headline sits and lighter toward the
 * bottom-right, so white text stays readable.
 */
export interface Palette {
  id: string;
  name: string;
  background: string;
}

const gradient = (a: string, b: string, c: string) => `linear-gradient(160deg, ${a} 0%, ${b} 55%, ${c} 100%)`;

export const PALETTES: Palette[] = [
  { id: "sunset", name: "Sunset", background: gradient("#7c3aed", "#db2777", "#f97316") },
  { id: "twilight", name: "Twilight", background: gradient("#2e1065", "#6d28d9", "#7dd3fc") },
  { id: "lagoon", name: "Lagoon", background: gradient("#083344", "#0f766e", "#2dd4bf") },
  { id: "forest", name: "Forest", background: gradient("#052e16", "#15803d", "#a3e635") },
  { id: "ember", name: "Ember", background: gradient("#450a0a", "#b91c1c", "#f59e0b") },
];
