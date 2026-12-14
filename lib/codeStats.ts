import type { Artifact, ClaudeProject, CodeSession } from "./parsers/code";
import type { Range } from "./stats";

/** Gaps longer than this between events in a session count as a break, not work time. */
const IDLE_GAP = 10 * 60_000;
/** Time credited to a burst of activity with nothing after it (e.g. a single quick prompt). */
const MIN_BURST = 60_000;

const LANGUAGES: Record<string, string> = {
  ts: "TypeScript", tsx: "TypeScript", mts: "TypeScript", cts: "TypeScript",
  js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript", cjs: "JavaScript",
  py: "Python", ipynb: "Python", rb: "Ruby", go: "Go", rs: "Rust", java: "Java", kt: "Kotlin",
  swift: "Swift", c: "C", h: "C", cpp: "C++", cc: "C++", hpp: "C++", cs: "C#", php: "PHP",
  ml: "OCaml", mli: "OCaml", hs: "Haskell", scala: "Scala", r: "R", jl: "Julia", lua: "Lua", dart: "Dart",
  html: "HTML", css: "CSS", scss: "CSS", sql: "SQL", sh: "Shell", bash: "Shell", ps1: "PowerShell",
  md: "Markdown", mdx: "Markdown", json: "JSON", yaml: "YAML", yml: "YAML", toml: "TOML", tex: "LaTeX",
  svelte: "Svelte", vue: "Vue",
};

const TOOL_LABELS: Record<string, string> = {
  Bash: "Running commands", PowerShell: "Running commands",
  Read: "Reading files", Edit: "Editing files", MultiEdit: "Editing files", Write: "Writing new files", NotebookEdit: "Editing notebooks",
  Grep: "Searching code", Glob: "Finding files", WebSearch: "Searching the web", WebFetch: "Reading web pages",
  Agent: "Sending out subagents", Task: "Sending out subagents", TodoWrite: "Planning", update_progress_checklist: "Planning",
  Skill: "Using skills", ToolSearch: "Finding tools", AskUserQuestion: "Asking you questions",
  ExitPlanMode: "Planning", EnterPlanMode: "Planning", Monitor: "Watching jobs",
};
/** Plumbing tools that say nothing about the work. */
const HIDDEN_TOOLS = new Set(["no_reply_needed", "post_message", "read_project_chat", "list_threads", "start_thread", "rename_thread", "message_thread"]);

const ARTIFACT_TYPES: Record<string, string> = {
  code: "Apps & pages", claude_docs: "Docs", claude_sheets: "Spreadsheets", claude_design: "Designs",
};

export function toolLabel(name: string): string {
  if (TOOL_LABELS[name]) return TOOL_LABELS[name];
  const mcp = /^mcp__(.+?)__/.exec(name);
  if (mcp) return `${mcp[1].replace(/^claude[_-]ai[_-]/i, "").replace(/[_-]+/g, " ")} (connector)`;
  return name.replace(/_/g, " ");
}

/** claude-opus-5-5 → Opus 5.5; unknown ids pass through. */
export function modelLabel(id: string): string {
  const m = /claude-(?:(\d+)-(\d+)-)?(opus|sonnet|haiku|fable)(?:-(\d+)(?:-(\d+))?)?/i.exec(id);
  if (!m) return id;
  const family = m[3][0].toUpperCase() + m[3].slice(1).toLowerCase();
  // Newer ids put the version after the family (opus-4-1-2025…); older ones before it (3-5-sonnet-2024…).
  // Long numbers are release dates, not versions.
  const short = (x?: string) => (x && x.length <= 2 ? x : undefined);
  const version = short(m[4])
    ? (short(m[5]) ? `${m[4]}.${m[5]}` : m[4])
    : m[1] ? `${m[1]}.${m[2]}` : "";
  return version ? `${family} ${version}` : family;
}

const extOf = (path: string) => {
  const base = path.split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
};

function activeMs(activity: number[]): number {
  let total = 0;
  let burstStart = activity[0];
  for (let i = 1; i <= activity.length; i++) {
    const prev = activity[i - 1];
    const cur = activity[i];
    if (cur === undefined || cur - prev > IDLE_GAP) {
      total += Math.max(prev - burstStart, MIN_BURST);
      burstStart = cur;
    }
  }
  return activity.length ? total : 0;
}

const top = (rec: Map<string, number>, n: number) =>
  [...rec.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count }));
const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);

export interface CodeStats {
  sessions: number;
  localSessions: number;
  cloudSessions: number;
  projects: { name: string; hours: number; sessions: number }[];
  projectCount: number;
  hours: number;
  activeDays: number;
  prompts: number;
  toolCalls: number;
  tools: { name: string; count: number }[];
  commands: { name: string; count: number }[];
  filesTouched: number;
  linesWritten: number;
  languages: { name: string; count: number }[];
  tokens: { input: number; output: number; total: number };
  models: { name: string; count: number }[];
  byHour: number[];
  lateNightPct: number;
  biggestSession: { title: string; project: string; hours: number; prompts: number; toolCalls: number } | null;
}

export interface MadeStats {
  artifacts: number;
  byType: { name: string; count: number }[];
  mostViewed: { title: string; views: number } | null;
  projects: number;
  projectNames: string[];
}

const inRange = (ts: number, range: Range) => range.kind === "all" || new Date(ts).getFullYear() === range.year;

