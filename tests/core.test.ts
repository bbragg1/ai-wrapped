import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { parseExport, parseFiles, mergeBundles, emptyBundle, ExportFormatError, ExportManifestError, commandPrograms } from "@/lib/parsers";
import { activeMinutesByDay, codePersona, computeCodeStats, computeMadeStats, durationLabel, modelLabel, sessionsSince, talkStats, type CodeStats } from "@/lib/codeStats";
import { parseLocalClaudeCode } from "@/lib/parsers/code";
import { guessOptions } from "@/lib/guess";
import { filesFromFolderInput } from "@/components/collectFiles";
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
    // Files the site reads are offered; unsafe URLs never are.
    expect(m.downloads).toEqual([
      { filename: "projects-000.zip", url: "https://claude.ai/export/x/download/p" },
      { filename: "conversations-000.zip", url: "https://claude.ai/export/x/download/c" },
    ]);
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

const jsonl = (rows: unknown[]) => strToU8(rows.map((r) => JSON.stringify(r)).join("\n") + "\n{\"partial");
const T = (min: number) => new Date(Date.UTC(2026, 10, 2, 15, min)).toISOString();

function localLog() {
  const base = { sessionId: "s1", cwd: "C:\\Users\\me\\my-app", isSidechain: false };
  return [
    { type: "ai-title", sessionId: "s1", aiTitle: "Add login page" },
    { ...base, type: "user", timestamp: T(0), message: { role: "user", content: [{ type: "text", text: "<ide_opened_file>x</ide_opened_file>" }, { type: "text", text: "build a login page" }] } },
    { ...base, type: "user", timestamp: T(0), isMeta: true, message: { role: "user", content: "meta" } },
    { ...base, type: "user", timestamp: T(1), message: { role: "user", content: "[Request interrupted by user]" } },
    // One API reply split over two records: usage must count once.
    { ...base, type: "assistant", timestamp: T(1), message: { id: "m1", model: "claude-opus-5-5", usage: { input_tokens: 10, output_tokens: 100, cache_read_input_tokens: 1000, cache_creation_input_tokens: 50 },
      content: [{ type: "tool_use", id: "t1", name: "Bash", input: { command: "cd app && git status | head -5" } }] } },
    { ...base, type: "assistant", timestamp: T(2), message: { id: "m1", model: "claude-opus-5-5", usage: { input_tokens: 10, output_tokens: 100, cache_read_input_tokens: 1000, cache_creation_input_tokens: 50 },
      content: [{ type: "tool_use", id: "t2", name: "Write", input: { file_path: "src/Login.tsx", content: "a\nb\nc\nd\ne" } }] } },
    { ...base, type: "user", timestamp: T(2), toolUseResult: {}, message: { role: "user", content: [{ type: "tool_result", content: "ok" }] } },
    { ...base, type: "assistant", timestamp: T(3), message: { id: "m2", model: "claude-opus-5-5", usage: { output_tokens: 20 },
      content: [{ type: "tool_use", id: "t3", name: "Edit", input: { file_path: "src/Login.tsx", old_string: "a", new_string: "x\ny\nz" } }] } },
    // Subagent traffic is skipped; the parent's tool call already counts.
    { ...base, isSidechain: true, type: "assistant", timestamp: T(4), message: { id: "m3", usage: { output_tokens: 999 }, content: [{ type: "tool_use", id: "t4", name: "Read", input: {} }] } },
    // A second burst 40 minutes later, after a break.
    { ...base, type: "user", timestamp: T(43), message: { role: "user", content: "now add tests" } },
    { ...base, type: "assistant", timestamp: T(48), message: { id: "m4", model: "claude-sonnet-5-5", usage: { output_tokens: 5 }, content: [{ type: "text", text: "done" }] } },
  ];
}

