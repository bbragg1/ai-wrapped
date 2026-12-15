/*
 * Claude Code history, from two places:
 *  - local: the JSONL session logs Claude Code keeps in ~/.claude/projects/<project>/<session>.jsonl
 *  - cloud: claude_code_cloud/channel_session_transcripts.json in a claude.ai data export
 * plus two other export files used by the "things you made" card:
 *  - artifacts/artifacts.json (frames ZIP) and projects/<uuid>.json (projects ZIP).
 *
 * Only counts and labels are kept. Prompt text, file contents and command output are never stored.
 */

export interface CodeSession {
  id: string;
  source: "local" | "cloud";
  title?: string;
  /** Folder name the session ran in, or a label for cloud sessions. */
  project: string;
  start: number;
  end: number;
  /** Sorted epoch-ms timestamps of prompts and replies, for time-of-day and active-time stats. */
  activity: number[];
  prompts: number;
  /** Tool name → calls. */
  tools: Record<string, number>;
  /** Program name (git, npm, python…) → commands run. */
  commands: Record<string, number>;
  /** File path → times Claude wrote or edited it. */
  files: Record<string, number>;
  linesWritten: number;
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number };
  /** Model id → replies. */
  models: Record<string, number>;
  /** Text of each prompt, for "how you talk to Claude". Stays in the browser like everything else. */
  promptTexts: string[];
  /** Times you stopped Claude mid-reply (Esc). */
  interrupts: number;
  /** Tool uses you said no to. */
  rejections: number;
  /** Tool calls that came back with an error, not counting ones you said no to. */
  toolErrors: number;
  /** The shell commands among those errors. */
  commandErrors: number;
}

export interface Artifact {
  title: string;
  type: string;
  createdAt: number;
  views: number;
}

export interface ClaudeProject {
  name: string;
  createdAt: number;
  docs: number;
}

export const CLOUD_PROJECT = "Claude Code on the web";

const EDIT_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);
const SHELL_TOOLS = new Set(["Bash", "PowerShell"]);
/** Segments that only change directory: `cd app` runs nothing worth counting. */
const DIR_CHANGES = new Set(["cd", "pushd", "popd", "set-location", "sl", "chdir"]);
/** Statements that are shell syntax rather than a program (`for x in …; do`, `if …; then`). */
const SHELL_KEYWORDS = new Set(["for", "while", "until", "if", "elif", "case", "function", "select", "foreach"]);
const SKIP_PROGRAMS = new Set(["sudo", "time", "timeout", "env", "export", "set", "echo", "true", "then", "do", "done", "fi", "else", "{", "}", "(", ")"]);

const toMs = (iso: unknown) => {
  const t = typeof iso === "string" ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? null : t;
};
const bump = (rec: Record<string, number>, key: string, by = 1) => {
  rec[key] = (rec[key] ?? 0) + by;
};
const lineCount = (s: unknown) => (typeof s === "string" && s.length > 0 ? s.split("\n").length : 0);
const lastSegment = (p: string) => p.split(/[\\/]+/).filter(Boolean).pop() ?? p;

