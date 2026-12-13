"use client";

import { useMemo, useState } from "react";
import { buildNarrativePrompt, parseNarrative, type Narrative } from "@/lib/narrative";
import type { NormalizedConversation } from "@/lib/parsers/types";
import type { Range, WrappedStats } from "@/lib/stats";
import { Big, Fine, Kicker, Reveal, Sub } from "./story/primitives";

/** CTA card inside the story; opens the copy/paste flow. */
export function UnlockCard({ onOpen }: { onOpen: () => void }) {
  return (
    <>
      <Reveal><Kicker>Bonus round</Kicker></Reveal>
      <Reveal step={1}><Big>Want the juicy stuff?</Big></Reveal>
      <Reveal step={2}>
        <Sub>Unlock AI-written cards: your real themes, funniest prompt, an obsession, a roast and a compliment.</Sub>
      </Reveal>
      <Reveal step={3}>
        <button type="button" onClick={onOpen}
          className="mt-2 rounded-full bg-white px-6 py-3 text-base font-bold text-black hover:bg-white/90">
          ✨ Unlock AI insights
        </button>
      </Reveal>
      <Reveal step={3.5}><Fine>Free. It uses your own ChatGPT or Claude, so nothing is sent to us.</Fine></Reveal>
    </>
  );
}

export function UnlockDialog({
  conversations,
  range,
  stats,
  onClose,
  onUnlocked,
}: {
  conversations: NormalizedConversation[];
  range: Range;
  stats: WrappedStats;
  onClose: () => void;
  onUnlocked: (n: Narrative) => void;
}) {
  const { prompt, sampledConversations, totalConversations } = useMemo(
    () => buildNarrativePrompt(conversations, range, stats),
    [conversations, range, stats],
  );
  const [copied, setCopied] = useState(false);
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string | null>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
    } catch {
      setError("Couldn't access the clipboard. Use “Download as .txt” instead.");
    }
  };
  const downloadTxt = () => {
    const url = URL.createObjectURL(new Blob([prompt], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "ai-wrapped-prompt.txt";
    a.click();
    URL.revokeObjectURL(url);
  };
  const submit = () => {
    const res = parseNarrative(reply);
    if (res.ok) onUnlocked(res.narrative);
    else setError(res.error);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur" role="dialog" aria-modal aria-labelledby="unlock-title">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/15 bg-[#14111f] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <h2 id="unlock-title" className="text-2xl font-black">Unlock AI insights</h2>
          <button type="button" onClick={onClose} className="rounded-full px-2 text-white/60 hover:text-white" aria-label="Close">✕</button>
        </div>
        <p className="mt-2 text-sm text-white/70">
          We wrote a prompt that includes a sample of your own messages ({sampledConversations} of {totalConversations} chats).
          Paste it into your AI, then paste its answer back here. It stays between you and your AI.
        </p>

        <ol className="mt-5 space-y-5">
          <li>
            <p className="font-bold">1. Copy the prompt</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={copy} className="rounded-full bg-white px-4 py-2 text-sm font-bold text-black hover:bg-white/90">
                {copied ? "✓ Copied" : "Copy prompt"}
              </button>
              <button type="button" onClick={downloadTxt} className="rounded-full border border-white/30 px-4 py-2 text-sm font-semibold hover:bg-white/10">
                Download as .txt
              </button>
            </div>
            <p className="mt-1 text-xs text-white/50">About {Math.round(prompt.length / 4 / 1000)}K tokens.</p>
          </li>
          <li>
            <p className="font-bold">2. Paste it into a new chat</p>
            <div className="mt-2 flex flex-wrap gap-2 text-sm">
              <a href="https://chatgpt.com/" target="_blank" rel="noreferrer" className="rounded-full border border-white/30 px-4 py-2 font-semibold hover:bg-white/10">Open ChatGPT ↗</a>
              <a href="https://claude.ai/new" target="_blank" rel="noreferrer" className="rounded-full border border-white/30 px-4 py-2 font-semibold hover:bg-white/10">Open Claude ↗</a>
            </div>
            <p className="mt-1 text-xs text-white/50">Tip: a temporary/incognito chat keeps it out of your history.</p>
          </li>
          <li>
            <p className="font-bold">3. Paste the whole reply here</p>
            <textarea
              value={reply}
              onChange={(e) => { setReply(e.target.value); setError(null); }}
              rows={6}
              placeholder='```json { "persona": … } ```'
              className="mt-2 w-full rounded-xl border border-white/15 bg-black/40 p-3 font-mono text-xs outline-none focus:border-white/50"
            />
            {error && <p className="mt-1 text-sm text-rose-300" role="alert">{error}</p>}
            <button type="button" onClick={submit} disabled={!reply.trim()}
              className="mt-2 w-full rounded-full bg-gradient-to-r from-violet-500 to-pink-500 px-4 py-3 font-bold disabled:opacity-40">
              Build my AI cards
            </button>
          </li>
        </ol>
      </div>
    </div>
  );
}
