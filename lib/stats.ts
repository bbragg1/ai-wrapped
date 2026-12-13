import { topPercent } from "./percentile";
import type { NormalizedConversation, Provider } from "./parsers/types";
import { contentWords, looksPasted, TOPICS, topicsFor } from "./text";

export type Range = { kind: "year"; year: number } | { kind: "all" };

const DAY = 86_400_000;
export const estimateTokens = (chars: number) => Math.round(chars / 4);

export interface ProviderStats {
  provider: Provider;
  conversations: number;
  userMessages: number;
  messagesPerYear: number;
  topPercent: number;
}

export interface Persona {
  name: string;
  emoji: string;
  description: string;
}

export interface WrappedStats {
  rangeLabel: string;
  providers: ProviderStats[];
  conversations: number;
  userMessages: number;
  assistantMessages: number;
  wordsTyped: number;
  avgPromptWords: number;
  longestPromptWords: number;
  tokensIn: number;
  tokensOut: number;
  activeDays: number;
  longestStreak: { days: number; start: number; end: number } | null;
  byMonth: number[];
  byWeekday: number[];
  byHour: number[];
  busiestDay: { date: number; count: number } | null;
  nightOwlPct: number;
  longestConversation: { title: string; provider: Provider; userMessages: number } | null;
  firstChat: { title: string; ts: number; text: string } | null;
  models: { model: string; count: number }[];
  politeCount: number;
  politePct: number;
  questionPct: number;
  codeConvPct: number;
  attachments: number;
  branches: number;
  topWords: { word: string; count: number }[];
  topics: { id: string; label: string; emoji: string; count: number }[];
  uniquePrompt: { text: string; title: string; ts: number } | null;
  goToOpener: { phrase: string; count: number } | null;
  persona: Persona;
}

/** Years present in the data, newest first, with user-message counts. */
export function availableYears(convs: NormalizedConversation[]): { year: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const c of convs)
    for (const m of c.messages)
      if (m.role === "user") {
        const y = new Date(m.ts).getFullYear();
        counts.set(y, (counts.get(y) ?? 0) + 1);
      }
  return [...counts.entries()].map(([year, count]) => ({ year, count })).sort((a, b) => b.year - a.year);
}

const dayIndex = (ts: number) => {
  const d = new Date(ts);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
};
const fromDayIndex = (i: number) => {
  const u = new Date(i * DAY);
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()).getTime();
};

const POLITE = /\b(please|pls|plz|thank you|thanks|thank u|thx|ty|appreciate it)\b/i;
const QUESTION = /\?\s*$|^(how|what|why|when|where|who|which|can|could|should|is|are|do|does|would|will)\b/i;

function pickPersona(s: Omit<WrappedStats, "persona">): Persona {
  const top = s.topics[0]?.id;
  if (s.codeConvPct >= 40 || top === "code")
    return { name: "The Builder", emoji: "🛠️", description: "You treat AI like a pair programmer that never sleeps. Ship it." };
  if (s.nightOwlPct >= 25)
    return { name: "The Night Owl", emoji: "🦉", description: "Your best ideas show up after midnight, and so do you." };
  if (s.avgPromptWords >= 60)
    return { name: "The Novelist", emoji: "📜", description: "Context is king. Your prompts come with a backstory." };
  if (top === "school" || top === "math")
    return { name: "The Scholar", emoji: "🎓", description: "Office hours, but open 24/7. You came to learn." };
  if (top === "writing")
    return { name: "The Wordsmith", emoji: "🖋️", description: "Every sentence gets a second draft. Or a fifth." };
  if (s.politePct >= 20)
    return { name: "The Diplomat", emoji: "🤝", description: "You say please and thank you. When the robots take over, you'll be spared." };
  if (s.questionPct >= 60)
    return { name: "The Curious One", emoji: "🔍", description: "Why? How? What if? You never stop asking." };
  if (s.avgPromptWords > 0 && s.avgPromptWords <= 10)
    return { name: "The Minimalist", emoji: "⚡", description: "Short, sharp prompts. You get in, you get out." };
  return { name: "The Explorer", emoji: "🧭", description: "No single lane. You used AI for a bit of everything." };
}

