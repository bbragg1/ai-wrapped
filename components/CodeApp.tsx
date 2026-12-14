"use client";

import { useMemo, useState } from "react";
import { buildCodeCards } from "./story/codeCards";
import { Story } from "./story/Story";
import { CodeShareCard } from "./CodeShareCard";
import { AddFilesButton, Dropzone, FolderButton } from "./Dropzone";
import { ManifestPanel } from "./ManifestPanel";
import { useParseWorker } from "./useParseWorker";
import { activeMinutesByDay, CODE_WINDOW_DAYS, computeCodeStats, sessionsSince } from "@/lib/codeStats";
import { demoCodeSessions } from "@/lib/demo";
import { fmt } from "@/lib/format";
import type { CodeSession } from "@/lib/parsers";
import type { ManifestInfo } from "@/lib/parse.worker";

type Stage = "landing" | "parsing" | "ready" | "story";

const CODE_DOWNLOADS = /^claude_code/i;

/** Local midnight at the start of the window: today plus the 29 days before it. */
function windowStart(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - (CODE_WINDOW_DAYS - 1));
  return d.getTime();
}

const dedupe = (list: CodeSession[]) => [...new Map(list.map((s) => [s.id, s])).values()];

export default function CodeApp() {
  const [stage, setStage] = useState<Stage>("landing");
  const [sessions, setSessions] = useState<CodeSession[]>([]);
  const [from, setFrom] = useState(0);
  const [isDemo, setIsDemo] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [manifest, setManifest] = useState<ManifestInfo | null>(null);
  const parse = useParseWorker();

  const recent = useMemo(() => (from ? sessionsSince(sessions, from) : []), [sessions, from]);
  const stats = useMemo(() => computeCodeStats(recent, { kind: "all" }), [recent]);
  const daily = useMemo(() => (from ? activeMinutesByDay(recent, from, CODE_WINDOW_DAYS) : []), [recent, from]);

  const loaded = (all: CodeSession[], demo: boolean) => {
    const start = windowStart(Date.now());
    const inWindow = sessionsSince(all, start);
    setSessions(all);
    setFrom(start);
    setIsDemo(demo);
    if (inWindow.length > 0) {
      setNotice(null);
      setStage("ready");
    } else {
      setNotice(
        all.length > 0
          ? `Found ${fmt(all.length)} Claude Code ${all.length === 1 ? "session" : "sessions"}, but none from the last ${CODE_WINDOW_DAYS} days.`
          : null,
      );
      setStage("landing");
    }
  };

  const handleFiles = (files: File[]) => {
    if (files.length === 0) {
      setErrors(["No Claude Code session logs there. Pick your .claude folder, or the projects folder inside it."]);
      return;
    }
    const base = isDemo ? [] : sessions;
    const returnTo: Stage = stage === "ready" ? "ready" : "landing";
    setErrors([]);
    setManifest(null);
    setStage("parsing");
    parse(files, (res) => {
      if (res.ok) {
        if (res.bundle.codeSessions.length === 0) {
          setErrors([...res.errors, "No Claude Code sessions in those files. For your chats, use the main AI Wrapped page."]);
          setStage(returnTo);
          return;
        }
        setErrors(res.errors);
        loaded(dedupe([...base, ...res.bundle.codeSessions]), false);
      } else {
        setErrors(res.manifest ? [] : [res.error]);
        setManifest(res.manifest ?? null);
        setStage(returnTo);
      }
    });
  };

  const restart = () => {
    setSessions([]);
    setFrom(0);
    setErrors([]);
    setNotice(null);
    setManifest(null);
    setStage("landing");
  };

  const playDemo = () => {
    const start = windowStart(Date.now());
    loaded(demoCodeSessions(start, Date.now()), true);
  };

  const cards = useMemo(() => {
    if (!stats || !from) return [];
    const to = new Date(from);
    to.setDate(to.getDate() + CODE_WINDOW_DAYS - 1);
    return buildCodeCards({
      stats,
      from,
      daily,
      isDemo,
      summarySlot: <CodeShareCard stats={stats} from={from} to={to.getTime()} onRestart={restart} />,
    });
  }, [stats, from, daily, isDemo]);

  if (stage === "story" && stats) {
    return <Story cards={cards} onExit={() => setStage("ready")} />;
  }

  return (
    <main className="relative flex flex-1 flex-col items-center overflow-hidden px-5 pb-16 pt-14">
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden>
        <div className="blob" style={{ background: "#0d9488", width: 520, height: 520, top: -200, left: -160, opacity: 0.4 }} />
        <div className="blob" style={{ background: "#2563eb", width: 460, height: 460, top: 120, right: -200, opacity: 0.35, animationDelay: "-6s" }} />
      </div>

      <header className="max-w-2xl text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.25em] text-white/60">Claude Code Wrapped</p>
        <h1 className="mt-3 text-5xl font-black leading-[0.95] tracking-tight sm:text-7xl">
          Your month with Claude Code,{" "}
          <span className="bg-gradient-to-r from-teal-300 via-sky-400 to-violet-400 bg-clip-text text-transparent">wrapped.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-lg text-lg text-white/75">
          Drop in your Claude Code history and see your last {CODE_WINDOW_DAYS} days: time spent, projects, lines written, your toolbelt and more.
        </p>
      </header>

      {stage === "ready" && stats ? (
        <div className="mt-10 w-full max-w-xl rounded-3xl border border-white/15 bg-white/[0.05] p-7 text-center backdrop-blur">
          <p className="text-4xl">🛠️</p>
          <p className="mt-2 text-xl font-bold">
            {isDemo ? "Demo loaded: " : "Found "}{fmt(stats.sessions)} {stats.sessions === 1 ? "session" : "sessions"} across {fmt(stats.projectCount)} {stats.projectCount === 1 ? "project" : "projects"}
          </p>
          <p className="mt-1 text-sm text-white/70">from the last {CODE_WINDOW_DAYS} days</p>
          {errors.length > 0 && <p className="mt-1 text-xs text-amber-200">{errors.join(" ")}</p>}
          <button type="button" onClick={() => setStage("story")}
            className="mt-7 w-full rounded-full bg-gradient-to-r from-teal-500 via-sky-500 to-violet-500 px-6 py-4 text-lg font-black shadow-lg shadow-sky-900/40 hover:brightness-110">
            ▶ Play my Claude Code Wrapped
          </button>
          {!isDemo && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
              <FolderButton onFiles={handleFiles} label="＋ Add another folder"
                className="font-semibold text-white/80 underline decoration-white/30 underline-offset-4 hover:text-white" />
              <AddFilesButton onFiles={handleFiles} label="＋ Add ZIPs from other computers" />
            </div>
          )}
          <button type="button" onClick={restart} className="mt-3 text-sm text-white/60 hover:text-white">Start over</button>
        </div>
      ) : (
        <>
          <Dropzone
            onFiles={handleFiles}
            parsing={stage === "parsing"}
            parsingText="Reading your sessions…"
            icon="🛠️"
            title="Drop your .claude folder here"
            subtitle="Or the projects folder inside it, or ZIPs of it from your other computers."
            folderButton="Choose folder"
            hint={
              <>
                Find it at <code className="text-white/70">C:\Users\<i>you</i>\.claude</code> on Windows,
                or <code className="text-white/70">~/.claude</code> on Mac and Linux
                (in the Mac file picker, press <kbd className="text-white/70">⌘ ⇧ .</kbd> to show hidden folders).
                Only the session logs inside are read, and only counts are kept.
              </>
            }
          />
          {notice && (
            <div className="mt-4 w-full max-w-xl rounded-2xl border border-amber-300/40 bg-amber-400/10 p-4 text-sm text-amber-50" role="status">
              <p className="font-semibold">{notice}</p>
              <p className="mt-1 text-amber-100/80">Older sessions are outside the window. Add history from a computer you’ve used more recently.</p>
            </div>
          )}
          {manifest && <ManifestPanel manifest={manifest} only={CODE_DOWNLOADS} />}
          {errors.length > 0 && (
            <div className="mt-4 w-full max-w-xl rounded-2xl border border-rose-400/40 bg-rose-500/10 p-4 text-sm text-rose-100" role="alert">
              {errors.map((e) => <p key={e}>{e}</p>)}
            </div>
          )}
          <button type="button" onClick={playDemo}
            className="mt-4 text-sm font-semibold text-white/70 underline decoration-white/30 underline-offset-4 hover:text-white">
            Try it with demo data →
          </button>
          <WhyThirtyDays />
        </>
      )}

      <a href="../" className="mt-8 text-sm text-white/55 underline decoration-white/20 underline-offset-4 hover:text-white">
        ← Back to AI Wrapped
      </a>

      <footer className="mt-10 max-w-xl text-center text-xs leading-relaxed text-white/45">
        🔒 Everything runs in your browser. Your files are never uploaded, and this site has no server that could store them.
      </footer>
    </main>
  );
}

function WhyThirtyDays() {
  return (
    <section className="mt-14 w-full max-w-xl space-y-3 text-sm text-white/80">
      <h2 className="text-center text-sm font-semibold uppercase tracking-[0.2em] text-white/60">Good to know</h2>
      <div className="rounded-2xl bg-white/[0.05] p-4">
        <p className="font-semibold text-white">Why only {CODE_WINDOW_DAYS} days?</p>
        <p className="mt-1">
          Claude Code keeps session history on your computer and deletes sessions that haven’t been active for {CODE_WINDOW_DAYS} days.
          To keep more for next time, add <code className="text-white">&quot;cleanupPeriodDays&quot;: 365</code> to <code className="text-white">~/.claude/settings.json</code>.
        </p>
      </div>
      <div className="rounded-2xl bg-white/[0.05] p-4">
        <p className="font-semibold text-white">Code on more than one computer?</p>
        <p className="mt-1">
          Each computer keeps its own history, and it isn’t synced to your account. Zip the <code className="text-white">.claude/projects</code> folder
          on each one and drop the ZIPs here together. Sessions from Claude Code on the web come in the <code className="text-white">claude_code_cloud</code> ZIP of your claude.ai data export.
        </p>
      </div>
    </section>
  );
}