describe("Claude Code parsing", () => {
  it("reads local session logs: prompts, tools, lines, tokens counted once", () => {
    const { bundle, errors } = parseFiles([{ name: "0b4c1f7e-1111-4222-8333-944445555666.jsonl", bytes: jsonl(localLog()) }]);
    expect(errors).toEqual([]);
    expect(bundle.codeSessions).toHaveLength(1);
    const s = bundle.codeSessions[0];
    expect(s).toMatchObject({ source: "local", project: "my-app", title: "Add login page", prompts: 2, linesWritten: 8 });
    expect(s.tools).toEqual({ Bash: 1, Write: 1, Edit: 1 });
    expect(s.commands).toEqual({ git: 1 });
    expect(s.files).toEqual({ "src/Login.tsx": 2 });
    expect(s.tokens).toEqual({ input: 10, output: 125, cacheRead: 1000, cacheWrite: 50 });
    expect(s.models).toEqual({ "claude-opus-5-5": 2, "claude-sonnet-5-5": 1 });
  });

  it("reads every export ZIP and skips the ones it shouldn't touch, without errors", () => {
    const cloud = zipSync({
      "claude_code_cloud/channel_session_transcripts.json": strToU8(JSON.stringify({ claude_code_cloud: [
        { session_id: "c1", created_at: T(0), role: "user", content: [{ type: "text", text: "fix the build" }] },
        { session_id: "c1", created_at: T(1), role: "assistant", content: [{ type: "tool_use", name: "Bash", input: JSON.stringify({ command: "npm run build" }) }] },
        { session_id: "c1", created_at: T(2), role: "assistant", content: [{ type: "tool_use", name: "post_message", input: "{}" }] },
      ] })),
      "claude_code_cloud/agents.json": strToU8(JSON.stringify({ claude_code_cloud: [{ agent_id: "a" }] })),
    });
    const frames = zipSync({ "artifacts/artifacts.json": strToU8(JSON.stringify({ artifacts: [
      { id: "1", title: "Timer", type: "code", created_at: T(0), view_count: 7 },
      { id: "2", title: "Notes", type: "claude_docs", created_at: T(0), view_count: 0 },
    ] })) });
    const projects = zipSync({
      "projects/p1.json": strToU8(JSON.stringify({ uuid: "p1", name: "Thesis", is_starter_project: false, created_at: T(0), docs: [{}, {}] })),
      "projects/p2.json": strToU8(JSON.stringify({ uuid: "p2", name: "How to use Claude", is_starter_project: true, created_at: T(0), docs: [] })),
    });
    const meta = zipSync({ "users.json": strToU8("[]"), "login_history.json": strToU8("{}") });
    const memories = zipSync({ "memories/x.json": strToU8("{}") });
    const { bundle, errors } = parseFiles([
      { name: "claude_code_cloud-000.zip", bytes: cloud },
      { name: "frames-000.zip", bytes: frames },
      { name: "projects-000.zip", bytes: projects },
      { name: "light_metadata-000.zip", bytes: meta },
      { name: "memories-000.zip", bytes: memories },
    ]);
    expect(errors).toEqual([]);
    expect(bundle.codeSessions).toHaveLength(1);
    expect(bundle.codeSessions[0]).toMatchObject({ source: "cloud", prompts: 1, tools: { Bash: 1, post_message: 1 }, commands: { npm: 1 } });
    expect(bundle.artifacts.map((a) => a.title)).toEqual(["Timer", "Notes"]);
    expect(bundle.projects).toEqual([{ name: "Thesis", createdAt: Date.parse(T(0)), docs: 2 }]);
  });

  it("reads Claude Code logs from a zipped projects folder (e.g. copied from another computer)", () => {
    const zip = zipSync({
      "projects/C--Users-me-anchor/0b4c1f7e-1111-4222-8333-944445555666.jsonl": jsonl(localLog()),
      "projects/C--Users-me-anchor/0b4c1f7e-1111-4222-8333-944445555666/subagents/agent-1.jsonl": jsonl([{ sessionId: "s1", type: "assistant", isSidechain: true, message: { id: "z" } }]),
      ".claude/history.jsonl": strToU8(JSON.stringify({ display: "hi", timestamp: 1 })),
      ".claude/settings.json": strToU8("{}"),
    });
    const { bundle, errors } = parseFiles([{ name: "other-laptop.zip", bytes: zip }]);
    expect(errors).toEqual([]);
    expect(bundle.codeSessions).toHaveLength(1);
    expect(bundle.codeSessions[0]).toMatchObject({ project: "my-app", prompts: 2 });
  });

  it("merging re-dropped data replaces instead of double counting", () => {
    const { bundle } = parseFiles([{ name: "0b4c1f7e-1111-4222-8333-944445555666.jsonl", bytes: jsonl(localLog()) }]);
    const merged = mergeBundles(mergeBundles(emptyBundle(), bundle), bundle);
    expect(merged.codeSessions).toHaveLength(1);
  });

  it("splits shell commands into programs", () => {
    expect(commandPrograms("cd /x && FOO=1 npm test 2>&1 | tail -5; git push")).toEqual(["npm", "git"]);
    // Heredoc bodies, quoted separators and loop syntax aren't commands.
    expect(commandPrograms("python - <<'EOF'\nfor x in y:\n    print(x)\nEOF\ngit status")).toEqual(["python", "git"]);
    expect(commandPrograms('grep -E "Tests |Error; x" file && for i in 1 2; do npx vitest run; done')).toEqual(["grep", "npx"]);
    expect(commandPrograms("timeout 90 node e2e.mjs")).toEqual(["node"]);
    expect(commandPrograms("C:/Python/python.exe -I x.py")).toEqual(["python"]);
    expect(commandPrograms("python3 a.py; pip3 install x")).toEqual(["python", "pip"]);
  });
});