export function computeStats(
  all: NormalizedConversation[],
  range: Range,
  now: number = Date.now(),
): WrappedStats {
  const inRange =
    range.kind === "all"
      ? () => true
      : (ts: number) => new Date(ts).getFullYear() === range.year;

  const byMonth = new Array(12).fill(0);
  const byWeekday = new Array(7).fill(0);
  const byHour = new Array(24).fill(0);
  const days = new Map<number, number>();
  const providerAgg = new Map<Provider, { conversations: number; userMessages: number }>();
  const modelCounts = new Map<string, number>();
  const wordCounts = new Map<string, number>();
  const topicCounts = new Map<string, number>();
  const openerCounts = new Map<string, number>();

  let conversations = 0,
    userMessages = 0,
    assistantMessages = 0,
    wordsTyped = 0,
    longestPromptWords = 0,
    userChars = 0,
    assistantChars = 0,
    night = 0,
    polite = 0,
    questions = 0,
    codeConvs = 0,
    attachments = 0,
    branches = 0;
  let longestConversation: WrappedStats["longestConversation"] = null;
  let firstChat: WrappedStats["firstChat"] = null;

  // Candidate prompts for "most unique": typed (not pasted), reasonable length.
  const candidates: { words: string[]; text: string; title: string; ts: number }[] = [];
  const docFreq = new Map<string, number>();
  let promptDocs = 0;

  for (const c of all) {
    const msgs = c.messages.filter((m) => inRange(m.ts));
    const userMsgs = msgs.filter((m) => m.role === "user");
    if (userMsgs.length === 0) continue;

    conversations++;
    branches += c.branches;
    const pa = providerAgg.get(c.provider) ?? { conversations: 0, userMessages: 0 };
    pa.conversations++;
    pa.userMessages += userMsgs.length;
    providerAgg.set(c.provider, pa);

    if (!longestConversation || userMsgs.length > longestConversation.userMessages)
      longestConversation = { title: c.title, provider: c.provider, userMessages: userMsgs.length };

    let hasCode = false;
    for (const m of msgs) {
      if (m.text.includes("```")) hasCode = true;
      if (m.role === "assistant") {
        assistantMessages++;
        assistantChars += m.text.length;
        if (m.model) modelCounts.set(m.model, (modelCounts.get(m.model) ?? 0) + 1);
        continue;
      }

      userMessages++;
      userChars += m.text.length;
      attachments += m.attachments;
      const wc = m.text.split(/\s+/).filter(Boolean).length;
      wordsTyped += wc;
      longestPromptWords = Math.max(longestPromptWords, wc);

      const d = new Date(m.ts);
      byMonth[d.getMonth()]++;
      byWeekday[d.getDay()]++;
      byHour[d.getHours()]++;
      if (d.getHours() < 5) night++;
      const di = dayIndex(m.ts);
      days.set(di, (days.get(di) ?? 0) + 1);

      if (!firstChat || m.ts < firstChat.ts) firstChat = { title: c.title, ts: m.ts, text: m.text };
      if (POLITE.test(m.text)) polite++;
      if (QUESTION.test(m.text.trim())) questions++;

      if (!looksPasted(m.text)) {
        const words = contentWords(m.text);
        for (const w of words) wordCounts.set(w, (wordCounts.get(w) ?? 0) + 1);
        const distinct = [...new Set(words)];
        promptDocs++;
        for (const w of distinct) docFreq.set(w, (docFreq.get(w) ?? 0) + 1);
        if (wc >= 6 && wc <= 50 && distinct.length >= 5)
          candidates.push({ words: distinct, text: m.text.trim(), title: c.title, ts: m.ts });

        const opener = m.text.toLowerCase().match(/^[a-z']+(\s+[a-z']+)?/)?.[0];
        if (opener && opener.includes(" ")) openerCounts.set(opener, (openerCounts.get(opener) ?? 0) + 1);
      }
    }
    if (hasCode) codeConvs++;

    const convText = c.title + " " + userMsgs.map((m) => m.text.slice(0, 2000)).join(" ");
    for (const id of topicsFor(convText)) topicCounts.set(id, (topicCounts.get(id) ?? 0) + 1);
  }

  // Longest streak of consecutive active days.
  const sortedDays = [...days.keys()].sort((a, b) => a - b);
  let longestStreak: WrappedStats["longestStreak"] = null;
  for (let i = 0; i < sortedDays.length; ) {
    let j = i;
    while (j + 1 < sortedDays.length && sortedDays[j + 1] === sortedDays[j] + 1) j++;
    const len = j - i + 1;
    if (!longestStreak || len > longestStreak.days)
      longestStreak = { days: len, start: fromDayIndex(sortedDays[i]), end: fromDayIndex(sortedDays[j]) };
    i = j + 1;
  }

  let busiestDay: WrappedStats["busiestDay"] = null;
  for (const [di, count] of days)
    if (!busiestDay || count > busiestDay.count) busiestDay = { date: fromDayIndex(di), count };

  // Most unique prompt: highest mean IDF of its content words (df capped at 2 to resist typos).
  let uniquePrompt: WrappedStats["uniquePrompt"] = null;
  let bestScore = -Infinity;
  for (const cand of candidates) {
    const idf = cand.words.map((w) => Math.log(promptDocs / Math.max(2, docFreq.get(w) ?? 1)));
    const score = idf.reduce((a, b) => a + b, 0) / idf.length;
    if (score > bestScore) {
      bestScore = score;
      uniquePrompt = { text: cand.text, title: cand.title, ts: cand.ts };
    }
  }

  // Annualize per provider for the percentile model.
  let maxTs = 0;
  let minTs = Infinity;
  for (const c of all)
    for (const m of c.messages) {
      if (m.ts > maxTs) maxTs = m.ts;
      if (m.ts < minTs) minTs = m.ts;
    }
  let spanDays: number;
  if (range.kind === "year") {
    const start = new Date(range.year, 0, 1).getTime();
    const end = Math.min(new Date(range.year + 1, 0, 1).getTime(), Math.max(maxTs, start), now);
    spanDays = (end - start) / DAY;
  } else {
    spanDays = (maxTs - minTs) / DAY;
  }
  spanDays = Math.max(30, spanDays);

  const providers: ProviderStats[] = [...providerAgg.entries()]
    .map(([provider, v]) => {
      const messagesPerYear = (v.userMessages / spanDays) * 365;
      return { provider, ...v, messagesPerYear, topPercent: topPercent(provider, messagesPerYear) };
    })
    .sort((a, b) => b.userMessages - a.userMessages);

  const topOf = <K,>(m: Map<K, number>, n: number) =>
    [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);

  const opener = topOf(openerCounts, 1)[0];
  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

  const base: Omit<WrappedStats, "persona"> = {
    rangeLabel: range.kind === "all" ? "All time" : String(range.year),
    providers,
    conversations,
    userMessages,
    assistantMessages,
    wordsTyped,
    avgPromptWords: userMessages ? Math.round(wordsTyped / userMessages) : 0,
    longestPromptWords,
    tokensIn: estimateTokens(userChars),
    tokensOut: estimateTokens(assistantChars),
    activeDays: days.size,
    longestStreak,
    byMonth,
    byWeekday,
    byHour,
    busiestDay,
    nightOwlPct: pct(night, userMessages),
    longestConversation,
    firstChat,
    models: topOf(modelCounts, 6).map(([model, count]) => ({ model, count })),
    politeCount: polite,
    politePct: pct(polite, userMessages),
    questionPct: pct(questions, userMessages),
    codeConvPct: pct(codeConvs, conversations),
    attachments,
    branches,
    topWords: topOf(wordCounts, 12).map(([word, count]) => ({ word, count })),
    topics: topOf(topicCounts, 5).map(([id, count]) => {
      const t = TOPICS.find((t) => t.id === id)!;
      return { id, label: t.label, emoji: t.emoji, count };
    }),
    uniquePrompt,
    goToOpener: opener && opener[1] >= 3 ? { phrase: opener[0], count: opener[1] } : null,
  };
  return { ...base, persona: pickPersona(base) };
}
