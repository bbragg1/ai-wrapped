"use client";

import type { ManifestInfo } from "@/lib/parse.worker";

/** Shown when someone drops the export's download list: buttons for the files this page reads. */
export function ManifestPanel({ manifest, only }: { manifest: ManifestInfo; only: RegExp }) {
  const downloads = manifest.downloads.filter((d) => only.test(d.filename));
  return (
    <div className="mt-4 w-full max-w-xl rounded-2xl border border-sky-300/40 bg-sky-400/10 p-5 text-sm text-sky-50" role="status">
      <p className="font-semibold">Almost there! That file is your export&apos;s download list, not your data.</p>
      {downloads.length > 0 ? (
        <>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sky-100/85">
            <li>Click each button to download that file (you need to be signed in to Claude in this browser).</li>
            <li>Drop the ZIPs into the box above, all at once or one by one. No need to unzip them.</li>
          </ol>
          <div className="mt-4 flex flex-wrap gap-2">
            {downloads.map((d) => (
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
        </>
      ) : (
        <p className="mt-2 text-sky-100/85">This export doesn&apos;t include any files this page reads.</p>
      )}
    </div>
  );
}