describe("Claude Code stats", () => {
  const { bundle } = parseFiles([{ name: "0b4c1f7e-1111-4222-8333-944445555666.jsonl", bytes: jsonl(localLog()) }]);
  const c = computeCodeStats(bundle.codeSessions, { kind: "year", year: 2026 })!;

  it("counts active time, skipping breaks", () => {
    // Burst 1: 0 → 3 min. Burst 2: 43 → 48 min. The 40-minute break doesn't count.
    expect(Math.round(c.hours * 60)).toBe(8);
    expect(durationLabel(c.hours)).toBe("8 min");
  });
  it("labels languages, tools and models", () => {
    expect(c.languages).toEqual([{ name: "TypeScript", count: 2 }]);
    expect(c.tools[0]).toEqual({ name: "Running commands", count: 1 });
    expect(c.models.map((m) => m.name)).toEqual(["Opus 5.5", "Sonnet 5.5"]);
    expect(c.tokens).toEqual({ input: 1060, output: 125, total: 1185 });
    expect(c.biggestSession?.title).toBe("Add login page");
  });
  it("splits active minutes by local day and keeps only recent sessions", () => {
    const at = (d: number, h: number, m: number) => new Date(2026, 10, d, h, m).getTime();
    const mk = (id: string, activity: number[]) => ({ ...bundle.codeSessions[0], id, activity, start: activity[0], end: activity[activity.length - 1] });
    const s1 = mk("a", [at(2, 10, 0), at(2, 10, 5), at(2, 10, 9)]); // 9 min on Nov 2
    const s2 = mk("b", [at(4, 23, 55), at(5, 0, 3)]);               // 8 min credited to Nov 4 (gap starts there)
    const s3 = mk("c", [at(5, 9, 0)]);                              // lone event: 1 min on Nov 5
    const from = new Date(2026, 10, 1).getTime();
    expect(activeMinutesByDay([s1, s2, s3], from, 7)).toEqual([0, 9, 0, 8, 1, 0, 0]);
    expect(sessionsSince([s1, s2, s3], at(4, 0, 0)).map((s) => s.id)).toEqual(["b", "c"]);
  });
  it("filters by year", () => {
    expect(computeCodeStats(bundle.codeSessions, { kind: "year", year: 2025 })).toBeNull();
  });
  it("reads model ids old and new", () => {
    expect(modelLabel("claude-opus-4-1-20250805")).toBe("Opus 4.1");
    expect(modelLabel("claude-sonnet-4-20250514")).toBe("Sonnet 4");
    expect(modelLabel("claude-3-5-sonnet-20241022")).toBe("Sonnet 3.5");
    expect(modelLabel("gpt-5")).toBe("gpt-5");
  });
  it("summarizes artifacts and projects", () => {
    const m = computeMadeStats(
      [{ title: "Timer", type: "code", createdAt: Date.parse(T(0)), views: 7 }, { title: "Notes", type: "claude_docs", createdAt: Date.parse(T(0)), views: 0 }],
      [{ name: "Thesis", createdAt: Date.parse(T(0)), docs: 2 }],
      { kind: "all" },
    )!;
    expect(m).toMatchObject({ artifacts: 2, mostViewed: { title: "Timer", views: 7 }, projects: 1, projectNames: ["Thesis"] });
    expect(m.byType.map((t) => t.name).sort()).toEqual(["Apps & pages", "Docs"]);
  });
});

