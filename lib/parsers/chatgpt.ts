import type { NormalizedConversation, NormalizedMessage } from "./types";

/*
 * ChatGPT export: conversations.json is an array of conversations. Each holds a
 * `mapping` of node id -> { message, parent, children }. Regenerations and edits
 * create sibling branches; `current_node` is the leaf of the branch the user
 * last saw, so walking parent pointers from it yields the "real" conversation.
 */

interface RawNode {
  id?: string;
  parent?: string | null;
  children?: string[];
  message?: {
    author?: { role?: string };
    create_time?: number | null;
    content?: { content_type?: string; parts?: unknown[]; text?: string };
    metadata?: {
      model_slug?: string;
      is_visually_hidden_from_conversation?: boolean;
      attachments?: unknown[];
    };
  } | null;
}

export interface RawChatGPTConversation {
  id?: string;
  conversation_id?: string;
  title?: string | null;
  create_time?: number | null;
  current_node?: string | null;
  mapping?: Record<string, RawNode>;
}

export function isChatGPTExport(data: unknown): data is RawChatGPTConversation[] {
  return (
    Array.isArray(data) &&
    data.length > 0 &&
    typeof data[0] === "object" &&
    data[0] !== null &&
    "mapping" in data[0]
  );
}

const TEXT_TYPES = new Set(["text", "multimodal_text"]);

function extract(content: NonNullable<RawNode["message"]>["content"]) {
  let text = "";
  let images = 0;
  if (!content) return { text, images };
  if (typeof content.text === "string") text = content.text;
  for (const part of content.parts ?? []) {
    if (typeof part === "string") text += (text ? "\n" : "") + part;
    else if (part && typeof part === "object") images++;
  }
  return { text: text.trim(), images };
}

export function parseChatGPT(raw: RawChatGPTConversation[]): NormalizedConversation[] {
  const out: NormalizedConversation[] = [];

  raw.forEach((conv, idx) => {
    const mapping = conv.mapping ?? {};
    const convCreated = (conv.create_time ?? 0) * 1000;

    // Find the leaf to walk back from. Fall back to the most recent leaf.
    let leaf = conv.current_node ?? null;
    if (!leaf || !mapping[leaf]) {
      let best = -1;
      for (const [id, node] of Object.entries(mapping)) {
        if ((node.children ?? []).length === 0) {
          const t = node.message?.create_time ?? 0;
          if (t >= best) {
            best = t;
            leaf = id;
          }
        }
      }
    }

    const chain: RawNode[] = [];
    const seen = new Set<string>();
    for (let id = leaf; id && mapping[id] && !seen.has(id); id = mapping[id].parent ?? null) {
      seen.add(id);
      chain.push(mapping[id]);
    }
    chain.reverse();

    const messages: NormalizedMessage[] = [];
    let lastTs = convCreated;
    for (const node of chain) {
      const m = node.message;
      const role = m?.author?.role;
      if (!m || (role !== "user" && role !== "assistant")) continue;
      if (m.metadata?.is_visually_hidden_from_conversation) continue;
      const type = m.content?.content_type ?? "text";
      if (!TEXT_TYPES.has(type)) continue;

      const { text, images } = extract(m.content);
      const attachments = images + (m.metadata?.attachments?.length ?? 0);
      if (!text && attachments === 0) continue;

      const ts = m.create_time ? m.create_time * 1000 : lastTs;
      lastTs = ts;
      messages.push({
        role,
        text,
        ts,
        model: role === "assistant" ? m.metadata?.model_slug || undefined : undefined,
        attachments: role === "user" ? attachments : 0,
      });
    }

    let branches = 0;
    for (const node of Object.values(mapping)) {
      const n = (node.children ?? []).length;
      if (n > 1) branches += n - 1;
    }

    if (messages.length === 0) return;
    out.push({
      id: conv.conversation_id ?? conv.id ?? `chatgpt-${idx}`,
      title: conv.title?.trim() || "Untitled chat",
      provider: "chatgpt",
      createdAt: convCreated || messages[0].ts,
      messages,
      branches,
    });
  });

  return out;
}
