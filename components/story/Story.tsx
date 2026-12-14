"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import type { CardDef } from "./cards";
import { CardBackground } from "./primitives";

const INTERACTIVE = "button, a, input, textarea, select, [data-no-nav]";

export function Story({ cards, onExit, startAt = 0 }: { cards: CardDef[]; onExit: () => void; startAt?: number }) {
  // Parent remounts via `key` to jump (e.g. to the new AI cards after unlocking).
  const [idx, setIdx] = useState(startAt);
  const card = cards[Math.min(idx, cards.length - 1)];

  const go = useCallback(
    (d: number) => setIdx((i) => Math.max(0, Math.min(cards.length - 1, i + d))),
    [cards.length],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input, textarea")) return;
      if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); go(1); }
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "Escape") onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, onExit]);

  const onTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest(INTERACTIVE)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    go(e.clientX - rect.left < rect.width * 0.3 ? -1 : 1);
  };

  return (
    <div className="fixed inset-0 bg-black">
      {/* Background fills the whole screen; card content stays in a readable centered column. */}
      <div className="relative h-full w-full select-none overflow-hidden" onClick={onTap}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={card.id}
            className="absolute inset-0"
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.45 }}
          >
            <CardBackground theme={card.theme} />
            <section className="story-card relative z-10 mx-auto flex h-full w-full max-w-[480px] flex-col justify-center-safe overflow-y-auto px-7 pb-14 pt-20 md:max-w-xl" aria-live="polite">
              <div className="story-zoom flex flex-col gap-4">{card.content}</div>
            </section>
          </motion.div>
        </AnimatePresence>

        {/* Progress segments */}
        <div className="absolute inset-x-0 top-0 z-20 flex gap-1 px-3 pt-3" aria-hidden>
          {cards.map((c, i) => (
            <div key={c.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/25">
              <div className="h-full bg-white transition-all duration-300" style={{ width: i <= idx ? "100%" : "0%" }} />
            </div>
          ))}
        </div>

        <div className="absolute inset-x-0 top-5 z-20 flex items-center justify-between px-4 pt-2">
          <span className="text-xs font-semibold text-white/70">{idx + 1} / {cards.length}</span>
          <button
            type="button"
            onClick={onExit}
            className="rounded-full bg-black/30 px-3 py-1 text-xs font-semibold text-white/80 backdrop-blur hover:bg-black/50"
          >
            ✕ Exit
          </button>
        </div>

        {/* Visible nav for mouse/keyboard users */}
        <div className="absolute inset-x-0 bottom-3 z-20 flex justify-center gap-2">
          <button type="button" onClick={() => go(-1)} disabled={idx === 0} aria-label="Previous card"
            className="rounded-full bg-black/30 px-4 py-1.5 text-sm text-white/80 backdrop-blur disabled:opacity-30">←</button>
          <button type="button" onClick={() => go(1)} disabled={idx === cards.length - 1} aria-label="Next card"
            className="rounded-full bg-black/30 px-4 py-1.5 text-sm text-white/80 backdrop-blur disabled:opacity-30">→</button>
        </div>
      </div>
    </div>
  );
}
