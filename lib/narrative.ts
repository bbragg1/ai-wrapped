import { z } from "zod";
import type { NormalizedConversation } from "./parsers/types";
import type { Range, WrappedStats } from "./stats";
import { looksPasted } from "./text";

/*
 * "Unlock" flow: we build a compact digest of the user's prompts plus a request for
 * JSON, the user pastes it into their own ChatGPT/Claude, then pastes the reply back.
 * Costs the site nothing and the chats never touch a server we run.
 */

export const NarrativeSchema = z.object({
  persona: z.object({ name: z.string(), description: z.string() }),
  themes: z
    .array(z.object({ name: z.string(), emoji: z.string().optional().default("✨"), blurb: z.string() }))
    .min(1)
    .max(6),
  mostUniquePrompt: z.object({ quote: z.string(), why: z.string() }),
  funniestPrompt: z.object({ quote: z.string(), why: z.string() }).optional(),
  obsession: z.object({ topic: z.string(), line: z.string() }).optional(),
  evolution: z.string().optional(),
  roast: z.string(),
  compliment: z.string(),
  yearInOneSentence: z.string(),
});
export type Narrative = z.infer<typeof NarrativeSchema>;

const DIGEST_BUDGET = 45_000; // characters (~11K tokens): fits free tiers comfortably
const PER_PROMPT = 240;
const PER_CONV = 3;

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};

export function buildNarrativePrompt(
  convs: NormalizedConversation[],
  range: Range,
  stats: WrappedStats,
): { prompt: string; sampledConversations: number; totalConversations: number } {
  const inRange =
    range.kind === "all" ? () => true : (ts: number) => new Date(ts).getFullYear() === range.year;

  const blocks: string[] = [];
  const sorted = [...convs].sort((a, b) => a.createdAt - b.createdAt);
  for (const c of sorted) {
    const prompts = c.messages
      .filter((m) => m.role === "user" && inRange(m.ts) && m.text && !looksPasted(m.text))
      .slice(0, PER_CONV)
      .map((m) => `  - ${clip(m.text, PER_PROMPT)}`);
    if (prompts.length === 0) continue;
    const date = new Date(c.messages.find((m) => inRange(m.ts))!.ts).toISOString().slice(0, 10);
    blocks.push(`[${date}] ${clip(c.title, 80)}\n${prompts.join("\n")}`);
  }

  // Evenly sample across time if over budget.
  const total = blocks.reduce((n, b) => n + b.length + 1, 0);
  let chosen = blocks;
  if (total > DIGEST_BUDGET) {
    const keep = Math.max(1, Math.floor(blocks.length * (DIGEST_BUDGET / total)));
    const step = blocks.length / keep;
    chosen = Array.from({ length: keep }, (_, i) => blocks[Math.floor(i * step)]);
  }

  const facts = [
    `Period: ${stats.rangeLabel}`,
    `Conversations: ${stats.conversations}, messages sent: ${stats.userMessages}`,
    `Top heuristic topics: ${stats.topics.map((t) => t.label).join(", ") || "n/a"}`,
    `Busiest hour: ${stats.byHour.indexOf(Math.max(...stats.byHour))}:00, night-owl share: ${stats.nightOwlPct}%`,
  ].join("\n");

  const prompt = `You're writing my "AI Wrapped" (like Spotify Wrapped, but for my AI chat history).
Below are stats and a sample of prompts I sent this period (one block per conversation: date, title, then my prompts).

Be playful, specific and warm, like Spotify Wrapped copy. Reference real details from my prompts. Keep every string short (one or two sentences).
For "quote" fields, copy one of MY prompts below word-for-word (you may trim it).

Reply with ONLY a JSON code block in exactly this shape:
\`\`\`json
{
  "persona": { "name": "The ___ (2-4 words)", "description": "one sentence" },
  "themes": [ { "name": "short theme", "emoji": "one emoji", "blurb": "one sentence" } ],
  "mostUniquePrompt": { "quote": "verbatim prompt", "why": "why it's one of a kind" },
  "funniestPrompt": { "quote": "verbatim prompt", "why": "why it's funny" },
  "obsession": { "topic": "the thing I kept coming back to", "line": "e.g. You asked about X in 14 different chats" },
  "evolution": "how my use changed over the period",
  "roast": "a light, kind roast",
  "compliment": "a genuine compliment",
  "yearInOneSentence": "my period summed up in one sentence"
}
\`\`\`
Give 3 to 5 themes.

STATS
${facts}

MY PROMPTS (${chosen.length} of ${blocks.length} conversations)
${chosen.join("\n")}`;

  return { prompt, sampledConversations: chosen.length, totalConversations: blocks.length };
}

export type ParseResult = { ok: true; narrative: Narrative } | { ok: false; error: string };

export function parseNarrative(reply: string): ParseResult {
  const fenced = reply.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  let candidate = fenced ?? reply;
  if (!fenced) {
    const start = reply.indexOf("{");
    const end = reply.lastIndexOf("}");
    if (start === -1 || end <= start)
      return { ok: false, error: "Couldn't find any JSON in that reply. Paste the whole answer, including the code block." };
    candidate = reply.slice(start, end + 1);
  }
  let data: unknown;
  try {
    data = JSON.parse(candidate);
  } catch {
    return { ok: false, error: "That JSON didn't parse. Try asking your AI to \"reply with only the JSON block\" and paste again." };
  }
  const result = NarrativeSchema.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    return { ok: false, error: `The reply is missing a field (${first?.path.join(".") || "unknown"}). Try regenerating it.` };
  }
  return { ok: true, narrative: result.data };
}
