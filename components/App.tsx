"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildCards } from "./story/cards";
import { Story } from "./story/Story";
import { ShareCard } from "./ShareCard";
import { UnlockCard, UnlockDialog } from "./Unlock";
import { demoBundle } from "@/lib/demo";
import { computeCodeStats, computeMadeStats } from "@/lib/codeStats";
import { emptyBundle, mergeBundles, type ParsedBundle } from "@/lib/parsers";
import { filesFromDrop, filesFromFolderInput } from "./collectFiles";
import type { Narrative } from "@/lib/narrative";
import { PROVIDER_LABEL, type NormalizedConversation, type Provider } from "@/lib/parsers/types";
import { availableYears, computeStats, type Range } from "@/lib/stats";
import { fmt } from "@/lib/format";
import type { ManifestInfo, WorkerResponse } from "@/lib/parse.worker";

type Stage = "landing" | "parsing" | "ready" | "story";

export default function App() {
  const [stage, setStage] = useState<Stage>("landing");
  const [data, setData] = useState<ParsedBundle>(emptyBundle);
  const conversations = data.conversations;
  const [isDemo, setIsDemo] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [manifest, setManifest] = useState<ManifestInfo | null>(null);
  const [range, setRange] = useState<Range>({ kind: "all" });
  const [narrative, setNarrative] = useState<Narrative | null>(null);
  const [unlockOpen, setUnlockOpen] = useState(false);
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => () => workerRef.current?.terminate(), []);

  const years = useMemo(() => availableYears(conversations), [conversations]);
  const stats = useMemo(
    () => (conversations.length ? computeStats(conversations, range) : null),
    [conversations, range],
  );
  const codeStats = useMemo(() => computeCodeStats(data.codeSessions, range), [data.codeSessions, range]);
  const madeStats = useMemo(() => computeMadeStats(data.artifacts, data.projects, range), [data.artifacts, data.projects, range]);

  const loaded = (bundle: ParsedBundle, demo: boolean) => {
    setData(bundle);
    setIsDemo(demo);
    setNarrative(null);
    if (bundle.conversations.length === 0) {
      // Claude Code history or artifacts on their own: keep them and wait for the conversations.
      setStage("landing");
      return;
    }
    const ys = availableYears(bundle.conversations);
    const thisYear = new Date().getFullYear();
    setRange(ys.some((y) => y.year === thisYear) ? { kind: "year", year: thisYear } : ys[0] ? { kind: "year", year: ys[0].year } : { kind: "all" });
    setStage("ready");
  };

  const handleFiles = (files: File[]) => {
    if (files.length === 0) {
      setErrors(["No files we can use there. Drop your export ZIPs, or your Claude Code projects folder."]);
      return;
    }
    // New drops add to what's loaded (e.g. the Claude Code folder after the conversations ZIP).
    const base = isDemo ? emptyBundle() : data;
    const returnTo: Stage = stage === "ready" ? "ready" : "landing";
    setErrors([]);
    setManifest(null);
    setStage("parsing");
    workerRef.current?.terminate();
    const worker = new Worker(new URL("../lib/parse.worker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      worker.terminate();
      if (e.data.ok) {
        setErrors(e.data.errors);
        loaded(mergeBundles(base, e.data.bundle), false);
      } else {
        setErrors(e.data.manifest ? [] : [e.data.error]);
        setManifest(e.data.manifest ?? null);
        setStage(returnTo);
      }
    };
    worker.onerror = () => {
      worker.terminate();
      setErrors(["Your browser couldn't read that file. Try a desktop browser, or upload just conversations.json."]);
      setStage(returnTo);
    };
    worker.postMessage({ files });
  };

  const restart = () => {
    setData(emptyBundle());
    setNarrative(null);
    setErrors([]);
    setManifest(null);
    setStage("landing");
  };

  const cards = useMemo(() => {
    if (!stats) return [];
    return buildCards({
      stats,
      code: codeStats,
      made: madeStats,
      narrative,
      isDemo,
      unlockSlot: <UnlockCard onOpen={() => setUnlockOpen(true)} />,
      summarySlot: <ShareCard stats={stats} code={codeStats} narrative={narrative} onRestart={restart} />,
    });
  }, [stats, codeStats, madeStats, narrative, isDemo]);

  const startAt = narrative ? Math.max(0, cards.findIndex((c) => c.id === "ai-themes")) : 0;

  if (stage === "story" && stats) {
    return (
      <>
        <Story key={narrative ? "with-ai" : "base"} cards={cards} startAt={startAt} onExit={() => setStage("ready")} />
        {unlockOpen && (
          <UnlockDialog
            conversations={conversations}
            range={range}
            stats={stats}
            onClose={() => setUnlockOpen(false)}
            onUnlocked={(n) => { setNarrative(n); setUnlockOpen(false); }}
          />
        )}
      </>
    );
  }

  return (
    <main className="relative flex flex-1 flex-col items-center overflow-hidden px-5 pb-16 pt-14">
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden>
        <div className="blob" style={{ background: "#7c3aed", width: 520, height: 520, top: -200, left: -160, opacity: 0.45 }} />
        <div className="blob" style={{ background: "#db2777", width: 460, height: 460, top: 120, right: -200, opacity: 0.35, animationDelay: "-6s" }} />
      </div>

      <header className="max-w-2xl text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.25em] text-white/60">AI Wrapped</p>
        <h1 className="mt-3 text-5xl font-black leading-[0.95] tracking-tight sm:text-7xl">
          Your year with AI,{" "}
          <span className="bg-gradient-to-r from-violet-400 via-pink-400 to-orange-300 bg-clip-text text-transparent">wrapped.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-lg text-lg text-white/75">
          Drop in your ChatGPT or Claude data export and get your stats, habits, top topics and AI personality as a story.
        </p>
      </header>

      {stage === "ready" && stats ? (
        <ReadyPanel
          years={years}
          range={range}
          setRange={(r) => { setRange(r); setNarrative(null); }}
          conversations={conversations}
          data={data}
          onAddFiles={handleFiles}
          errors={errors}
          isDemo={isDemo}
          onPlay={() => setStage("story")}
          onRestart={restart}
        />
      ) : (
        <>
          <Dropzone onFiles={handleFiles} parsing={stage === "parsing"} />
          {stage !== "parsing" && !isDemo && data.conversations.length === 0 && extrasSummary(data) && (
            <div className="mt-4 w-full max-w-xl rounded-2xl border border-emerald-300/40 bg-emerald-400/10 p-4 text-sm text-emerald-50" role="status">
              <p className="font-semibold">✓ Got {extrasSummary(data)}.</p>
              <p className="mt-1 text-emerald-100/80">Now drop your conversations ZIP too, and your Wrapped will be ready.</p>
            </div>
          )}
          {manifest && <ManifestPanel manifest={manifest} />}
          {errors.length > 0 && (
            <div className="mt-4 w-full max-w-xl rounded-2xl border border-rose-400/40 bg-rose-500/10 p-4 text-sm text-rose-100" role="alert">
              {errors.map((e) => <p key={e}>{e}</p>)}
            </div>
          )}
          <button type="button" onClick={() => loaded(demoBundle(), true)}
            className="mt-4 text-sm font-semibold text-white/70 underline decoration-white/30 underline-offset-4 hover:text-white">
            No export yet? Try it with demo data →
          </button>
          <HowTo />
        </>
      )}

      <footer className="mt-16 max-w-xl text-center text-xs leading-relaxed text-white/45">
        🔒 Everything runs in your browser. Your export is never uploaded, and this site has no server that could store it.
        The optional “AI insights” step uses your own ChatGPT or Claude account. The “top %” stat is an estimate from a modeled usage curve.
      </footer>
    </main>
  );
}

