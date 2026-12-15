"use client";

import { useState, type ReactNode } from "react";
import { fmt } from "@/lib/format";
import { guessOptions } from "@/lib/guess";
import { Reveal } from "./primitives";

/**
 * "Guess the number" card body: a question and three choices. Picking one (or "Just tell me")
 * marks the real answer, reacts to the guess, then reveals `children` (the usual stat card).
 * Tapping the card instead still moves the story on, so guessing is optional.
 */
export function Guess({
  question,
  actual,
  format = fmt,
  children,
}: {
  question: ReactNode;
  actual: number;
  /** Formats the choices, e.g. `compact` for "12K". */
  format?: (n: number) => string;
  children: ReactNode;
}) {
  const options = guessOptions(actual);
  const answer = Math.max(1, Math.round(actual));
  const [picked, setPicked] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const done = revealed || picked !== null;

  const reaction =
    picked === null ? null
    : picked === answer ? "🎯 Nailed it."
    : picked < answer ? "Higher! It was even more."
    : "Lower, actually.";

  return (
    <>
      {/* Once answered, the question and choices shrink to a header so the reveal fits below. */}
      <Reveal>
        <p className={`font-black leading-tight transition-all duration-500 ${done ? "text-lg text-white/70" : "text-3xl sm:text-4xl"}`}>{question}</p>
      </Reveal>
      <Reveal step={1}>
        <div className="grid grid-cols-3 gap-2 pt-1" role="group" aria-label="Your guess">
          {options.map((o) => {
            const isAnswer = o === answer;
            const state = !done ? "idle" : isAnswer ? "answer" : o === picked ? "wrong" : "other";
            return (
              <button
                key={o}
                type="button"
                disabled={done}
                onClick={() => setPicked(o)}
                aria-label={`${format(o)}${done && isAnswer ? ", the answer" : ""}`}
                className={`rounded-2xl px-2 font-black tabular-nums transition-all duration-500 ${done ? "py-1.5 text-base" : "py-3 text-xl sm:text-2xl"} ${
                  state === "idle" ? "bg-white/15 hover:bg-white/25"
                  : state === "answer" ? "scale-105 bg-white text-black"
                  : state === "wrong" ? "bg-white/10 text-white/50 line-through"
                  : "bg-white/5 text-white/35"
                }`}
              >
                {format(o)}
              </button>
            );
          })}
        </div>
        {!done && (
          <button type="button" onClick={() => setRevealed(true)} className="mt-2 text-sm font-semibold text-white/60 underline-offset-4 hover:text-white hover:underline">
            Just tell me
          </button>
        )}
      </Reveal>
      {done && (
        <>
          {reaction && <Reveal><p className="text-lg font-bold" aria-live="polite">{reaction}</p></Reveal>}
          {children}
        </>
      )}
    </>
  );
}
