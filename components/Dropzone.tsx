"use client";

import { useRef, useState, type ReactNode } from "react";
import { filesFromDrop, filesFromFolderInput } from "./collectFiles";

const ACCEPT = ".zip,.json,.jsonl,application/zip,application/json";

/** Drop target for files and folders, with a file picker and an optional folder picker. */
export function Dropzone({
  onFiles, parsing, icon, title, subtitle, folderButton, hint, parsingText = "Reading your files…",
}: {
  onFiles: (f: File[]) => void;
  parsing: boolean;
  icon: string;
  title: string;
  subtitle: string;
  /** Label for a folder picker button; omit for no folder button. */
  folderButton?: string;
  hint?: ReactNode;
  parsingText?: string;
}) {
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
          <p className="mt-4 font-semibold">{parsingText}</p>
          <p className="text-sm text-white/60">Big exports can take a few seconds. Nothing leaves your device.</p>
        </>
      ) : (
        <>
          <p className="text-4xl">{icon}</p>
          <p className="mt-3 text-lg font-bold">{title}</p>
          <p className="text-sm text-white/60">{subtitle}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {folderButton && (
              <FolderButton onFiles={onFiles} label={folderButton} className="rounded-full bg-white px-6 py-3 font-bold text-black hover:bg-white/90" />
            )}
            <button type="button" onClick={() => input.current?.click()}
              className={folderButton
                ? "rounded-full border border-white/30 px-5 py-3 font-semibold text-white/90 hover:bg-white/10"
                : "rounded-full bg-white px-6 py-3 font-bold text-black hover:bg-white/90"}>
              Choose files
            </button>
          </div>
          {hint && <div className="mt-4 max-w-sm text-xs leading-relaxed text-white/50">{hint}</div>}
          <input ref={input} type="file" accept={ACCEPT} multiple className="hidden"
            onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
        </>
      )}
    </div>
  );
}

/** Opens a folder picker and passes on the Claude Code session logs inside. */
export function FolderButton({ onFiles, className, label }: { onFiles: (f: File[]) => void; className: string; label: string }) {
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

export function AddFilesButton({ onFiles, label }: { onFiles: (f: File[]) => void; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" onClick={() => input.current?.click()}
        className="font-semibold text-white/80 underline decoration-white/30 underline-offset-4 hover:text-white">
        {label}
      </button>
      <input ref={input} type="file" accept={ACCEPT} multiple className="hidden"
        onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
    </>
  );
}