describe("folder picking", () => {
  it("keeps only Claude Code session logs, and only under .claude/projects", () => {
    const uuid = "0b4c1f7e-1111-4222-8333-944445555666";
    const paths = [
      `projects/c--Users-me-app/${uuid}.jsonl`,
      `.claude/projects/c--Users-me-app/${uuid}.jsonl`,
      `.claude/projects/c--Users-me-app/${uuid}/subagents/agent-1.jsonl`,
      `.claude/projects/c--Users-me-app/${uuid}/tool-results/${uuid}.jsonl`,
      ".claude/history.jsonl",
      `.claude/file-history/${uuid}.jsonl`,
      `.claude/settings.json`,
    ];
    const list = paths.map((p) => ({ name: p.split("/").pop(), webkitRelativePath: p })) as unknown as FileList;
    expect(filesFromFolderInput(list).map((f) => f.webkitRelativePath)).toEqual(paths.slice(0, 2));
  });
});

describe("Claude Code talk, friction and persona", () => {
  const at = (m: number) => new Date(2026, 11, 1, 12, m).toISOString();
  const base = { sessionId: "s1", cwd: "/home/me/app" };
  const result = (id: string, content: string, isError: boolean, tur: unknown) =>
    ({ ...base, type: "user", timestamp: at(9), toolUseResult: tur, message: { content: [{ type: "tool_result", tool_use_id: id, is_error: isError, content }] } });
  const records = [
    { ...base, type: "user", timestamp: at(0), message: { content: "please fix the build" } },
    { ...base, type: "assistant", timestamp: at(1), message: { id: "m1", content: [{ type: "tool_use", id: "t1", name: "Bash", input: { command: "npm test" } }] } },
    result("t1", "Exit code 1", true, "Error: Exit code 1"),
    result("t1", "Exit code 1", true, "Error: Exit code 1"), // logged twice
    { ...base, type: "assistant", timestamp: at(2), message: { id: "m2", content: [{ type: "tool_use", id: "t2", name: "Edit", input: { file_path: "a.ts", new_string: "x" } }] } },
    result("t2", "The user doesn't want to proceed with this tool use. The tool use was rejected.", true, "User rejected tool use"),
    { ...base, type: "user", timestamp: at(3), message: { content: [{ type: "text", text: "[Request interrupted by user]" }] } },
    { ...base, type: "user", timestamp: at(4), message: { content: "yes" } },
  ];

  it("parses prompts, Esc presses, declined actions and failed commands", () => {
    const [s] = parseLocalClaudeCode(records);
    expect(s.promptTexts).toEqual(["please fix the build", "yes"]);
    expect(s).toMatchObject({ prompts: 2, interrupts: 1, rejections: 1, toolErrors: 1, commandErrors: 1 });
    const stats = computeCodeStats([s], { kind: "all" })!;
    expect(stats.friction).toEqual({ interrupts: 1, rejections: 1, toolErrors: 1, commandErrors: 1, commandsRun: 1 });
  });

  it("finds go-to replies and prompting habits", () => {
    const t = talkStats(["yes", "Yes!", "continue", "why is it STILL broken", "please add tests", "it doesn't work", "update the README and JSON"]);
    expect(t.goTo).toEqual([{ text: "yes", count: 2 }]);
    expect(t).toMatchObject({ please: 1, whys: 1, stillBroken: 2, caps: 1, longestWords: 5 });
  });

  it("picks the persona whose trait stands out most", () => {
    const stats = (over: Partial<CodeStats>) => ({
      sessions: 10, hours: 5, prompts: 100, lateNightPct: 0,
      friction: { interrupts: 0, rejections: 0, toolErrors: 0, commandErrors: 0, commandsRun: 0 },
      toolMix: { read: 0.2, edit: 0.2, run: 0.2, delegate: 0 },
      talk: { shortShare: 0.1 },
      ...over,
    }) as CodeStats;
    expect(codePersona(stats({})).name).toBe("The Builder");
    expect(codePersona(stats({ lateNightPct: 40 })).name).toBe("The Night Shift Shipper");
    expect(codePersona(stats({ toolMix: { read: 0.2, edit: 0.2, run: 0.2, delegate: 0.15 } })).name).toBe("The Delegator");
  });
});

describe("guess choices", () => {
  it("includes the answer and two distinct decoys, in order", () => {
    for (const n of [1, 2, 3, 7, 10, 42, 1105, 10_000, 123_456]) {
      const o = guessOptions(n);
      expect(o).toHaveLength(3);
      expect(o).toContain(n);
      expect(new Set(o).size).toBe(3);
      expect(o.every((x) => x >= 1)).toBe(true);
      expect([...o].sort((a, b) => a - b)).toEqual(o);
    }
  });
  it("doesn't always put the answer in the same place", () => {
    expect(new Set([100, 101, 102].map((n) => guessOptions(n).indexOf(n))).size).toBe(3);
  });
});
