"use client";

import type { ReactNode } from "react";
import { codePersona, durationLabel, type CodeStats } from "@/lib/codeStats";
import { argmax, compact, dateLabel, fmt, hourLabel } from "@/lib/format";
import type { CardDef } from "./cards";
import { Guess } from "./Guess";
import { AnimatedNumber, Bars, Big, Fine, Kicker, Pill, Reveal, Stat, Sub, THEMES } from "./primitives";

/* Rough yardsticks for turning totals into something you can picture. */
const WORK_WEEK_HOURS = 40;
const MOVIE_HOURS = 2;
const EPISODE_MINUTES = 22;
const LINES_PER_PAGE = 50;
const NOVEL_PAGES = 300;
const WAR_AND_PEACE_TOKENS = 770_000; // ~580K words
const NOVEL_TOKENS = 120_000; // ~90K words

function timeYardstick(hours: number): string {
  if (hours >= 2 * WORK_WEEK_HOURS) return `That’s ${(hours / WORK_WEEK_HOURS).toFixed(1)} full work weeks.`;
  if (hours >= WORK_WEEK_HOURS) return "That’s a full-time work week, and then some.";
  if (hours >= 2 * MOVIE_HOURS) return `That’s about ${Math.round(hours / MOVIE_HOURS)} movies back to back.`;
  return `That’s about ${Math.max(1, Math.round((hours * 60) / EPISODE_MINUTES))} sitcom episodes.`;
}

function linesYardstick(lines: number): string {
  const pages = lines / LINES_PER_PAGE;
  if (pages >= 2 * NOVEL_PAGES) return `Printed out, that’s ${Math.floor(pages / NOVEL_PAGES)} novels’ worth of pages.`;
  if (pages >= NOVEL_PAGES) return "Printed out, that’s as long as a novel.";
  return `Printed out, that’s about ${fmt(Math.max(1, Math.round(pages)))} ${Math.round(pages) === 1 ? "page" : "pages"}.`;
}