function ManifestPanel({ manifest }: { manifest: ManifestInfo }) {
  return (
    <div className="mt-4 w-full max-w-xl rounded-2xl border border-sky-300/40 bg-sky-400/10 p-5 text-sm text-sky-50" role="status">
      <p className="font-semibold">Almost there! That file is your export&apos;s download list, not your data.</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sky-100/85">
        <li>Click each button to download that file (you need to be signed in to Claude in this browser). Conversations is the one that matters most.</li>
        <li>Drop the ZIPs into the box above, all at once or one by one. No need to unzip them.</li>
      </ol>
      <div className="mt-4 flex flex-wrap gap-2">
        {manifest.downloads.map((d) => (
          <a key={d.url} href={d.url} target="_blank" rel="noopener noreferrer"
            className="rounded-full bg-white px-5 py-2.5 font-bold text-black hover:bg-white/90">
            ⬇ Download {d.filename}
          </a>
        ))}
      </div>
      <p className="mt-3 text-xs text-sky-100/60">
        {manifest.expired
          ? "These links have expired (they last 24 hours). Request a new export from Claude's Settings → Privacy."
          : "The links expire 24 hours after the export was created and may only work once, so save the file when it downloads."}
      </p>
    </div>
  );
}

function Dropzone({ onFiles, parsing }: { onFiles: (f: File[]) => void; parsing: boolean }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); void filesFromDrop(e.dataTransfer).then(onFiles); }}
      className={`mt-10 flex w-full max-w-xl flex-col items-center rounded-3xl border-2 border-dashed p-10 text-center transition ${
        over ? "border-pink-300 bg-pink-400/10" : "border-white/25 bg-white/[0.04]"
      }`}
    >
      {parsing ? (
        <>
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-white" />
          <p className="mt-4 font-semibold">Reading your chats…</p>
          <p className="text-sm text-white/60">Big exports can take a few seconds. Nothing leaves your device.</p>
        </>
      ) : (
        <>
          <p className="text-4xl">📦</p>
          <p className="mt-3 text-lg font-bold">Drop your export ZIP here</p>
          <p className="text-sm text-white/60">ChatGPT or Claude. Drop several at once to combine them.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => input.current?.click()}
              className="rounded-full bg-white px-6 py-3 font-bold text-black hover:bg-white/90">
              Choose files
            </button>
            <FolderButton onFiles={onFiles} className="rounded-full border border-white/30 px-5 py-3 font-semibold text-white/90 hover:bg-white/10" />
          </div>
          <p className="mt-4 max-w-sm text-xs leading-relaxed text-white/50">
            Use Claude Code? Add your <code className="text-white/70">.claude/projects</code> folder too
            (on Windows: <code className="text-white/70">C:\Users\<i>you</i>\.claude\projects</code>) for a Claude Code chapter.
            Each computer keeps its own, so if you code on several, zip that folder on each one and drop the ZIPs here too.
          </p>
          <input ref={input} type="file" accept=".zip,.json,.jsonl,application/zip,application/json" multiple className="hidden"
            onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
        </>
      )}
    </div>
  );
}

