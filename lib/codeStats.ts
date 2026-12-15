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
  talk: TalkStats;
  /** Esc presses, declined actions and errors along the way. */
  friction: { interrupts: number; rejections: number; toolErrors: number; commandErrors: number; commandsRun: number };
  mostEditedFile: { name: string; project: string; edits: number; sessions: number } | null;
  /** Share of tool calls spent reading/searching, editing, running commands and on subagents (0–1). */
  toolMix: { read: number; edit: number; run: number; delegate: number };
}

/** How you write to Claude Code, from the prompt texts. */
export interface TalkStats {
  avgWords: number;
  longestWords: number;
  /** Short replies you sent again and again ("yes", "continue"), most-used first. */
  goTo: { text: string; count: number }[];
  /** Share of prompts that were short replies (four words or fewer). */
  shortShare: number;
  please: number;
  thanks: number;
  whys: number;
  /** Prompts reporting that something still doesn't work. */
  stillBroken: number;
  /** Prompts with a word or two in ALL CAPS. */
  caps: number;
}

const SHORT_REPLY_WORDS = 4;
const PLEASE = /\b(please|pls|plz)\b/i;
const THANKS = /\b(thanks|thank you|thx|ty)\b/i;
const WHY = /\bwhy\b/i;
const STILL_BROKEN = /\bstill (doesn'?t|does not|isn'?t|is not|not|broken|fail\w*|the same|happening|there|wrong)\b|\b(doesn'?t|does not|didn'?t|not|isn'?t) work(ing|s)?\b|\bsame (error|issue|problem)\b/i;
/** All-caps words that are names, not shouting. */
const ACRONYMS = new Set(["API", "APIS", "JSON", "HTML", "HTTP", "HTTPS", "CSS", "SQL", "URL", "URLS", "CLI", "SDK", "README", "TODO", "CORS", "UUID", "YAML", "TOML", "ASCII", "UTF", "NULL", "TRUE", "FALSE", "AWS", "GCP", "PDF", "PNG", "JPG", "SVG", "CSV", "XML", "UI", "UX", "AI", "LLM", "MCP", "PR", "PRS", "CI", "CD", "ID", "IDS", "OK", "DB", "OS", "VS", "JS", "TS", "JSX", "TSX", "NPM", "GPU", "CPU", "RAM", "SSH", "DNS", "IP", "ENV", "EOF", "MD", "TLDR", "ASAP", "FAQ", "OAUTH", "JWT", "REST", "CRUD", "SSR", "SPA", "PWA", "IOS", "MVP", "NOT"]);

/** True when a prompt shouts: an all-caps word of 4+ letters, or two caps words in a row, that aren't acronyms. */
function shouts(text: string): boolean {
  const words = text.split(/[^A-Za-z']+/).filter(Boolean);
  let run = 0;
  for (const w of words) {
    const caps = w.length >= 2 && w === w.toUpperCase() && /[A-Z]/.test(w) && !ACRONYMS.has(w.replace(/'/g, ""));
    if (!caps) { run = 0; continue; }
    run++;
    if (w.length >= 4 || run >= 2) return true;
  }
  return false;
}

const normalizeReply = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/g, " ").trim();

export function talkStats(prompts: string[]): TalkStats {
  const replies = new Map<string, number>();
  let words = 0, longest = 0, short = 0, please = 0, thanks = 0, whys = 0, stillBroken = 0, caps = 0;
  for (const p of prompts) {
    const n = p.split(/\s+/).filter(Boolean).length;
    words += n;
    longest = Math.max(longest, n);
    if (n <= SHORT_REPLY_WORDS) {
      short++;
      const r = normalizeReply(p);
      if (r && r.length <= 30) add(replies, r, 1);
    }
    if (PLEASE.test(p)) please++;
    if (THANKS.test(p)) thanks++;
    if (WHY.test(p)) whys++;
    if (STILL_BROKEN.test(p)) stillBroken++;
    if (shouts(p)) caps++;
  }
  return {
    avgWords: prompts.length ? Math.round(words / prompts.length) : 0,
    longestWords: longest,
    goTo: top(replies, 3).filter((r) => r.count >= 2).map((r) => ({ text: r.name, count: r.count })),
    shortShare: prompts.length ? short / prompts.length : 0,
    please, thanks, whys, stillBroken, caps,
  };
}

export interface CodePersona {
  name: string;
  emoji: string;
  blurb: string;
  /** The number behind the pick, e.g. "62% of your prompts were four words or fewer." */
  why?: string;
}

/** Your Claude Code persona: whichever trait stands out most against its threshold. */
export function codePersona(c: CodeStats): CodePersona {
  const avgSessionHours = c.sessions ? c.hours / c.sessions : 0;
  const stops = c.friction.interrupts + c.friction.rejections;
  const pushback = c.prompts ? stops / c.prompts : 0;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const candidates: [number, CodePersona][] = [
    [c.lateNightPct / 25, { name: "The Night Shift Shipper", emoji: "🌙", blurb: "Your best ideas show up after midnight, and so do you.", why: `${c.lateNightPct}% of your activity came after midnight.` }],
    [c.toolMix.delegate / 0.06, { name: "The Delegator", emoji: "🧑‍✈️", blurb: "Why do it yourself when Claude can send out a whole team?", why: `${pct(c.toolMix.delegate)} of Claude’s tool calls sent out subagents.` }],
    [c.toolMix.read / 0.5, { name: "The Explorer", emoji: "🧭", blurb: "You read the map before you move: lots of reading and searching.", why: `${pct(c.toolMix.read)} of Claude’s tool calls were reading and searching.` }],
    [c.toolMix.edit / 0.35, { name: "The Refactorer", emoji: "🛠️", blurb: "Always reshaping something. Your files never stay the same for long.", why: `${pct(c.toolMix.edit)} of Claude’s tool calls were edits.` }],
    [c.toolMix.run / 0.45, { name: "The Operator", emoji: "💻", blurb: "Terminal first: builds, tests and git, over and over.", why: `${pct(c.toolMix.run)} of Claude’s tool calls were terminal commands.` }],
    [avgSessionHours / 1.5, { name: "The Marathoner", emoji: "🏃", blurb: "Long sessions and deep focus. Breaks are for other people.", why: `Your sessions averaged ${durationLabel(avgSessionHours)}.` }],
    [pushback / 0.08, { name: "The Backseat Driver", emoji: "🚗", blurb: "You know exactly what you want, and you’ll hit Esc to get it.", why: `You stopped Claude or told it no ${stops} times.` }],
    [c.talk.shortShare / 0.35, { name: "The Yes-Sayer", emoji: "✅", blurb: "“yes”, “continue”, “do it”. You trust the process.", why: `${pct(c.talk.shortShare)} of your prompts were four words or fewer.` }],
  ];
  const [score, best] = candidates.reduce((a, b) => (b[0] > a[0] ? b : a));
  return score >= 1 ? best : { name: "The Builder", emoji: "🧱", blurb: "Steady, hands-on building, with a bit of everything." };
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
  const fileSessions = new Map<string, number>();
  const fileProject = new Map<string, string>();
  const promptTexts: string[] = [];
  const friction = { interrupts: 0, rejections: 0, toolErrors: 0, commandErrors: 0, commandsRun: 0 };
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
    for (const [k, v] of Object.entries(s.files)) {
      add(files, k, v);
      add(fileSessions, k, 1);
      fileProject.set(k, s.project);
    }
    promptTexts.push(...(s.promptTexts ?? []));
    friction.interrupts += s.interrupts ?? 0;
    friction.rejections += s.rejections ?? 0;
    friction.toolErrors += s.toolErrors ?? 0;
    friction.commandErrors += s.commandErrors ?? 0;
    friction.commandsRun += (s.tools.Bash ?? 0) + (s.tools.PowerShell ?? 0);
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
  const share = (...names: string[]) => (toolCalls ? names.reduce((a, n) => a + (tools.get(n) ?? 0), 0) / toolCalls : 0);
  const [topFile] = top(files, 1);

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
    talk: talkStats(promptTexts),
    friction,
    mostEditedFile: topFile && topFile.count >= 2
      ? { name: topFile.name.split(/[\\/]/).pop() ?? topFile.name, project: fileProject.get(topFile.name) ?? "", edits: topFile.count, sessions: fileSessions.get(topFile.name) ?? 1 }
      : null,
    toolMix: {
      read: share("Read", "Grep", "Glob", "WebFetch", "WebSearch"),
      edit: share("Edit", "MultiEdit", "Write", "NotebookEdit"),
      run: share("Bash", "PowerShell"),
      delegate: share("Agent", "Task"),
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
