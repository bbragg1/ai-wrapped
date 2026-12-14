"use client";

import type { ReactNode } from "react";
import type { Narrative } from "@/lib/narrative";
import { PROVIDER_LABEL } from "@/lib/parsers/types";
import { formatTopPercent } from "@/lib/percentile";
import type { WrappedStats } from "@/lib/stats";
import { durationLabel, type CodeStats, type MadeStats } from "@/lib/codeStats";
import { argmax, compact, dateLabel, fmt, hourLabel, MONTHS, MONTHS_SHORT, WEEKDAYS } from "@/lib/format";
import { AnimatedNumber, Bars, Big, Fine, Kicker, Pill, Reveal, Sub, THEMES, type Theme } from "./primitives";

export interface CardDef {
  id: string;
  theme: Theme;
  content: ReactNode;
}

const NOVEL_WORDS = 90_000;
const PAGE_WORDS = 300;

function Quote({ text }: { text: string }) {
  return (
    <blockquote className="max-h-[38vh] overflow-y-auto rounded-2xl border border-white/20 bg-black/30 p-5 text-xl font-semibold leading-snug backdrop-blur-sm" data-no-nav>
      “{text}”
    </blockquote>
  );
}

export function buildCards(opts: {
  stats: WrappedStats;
  code: CodeStats | null;
  made: MadeStats | null;
  narrative: Narrative | null;
  isDemo: boolean;
  unlockSlot: ReactNode;
  summarySlot: ReactNode;
}): CardDef[] {
  const { stats: s, narrative: n } = opts;
  const cards: CardDef[] = [];
  const year = s.rangeLabel === "All time" ? "So far" : `In ${s.rangeLabel}`;
  const providerNames = s.providers.map((p) => PROVIDER_LABEL[p.provider]).join(" + ");

  cards.push({
    id: "intro",
    theme: THEMES.violet,
    content: (
      <>
        <Reveal><Kicker>AI Wrapped · {s.rangeLabel}</Kicker></Reveal>
        <Reveal step={1}><Big className="text-6xl sm:text-7xl">Your year<br />with AI</Big></Reveal>
        <Reveal step={2}><Sub>{providerNames}{opts.isDemo && <> · <Pill>demo data</Pill></>}</Sub></Reveal>
        <Reveal step={3}><Fine>Tap the right side to continue, left to go back. Arrow keys work too.</Fine></Reveal>
      </>
    ),
  });

  cards.push({
    id: "volume",
    theme: THEMES.ocean,
    content: (
      <>
        <Reveal><Kicker>{year} you started</Kicker></Reveal>
        <Reveal step={1}><Big className="text-7xl sm:text-8xl"><AnimatedNumber value={s.conversations} /></Big></Reveal>
        <Reveal step={1.5}><Sub>conversations</Sub></Reveal>
        <Reveal step={3}><Sub className="text-2xl">and sent <span className="font-black"><AnimatedNumber value={s.userMessages} delay={1.4} /></span> messages.</Sub></Reveal>
        {s.activeDays > 0 && (
          <Reveal step={4}><Fine>That’s about {(s.userMessages / s.activeDays).toFixed(1)} messages on every day you showed up.</Fine></Reveal>
        )}
      </>
    ),
  });

  const novels = s.wordsTyped / NOVEL_WORDS;
  cards.push({
    id: "words",
    theme: THEMES.sunset,
    content: (
      <>
        <Reveal><Kicker>You typed</Kicker></Reveal>
        <Reveal step={1}><Big className="text-7xl sm:text-8xl"><AnimatedNumber value={s.wordsTyped} format={compact} /></Big></Reveal>
        <Reveal step={1.5}><Sub>words to your AI</Sub></Reveal>
        <Reveal step={3}>
          <Sub className="text-2xl">
            {novels >= 1
              ? <>That’s <b>{novels.toFixed(1)}</b> novels’ worth.</>
              : <>That’s about <b>{fmt(s.wordsTyped / PAGE_WORDS)}</b> pages of a book.</>}
          </Sub>
        </Reveal>
        <Reveal step={4}>
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="rounded-2xl bg-black/25 p-4"><p className="text-3xl font-black">≈{compact(s.tokensIn)}</p><p className="text-sm text-white/70">tokens you sent</p></div>
            <div className="rounded-2xl bg-black/25 p-4"><p className="text-3xl font-black">≈{compact(s.tokensOut)}</p><p className="text-sm text-white/70">tokens it wrote back</p></div>
          </div>
        </Reveal>
        <Reveal step={4.5}><Fine>Tokens estimated at about 4 characters each.</Fine></Reveal>
      </>
    ),
  });

  if (s.providers.length > 0) {
    const [main, ...rest] = s.providers;
    cards.push({
      id: "percentile",
      theme: THEMES.ember,
      content: (
        <>
          <Reveal><Kicker>Compared to everyone else</Kicker></Reveal>
          <Reveal step={1}><Sub className="text-2xl">You’re in the</Sub></Reveal>
          <Reveal step={1.6}><Big className="text-8xl sm:text-9xl">top {formatTopPercent(main.topPercent)}%</Big></Reveal>
          <Reveal step={2.2}><Sub className="text-2xl">of {PROVIDER_LABEL[main.provider]} users <Pill>estimated</Pill></Sub></Reveal>
          {rest.map((p, i) => (
            <Reveal key={p.provider} step={3 + i}>
              <Sub>…and the top <b>{formatTopPercent(p.topPercent)}%</b> of {PROVIDER_LABEL[p.provider]} users.</Sub>
            </Reveal>
          ))}
          <Reveal step={4}>
            <Fine>
              Estimated from your pace of ~{fmt(main.messagesPerYear)} messages/year against a modeled usage curve.
              Nobody publishes real per-user numbers, so take it with a grain of salt.
            </Fine>
          </Reveal>
        </>
      ),
    });
  }

  if (s.userMessages > 0) {
    const pm = argmax(s.byMonth);
    if (s.rangeLabel !== "All time" || s.byMonth.filter(Boolean).length > 1)
      cards.push({
        id: "months",
        theme: THEMES.mint,
        content: (
          <>
            <Reveal><Kicker>Your busiest month</Kicker></Reveal>
            <Reveal step={1}><Big className="text-7xl">{MONTHS[pm]}</Big></Reveal>
            <Reveal step={1.5}><Sub>{fmt(s.byMonth[pm])} messages. Something was going on.</Sub></Reveal>
            <Reveal step={2.5} className="pt-8">
              <Bars
                values={s.byMonth}
                labels={MONTHS}
                axisLabels={[0, 3, 6, 9].map((i) => ({ index: i, text: MONTHS_SHORT[i] }))}
                unit="messages"
                title="Messages sent per month"
              />
            </Reveal>
          </>
        ),
      });

    const ph = argmax(s.byHour);
    const pw = argmax(s.byWeekday);
    cards.push({
      id: "clock",
      theme: THEMES.night,
      content: (
        <>
          <Reveal><Kicker>Your AI hour</Kicker></Reveal>
          <Reveal step={1}><Big className="text-8xl">{hourLabel(ph)}</Big></Reveal>
          <Reveal step={1.5}><Sub>is when you chatted most. Favorite day: <b>{WEEKDAYS[pw]}</b>.</Sub></Reveal>
          <Reveal step={2.5} className="pt-8">
            <Bars
              values={s.byHour}
              labels={s.byHour.map((_, h) => hourLabel(h))}
              axisLabels={[0, 6, 12, 18].map((h) => ({ index: h, text: hourLabel(h) }))}
              unit="messages"
              title="Messages sent by hour of day"
            />
          </Reveal>
          {s.nightOwlPct >= 8 && (
            <Reveal step={3.5}><Sub className="text-lg">🦉 {s.nightOwlPct}% of your messages were sent between midnight and 5am.</Sub></Reveal>
          )}
        </>
      ),
    });
  }

  if (s.activeDays > 0) {
    cards.push({
      id: "streak",
      theme: THEMES.lime,
      content: (
        <>
          <Reveal><Kicker>You showed up on</Kicker></Reveal>
          <Reveal step={1}><Big className="text-8xl"><AnimatedNumber value={s.activeDays} /></Big></Reveal>
          <Reveal step={1.5}><Sub>different days</Sub></Reveal>
          {s.longestStreak && s.longestStreak.days > 1 && (
            <Reveal step={2.5}>
              <Sub className="text-2xl">🔥 Longest streak: <b>{s.longestStreak.days} days</b> in a row</Sub>
              <Fine>{dateLabel(s.longestStreak.start)} – {dateLabel(s.longestStreak.end, true)}</Fine>
            </Reveal>
          )}
          {s.busiestDay && (
            <Reveal step={3.5}>
              <Sub>Your biggest day was <b>{dateLabel(s.busiestDay.date, true)}</b>, with {fmt(s.busiestDay.count)} messages.</Sub>
            </Reveal>
          )}
        </>
      ),
    });
  }

  if (s.topics.length > 0) {
    cards.push({
      id: "topics",
      theme: THEMES.bubblegum,
      content: (
        <>
          <Reveal><Kicker>Your top topics</Kicker></Reveal>
          <ol className="space-y-4 pt-2">
            {s.topics.map((t, i) => (
              <Reveal key={t.id} step={1 + i * 0.5}>
                <li className="flex items-baseline gap-4">
                  <span className="w-8 text-3xl font-black text-white/50 tabular-nums">{i + 1}</span>
                  <span className="text-3xl font-black">{t.emoji} {t.label}</span>
                </li>
                <p className="pl-12 text-sm text-white/65">{fmt(t.count)} chats</p>
              </Reveal>
            ))}
          </ol>
        </>
      ),
    });
  }

  if (s.topWords.length >= 5) {
    const maxW = s.topWords[0].count;
    cards.push({
      id: "wordcloud",
      theme: THEMES.ocean,
      content: (
        <>
          <Reveal><Kicker>Words you couldn’t stop using</Kicker></Reveal>
          <Reveal step={1}>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2 pt-4">
              {s.topWords.map((w) => (
                <span
                  key={w.word}
                  title={`${fmt(w.count)} times`}
                  className="font-black leading-none"
                  style={{ fontSize: `${1.1 + (w.count / maxW) * 2.4}rem`, opacity: 0.55 + (w.count / maxW) * 0.45 }}
                >
                  {w.word}
                </span>
              ))}
            </div>
          </Reveal>
          <Reveal step={2.5}><Sub>“{s.topWords[0].word}” came up <b>{fmt(s.topWords[0].count)}</b> times.</Sub></Reveal>
        </>
      ),
    });
  }

  if (s.uniquePrompt && !n) {
    cards.push({
      id: "unique",
      theme: THEMES.violet,
      content: (
        <>
          <Reveal><Kicker>Your most unique prompt</Kicker></Reveal>
          <Reveal step={1}><Quote text={s.uniquePrompt.text} /></Reveal>
          <Reveal step={2}><Fine>From “{s.uniquePrompt.title}” · {dateLabel(s.uniquePrompt.ts, true)}. Picked by finding the prompt with the rarest words.</Fine></Reveal>
        </>
      ),
    });
  }

  cards.push({
    id: "habits",
    theme: THEMES.sunset,
    content: (
      <>
        <Reveal><Kicker>Your prompting habits</Kicker></Reveal>
        {s.goToOpener && (
          <Reveal step={1}>
            <Sub className="text-2xl">Your go-to opener:</Sub>
            <Big className="pt-1 text-5xl">“{s.goToOpener.phrase}…”</Big>
            <Fine>{fmt(s.goToOpener.count)} times</Fine>
          </Reveal>
        )}
        <Reveal step={2}>
          <div className="grid grid-cols-2 gap-3 pt-3">
            <Stat value={`${s.questionPct}%`} label="of prompts were questions" />
            <Stat value={fmt(s.politeCount)} label="pleases & thank-yous" />
            <Stat value={fmt(s.avgPromptWords)} label="words per prompt, on average" />
            <Stat value={fmt(s.longestPromptWords)} label="words in your longest prompt" />
          </div>
        </Reveal>
        {s.politePct >= 15 && <Reveal step={3}><Fine>Being nice to the robots. Smart.</Fine></Reveal>}
      </>
    ),
  });

  if (s.longestConversation && s.longestConversation.userMessages > 1) {
    cards.push({
      id: "longest",
      theme: THEMES.mint,
      content: (
        <>
          <Reveal><Kicker>Your longest conversation</Kicker></Reveal>
          <Reveal step={1}><Big className="text-5xl">“{s.longestConversation.title}”</Big></Reveal>
          <Reveal step={2}>
            <Sub className="text-2xl"><b><AnimatedNumber value={s.longestConversation.userMessages} delay={1} /></b> messages from you, on {PROVIDER_LABEL[s.longestConversation.provider]}.</Sub>
          </Reveal>
          <Reveal step={3}><Fine>Some things take a while to figure out.</Fine></Reveal>
        </>
      ),
    });
  }

  if (s.models.length > 0) {
    const total = s.models.reduce((a, m) => a + m.count, 0);
    cards.push({
      id: "models",
      theme: THEMES.night,
      content: (
        <>
          <Reveal><Kicker>Your model rotation</Kicker></Reveal>
          <Reveal step={1}><Big className="text-5xl">{s.models[0].model}</Big></Reveal>
          <Reveal step={1.5}><Sub>answered {Math.round((s.models[0].count / total) * 100)}% of your ChatGPT messages.</Sub></Reveal>
          <Reveal step={2.5}>
            <ul className="space-y-2.5 pt-4">
              {s.models.map((m) => (
                <li key={m.model}>
                  <div className="flex justify-between text-sm font-semibold"><span>{m.model}</span><span className="tabular-nums text-white/70">{Math.round((m.count / total) * 100)}%</span></div>
                  <div className="mt-1 h-2 rounded-full bg-white/15"><div className="h-2 rounded-full bg-white" style={{ width: `${(m.count / total) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          </Reveal>
        </>
      ),
    });
  }

  cards.push({
    id: "facts",
    theme: THEMES.lime,
    content: (
      <>
        <Reveal><Kicker>Fun facts</Kicker></Reveal>
        <Reveal step={1}>
          <div className="grid grid-cols-2 gap-3 pt-2">
            <Stat value={`${s.codeConvPct}%`} label="of chats had code in them" />
            <Stat value={fmt(s.attachments)} label="files & images uploaded" />
            {s.branches > 0 && <Stat value={fmt(s.branches)} label="regenerations & edits" />}
            {s.firstChat && <Stat value={dateLabel(s.firstChat.ts)} label="your first chat of the period" />}
          </div>
        </Reveal>
        {s.firstChat && (
          <Reveal step={2}>
            <Fine>It started with: “{s.firstChat.text.slice(0, 140)}{s.firstChat.text.length > 140 ? "…" : ""}”</Fine>
          </Reveal>
        )}
      </>
    ),
  });

  if (n) {
    cards.push(
      {
        id: "ai-themes",
        theme: THEMES.bubblegum,
        content: (
          <>
            <Reveal><Kicker>What you were really about</Kicker></Reveal>
            <ul className="space-y-4 pt-2">
              {n.themes.map((t, i) => (
                <Reveal key={i} step={1 + i * 0.5}>
                  <li><p className="text-2xl font-black">{t.emoji} {t.name}</p><p className="text-sm text-white/75">{t.blurb}</p></li>
                </Reveal>
              ))}
            </ul>
          </>
        ),
      },
      {
        id: "ai-unique",
        theme: THEMES.violet,
        content: (
          <>
            <Reveal><Kicker>Your most unique prompt</Kicker></Reveal>
            <Reveal step={1}><Quote text={n.mostUniquePrompt.quote} /></Reveal>
            <Reveal step={2}><Sub className="text-lg">{n.mostUniquePrompt.why}</Sub></Reveal>
          </>
        ),
      },
    );
    if (n.funniestPrompt)
      cards.push({
        id: "ai-funny",
        theme: THEMES.sunset,
        content: (
          <>
            <Reveal><Kicker>Funniest thing you asked</Kicker></Reveal>
            <Reveal step={1}><Quote text={n.funniestPrompt.quote} /></Reveal>
            <Reveal step={2}><Sub className="text-lg">{n.funniestPrompt.why}</Sub></Reveal>
          </>
        ),
      });
    if (n.obsession)
      cards.push({
        id: "ai-obsession",
        theme: THEMES.ember,
        content: (
          <>
            <Reveal><Kicker>Your obsession</Kicker></Reveal>
            <Reveal step={1}><Big>{n.obsession.topic}</Big></Reveal>
            <Reveal step={2}><Sub className="text-2xl">{n.obsession.line}</Sub></Reveal>
            {n.evolution && <Reveal step={3}><Fine>{n.evolution}</Fine></Reveal>}
          </>
        ),
      });
    cards.push({
      id: "ai-roast",
      theme: THEMES.night,
      content: (
        <>
          <Reveal><Kicker>A gentle roast</Kicker></Reveal>
          <Reveal step={1}><Sub className="text-2xl">🔥 {n.roast}</Sub></Reveal>
          <Reveal step={2.5}><Kicker>…and a compliment</Kicker></Reveal>
          <Reveal step={3}><Sub className="text-2xl">💛 {n.compliment}</Sub></Reveal>
        </>
      ),
    });
  }

  if (opts.code) cards.push(...codeCards(opts.code, year));
  if (opts.made) cards.push(madeCard(opts.made, year));

  const persona = n ? { ...n.persona, emoji: "✨" } : s.persona;
  cards.push({
    id: "persona",
    theme: THEMES.ember,
    content: (
      <>
        <Reveal><Kicker>Your AI personality</Kicker></Reveal>
        <Reveal step={1}><p className="text-8xl">{persona.emoji}</p></Reveal>
        <Reveal step={1.6}><Big className="text-6xl">{persona.name}</Big></Reveal>
        <Reveal step={2.4}><Sub>{persona.description}</Sub></Reveal>
        {n && <Reveal step={3.4}><Fine>{n.yearInOneSentence}</Fine></Reveal>}
      </>
    ),
  });

  if (!n) cards.push({ id: "unlock", theme: THEMES.violet, content: opts.unlockSlot });
  cards.push({ id: "summary", theme: THEMES.night, content: opts.summarySlot });
  return cards;
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-black/25 p-4 backdrop-blur-sm">
      <p className="text-3xl font-black tabular-nums">{value}</p>
      <p className="text-sm leading-tight text-white/70">{label}</p>
    </div>
  );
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

function codeCards(c: CodeStats, year: string): CardDef[] {
  const cards: CardDef[] = [];
  const where = c.cloudSessions && c.localSessions ? "on your machine and in the cloud" : c.cloudSessions ? "in the cloud" : "";

  cards.push({
    id: "code-intro",
    theme: THEMES.ocean,
    content: (
      <>
        <Reveal><Kicker>Then you put Claude to work</Kicker></Reveal>
        <Reveal step={1}><Sub className="text-2xl">{year} you spent</Sub></Reveal>
        <Reveal step={1.6}><Big className="text-7xl sm:text-8xl">{durationLabel(c.hours)}</Big></Reveal>
        <Reveal step={2.2}><Sub className="text-2xl">building with Claude Code{where && <> {where}</>}.</Sub></Reveal>
        <Reveal step={3.2}>
          <div className="grid grid-cols-3 gap-3 pt-2">
            <Stat value={fmt(c.sessions)} label={c.sessions === 1 ? "session" : "sessions"} />
            <Stat value={fmt(c.projectCount)} label={c.projectCount === 1 ? "project" : "projects"} />
            <Stat value={fmt(c.prompts)} label="prompts" />
          </div>
        </Reveal>
        <Reveal step={4}><Fine>Active time only: breaks longer than 10 minutes don’t count.</Fine></Reveal>
      </>
    ),
  });

  if (c.linesWritten > 0 || c.filesTouched > 0) {
    cards.push({
      id: "code-shipped",
      theme: THEMES.mint,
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
      id: "code-tools",
      theme: THEMES.night,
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
      id: "code-projects",
      theme: THEMES.violet,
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
      id: "code-numbers",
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
          <Reveal step={3.5}>
            <Sub className="text-lg">
              Peak coding hour: <b>{hourLabel(ph)}</b>
              {c.lateNightPct >= 10 && <> · 🌙 {c.lateNightPct}% after midnight</>}
            </Sub>
          </Reveal>
          {c.tokens.total > 0 && <Reveal step={4}><Fine>Includes context Claude re-read from cache, which is most of it on long sessions.</Fine></Reveal>}
        </>
      ),
    });
  }

  return cards;
}

function madeCard(m: MadeStats, year: string): CardDef {
  return {
    id: "made",
    theme: THEMES.bubblegum,
    content: (
      <>
        <Reveal><Kicker>Things you made</Kicker></Reveal>
        {m.artifacts > 0 && (
          <>
            <Reveal step={1}><Big className="text-7xl sm:text-8xl"><AnimatedNumber value={m.artifacts} /></Big></Reveal>
            <Reveal step={1.5}><Sub>{m.artifacts === 1 ? "thing" : "things"} built with Claude {year.toLowerCase()}: apps, docs and more.</Sub></Reveal>
            <Reveal step={2.3}>
              <div className="grid grid-cols-2 gap-3 pt-2">
                {m.byType.map((t) => <Stat key={t.name} value={fmt(t.count)} label={t.name} />)}
              </div>
            </Reveal>
          </>
        )}
        {m.mostViewed && (
          <Reveal step={3.2}><Sub className="text-lg">Fan favorite: <b>“{m.mostViewed.title}”</b>, opened {fmt(m.mostViewed.views)} times.</Sub></Reveal>
        )}
        {m.projects > 0 && (
          <Reveal step={4}>
            <Sub className="text-lg">
              Plus <b>{fmt(m.projects)}</b> {m.projects === 1 ? "Project" : "Projects"} to keep it all organized
              {m.projectNames.length > 0 && <>, like {listJoin(m.projectNames.map((n) => `“${n}”`))}</>}.
            </Sub>
          </Reveal>
        )}
      </>
    ),
  };
}

/** ["a"] → "a"; ["a", "b"] → "a and b"; ["a", "b", "c"] → "a, b and c". */
function listJoin(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