/** Drop heredoc bodies (`<<'EOF' … EOF`): they hold file contents or scripts, not commands. */
function stripHeredocs(command: string): string {
  return command.replace(/<<-?\s*(['"]?)([A-Za-z_]\w*)\1([^\n]*)\n[\s\S]*?(?:\n[ \t]*\2[ \t]*(?=\n|$)|$)/g, "$3");
}

/** Split into statements on && || ; and newlines, ignoring separators inside quotes. Pipes are kept. */
function statements(command: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quote: string | null = null;
  for (let i = 0; i < command.length; i++) {
    const ch = command[i];
    if (quote) {
      if (ch === quote) quote = null;
      cur += ch;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
      cur += ch;
      continue;
    }
    const two = command.slice(i, i + 2);
    if (two === "&&" || two === "||" || ch === ";" || ch === "\n") {
      out.push(cur);
      cur = "";
      if (two === "&&" || two === "||") i++;
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out;
}

/**
 * The main program of each statement a shell command runs: `cd x && npm test 2>&1 | tail -5; git push`
 * → npm, git. Only the first stage of a pipeline counts, so filters like head and grep don't crowd out
 * the real work, and directory changes and shell keywords are skipped.
 */
export function commandPrograms(command: string): string[] {
  const out = new Set<string>();
  for (const statement of statements(stripHeredocs(command))) {
    const firstStage = statement.split(/\|(?!\|)/)[0];
    const words = firstStage.trim().replace(/^[({]+\s*/, "").split(/\s+/);
    if (DIR_CHANGES.has(words[0]?.toLowerCase()) || SHELL_KEYWORDS.has(words[0])) continue;
    let i = 0;
    while (i < words.length) {
      const w = words[i];
      if (!w || /^[A-Za-z_][A-Za-z0-9_]*=/.test(w) || SKIP_PROGRAMS.has(w) || /^\d+$/.test(w) || w.startsWith("-")) i++;
      else break;
    }
    const w = words[i];
    if (!w || /^[#$<>&]/.test(w)) continue;
    const program = lastSegment(w.replace(/^["']+|["']+$/g, ""))
      .replace(/\.exe$/i, "")
      .toLowerCase()
      .replace(/^(python|pip)\d[\d.]*$/, "$1"); // python3 and python3.12 are still python
    if (program && /^[a-z0-9][\w.+-]*$/.test(program) && program.length <= 24) out.add(program);
  }
  return [...out];
}

function emptySession(id: string, source: CodeSession["source"], project: string): CodeSession {
  return {
    id, source, project, start: Infinity, end: -Infinity, activity: [], prompts: 0,
    tools: {}, commands: {}, files: {}, linesWritten: 0,
    tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, models: {},
    promptTexts: [], interrupts: 0, rejections: 0, toolErrors: 0, commandErrors: 0,
  };
}

function addToolUse(s: CodeSession, name: string, input: unknown) {
  bump(s.tools, name);
  if (!input || typeof input !== "object") return;
  const inp = input as Record<string, unknown>;
  if (SHELL_TOOLS.has(name) && typeof inp.command === "string") {
    for (const p of commandPrograms(inp.command)) bump(s.commands, p);
  }
  if (EDIT_TOOLS.has(name)) {
    const path = [inp.file_path, inp.notebook_path, inp.path].find((p): p is string => typeof p === "string");
    if (path) bump(s.files, path);
    if (name === "Write") s.linesWritten += lineCount(inp.content);
    else if (name === "Edit") s.linesWritten += lineCount(inp.new_string);
    else if (name === "NotebookEdit") s.linesWritten += lineCount(inp.new_source);
    else if (name === "MultiEdit" && Array.isArray(inp.edits))
      for (const e of inp.edits) s.linesWritten += lineCount((e as { new_string?: unknown })?.new_string);
  }
}

function touch(s: CodeSession, ts: number | null) {
  if (ts === null) return;
  s.activity.push(ts);
  if (ts < s.start) s.start = ts;
  if (ts > s.end) s.end = ts;
}

/** A user turn counts as a prompt if it has real text: not tool output, IDE context tags or interrupt notices. */
function isPromptText(t: unknown): boolean {
  if (typeof t !== "string") return false;
  const s = t.trimStart();
  return s.length > 0 && !s.startsWith("<") && !s.startsWith("[Request interrupted");
}

/** Longest prompt text kept; enough for phrase stats without holding pasted logs. */
const MAX_PROMPT_CHARS = 1000;
const INTERRUPT = /^\[Request interrupted by user\]/;
/** Claude Code's reply when you decline a tool use. */
const REJECTED = /doesn't want to proceed with this tool use|^User rejected tool use/i;

const blockText = (content: unknown): string =>
  typeof content === "string" ? content
  : Array.isArray(content) ? content.map((b) => (typeof (b as Rec)?.text === "string" ? (b as Rec).text : "")).join("\n")
  : "";

/**
 * A user turn's own content: prompt text, Esc interrupts, and tool results (declined or failed).
 * `toolNames` maps tool_use ids to tool names; `seenResults` drops results logged twice.
 */
function addUserTurn(s: CodeSession, blocks: Rec[], ts: number | null, toolNames: Map<string, string>, seenResults: Set<string>, countPrompt: boolean) {
  for (const b of blocks) {
    if (b?.type !== "tool_result") continue;
    const id = typeof b.tool_use_id === "string" ? b.tool_use_id : null;
    if (id) {
      if (seenResults.has(id)) continue;
      seenResults.add(id);
    }
    if (REJECTED.test(blockText(b.content).trimStart())) s.rejections++;
    else if (b.is_error === true) {
      s.toolErrors++;
      if (id && SHELL_TOOLS.has(toolNames.get(id) ?? "")) s.commandErrors++;
    }
  }
  const texts = blocks.filter((b) => b?.type === "text" && typeof b.text === "string").map((b) => (b.text as string).trim());
  if (texts.some((t) => INTERRUPT.test(t))) s.interrupts++;
  if (!countPrompt) return;
  const prompt = texts.find(isPromptText);
  if (prompt) {
    s.prompts++;
    s.promptTexts.push(prompt.slice(0, MAX_PROMPT_CHARS));
    touch(s, ts);
  }
}

function finish(sessions: Map<string, CodeSession>): CodeSession[] {
  return [...sessions.values()]
    .filter((s) => s.activity.length > 0)
    .map((s) => ({ ...s, activity: s.activity.sort((a, b) => a - b) }));
}

type Rec = Record<string, unknown>;

/** Records look like Claude Code session logs: objects with a sessionId and a type. */
export function isLocalClaudeCodeLog(records: unknown[]): boolean {
  return records.some((r) => !!r && typeof r === "object" && typeof (r as Rec).sessionId === "string" && typeof (r as Rec).type === "string");
}

export function parseLocalClaudeCode(records: unknown[]): CodeSession[] {
  const sessions = new Map<string, CodeSession>();
  const titles = new Map<string, string>();
  const seenMessages = new Set<string>();
  const seenTools = new Set<string>();
  const toolNames = new Map<string, string>();
  const seenResults = new Set<string>();

  for (const raw of records) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Rec;
    const sid = typeof r.sessionId === "string" ? r.sessionId : null;
    if (!sid) continue;
    if (r.type === "ai-title" && typeof r.aiTitle === "string") {
      titles.set(sid, r.aiTitle);
      continue;
    }
    if (r.type !== "user" && r.type !== "assistant") continue;
    if (r.isSidechain === true) continue; // subagent traffic; the parent session already counts its tool call

    let s = sessions.get(sid);
    if (!s) {
      s = emptySession(sid, "local", typeof r.cwd === "string" ? lastSegment(r.cwd) : "Unknown project");
      sessions.set(sid, s);
    }
    const msg = (r.message ?? {}) as Rec;
    const content = msg.content;
    const ts = toMs(r.timestamp);

    if (r.type === "user") {
      if (r.isMeta === true) continue;
      const blocks = typeof content === "string" ? [{ type: "text", text: content }] : Array.isArray(content) ? (content as Rec[]) : [];
      // Tool results ride on user records; only records without one can be prompts.
      addUserTurn(s, blocks, ts, toolNames, seenResults, !("toolUseResult" in r));
      continue;
    }

    // assistant: one API reply is split over several records that share message.id; count it once.
    const mid = typeof msg.id === "string" ? msg.id : null;
    if (mid && !seenMessages.has(mid)) {
      seenMessages.add(mid);
      touch(s, ts);
      if (typeof msg.model === "string" && !msg.model.startsWith("<")) bump(s.models, msg.model);
      const u = (msg.usage ?? {}) as Rec;
      const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
      s.tokens.input += n(u.input_tokens);
      s.tokens.output += n(u.output_tokens);
      s.tokens.cacheRead += n(u.cache_read_input_tokens);
      s.tokens.cacheWrite += n(u.cache_creation_input_tokens);
    }
    if (Array.isArray(content)) {
      for (const b of content as Rec[]) {
        if (b?.type !== "tool_use" || typeof b.name !== "string") continue;
        const key = typeof b.id === "string" ? b.id : null;
        if (key) {
          if (seenTools.has(key)) continue;
          seenTools.add(key);
          toolNames.set(key, b.name);
        }
        addToolUse(s, b.name, b.input);
      }
    }
  }

  for (const [sid, title] of titles) {
    const s = sessions.get(sid);
    if (s) s.title = title;
  }
  return finish(sessions);
}

export function isCloudTranscripts(data: unknown): data is { claude_code_cloud: Rec[] } {
  const rows = (data as { claude_code_cloud?: unknown })?.claude_code_cloud;
  return Array.isArray(rows) && rows.length > 0 && typeof rows[0] === "object" && rows[0] !== null && "session_id" in rows[0];
}

export function parseCloudClaudeCode(rows: Rec[]): CodeSession[] {
  const sessions = new Map<string, CodeSession>();
  const toolNames = new Map<string, string>();
  const seenResults = new Set<string>();
  for (const r of rows) {
    const sid = typeof r.session_id === "string" ? r.session_id : null;
    if (!sid) continue;
    let s = sessions.get(sid);
    if (!s) {
      s = emptySession(`cloud-${sid}`, "cloud", CLOUD_PROJECT);
      sessions.set(sid, s);
    }
    const ts = toMs(r.created_at);
    const blocks = Array.isArray(r.content) ? (r.content as Rec[]) : [];
    if (r.role === "user") {
      addUserTurn(s, blocks, ts, toolNames, seenResults, true);
    } else if (r.role === "assistant") {
      touch(s, ts);
      for (const b of blocks) {
        if (b?.type !== "tool_use" || typeof b.name !== "string") continue;
        if (typeof b.id === "string") toolNames.set(b.id, b.name);
        let input: unknown = b.input;
        if (typeof input === "string") {
          try {
            input = JSON.parse(input);
          } catch {
            input = null;
          }
        }
        addToolUse(s, b.name, input);
      }
    }
  }
  return finish(sessions);
}

export function isArtifactsFile(data: unknown): data is { artifacts: Rec[] } {
  const a = (data as { artifacts?: unknown })?.artifacts;
  return Array.isArray(a) && (a.length === 0 || (typeof a[0] === "object" && a[0] !== null && "id" in a[0]));
}

export function parseArtifacts(rows: Rec[]): Artifact[] {
  return rows.flatMap((r) => {
    const createdAt = toMs(r.created_at);
    if (createdAt === null) return [];
    return [{
      title: typeof r.title === "string" && r.title.trim() ? r.title.trim() : "Untitled",
      type: typeof r.type === "string" ? r.type : "other",
      createdAt,
      views: typeof r.view_count === "number" ? r.view_count : 0,
    }];
  });
}

export function isClaudeProjectFile(data: unknown): data is Rec {
  return !!data && typeof data === "object" && !Array.isArray(data) && "uuid" in data && "is_starter_project" in data && "name" in data;
}

export function parseClaudeProject(r: Rec): ClaudeProject | null {
  const createdAt = toMs(r.created_at);
  if (createdAt === null || r.is_starter_project === true) return null;
  return {
    name: typeof r.name === "string" && r.name.trim() ? r.name.trim() : "Untitled project",
    createdAt,
    docs: Array.isArray(r.docs) ? r.docs.length : 0,
  };
}
