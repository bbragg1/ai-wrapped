"use client";

import type { ReactNode } from "react";
import { durationLabel, type CodeStats } from "@/lib/codeStats";
import { argmax, compact, dateLabel, fmt, hourLabel } from "@/lib/format";
import type { CardDef } from "./cards";
import { AnimatedNumber, Bars, Big, Fine, Kicker, Pill, Reveal, Stat, Sub, THEMES } from "./primitives";

/** Horizontal bars for a ranked list (tools, languages, models). */
function RankBars({ items, unit }: { items: { name: string; count: number }[]; unit: string }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <ul className="space-y-2.5 pt-2">
      {items.map((it, i) => (
        <li key={it.name}>
          <div className="flex justify-between text-sm font-semibold">
            <span>{it.name}</span>
            <span className="tabular-nums text-white/70">{fmt(it.count)} {unit}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-white/15">
            <div className="h-2 rounded-full" style={{ width: `${(it.count / max) * 100}%`, background: i === 0 ? "#ffffff" : "rgba(255,255,255,0.55)" }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Local midnight `i` days after `from` (calendar math, so daylight-saving changes don't shift dates). */
const dayAt = (from: number, i: number) => {
  const d = new Date(from);
  d.setDate(d.getDate() + i);
  return d.getTime();
};

/**
 * The Claude Code Wrapped deck: the last `daily.length` days of Claude Code history.
 * `from` is local midnight of the first day; `daily` holds active minutes per day.
 */
export function buildCodeCards(opts: {
  stats: CodeStats;
  from: number;
  daily: number[];
  isDemo: boolean;
  summarySlot: ReactNode;
}): CardDef[] {
  const { stats: c, from, daily, isDemo } = opts;
  const days = daily.length;
  const to = dayAt(from, days - 1);
  const cards: CardDef[] = [];
  const where = c.cloudSessions && c.localSessions ? " on your machine and in the cloud" : c.cloudSessions ? " in the cloud" : "";

  cards.push({
    id: "cc-intro",
    theme: THEMES.ocean,
    content: (
      <>
        <Reveal><Kicker>Claude Code Wrapped · last {days} days</Kicker></Reveal>
        <Reveal step={1}><Big className="text-6xl sm:text-7xl">Your month<br />with Claude Code</Big></Reveal>
        <Reveal step={2}><Sub>{dateLabel(from)} – {dateLabel(to, true)}{isDemo && <> · <Pill>demo data</Pill></>}</Sub></Reveal>
        <Reveal step={3}><Fine>Tap the right side to continue, left to go back. Arrow keys work too.</Fine></Reveal>
      </>
    ),
  });

  cards.push({
    id: "cc-time",
    theme: THEMES.night,
    content: (
      <>
        <Reveal><Kicker>In {days} days you spent</Kicker></Reveal>
        <Reveal step={1}><Big className="text-7xl sm:text-8xl">{durationLabel(c.hours)}</Big></Reveal>
        <Reveal step={1.6}><Sub className="text-2xl">building with Claude Code{where}.</Sub></Reveal>
        <Reveal step={2.6}>
          <div className="grid grid-cols-3 gap-3 pt-2">
            <Stat value={fmt(c.sessions)} label={c.sessions === 1 ? "session" : "sessions"} />
            <Stat value={fmt(c.projectCount)} label={c.projectCount === 1 ? "project" : "projects"} />
            <Stat value={fmt(c.prompts)} label="prompts" />
          </div>
        </Reveal>
        <Reveal step={3.4}><Fine>Active time only: breaks longer than 10 minutes don’t count.</Fine></Reveal>
      </>
    ),
  });

  const activeDays = daily.filter((m) => m > 0).length;
  if (activeDays > 0) {
    const peak = argmax(daily);
    const labels = daily.map((_, i) => dateLabel(dayAt(from, i)));
    const step = Math.max(1, Math.round(days / 4));
    cards.push({
      id: "cc-daily",
      theme: THEMES.mint,
      content: (
        <>
          <Reveal><Kicker>Your biggest day</Kicker></Reveal>
          <Reveal step={1}><Big className="text-7xl">{labels[peak]}</Big></Reveal>
          <Reveal step={1.5}>
            <Sub>{durationLabel(daily[peak] / 60)} of coding. You showed up on <b>{activeDays}</b> of the last {days} days.</Sub>
          </Reveal>
          <Reveal step={2.5} className="pt-8">
            <Bars
              values={daily}
              labels={labels}
              axisLabels={Array.from({ length: Math.ceil(days / step) }, (_, k) => ({ index: k * step, text: labels[k * step] }))}
              unit="min"
              title="Active minutes per day"
            />
          </Reveal>
          {c.lateNightPct >= 10 && <Reveal step={3.5}><Sub className="text-lg">🌙 {c.lateNightPct}% of it happened after midnight.</Sub></Reveal>}
        </>
      ),
    });
  }

  if (c.linesWritten > 0 || c.filesTouched > 0) {
    cards.push({
      id: "cc-shipped",
      theme: THEMES.lime,
      content: (
        <>
          <Reveal><Kicker>Together you wrote</Kicker></Reveal>
          <Reveal step={1}><Big className="text-7xl sm:text-8xl"><AnimatedNumber value={c.linesWritten} format={compact} /></Big></Reveal>
          <Reveal step={1.5}><Sub>lines, across <b>{fmt(c.filesTouched)}</b> {c.filesTouched === 1 ? "file" : "files"}.</Sub></Reveal>
          {c.languages.length > 0 && (
            <Reveal step={2.5}>
              <p className="pt-3 text-sm font-semibold uppercase tracking-[0.2em] text-white/60">Mostly in</p>
              <div className="flex flex-wrap gap-2 pt-2">
                {c.languages.map((l, i) => (
                  <span key={l.name} className={`rounded-full px-4 py-1.5 font-bold ${i === 0 ? "bg-white text-black" : "bg-white/15"}`}>{l.name}</span>
                ))}
              </div>
            </Reveal>
          )}
          <Reveal step={3.5}><Fine>Counts every line Claude wrote or rewrote in a file, including edits that were later changed again.</Fine></Reveal>
        </>
      ),
    });
  }

  if (c.tools.length > 0) {
    const cmd = c.commands[0];
    cards.push({
      id: "cc-tools",
      theme: THEMES.violet,
      content: (
        <>
          <Reveal><Kicker>Your Claude Code toolbelt</Kicker></Reveal>
          <Reveal step={1}><Big className="text-6xl"><AnimatedNumber value={c.toolCalls} /></Big></Reveal>
          <Reveal step={1.5}><Sub>times Claude reached for a tool. Mostly:</Sub></Reveal>
          <Reveal step={2.3}><RankBars items={c.tools.slice(0, 5)} unit="" /></Reveal>
          {cmd && (
            <Reveal step={3.5}>
              <Sub className="text-lg">Most-run command: <code className="rounded-md bg-black/40 px-2 py-0.5 font-mono">{cmd.name}</code> ({fmt(cmd.count)}×)</Sub>
            </Reveal>
          )}
        </>
      ),
    });
  }

  if (c.projects.length > 0) {
    const b = c.biggestSession;
    cards.push({
      id: "cc-projects",
      theme: THEMES.bubblegum,
      content: (
        <>
          <Reveal><Kicker>Where the work happened</Kicker></Reveal>
          <ol className="space-y-3 pt-2">
            {c.projects.map((p, i) => (
              <Reveal key={p.name} step={1 + i * 0.5}>
                <li className="flex items-baseline gap-4">
                  <span className="w-7 text-2xl font-black text-white/50 tabular-nums">{i + 1}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-3xl font-black">{p.name}</span>
                    <span className="text-sm text-white/65">{durationLabel(p.hours)} · {fmt(p.sessions)} {p.sessions === 1 ? "session" : "sessions"}</span>
                  </span>
                </li>
              </Reveal>
            ))}
          </ol>
          {b && b.hours >= 0.25 && (
            <Reveal step={1 + c.projects.length * 0.5 + 0.8}>
              <div className="mt-3 rounded-2xl bg-black/25 p-4 backdrop-blur-sm">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/60">Your marathon session</p>
                <p className="mt-1 text-xl font-black leading-snug">“{b.title}”</p>
                <p className="text-sm text-white/70">{durationLabel(b.hours)} · {fmt(b.prompts)} prompts · {fmt(b.toolCalls)} tool calls</p>
              </div>
            </Reveal>
          )}
        </>
      ),
    });
  }

  if (c.tokens.total > 0 || c.models.length > 0) {
    const ph = argmax(c.byHour);
    const totalReplies = c.models.reduce((a, m) => a + m.count, 0);
    cards.push({
      id: "cc-numbers",
      theme: THEMES.ember,
      content: (
        <>
          <Reveal><Kicker>Behind the scenes</Kicker></Reveal>
          {c.tokens.total > 0 && (
            <>
              <Reveal step={1}><Big className="text-7xl sm:text-8xl"><AnimatedNumber value={c.tokens.total} format={compact} /></Big></Reveal>
              <Reveal step={1.5}><Sub>tokens went through Claude Code: it read {compact(c.tokens.input)} and wrote {compact(c.tokens.output)}.</Sub></Reveal>
            </>
          )}
          {c.models.length > 0 && (
            <Reveal step={2.5}>
              <Sub className="text-lg">
                {c.models.length === 1
                  ? <>Every reply came from <b>{c.models[0].name}</b>.</>
                  : <><b>{c.models[0].name}</b> wrote {Math.round((c.models[0].count / totalReplies) * 100)}% of the replies, then {c.models.slice(1).map((m) => m.name).join(", ")}.</>}
              </Sub>
            </Reveal>
          )}
          <Reveal step={3.5}><Sub className="text-lg">Peak coding hour: <b>{hourLabel(ph)}</b></Sub></Reveal>
          {c.tokens.total > 0 && <Reveal step={4}><Fine>Includes context Claude re-read from cache, which is most of it on long sessions.</Fine></Reveal>}
        </>
      ),
    });
  }

  cards.push({ id: "cc-summary", theme: THEMES.night, content: opts.summarySlot });
  return cards;
}