export function computeCodeStats(all: CodeSession[], range: Range): CodeStats | null {
  const sessions = all.filter((s) => inRange(s.start, range));
  if (sessions.length === 0) return null;

  const tools = new Map<string, number>();
  const toolLabels = new Map<string, number>();
  const commands = new Map<string, number>();
  const files = new Map<string, number>();
  const models = new Map<string, number>();
  const projects = new Map<string, { ms: number; sessions: number }>();
  const days = new Set<string>();
  const byHour = new Array(24).fill(0);
  let ms = 0, prompts = 0, lines = 0, input = 0, output = 0;
  let biggest: { s: CodeSession; ms: number } | null = null;

  for (const s of sessions) {
    const sMs = activeMs(s.activity);
    ms += sMs;
    prompts += s.prompts;
    lines += s.linesWritten;
    input += s.tokens.input + s.tokens.cacheRead + s.tokens.cacheWrite;
    output += s.tokens.output;
    const p = projects.get(s.project) ?? { ms: 0, sessions: 0 };
    p.ms += sMs;
    p.sessions++;
    projects.set(s.project, p);
    for (const [k, v] of Object.entries(s.tools)) {
      add(tools, k, v);
      if (!HIDDEN_TOOLS.has(k)) add(toolLabels, toolLabel(k), v);
    }
    for (const [k, v] of Object.entries(s.commands)) add(commands, k, v);
    for (const [k, v] of Object.entries(s.files)) add(files, k, v);
    for (const [k, v] of Object.entries(s.models)) add(models, modelLabel(k), v);
    for (const t of s.activity) {
      const d = new Date(t);
      days.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
      byHour[d.getHours()]++;
    }
    if (!biggest || sMs > biggest.ms) biggest = { s, ms: sMs };
  }

  const languages = new Map<string, number>();
  for (const [path, edits] of files) {
    const lang = LANGUAGES[extOf(path)];
    if (lang) add(languages, lang, edits);
  }
  const events = byHour.reduce((a, b) => a + b, 0);
  const toolCalls = [...tools.entries()].filter(([k]) => !HIDDEN_TOOLS.has(k)).reduce((a, [, v]) => a + v, 0);
  const hours = (m: number) => m / 3_600_000;

  return {
    sessions: sessions.length,
    localSessions: sessions.filter((s) => s.source === "local").length,
    cloudSessions: sessions.filter((s) => s.source === "cloud").length,
    projects: [...projects.entries()]
      .map(([name, p]) => ({ name, hours: hours(p.ms), sessions: p.sessions }))
      .sort((a, b) => b.hours - a.hours)
      .slice(0, 4),
    projectCount: projects.size,
    hours: hours(ms),
    activeDays: days.size,
    prompts,
    toolCalls,
    tools: top(toolLabels, 6),
    commands: top(commands, 5),
    filesTouched: files.size,
    linesWritten: lines,
    languages: top(languages, 4),
    tokens: { input, output, total: input + output },
    models: top(models, 4),
    byHour,
    lateNightPct: events ? Math.round(((byHour[0] + byHour[1] + byHour[2] + byHour[3] + byHour[4]) / events) * 100) : 0,
    biggestSession: biggest && {
      title: biggest.s.title ?? `A session in ${biggest.s.project}`,
      project: biggest.s.project,
      hours: hours(biggest.ms),
      prompts: biggest.s.prompts,
      toolCalls: Object.entries(biggest.s.tools).filter(([k]) => !HIDDEN_TOOLS.has(k)).reduce((a, [, v]) => a + v, 0),
    },
  };
}

export function computeMadeStats(artifacts: Artifact[], projects: ClaudeProject[], range: Range): MadeStats | null {
  const arts = artifacts.filter((a) => inRange(a.createdAt, range));
  const projs = projects.filter((p) => inRange(p.createdAt, range)).sort((a, b) => b.createdAt - a.createdAt);
  if (arts.length === 0 && projs.length === 0) return null;
  const types = new Map<string, number>();
  for (const a of arts) add(types, ARTIFACT_TYPES[a.type] ?? "Other", 1);
  const viewed = [...arts].sort((a, b) => b.views - a.views)[0];
  return {
    artifacts: arts.length,
    byType: top(types, 4),
    mostViewed: viewed && viewed.views > 1 ? { title: viewed.title, views: viewed.views } : null,
    projects: projs.length,
    projectNames: projs.slice(0, 3).map((p) => p.name),
  };
}

/** "3h 20m", "45 min", "12 hours". */
export function durationLabel(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 10) {
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  return `${Math.round(hours)} hours`;
}

/** Claude Code keeps local session logs for 30 days by default (`cleanupPeriodDays`). */
export const CODE_WINDOW_DAYS = 30;
const DAY_MS = 86_400_000;

/** Sessions with any activity on or after `from`. */
export const sessionsSince = (sessions: CodeSession[], from: number) => sessions.filter((s) => s.end >= from);

/**
 * Active minutes per calendar day for the `days` days starting at local midnight of `from`.
 * Uses the same rule as total active time: gaps over 10 minutes are breaks, lone events get a minute.
 */
export function activeMinutesByDay(sessions: CodeSession[], from: number, days: number): number[] {
  const start = new Date(from);
  start.setHours(0, 0, 0, 0);
  const out = new Array(days).fill(0);
  const dayOf = (t: number) => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return Math.round((d.getTime() - start.getTime()) / DAY_MS);
  };
  const credit = (t: number, ms: number) => {
    const i = dayOf(t);
    if (i >= 0 && i < days) out[i] += ms / 60_000;
  };
  for (const s of sessions) {
    const a = s.activity;
    for (let i = 0; i < a.length; i++) {
      const gap = i + 1 < a.length ? a[i + 1] - a[i] : Infinity;
      // Work time between two events goes to the day of the earlier one.
      if (gap <= IDLE_GAP) credit(a[i], gap);
      else if (i === 0 || a[i] - a[i - 1] > IDLE_GAP) credit(a[i], MIN_BURST);
    }
  }
  return out.map((m) => Math.round(m));
}
