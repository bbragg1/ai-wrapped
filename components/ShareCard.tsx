"use client";

import { toPng } from "html-to-image";
import { useRef, useState } from "react";
import type { Narrative } from "@/lib/narrative";
import type { WrappedStats } from "@/lib/stats";
import { FORMATS } from "./share/formats";
import { PALETTES } from "./share/palettes";
import { Kicker, Reveal } from "./story/primitives";

export { Mini } from "./share/formats";

/** Final card: a 9:16 summary image in a choice of layouts and colors, to download and post. */
export function ShareCard({ stats: s, narrative, onRestart }: { stats: WrappedStats; narrative: Narrative | null; onRestart: () => void }) {
  const [formatId, setFormatId] = useState(FORMATS[0].id);
  const [paletteId, setPaletteId] = useState(PALETTES[0].id);
  // After the AI unlock, both versions stay available: AI-enhanced (default) or the plain stats one.
  const [plain, setPlain] = useState(false);
  const enhanced = !!narrative && !plain;
  const format = FORMATS.find((f) => f.id === formatId) ?? FORMATS[0];
  const palette = PALETTES.find((p) => p.id === paletteId) ?? PALETTES[0];
  const slug = s.rangeLabel.replace(/\s+/g, "-").toLowerCase();
  const { ref, busy, save } = useSaveImage(`ai-wrapped-${slug}-${format.id}-${palette.id}${enhanced ? "-ai" : ""}.png`);

  return (
    <>
      <Reveal><Kicker>That’s a wrap</Kicker></Reveal>
      <Reveal step={0.5}>
        <div className="flex flex-col items-center gap-4 md:flex-row md:items-center md:justify-center md:gap-8" data-no-nav>
          <div className="share-preview w-full max-w-[300px] shrink-0">
            <div
              ref={ref}
              className="relative aspect-[9/16] w-full overflow-hidden rounded-2xl p-5 text-white"
              // A faint shadow keeps small white text legible over the lighter ends of the gradients.
              style={{ background: palette.background, textShadow: "0 1px 2px rgba(0,0,0,0.18)" }}
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/80">AI Wrapped · {s.rangeLabel}</p>
              {format.render({ s, narrative: enhanced ? narrative : null })}
              <p className="absolute bottom-3 left-5 right-5 text-[9px] text-white/75">*estimated · made with AI Wrapped</p>
            </div>
          </div>

          <div className="flex w-full max-w-[320px] flex-col gap-4 md:w-60">
            {narrative && (
              <div>
                <p className="mb-1.5 hidden text-xs font-semibold md:block uppercase tracking-[0.2em] text-white/60">Version</p>
                <div className="grid grid-cols-2 gap-1 rounded-full bg-white/10 p-1" role="radiogroup" aria-label="Image version">
                  {([[false, "✨ AI-enhanced"], [true, "Standard"]] as const).map(([v, label]) => (
                    <button key={label} type="button" role="radio" aria-checked={plain === v} onClick={() => setPlain(v)}
                      className={`rounded-full px-2 py-1.5 text-xs font-semibold transition ${
                        plain === v ? "bg-white text-black" : "text-white/85 hover:bg-white/10"
                      }`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <p className="mb-1.5 hidden text-xs font-semibold md:block uppercase tracking-[0.2em] text-white/60">Style</p>
              <div className="grid grid-cols-3 gap-1.5 md:grid-cols-2" role="radiogroup" aria-label="Image style">
                {FORMATS.map((f) => (
                  <button key={f.id} type="button" role="radio" aria-checked={f.id === format.id} onClick={() => setFormatId(f.id)}
                    className={`rounded-full px-2 py-1.5 text-xs font-semibold transition ${
                      f.id === format.id ? "bg-white text-black" : "bg-white/10 text-white/85 hover:bg-white/20"
                    }`}>
                    {f.name}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 hidden text-xs font-semibold md:block uppercase tracking-[0.2em] text-white/60">Color</p>
              <div className="flex justify-between gap-2 md:justify-start md:gap-3" role="radiogroup" aria-label="Image colors">
                {PALETTES.map((p) => {
                  const on = p.id === palette.id;
                  return (
                    <button key={p.id} type="button" role="radio" aria-checked={on} aria-label={`${p.name} colors`} title={p.name}
                      onClick={() => setPaletteId(p.id)}
                      className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-black text-white transition ${on ? "scale-110" : "opacity-85 hover:scale-105 hover:opacity-100"}`}
                      style={{ background: p.background, outline: on ? "2px solid #fff" : "1px solid rgba(255,255,255,0.25)", outlineOffset: on ? 3 : 0 }}>
                      {on ? "✓" : ""}
                    </button>
                  );
                })}
              </div>
            </div>
            <ShareActions busy={busy} onSave={save} onRestart={onRestart} />
          </div>
        </div>
      </Reveal>
    </>
  );
}

/** Renders the element behind `ref` to a PNG (3× for crisp posting) and downloads it. */
export function useSaveImage(fileName: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!ref.current) return;
    setBusy(true);
    try {
      const url = await toPng(ref.current, { pixelRatio: 3, cacheBust: true });
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
    } finally {
      setBusy(false);
    }
  };
  return { ref, busy, save };
}

export function ShareActions({ busy, onSave, onRestart }: { busy: boolean; onSave: () => void; onRestart: () => void }) {
  return (
    <div className="flex flex-wrap justify-center gap-3">
      <button type="button" onClick={onSave} disabled={busy}
        className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black hover:bg-white/90 disabled:opacity-60">
        {busy ? "Saving…" : "Download image"}
      </button>
      <button type="button" onClick={onRestart}
        className="rounded-full border border-white/40 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/10">
        Start over
      </button>
    </div>
  );
}
