"use client";

import type { ReactNode } from "react";
import { argmax, compact, dateLabel, fmt, hourLabel, MONTHS, MONTHS_SHORT } from "@/lib/format";
import type { Narrative } from "@/lib/narrative";
import { PROVIDER_LABEL } from "@/lib/parsers/types";
import { formatTopPercent } from "@/lib/percentile";
import type { WrappedStats } from "@/lib/stats";

/*
 * Share-image layouts. Each renders inside the fixed 9:16 frame (300×533 CSS px, 20px padding)
 * and must fit without scrolling: the frame clips, so long text is truncated or line-clamped.
 * Every layout shows the four headline stats: top %, messages, words typed and active days.
 */

export interface FormatProps {
  s: WrappedStats;
  narrative: Narrative | null;
}

export interface ShareFormat {
  id: string;
  name: string;
  render: (p: FormatProps) => ReactNode;
}

/* ---------- shared bits ---------- */

export function Mini({ value, label }: { value: string; label: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-xl font-black leading-none tabular-nums">{value}</p>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-white/75">{label}</p>
    </div>
  );
}

function Label({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-[10px] font-bold uppercase tracking-[0.2em] text-white/75 ${className}`}>{children}</p>;
}

function TopLine({ s }: FormatProps) {
  const main = s.providers[0];
  if (!main) return null;
  return (
    <p className="text-xs font-semibold text-white/90">
      Top {formatTopPercent(main.topPercent)}% of {PROVIDER_LABEL[main.provider]} users*
    </p>
  );
}

/** The four stats every layout carries (top % is shown separately by each layout). */
function CoreGrid({ s }: FormatProps) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-3">
      <Mini value={fmt(s.userMessages)} label="messages" />
      <Mini value={compact(s.wordsTyped)} label="words typed" />
      <Mini value={fmt(s.activeDays)} label="active days" />
      <Mini value={fmt(s.conversations)} label="chats" />
    </div>
  );
}

function persona(p: FormatProps) {
  return {
    name: p.narrative?.persona.name ?? p.s.persona.name,
    emoji: p.narrative ? "✨" : p.s.persona.emoji,
  };
}

/** Tiny single-series bar chart with the peak in solid white. */
function MiniBars({ values, height = 36 }: { values: number[]; height?: number }) {
  const max = Math.max(1, ...values);
  const peak = argmax(values);
  return (
    <div className="flex items-end gap-[2px]" style={{ height }}>
      {values.map((v, i) => (
        <div
          key={i}
          className="flex-1 rounded-t-[2px]"
          style={{ height: `${Math.max(v > 0 ? 4 : 0, (v / max) * 100)}%`, background: i === peak ? "#fff" : "rgba(255,255,255,0.45)" }}
        />
      ))}
    </div>
  );
}

/* ---------- layouts ---------- */

function Classic(p: FormatProps) {
  const { s, narrative } = p;
  const who = persona(p);
  const themes = narrative ? narrative.themes.map((t) => `${t.emoji} ${t.name}`) : s.topics.map((t) => `${t.emoji} ${t.label}`);
  return (
    <>
      <p className="mt-4 text-5xl leading-none">{who.emoji}</p>
      <p className={`mt-2 line-clamp-2 font-black leading-none ${who.name.length > 18 ? "text-[22px]" : "text-[26px]"}`}>{who.name}</p>
      <div className="mt-2"><TopLine {...p} /></div>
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
          <Label>Top topics</Label>
          <ol className="mt-1 space-y-0.5 text-sm font-bold">
            {themes.slice(0, 4).map((t, i) => <li key={i} className="truncate">{i + 1}. {t}</li>)}
          </ol>
        </div>
      )}
      {narrative ? (
        // A long persona name takes two lines, leaving room for two lines here instead of three.
        <p className={`mt-4 text-xs font-semibold italic text-white/90 ${who.name.length > 18 ? "line-clamp-2" : "line-clamp-3"}`}>“{narrative.yearInOneSentence}”</p>
      ) : s.topWords[0] && (
        <p className="mt-4 truncate text-xs font-semibold text-white/90">
          Most-used word: <span className="font-black">“{s.topWords[0].word}”</span> ({fmt(s.topWords[0].count)}×)
        </p>
      )}
    </>
  );
}

function Numbers(p: FormatProps) {
  const { s, narrative } = p;
  const main = s.providers[0];
  const rows: [string, string][] = [
    [fmt(s.userMessages), "messages sent"],
    [compact(s.wordsTyped), "words typed"],
    [fmt(s.activeDays), "active days"],
    [fmt(s.conversations), "conversations"],
  ];
  return (
    <>
      {main && (
        <div className="mt-5">
          <Label>You’re in the top</Label>
          <p className="text-[76px] font-black leading-[0.9] tracking-tight tabular-nums">{formatTopPercent(main.topPercent)}%</p>
          <p className="text-xs font-semibold text-white/90">of {PROVIDER_LABEL[main.provider]} users*</p>
        </div>
      )}
      <div className="mt-5 space-y-2.5">
        {rows.map(([v, l]) => (
          <div key={l} className="flex items-baseline gap-2">
            <span className="text-[34px] font-black leading-none tabular-nums">{v}</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-white/80">{l}</span>
          </div>
        ))}
      </div>
      {s.longestStreak && s.longestStreak.days > 1 && (
        <p className="mt-4 text-sm font-bold">🔥 {s.longestStreak.days}-day best streak</p>
      )}
      {narrative && (
        <p className="mt-3 line-clamp-3 text-sm font-semibold italic leading-snug text-white/90">“{narrative.yearInOneSentence}”</p>
      )}
    </>
  );
}

function Habits(p: FormatProps) {
  const { s, narrative } = p;
  const who = persona(p);
  const habits: [string, string][] = [
    ["❓", `${s.questionPct}% of prompts were questions`],
    ["🙏", `${fmt(s.politeCount)} pleases & thank-yous`],
    ["✍️", `${fmt(s.avgPromptWords)} words per prompt`],
    ["📏", `Longest prompt: ${fmt(s.longestPromptWords)} words`],
  ];
  return (
    <>
      <p className="mt-4 flex items-start gap-2 text-lg font-black leading-tight">
        <span className="text-2xl leading-none">{who.emoji}</span><span className="line-clamp-2">{who.name}</span>
      </p>
      <div className="mt-1"><TopLine {...p} /></div>
      <div className="mt-4"><CoreGrid {...p} /></div>
      {narrative ? (
        <div className="mt-4">
          <Label>✨ The roast</Label>
          <p className="mt-0.5 line-clamp-4 text-sm font-bold leading-snug">{narrative.roast}</p>
        </div>
      ) : s.goToOpener && (
        <div className="mt-4">
          <Label>Your go-to opener</Label>
          <p className="mt-0.5 line-clamp-2 text-xl font-black leading-tight">“{s.goToOpener.phrase}…”</p>
          <p className="text-[10px] font-semibold text-white/75">{fmt(s.goToOpener.count)} times</p>
        </div>
      )}
      <div className="mt-4">
        <Label>Your habits</Label>
        <ul className="mt-1 space-y-1 text-[13px] font-bold leading-snug">
          {habits.map(([e, t]) => <li key={t}>{e} {t}</li>)}
        </ul>
      </div>
    </>
  );
}

function Rhythm(p: FormatProps) {
  const { s, narrative } = p;
  const ph = argmax(s.byHour);
  const pm = argmax(s.byMonth);
  const monthsUsed = s.byMonth.filter(Boolean).length;
  return (
    <>
      <div className="mt-4">
        <Label>Peak hour</Label>
        <p className="text-[40px] font-black leading-none">{hourLabel(ph)}</p>
        <div className="mt-2"><MiniBars values={s.byHour} /></div>
        <div className="mt-0.5 flex justify-between text-[9px] font-semibold text-white/70"><span>12am</span><span>6am</span><span>12pm</span><span>6pm</span></div>
      </div>
      {monthsUsed > 1 && (
        <div className="mt-3">
          <Label>Busiest month</Label>
          <p className="text-[28px] font-black leading-none">{MONTHS[pm]}</p>
          <div className="mt-2"><MiniBars values={s.byMonth} height={28} /></div>
          <div className="mt-0.5 flex justify-between text-[9px] font-semibold text-white/70">
            {[0, 3, 6, 9].map((i) => <span key={i}>{MONTHS_SHORT[i]}</span>)}
          </div>
        </div>
      )}
      <div className="mt-3"><TopLine {...p} /></div>
      <div className="mt-3"><CoreGrid {...p} /></div>
      <p className="mt-3 text-xs font-bold">
        {s.longestStreak && s.longestStreak.days > 1 ? `🔥 ${s.longestStreak.days}-day streak` : null}
        {s.longestStreak && s.longestStreak.days > 1 && s.nightOwlPct >= 5 ? " · " : null}
        {s.nightOwlPct >= 5 ? `🦉 ${s.nightOwlPct}% after midnight` : null}
      </p>
      {narrative?.obsession && <p className="mt-1.5 truncate text-xs font-bold">✨ Obsessed with: {narrative.obsession.topic}</p>}
    </>
  );
}

function Words(p: FormatProps) {
  const { s, narrative } = p;
  const words = s.topWords.slice(0, 12);
  const max = words[0]?.count ?? 1;
  const theme = narrative?.themes[0];
  const topic = theme ? `${theme.emoji} ${theme.name}` : s.topics[0] && `${s.topics[0].emoji} ${s.topics[0].label}`;
  return (
    <>
      <Label className="mt-4">Words you couldn’t stop using</Label>
      <div className="mt-2 flex max-h-[176px] flex-wrap items-baseline gap-x-2.5 gap-y-1 overflow-hidden">
        {words.map((w) => (
          <span key={w.word} className="font-black leading-none" style={{ fontSize: `${13 + (w.count / max) * 19}px`, opacity: 0.6 + (w.count / max) * 0.4 }}>
            {w.word}
          </span>
        ))}
      </div>
      {words[0] && (
        <p className="mt-3 truncate text-sm font-bold">“{words[0].word}” came up {fmt(words[0].count)} times</p>
      )}
      <div className="mt-3"><TopLine {...p} /></div>
      <div className="mt-3"><CoreGrid {...p} /></div>
      {topic && <p className="mt-3 truncate text-xs font-bold">Top topic: {topic}</p>}
      {narrative?.obsession && <p className="mt-1 truncate text-xs font-bold">✨ Obsessed with: {narrative.obsession.topic}</p>}
    </>
  );
}

function FunFacts(p: FormatProps) {
  const { s, narrative: n } = p;
  const facts: string[] = [];
  // AI-enhanced: lead with the AI's own picks, then fill with the stats.
  if (n?.funniestPrompt) facts.push(`😂 Funniest prompt: “${n.funniestPrompt.quote}”`);
  if (n?.obsession) facts.push(`🌀 Obsessed with ${n.obsession.topic}`);
  if (n) facts.push(`🔥 ${n.roast}`);
  const aiFacts = facts.length;
  if (s.longestConversation && s.longestConversation.userMessages > 1)
    facts.push(`💬 Longest chat: “${s.longestConversation.title}” (${fmt(s.longestConversation.userMessages)} messages)`);
  if (s.busiestDay) facts.push(`📅 Biggest day: ${dateLabel(s.busiestDay.date)}, ${fmt(s.busiestDay.count)} messages`);
  if (s.codeConvPct > 0) facts.push(`👩‍💻 Code in ${s.codeConvPct}% of chats`);
  if (s.attachments > 0) facts.push(`📎 ${fmt(s.attachments)} files & images uploaded`);
  if (s.nightOwlPct >= 5) facts.push(`🦉 ${s.nightOwlPct}% sent after midnight`);
  if (s.branches > 0) facts.push(`🔁 ${fmt(s.branches)} regenerations & edits`);
  if (s.models[0]) facts.push(`🤖 Go-to model: ${s.models[0].model}`);
  if (s.firstChat) facts.push(`🌱 First chat: ${dateLabel(s.firstChat.ts)}`);
  return (
    <>
      <p className="mt-4 text-[30px] font-black leading-none">Fun facts</p>
      <div className="mt-1.5"><TopLine {...p} /></div>
      <div className="mt-4"><CoreGrid {...p} /></div>
      <ul className="mt-4 space-y-2 text-[13px] font-bold leading-snug">
        {facts.slice(0, 5).map((f, i) => <li key={f} className={i < aiFacts ? "line-clamp-3" : "line-clamp-2"}>{f}</li>)}
      </ul>
    </>
  );
}

export const FORMATS: ShareFormat[] = [
  { id: "classic", name: "Classic", render: Classic },
  { id: "numbers", name: "Numbers", render: Numbers },
  { id: "habits", name: "Habits", render: Habits },
  { id: "rhythm", name: "Rhythm", render: Rhythm },
  { id: "words", name: "Words", render: Words },
  { id: "facts", name: "Fun facts", render: FunFacts },
];