const STEPS: Record<Provider, { url: string; steps: string[] }> = {
  chatgpt: {
    url: "https://chatgpt.com/",
    steps: [
      "Open chatgpt.com and click your profile picture → Settings.",
      "Go to Data controls → Export data → Export, then confirm.",
      "Check your email for the download link (it can take a few minutes, and the link expires in about 24 hours).",
      "Download the ZIP and drop it above. No need to unzip it.",
    ],
  },
  claude: {
    url: "https://claude.ai/",
    steps: [
      "Open claude.ai and click your initials (bottom-left) → Settings.",
      "Go to Privacy → Export data.",
      "Check your email for the download link (it expires, so grab it soon).",
      "The email links to a download list (a .json manifest). Drop it here and we'll give you the download links, then drop the ZIPs (conversations, claude_code_cloud, frames, projects) above.",
    ],
  },
};

function HowTo() {
  const [tab, setTab] = useState<Provider>("chatgpt");
  return (
    <section className="mt-14 w-full max-w-xl">
      <h2 className="text-center text-sm font-semibold uppercase tracking-[0.2em] text-white/60">How to get your export</h2>
      <div className="mt-4 flex justify-center gap-2" role="tablist">
        {(Object.keys(STEPS) as Provider[]).map((p) => (
          <button key={p} type="button" role="tab" aria-selected={tab === p} onClick={() => setTab(p)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === p ? "bg-white text-black" : "bg-white/10 text-white/80 hover:bg-white/20"}`}>
            {PROVIDER_LABEL[p]}
          </button>
        ))}
      </div>
      <ol className="mt-5 space-y-3" role="tabpanel">
        {STEPS[tab].steps.map((s, i) => (
          <li key={i} className="flex gap-3 rounded-2xl bg-white/[0.05] p-4 text-sm text-white/85">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-bold">{i + 1}</span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ReadyPanel({
  years, range, setRange, conversations, data, onAddFiles, errors, isDemo, onPlay, onRestart,
}: {
  years: { year: number; count: number }[];
  range: Range;
  setRange: (r: Range) => void;
  conversations: NormalizedConversation[];
  data: ParsedBundle;
  onAddFiles: (files: File[]) => void;
  errors: string[];
  isDemo: boolean;
  onPlay: () => void;
  onRestart: () => void;
}) {
  const providers = [...new Set(conversations.map((c) => c.provider))].map((p) => PROVIDER_LABEL[p]).join(" + ");
  const total = years.reduce((a, y) => a + y.count, 0);
  const options: { label: string; sub: string; r: Range }[] = [
    ...years.map((y) => ({ label: String(y.year), sub: `${fmt(y.count)} msgs`, r: { kind: "year", year: y.year } as Range })),
    { label: "All time", sub: `${fmt(total)} msgs`, r: { kind: "all" } },
  ];
  const same = (a: Range, b: Range) => a.kind === b.kind && (a.kind === "all" || (b.kind === "year" && a.year === b.year));

  return (
    <div className="mt-10 w-full max-w-xl rounded-3xl border border-white/15 bg-white/[0.05] p-7 text-center backdrop-blur">
      <p className="text-4xl">🎁</p>
      <p className="mt-2 text-xl font-bold">
        {isDemo ? "Demo loaded: " : "Found "}{fmt(conversations.length)} conversations from {providers}
      </p>
      {extrasSummary(data) && <p className="mt-1 text-sm text-white/70">plus {extrasSummary(data)}</p>}
      {errors.length > 0 && <p className="mt-1 text-xs text-amber-200">{errors.join(" ")}</p>}
      <p className="mt-5 text-sm font-semibold uppercase tracking-wider text-white/60">Wrap up</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {options.map((o) => (
          <button key={o.label} type="button" onClick={() => setRange(o.r)} aria-pressed={same(range, o.r)}
            className={`rounded-2xl px-4 py-2 text-left ${same(range, o.r) ? "bg-white text-black" : "bg-white/10 hover:bg-white/20"}`}>
            <span className="block font-bold">{o.label}</span>
            <span className={`block text-xs ${same(range, o.r) ? "text-black/60" : "text-white/60"}`}>{o.sub}</span>
          </button>
        ))}
      </div>
      <button type="button" onClick={onPlay}
        className="mt-7 w-full rounded-full bg-gradient-to-r from-violet-500 via-pink-500 to-orange-400 px-6 py-4 text-lg font-black shadow-lg shadow-pink-900/40 hover:brightness-110">
        ▶ Play my Wrapped
      </button>
      {!isDemo && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
          {data.codeSessions.every((s) => s.source !== "local") && (
            <FolderButton onFiles={onAddFiles} label="＋ Add Claude Code history" className="font-semibold text-white/80 underline decoration-white/30 underline-offset-4 hover:text-white" />
          )}
          <AddFilesButton onFiles={onAddFiles} />
        </div>
      )}
      <button type="button" onClick={onRestart} className="mt-3 text-sm text-white/60 hover:text-white">Start over with different files</button>
    </div>
  );
}

/** "13 Claude Code sessions, 44 artifacts and 14 Projects", or "" when there's nothing extra. */
function extrasSummary(d: ParsedBundle): string {
  const parts = [
    d.codeSessions.length && `${fmt(d.codeSessions.length)} Claude Code session${d.codeSessions.length === 1 ? "" : "s"}`,
    d.artifacts.length && `${fmt(d.artifacts.length)} artifact${d.artifacts.length === 1 ? "" : "s"}`,
    d.projects.length && `${fmt(d.projects.length)} Project${d.projects.length === 1 ? "" : "s"}`,
  ].filter(Boolean) as string[];
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : (parts[0] ?? "");
}

/** Opens a folder picker and passes on the Claude Code session logs inside. */
function FolderButton({ onFiles, className, label = "Choose Claude Code folder" }: { onFiles: (f: File[]) => void; className: string; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" onClick={() => input.current?.click()} className={className}>{label}</button>
      <input
        ref={(el) => {
          input.current = el;
          el?.setAttribute("webkitdirectory", "");
        }}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => { onFiles(filesFromFolderInput(e.target.files)); e.target.value = ""; }}
      />
    </>
  );
}

function AddFilesButton({ onFiles }: { onFiles: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" onClick={() => input.current?.click()}
        className="font-semibold text-white/80 underline decoration-white/30 underline-offset-4 hover:text-white">
        ＋ Add more export files
      </button>
      <input ref={input} type="file" accept=".zip,.json,.jsonl,application/zip,application/json" multiple className="hidden"
        onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
    </>
  );
}
