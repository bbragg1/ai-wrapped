"use client";

import { useMemo, useState } from "react";
import { buildCards } from "./story/cards";
import { Story } from "./story/Story";
import { ShareCard } from "./ShareCard";
import { UnlockCard, UnlockDialog } from "./Unlock";
import { AddFilesButton, Dropzone } from "./Dropzone";
import { ManifestPanel } from "./ManifestPanel";
import { useParseWorker } from "./useParseWorker";
import { demoBundle } from "@/lib/demo";
import { computeMadeStats } from "@/lib/codeStats";
import { emptyBundle, mergeBundles, type ParsedBundle } from "@/lib/parsers";
import type { Narrative } from "@/lib/narrative";
import { PROVIDER_LABEL, type NormalizedConversation, type Provider } from "@/lib/parsers/types";
import { availableYears, computeStats, type Range } from "@/lib/stats";
import { fmt } from "@/lib/format";
import type { ManifestInfo } from "@/lib/parse.worker";

type Stage = "landing" | "parsing" | "ready" | "story";

/** Export files the main Wrapped uses (Claude Code has its own page). */
const MAIN_DOWNLOADS = /^(conversations|frames|projects)/i;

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
  const parse = useParseWorker();

  const years = useMemo(() => availableYears(conversations), [conversations]);
  const stats = useMemo(
    () => (conversations.length ? computeStats(conversations, range) : null),
    [conversations, range],
  );
  const madeStats = useMemo(() => computeMadeStats(data.artifacts, data.projects, range), [data.artifacts, data.projects, range]);

  const loaded = (bundle: ParsedBundle, demo: boolean) => {
    setData(bundle);
    setIsDemo(demo);
    setNarrative(null);
    if (bundle.conversations.length === 0) {
      // Artifacts or Projects on their own: keep them and wait for the conversations.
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
      setErrors(["No files we can use there. Drop the ZIPs from your ChatGPT or Claude data export."]);
      return;
    }
    // New drops add to what's loaded (e.g. the frames ZIP after the conversations ZIP).
    const base = isDemo ? emptyBundle() : data;
    const returnTo: Stage = stage === "ready" ? "ready" : "landing";
    setErrors([]);
    setManifest(null);
    setStage("parsing");
    parse(files, (res) => {
      if (res.ok) {
        setErrors(res.errors);
        loaded(mergeBundles(base, res.bundle), false);
      } else {
        setErrors(res.manifest ? [] : [res.error]);
        setManifest(res.manifest ?? null);
        setStage(returnTo);
      }
    });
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
      made: madeStats,
      narrative,
      isDemo,
      unlockSlot: <UnlockCard onOpen={() => setUnlockOpen(true)} />,
      summarySlot: <ShareCard stats={stats} narrative={narrative} onRestart={restart} />,
    });
  }, [stats, madeStats, narrative, isDemo]);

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

  const extras = extrasSummary(data);
  const onlyCode = data.conversations.length === 0 && !extras && data.codeSessions.length > 0;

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
          extras={extras}
          onAddFiles={handleFiles}
          errors={errors}
          isDemo={isDemo}
          onPlay={() => setStage("story")}
          onRestart={restart}
        />
      ) : (
        <>
          <Dropzone
            onFiles={handleFiles}
            parsing={stage === "parsing"}
            parsingText="Reading your chats…"
            icon="📦"
            title="Drop your export ZIP here"
            subtitle="ChatGPT or Claude. Drop several at once to combine them."
          />
          {stage !== "parsing" && !isDemo && data.conversations.length === 0 && extras && (
            <div className="mt-4 w-full max-w-xl rounded-2xl border border-emerald-300/40 bg-emerald-400/10 p-4 text-sm text-emerald-50" role="status">
              <p className="font-semibold">✓ Got {extras}.</p>
              <p className="mt-1 text-emerald-100/80">Now drop your conversations ZIP too, and your Wrapped will be ready.</p>
            </div>
          )}
          {stage !== "parsing" && onlyCode && (
            <div className="mt-4 w-full max-w-xl rounded-2xl border border-sky-300/40 bg-sky-400/10 p-4 text-sm text-sky-50" role="status">
              <p className="font-semibold">That’s Claude Code history.</p>
              <p className="mt-1 text-sky-100/80">
                It has its own Wrapped: <a href="claude-code/" className="font-semibold underline underline-offset-4">open Claude Code Wrapped →</a>
                {" "}For this page, drop your conversations ZIP.
              </p>
            </div>
          )}
          {manifest && <ManifestPanel manifest={manifest} only={MAIN_DOWNLOADS} />}
          {errors.length > 0 && (
            <div className="mt-4 w-full max-w-xl rounded-2xl border border-rose-400/40 bg-rose-500/10 p-4 text-sm text-rose-100" role="alert">
              {errors.map((e) => <p key={e}>{e}</p>)}
            </div>
          )}
          <button type="button" onClick={() => loaded(demoBundle(), true)}
            className="mt-4 text-sm font-semibold text-white/70 underline decoration-white/30 underline-offset-4 hover:text-white">
            No export yet? Try it with demo data →
          </button>
          <ClaudeCodeLink />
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

function ClaudeCodeLink() {
  return (
    <a href="claude-code/" className="mt-2 text-sm text-white/55 underline decoration-white/20 underline-offset-4 hover:text-white">
      Use Claude Code? See your last 30 days →
    </a>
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
      "The email links to a download list (a .json manifest). Drop it here and we'll give you the download links, then drop the conversations ZIP above (frames and projects add a bonus card).",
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
  years, range, setRange, conversations, extras, onAddFiles, errors, isDemo, onPlay, onRestart,
}: {
  years: { year: number; count: number }[];
  range: Range;
  setRange: (r: Range) => void;
  conversations: NormalizedConversation[];
  extras: string;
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
      {extras && <p className="mt-1 text-sm text-white/70">plus {extras}</p>}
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
        <p className="mt-4 text-sm">
          <AddFilesButton onFiles={onAddFiles} label="＋ Add more export files" />
        </p>
      )}
      <button type="button" onClick={onRestart} className="mt-3 text-sm text-white/60 hover:text-white">Start over with different files</button>
      <p className="mt-1"><ClaudeCodeLink /></p>
    </div>
  );
}

/** "44 artifacts and 14 Projects", or "" when there's nothing extra. */
function extrasSummary(d: ParsedBundle): string {
  const parts = [
    d.artifacts.length && `${fmt(d.artifacts.length)} artifact${d.artifacts.length === 1 ? "" : "s"}`,
    d.projects.length && `${fmt(d.projects.length)} Project${d.projects.length === 1 ? "" : "s"}`,
  ].filter(Boolean) as string[];
  return parts.join(" and ");
}
