import type { NormalizedConversation, NormalizedMessage } from "./types";

/*
 * Claude export: conversations.json is an array of
 * { uuid, name, created_at, chat_messages: [{ sender, text, content[], created_at, attachments, files }] }.
 * Timestamps are ISO strings. There is no per-message model info.
 */

interface RawClaudeMessage {
  sender?: string;
  text?: string;
  content?: { type?: string; text?: string }[];
  created_at?: string;
  attachments?: unknown[];
  files?: unknown[];
}

export interface RawClaudeConversation {
  uuid?: string;
  name?: string | null;
  created_at?: string;
  chat_messages?: RawClaudeMessage[];
}

export function isClaudeExport(data: unknown): data is RawClaudeConversation[] {
  return (
    Array.isArray(data) &&
    data.length > 0 &&
    typeof data[0] === "object" &&
    data[0] !== null &&
    "chat_messages" in data[0]
  );
}

function toMs(iso: string | undefined, fallback: number): number {
  if (!iso) return fallback;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? fallback : t;
}

function messageText(m: RawClaudeMessage): string {
  const blocks = (m.content ?? [])
    .filter((b) => b && b.type === "text" && typeof b.text === "string")
    .map((b) => b.text as string);
  const fromBlocks = blocks.join("\n").trim();
  return fromBlocks || (m.text ?? "").trim();
}

export function parseClaude(raw: RawClaudeConversation[]): NormalizedConversation[] {
  const out: NormalizedConversation[] = [];

  raw.forEach((conv, idx) => {
    const convCreated = toMs(conv.created_at, 0);
    let lastTs = convCreated;
    const messages: NormalizedMessage[] = [];

    for (const m of conv.chat_messages ?? []) {
      const role = m.sender === "human" ? "user" : m.sender === "assistant" ? "assistant" : null;
      if (!role) continue;
      const text = messageText(m);
      const attachments =
        role === "user" ? (m.attachments?.length ?? 0) + (m.files?.length ?? 0) : 0;
      if (!text && attachments === 0) continue;
      const ts = toMs(m.created_at, lastTs);
      lastTs = ts;
      messages.push({ role, text, ts, attachments });
    }

    if (messages.length === 0) return;
    out.push({
      id: conv.uuid ?? `claude-${idx}`,
      title: conv.name?.trim() || "Untitled chat",
      provider: "claude",
      createdAt: convCreated || messages[0].ts,
      messages,
      branches: 0,
    });
  });

  return out;
}