function tokensYardstick(tokens: number): string {
  if (tokens >= 2 * WAR_AND_PEACE_TOKENS) return `Enough text to read War and Peace ${fmt(Math.floor(tokens / WAR_AND_PEACE_TOKENS))} times over.`;
  if (tokens >= WAR_AND_PEACE_TOKENS) return "That’s more text than all of War and Peace.";
  return `About ${fmt(Math.max(1, Math.round(tokens / NOVEL_TOKENS)))} novels’ worth of text.`;
}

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
        <Reveal step={2.1}><Sub className="text-lg text-white/75">{timeYardstick(c.hours)}</Sub></Reveal>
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

  const t = c.talk;
  if (c.prompts > 0 && t.avgWords > 0) {
    const habits: [number, string][] = [
      [t.please, t.please === 1 ? "time you said please" : "times you said please"],
      [t.thanks, t.thanks === 1 ? "thank-you" : "thank-yous"],
      [t.whys, t.whys === 1 ? "time you asked why" : "times you asked why"],
      [t.stillBroken, "“it still doesn’t work” moments"],
      [t.caps, t.caps === 1 ? "prompt in ALL CAPS" : "prompts in ALL CAPS"],
    ];
    const shown = habits.filter(([n]) => n > 0).slice(0, 4);
    cards.push({
      id: "cc-talk",
      theme: THEMES.sunset,
      content: (
        <>
          <Reveal><Kicker>How you talk to Claude</Kicker></Reveal>
          {t.goTo.length > 0 ? (
            <>
              <Reveal step={1}><Big className="text-5xl">Your go-to replies</Big></Reveal>
              <Reveal step={1.6}>
                <div className="flex flex-wrap gap-2 pt-1">
                  {t.goTo.map((r, i) => (
                    <span key={r.text} className={`rounded-full px-4 py-2 text-xl font-black ${i === 0 ? "bg-white text-black" : "bg-white/15"}`}>
                      “{r.text}” <span className="text-base font-bold opacity-60">×{fmt(r.count)}</span>
                    </span>
                  ))}
                </div>
              </Reveal>
            </>
          ) : (
            <Reveal step={1}><Big className="text-7xl">{fmt(t.avgWords)}</Big></Reveal>
          )}
          <Reveal step={2.4}>
            <Sub className="text-lg">
              {t.goTo.length > 0 ? <>Your prompts averaged <b>{fmt(t.avgWords)}</b> words</> : <>words per prompt, on average</>}
              {t.longestWords > t.avgWords * 3 && <>, and your longest ran <b>{fmt(t.longestWords)}</b></>}.
            </Sub>
          </Reveal>
          {shown.length > 0 && (
            <Reveal step={3.2}>
              <div className="grid grid-cols-2 gap-3 pt-1">
                {shown.map(([n, label]) => <Stat key={label} value={fmt(n)} label={label} />)}
              </div>
            </Reveal>
          )}
        </>
      ),
    });
  }

  if (c.linesWritten > 0) {
    cards.push({
      id: "cc-shipped",
      theme: THEMES.lime,
      content: (
        <Guess question="How many lines of code do you think Claude wrote for you?" actual={c.linesWritten} format={compact}>
          <Reveal step={0.5}><Big className="text-7xl sm:text-8xl"><AnimatedNumber value={c.linesWritten} format={compact} /></Big></Reveal>
          <Reveal step={1}><Sub>lines, across <b>{fmt(c.filesTouched)}</b> {c.filesTouched === 1 ? "file" : "files"}. {linesYardstick(c.linesWritten)}</Sub></Reveal>
          {c.languages.length > 0 && (
            <Reveal step={1.8}>
              <p className="pt-3 text-sm font-semibold uppercase tracking-[0.2em] text-white/60">Mostly in</p>
              <div className="flex flex-wrap gap-2 pt-2">
                {c.languages.map((l, i) => (
                  <span key={l.name} className={`rounded-full px-4 py-1.5 font-bold ${i === 0 ? "bg-white text-black" : "bg-white/15"}`}>{l.name}</span>
                ))}
              </div>
            </Reveal>
          )}
          <Reveal step={2.4}><Fine>Counts every line Claude wrote or rewrote in a file, including edits that were later changed again.</Fine></Reveal>
        </Guess>
      ),
    });
  }

  const f = c.mostEditedFile;
  if (f) {
    cards.push({
      id: "cc-file",
      theme: THEMES.ember,
      content: (
        <>
          <Reveal><Kicker>The file that wouldn’t die</Kicker></Reveal>
          <Reveal step={1}><Big className="break-all font-mono text-4xl sm:text-5xl">{f.name}</Big></Reveal>
          <Reveal step={1.8}>
            <Sub>
              Edited <b>{fmt(f.edits)}</b> times{f.sessions > 1 && <> across <b>{fmt(f.sessions)}</b> sessions</>}
              {f.project && <> in {f.project}</>}.
            </Sub>
          </Reveal>
          <Reveal step={2.6}>
            <Sub className="text-lg text-white/75">
              {f.edits >= 50 ? "At this point it’s less a file and more a roommate." : f.edits >= 15 ? "It just kept needing one more tweak." : "Your most-reworked file this month."}
            </Sub>
          </Reveal>
        </>
      ),
    });
  }

  if (c.tools.length > 0 && c.toolCalls > 0) {
    const cmd = c.commands[0];
    const perCall = Math.round((c.hours * 3600) / c.toolCalls);
    cards.push({
      id: "cc-tools",
      theme: THEMES.violet,
      content: (
        <Guess question="How many times do you think Claude reached for a tool?" actual={c.toolCalls} format={compact}>
          <Reveal step={0.5}><Big className="text-6xl"><AnimatedNumber value={c.toolCalls} /></Big></Reveal>
          <Reveal step={1}>
            <Sub>
              tool calls{perCall >= 1 && <>, one every <b>{perCall}</b> seconds of active time</>}. Mostly:
            </Sub>
          </Reveal>
          <Reveal step={1.6}><RankBars items={c.tools.slice(0, 4)} unit="" /></Reveal>
          {cmd && (
            <Reveal step={2.6}>
              <Sub className="text-lg">Most-run command: <code className="rounded-md bg-black/40 px-2 py-0.5 font-mono">{cmd.name}</code> ({fmt(cmd.count)}×)</Sub>
            </Reveal>
          )}
        </Guess>
      ),
    });
  }

  const fr = c.friction;
  if (c.prompts > 0) {
    const stops = fr.interrupts + fr.rejections;
    const failRate = fr.commandsRun ? Math.round((fr.commandErrors / fr.commandsRun) * 100) : 0;
    cards.push({
      id: "cc-friction",
      theme: THEMES.ocean,
      content: (
        <>
          <Reveal><Kicker>You and Claude</Kicker></Reveal>
          {stops === 0 ? (
            <>
              <Reveal step={1}><Big className="text-7xl">Total trust.</Big></Reveal>
              <Reveal step={1.6}><Sub>You never once hit Esc or told Claude no.</Sub></Reveal>
            </>
          ) : (
            <>
              <Reveal step={1}><Big className="text-8xl"><AnimatedNumber value={stops} /></Big></Reveal>
              <Reveal step={1.6}><Sub>{stops === 1 ? "time" : "times"} you stopped Claude or told it no.</Sub></Reveal>
              <Reveal step={2.2}>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <Stat value={fmt(fr.interrupts)} label={fr.interrupts === 1 ? "Esc press mid-reply" : "Esc presses mid-reply"} />
                  <Stat value={fmt(fr.rejections)} label={fr.rejections === 1 ? "action you declined" : "actions you declined"} />
                </div>
              </Reveal>
            </>
          )}
          {fr.commandsRun > 0 && (
            <Reveal step={3}>
              <Sub className="text-lg">
                {fr.commandErrors === 0
                  ? <>And all <b>{fmt(fr.commandsRun)}</b> of Claude’s commands ran without an error. Show-off.</>
                  : <>Claude’s commands failed <b>{fmt(fr.commandErrors)}</b> times out of {fmt(fr.commandsRun)} ({failRate}%), and it kept going every time.</>}
              </Sub>
            </Reveal>
          )}
          {fr.toolErrors > fr.commandErrors && (
            <Reveal step={3.6}><Fine>{fmt(fr.toolErrors)} tool calls came back with an error in all, counting the commands.</Fine></Reveal>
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
              <Reveal step={1.5}><Sub>tokens went through Claude Code: it read {compact(c.tokens.input)} and wrote {compact(c.tokens.output)}. {tokensYardstick(c.tokens.total)}</Sub></Reveal>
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

  const persona = codePersona(c);
  cards.push({
    id: "cc-persona",
    theme: THEMES.violet,
    content: (
      <>
        <Reveal><Kicker>Your Claude Code persona</Kicker></Reveal>
        <Reveal step={1}><p className="text-8xl leading-none">{persona.emoji}</p></Reveal>
        <Reveal step={1.8}><Big className="text-6xl">{persona.name}</Big></Reveal>
        <Reveal step={2.6}><Sub>{persona.blurb}</Sub></Reveal>
        {persona.why && <Reveal step={3.4}><p className="inline-block rounded-2xl bg-black/25 px-4 py-2 text-base font-semibold text-white/85 backdrop-blur-sm">{persona.why}</p></Reveal>}
      </>
    ),
  });

  cards.push({ id: "cc-summary", theme: THEMES.night, content: opts.summarySlot });
  return cards;
}
