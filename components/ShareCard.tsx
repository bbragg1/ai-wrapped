"use client";

import { toPng } from "html-to-image";
import { durationLabel, type CodeStats } from "@/lib/codeStats";
import { useRef, useState } from "react";
import { compact, fmt, hourLabel, argmax } from "@/lib/format";
import type { Narrative } from "@/lib/narrative";
import { PROVIDER_LABEL } from "@/lib/parsers/types";
import { formatTopPercent } from "@/lib/percentile";
import type { WrappedStats } from "@/lib/stats";
import { Kicker, Reveal } from "./story/primitives";

/** Final card: a 9:16 summary image the user can download and post. */
export function ShareCard({ stats: s, code, narrative, onRestart }: { stats: WrappedStats; code: CodeStats | null; narrative: Narrative | null; onRestart: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const persona = narrative?.persona.name ?? s.persona.name;
  const main = s.providers[0];
  const themes = narrative ? narrative.themes.map((t) => `${t.emoji} ${t.name}`) : s.topics.map((t) => `${t.emoji} ${t.label}`);

  const download = async () => {
    if (!ref.current) return;
    setBusy(true);
    try {
      const url = await toPng(ref.current, { pixelRatio: 3, cacheBust: true });
      const a = document.createElement("a");
      a.href = url;
      a.download = `ai-wrapped-${s.rangeLabel.replace(/\s+/g, "-").toLowerCase()}.png`;
      a.click();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Reveal><Kicker>That’s a wrap</Kicker></Reveal>
      <Reveal step={0.5}>
        <div className="share-preview mx-auto w-full max-w-[300px]" data-no-nav>
          <div
            ref={ref}
            className="relative aspect-[9/16] w-full overflow-hidden rounded-2xl p-5 text-white"
            style={{ background: "linear-gradient(160deg, #7c3aed 0%, #db2777 55%, #f97316 100%)" }}
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/80">AI Wrapped · {s.rangeLabel}</p>
            <p className="mt-4 text-5xl leading-none">{narrative ? "✨" : s.persona.emoji}</p>
            <p className="mt-2 text-[26px] font-black leading-none">{persona}</p>
            {main && (
              <p className="mt-2 text-xs font-semibold text-white/90">
                Top {formatTopPercent(main.topPercent)}% of {PROVIDER_LABEL[main.provider]} users*
              </p>
            )}
            <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3">
              <Mini value={fmt(s.conversations)} label="chats" />
              <Mini value={fmt(s.userMessages)} label="messages" />
              <Mini value={compact(s.wordsTyped)} label="words typed" />
              <Mini value={hourLabel(argmax(s.byHour))} label="peak hour" />
              <Mini value={fmt(s.activeDays)} label="active days" />
              <Mini value={`${s.longestStreak?.days ?? 0}d`} label="best streak" />
            </div>
            {themes.length > 0 && (
              <div className="mt-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/75">Top topics</p>
                <ol className="mt-1 space-y-0.5 text-sm font-bold">
                  {themes.slice(0, 4).map((t, i) => <li key={i}>{i + 1}. {t}</li>)}
                </ol>
              </div>
            )}
            {s.topWords[0] && (
              <p className="mt-4 text-xs font-semibold text-white/90">
                Most-used word: <span className="font-black">“{s.topWords[0].word}”</span> ({fmt(s.topWords[0].count)}×)
              </p>
            )}
            {code && (
              <p className="mt-1.5 text-xs font-semibold text-white/90">
                Claude Code: <span className="font-black">{durationLabel(code.hours)}</span>
                {code.linesWritten > 0 && <> · <span className="font-black">{compact(code.linesWritten)}</span> lines</>}
              </p>
            )}
            <p className="absolute bottom-3 left-5 right-5 text-[9px] text-white/70">*estimated · made with AI Wrapped</p>
          </div>
        </div>
      </Reveal>
      <Reveal step={1}>
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" onClick={download} disabled={busy}
            className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black hover:bg-white/90 disabled:opacity-60">
            {busy ? "Saving…" : "Download image"}
          </button>
          <button type="button" onClick={onRestart}
            className="rounded-full border border-white/40 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/10">
            Start over
          </button>
        </div>
      </Reveal>
    </>
  );
}

function Mini({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="text-xl font-black leading-none tabular-nums">{value}</p>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-white/75">{label}</p>
    </div>
  );
}
