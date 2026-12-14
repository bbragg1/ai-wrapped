import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { parseExport, ExportFormatError, ExportManifestError } from "@/lib/parsers";
import { parseChatGPT } from "@/lib/parsers/chatgpt";
import { parseClaude } from "@/lib/parsers/claude";
import { availableYears, computeStats } from "@/lib/stats";
import { topPercent } from "@/lib/percentile";
import { buildNarrativePrompt, parseNarrative } from "@/lib/narrative";
import { chatgptExport, claudeExport } from "./fixtures";

describe("ChatGPT parser", () => {
  const convs = parseChatGPT(chatgptExport());
  const c1 = convs.find((c) => c.id === "c1")!;

  it("follows the current branch and drops system/tool/abandoned messages", () => {
    expect(c1.messages.map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant"]);
    expect(c1.messages.some((m) => m.text.includes("abandoned"))).toBe(false);
  });
  it("counts branches, images and models", () => {
    expect(c1.branches).toBe(1);
    expect(c1.messages[2].attachments).toBe(1);
    expect(c1.messages[2].text).toBe("what about this screenshot?");
    expect(c1.messages[1].model).toBe("gpt-5");
  });
});

describe("Claude parser", () => {
  const convs = parseClaude(claudeExport());
  it("skips empty conversations and reads text + files", () => {
    expect(convs).toHaveLength(1);
    expect(convs[0].messages).toHaveLength(3);
    expect(convs[0].messages[0].attachments).toBe(1);
    expect(convs[0].messages[2].text).toBe("thanks!");
  });
});

describe("parseExport", () => {
  it("reads both providers from ZIPs and bare JSON", () => {
    const gptZip = zipSync({ "conversations.json": strToU8(JSON.stringify(chatgptExport())), "chat.html": strToU8("<html>") });
    expect(parseExport("export.zip", gptZip).length).toBe(2);
    const claudeJson = strToU8(JSON.stringify(claudeExport()));
    expect(parseExport("conversations.json", claudeJson)[0].provider).toBe("claude");
  });
  it("rejects unrelated files", () => {
    expect(() => parseExport("x.zip", zipSync({ "a.txt": strToU8("hi") }))).toThrow(ExportFormatError);
    expect(() => parseExport("x.json", strToU8('[{"foo":1}]'))).toThrow(ExportFormatError);
  });
  it("reads split exports: one conversation per file, any file name, other JSON skipped", () => {
    const [conv] = claudeExport().filter((c) => (c.chat_messages ?? []).length > 0);
    const zip = zipSync({
      "conversations/abc.json": strToU8(JSON.stringify(conv)),
      "users.json": strToU8(JSON.stringify([{ uuid: "u", email_address: "x@example.com" }])),
    });
    expect(parseExport("conversations-000.zip", zip)).toHaveLength(1);
    const wrapped = strToU8(JSON.stringify({ conversations: claudeExport() }));
    expect(parseExport("data.json", wrapped)[0].provider).toBe("claude");
  });
  it("turns an export manifest into conversation download links", () => {
    const manifest = {
      created_at: "2026-12-13T20:01:34+00:00",
      data_files: [
        { category: "projects", filename: "projects-000.zip", export_url: "https://claude.ai/export/x/download/p" },
        { category: "conversations", filename: "conversations-000.zip", export_url: "https://claude.ai/export/x/download/c" },
        { category: "conversations", filename: "evil.zip", export_url: "javascript:alert(1)" },
      ],
    };
    let err: unknown;
    try {
      parseExport("manifest-123.json", strToU8(JSON.stringify(manifest)));
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(ExportManifestError);
    const m = err as ExportManifestError;
    expect(m.downloads).toEqual([{ filename: "conversations-000.zip", url: "https://claude.ai/export/x/download/c" }]);
    expect(m.expiresAt).toBe(Date.parse("2026-12-14T20:01:34Z"));
  });
});

describe("computeStats", () => {
  const all = [...parseChatGPT(chatgptExport()), ...parseClaude(claudeExport())];
  const s = computeStats(all, { kind: "year", year: 2026 }, Date.parse("2026-12-13T00:00:00"));

  it("filters to the year and counts messages", () => {
    expect(availableYears(all).map((y) => y.year)).toEqual([2026, 2025]);
    expect(s.conversations).toBe(2);
    expect(s.userMessages).toBe(4);
    expect(s.assistantMessages).toBe(3);
    expect(s.providers.map((p) => p.provider).sort()).toEqual(["chatgpt", "claude"]);
  });
  it("computes streaks, night owl, politeness, code", () => {
    // Active days: Mar 1, 2, 3, 4 -> streak of 4
    expect(s.activeDays).toBe(4);
    expect(s.longestStreak?.days).toBe(4);
    expect(s.nightOwlPct).toBe(25); // 2:15am
    expect(s.politeCount).toBe(2);
    expect(s.codeConvPct).toBe(50);
    expect(s.attachments).toBe(2);
    expect(s.models[0]).toEqual({ model: "gpt-5", count: 2 });
    expect(s.firstChat?.title).toBe("Fix my React bug");
  });
  it("all-time includes older data", () => {
    expect(computeStats(all, { kind: "all" }).userMessages).toBe(5);
  });
  it("handles an empty range", () => {
    const e = computeStats(all, { kind: "year", year: 2020 });
    expect(e.userMessages).toBe(0);
    expect(e.longestStreak).toBeNull();
  });
});

describe("percentile model", () => {
  it("is monotonic and clamped", () => {
    const vals = [1, 50, 150, 1000, 10000, 1e6].map((n) => topPercent("chatgpt", n));
    for (let i = 1; i < vals.length; i++) expect(vals[i]).toBeLessThanOrEqual(vals[i - 1]);
    expect(topPercent("chatgpt", 150)).toBeCloseTo(50, 0);
    expect(topPercent("chatgpt", 0)).toBe(99);
    expect(topPercent("claude", 1e9)).toBe(0.1);
  });
});

describe("narrative unlock", () => {
  const all = [...parseChatGPT(chatgptExport()), ...parseClaude(claudeExport())];
  const range = { kind: "year", year: 2026 } as const;
  it("builds a prompt containing the user's prompts", () => {
    const { prompt, totalConversations } = buildNarrativePrompt(all, range, computeStats(all, range));
    expect(totalConversations).toBe(2);
    expect(prompt).toContain("sourdough starter");
    expect(prompt).not.toContain("hello from 2025");
  });
  it("parses fenced and bare JSON replies, rejects junk", () => {
    const obj = {
      persona: { name: "The Baker", description: "d" },
      themes: [{ name: "Bread", emoji: "🍞", blurb: "b" }],
      mostUniquePrompt: { quote: "q", why: "w" },
      roast: "r",
      compliment: "c",
      yearInOneSentence: "y",
    };
    expect(parseNarrative("Sure!\n```json\n" + JSON.stringify(obj) + "\n```").ok).toBe(true);
    expect(parseNarrative("here: " + JSON.stringify(obj) + " enjoy").ok).toBe(true);
    expect(parseNarrative("no json here").ok).toBe(false);
    expect(parseNarrative('{"persona": {}}').ok).toBe(false);
  });
});
