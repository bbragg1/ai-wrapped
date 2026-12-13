// Minimal hand-built exports mirroring the real ChatGPT / Claude conversations.json shapes.
import type { RawChatGPTConversation } from "@/lib/parsers/chatgpt";
import type { RawClaudeConversation } from "@/lib/parsers/claude";

const sec = (iso: string) => Date.parse(iso) / 1000;

export function chatgptExport(): RawChatGPTConversation[] {
  return [
    {
      id: "c1",
      title: "Fix my React bug",
      create_time: sec("2026-03-01T10:00:00"),
      current_node: "a2",
      mapping: {
        root: { id: "root", parent: null, children: ["sys"], message: null },
        sys: {
          id: "sys",
          parent: "root",
          children: ["u1"],
          message: { author: { role: "system" }, content: { content_type: "text", parts: [""] } },
        },
        u1: {
          id: "u1",
          parent: "sys",
          children: ["a1_old", "a1"],
          message: {
            author: { role: "user" },
            create_time: sec("2026-03-01T10:00:00"),
            content: { content_type: "text", parts: ["Why does my react useEffect function throw an error? please help"] },
            metadata: {},
          },
        },
        a1_old: {
          id: "a1_old",
          parent: "u1",
          children: [],
          message: {
            author: { role: "assistant" },
            create_time: sec("2026-03-01T10:00:05"),
            content: { content_type: "text", parts: ["(abandoned branch)"] },
            metadata: { model_slug: "gpt-4o" },
          },
        },
        a1: {
          id: "a1",
          parent: "u1",
          children: ["u2"],
          message: {
            author: { role: "assistant" },
            create_time: sec("2026-03-01T10:00:10"),
            content: { content_type: "text", parts: ["Here's a fix:\n```js\nuseEffect(() => {}, [])\n```"] },
            metadata: { model_slug: "gpt-5" },
          },
        },
        u2: {
          id: "u2",
          parent: "a1",
          children: ["a2"],
          message: {
            author: { role: "user" },
            create_time: sec("2026-03-02T23:30:00"),
            content: { content_type: "multimodal_text", parts: [{ asset_pointer: "file-service://x" }, "what about this screenshot?"] },
            metadata: {},
          },
        },
        a2: {
          id: "a2",
          parent: "u2",
          children: [],
          message: {
            author: { role: "assistant" },
            create_time: sec("2026-03-02T23:30:10"),
            content: { content_type: "text", parts: ["Looks like a missing dependency."] },
            metadata: { model_slug: "gpt-5" },
          },
        },
        tool: {
          id: "tool",
          parent: "a2",
          children: [],
          message: { author: { role: "tool" }, content: { content_type: "text", parts: ["ignored"] } },
        },
      },
    },
    {
      id: "c2",
      title: "Old chat",
      create_time: sec("2025-06-01T09:00:00"),
      current_node: "x",
      mapping: {
        x: {
          id: "x",
          parent: null,
          children: [],
          message: {
            author: { role: "user" },
            create_time: sec("2025-06-01T09:00:00"),
            content: { content_type: "text", parts: ["hello from 2025"] },
          },
        },
      },
    },
  ];
}

export function claudeExport(): RawClaudeConversation[] {
  return [
    {
      uuid: "k1",
      name: "Sourdough troubleshooting",
      created_at: "2026-03-03T02:15:00",
      chat_messages: [
        {
          sender: "human",
          text: "my sourdough starter smells like nail polish remover, is it haunted?",
          content: [{ type: "text", text: "my sourdough starter smells like nail polish remover, is it haunted?" }],
          created_at: "2026-03-03T02:15:00",
          attachments: [],
          files: [{ file_name: "starter.jpg" }],
        },
        {
          sender: "assistant",
          text: "Not haunted, just hungry.",
          content: [{ type: "text", text: "Not haunted, just hungry." }],
          created_at: "2026-03-03T02:15:20",
        },
        {
          sender: "human",
          text: "thanks!",
          content: [],
          created_at: "2026-03-04T12:00:00",
        },
      ],
    },
    { uuid: "k2", name: "", created_at: "2026-03-05T00:00:00", chat_messages: [] },
  ];
}
