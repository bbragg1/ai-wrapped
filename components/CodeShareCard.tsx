"use client";

import { codePersona, durationLabel, type CodeStats } from "@/lib/codeStats";
import { argmax, compact, dateLabel, fmt, hourLabel } from "@/lib/format";
import { SITE_URL } from "@/lib/site";
import { Mini } from "./share/formats";
import { ShareActions } from "./share/ShareSheet";
import { useShareImage } from "./share/useShareImage";
import { Kicker, Reveal } from "./story/primitives";

/** Final card of the Claude Code Wrapped: a 9:16 summary image to download and post. */
export function CodeShareCard({ stats: c, from, to, onRestart }: { stats: CodeStats; from: number; to: number; onRestart: () => void }) {
  const { ref, image } = useShareImage("claude-code-wrapped.png");
  const top = c.projects[0];
  const persona = codePersona(c);
  return (
    <>
      <Reveal><Kicker>That’s a wrap</Kicker></Reveal>
      <Reveal step={0.5}>
        <div className="share-preview mx-auto w-full max-w-[300px]" data-no-nav>
          <div
            ref={ref}
            className="relative aspect-[9/16] w-full overflow-hidden rounded-2xl p-5 text-white"
            style={{ background: "linear-gradient(160deg, #0f766e 0%, #2563eb 55%, #7c3aed 100%)" }}
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/80">Claude Code Wrapped</p>
            <p className="mt-1 text-[11px] font-semibold text-white/75">{dateLabel(from)} – {dateLabel(to, true)}</p>
            <p className="mt-4 flex items-center gap-2">
              <span className="text-4xl leading-none">{persona.emoji}</span>
              <span className="line-clamp-2 text-lg font-black leading-tight">{persona.name}</span>
            </p>
            <p className="mt-3 text-[34px] font-black leading-none">{durationLabel(c.hours)}</p>
            <p className="mt-1 text-xs font-semibold text-white/90">building with Claude Code</p>
            <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3">
              <Mini value={fmt(c.sessions)} label="sessions" />
              <Mini value={fmt(c.prompts)} label="prompts" />
              <Mini value={compact(c.linesWritten)} label="lines written" />
              <Mini value={fmt(c.filesTouched)} label="files touched" />
              <Mini value={compact(c.toolCalls)} label="tool calls" />
              <Mini value={hourLabel(argmax(c.byHour))} label="peak hour" />
            </div>
            {top && (
              <div className="mt-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/75">Top projects</p>
                <ol className="mt-1 space-y-0.5 text-sm font-bold">
                  {c.projects.slice(0, 3).map((p, i) => <li key={p.name} className="truncate">{i + 1}. {p.name}</li>)}
                </ol>
              </div>
            )}
            {c.languages[0] && (
              <p className="mt-3 text-xs font-semibold text-white/90">
                Mostly <span className="font-black">{c.languages.slice(0, 2).map((l) => l.name).join(" & ")}</span>
                {c.commands[0] && <> · most-run: <span className="font-black">{c.commands[0].name}</span></>}
              </p>
            )}
            <p className="absolute bottom-3 left-5 right-5 text-[9px] text-white/70">made with AI Wrapped</p>
          </div>
        </div>
      </Reveal>
      <Reveal step={1}><ShareActions image={image} message={{ text: "Check out my Claude Code Wrapped!", url: `${SITE_URL}/claude-code/` }} onRestart={onRestart} /></Reveal>
    </>
  );
}
