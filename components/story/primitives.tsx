"use client";

import { animate, motion, useReducedMotion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { fmt } from "@/lib/format";

export type Theme = { bg: string; blobs: [string, string, string] };

export const THEMES = {
  violet: { bg: "#120a2a", blobs: ["#7c3aed", "#ec4899", "#2563eb"] },
  lime: { bg: "#0b1a0f", blobs: ["#84cc16", "#14b8a6", "#facc15"] },
  sunset: { bg: "#230b0b", blobs: ["#f97316", "#e11d48", "#fbbf24"] },
  ocean: { bg: "#06141f", blobs: ["#0ea5e9", "#6366f1", "#22d3ee"] },
  bubblegum: { bg: "#220a1c", blobs: ["#f472b6", "#a855f7", "#fb7185"] },
  mint: { bg: "#061a17", blobs: ["#34d399", "#06b6d4", "#a3e635"] },
  ember: { bg: "#1a0f05", blobs: ["#f59e0b", "#ef4444", "#d946ef"] },
  night: { bg: "#05060f", blobs: ["#4338ca", "#0f766e", "#7e22ce"] },
} satisfies Record<string, Theme>;

export function CardBackground({ theme }: { theme: Theme }) {
  const [a, b, c] = theme.blobs;
  return (
    <div className="absolute inset-0 overflow-hidden grain" style={{ background: theme.bg }} aria-hidden>
      <div className="blob" style={{ background: a, width: "75%", height: "45%", top: "-10%", left: "-20%" }} />
      <div className="blob" style={{ background: b, width: "70%", height: "40%", bottom: "-8%", right: "-25%", animationDelay: "-5s" }} />
      <div className="blob" style={{ background: c, width: "50%", height: "30%", top: "40%", left: "30%", opacity: 0.5, animationDelay: "-9s" }} />
      <div className="absolute inset-0 bg-black/35" />
    </div>
  );
}

/** Staggered entrance for children. `step` = order in which it appears. */
export function Reveal({ step = 0, children, className }: { step?: number; children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 24, filter: "blur(6px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ delay: 0.15 + step * 0.45, duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function Kicker({ children }: { children: ReactNode }) {
  return <p className="text-sm font-semibold uppercase tracking-[0.2em] text-white/70">{children}</p>;
}

export function Big({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <h2 className={`text-5xl font-black leading-[0.95] tracking-tight sm:text-6xl ${className}`}>{children}</h2>;
}

export function Sub({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-xl font-semibold leading-snug text-white/90 ${className}`}>{children}</p>;
}

export function Fine({ children }: { children: ReactNode }) {
  return <p className="text-xs leading-relaxed text-white/55">{children}</p>;
}

export function Pill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border border-white/30 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white/80">
      {children}
    </span>
  );
}

export function AnimatedNumber({ value, format = fmt, delay = 0.3 }: { value: number; format?: (n: number) => string; delay?: number }) {
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const controls = animate(0, value, { duration: 1.6, delay, ease: [0.16, 1, 0.3, 1], onUpdate: setDisplay });
    return () => controls.stop();
  }, [value, delay, reduce]);
  return <span className="tabular-nums">{format(reduce ? value : display)}</span>;
}

/**
 * Single-series bar chart. One hue (white) so no legend; the peak bar is emphasized
 * and directly labeled; every bar has a hover/focus tooltip and an accessible table.
 */
export function Bars({
  values,
  labels,
  axisLabels,
  unit,
  title,
}: {
  values: number[];
  labels: string[];
  axisLabels: { index: number; text: string }[];
  unit: string;
  title: string;
}) {
  const max = Math.max(1, ...values);
  const peak = values.indexOf(Math.max(...values));
  const [hover, setHover] = useState<number | null>(null);
  const active = hover ?? peak;

  return (
    <figure className="w-full" data-no-nav>
      <div className="relative h-40 w-full">
        <div
          className="pointer-events-none absolute -top-7 whitespace-nowrap text-xs font-semibold text-white"
          // Shift the label by the same fraction it sits across the chart: centered in the middle,
          // left-aligned over the first bar, right-aligned over the last, so it never spills past the edges.
          style={{ left: `${((active + 0.5) / values.length) * 100}%`, transform: `translateX(-${((active + 0.5) / values.length) * 100}%)` }}
        >
          {labels[active]}: {fmt(values[active])} {unit}
        </div>
        <div className="flex h-full items-end gap-[2px] border-b border-white/30" role="img" aria-label={title}>
          {values.map((v, i) => (
            <button
              key={i}
              type="button"
              aria-label={`${labels[i]}: ${fmt(v)} ${unit}`}
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="group relative flex h-full flex-1 items-end outline-none"
            >
              <motion.span
                className="block w-full rounded-t-[4px]"
                style={{ background: i === active ? "#ffffff" : "rgba(255,255,255,0.45)" }}
                initial={{ height: 0 }}
                animate={{ height: `${Math.max(v > 0 ? 2 : 0, (v / max) * 100)}%` }}
                transition={{ delay: 0.5 + i * 0.03, duration: 0.6, ease: "easeOut" }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="relative mt-1.5 h-4 text-[11px] text-white/60">
        {axisLabels.map((a) => (
          <span
            key={a.index}
            className="absolute -translate-x-1/2"
            style={{ left: `${((a.index + 0.5) / values.length) * 100}%` }}
          >
            {a.text}
          </span>
        ))}
      </div>
      {/* sr-only goes on a wrapper: tables ignore the 1px size and would stretch the card. */}
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <tbody>
            {values.map((v, i) => (
              <tr key={i}>
                <th scope="row">{labels[i]}</th>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

/** A boxed number with a caption, for stat grids. */
export function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-black/25 p-4 backdrop-blur-sm">
      <p className="text-3xl font-black tabular-nums">{value}</p>
      <p className="text-sm leading-tight text-white/70">{label}</p>
    </div>
  );
}
