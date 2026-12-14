"use client";

import { toBlob } from "html-to-image";
import { useCallback, useRef, useState } from "react";

export interface ShareImage {
  fileName: string;
  busy: boolean;
  /** Renders (or reuses) the PNG of the element behind `ref`. */
  getBlob: () => Promise<Blob>;
  /** Downloads the PNG. */
  save: () => Promise<void>;
}

/** Downloads a blob under the given file name. */
export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * The share image behind `ref`, rendered to a PNG at 3× for crisp posting. The render is
 * cached per file name, which encodes everything the image shows (style, color, version),
 * so sharing right after opening the share panel doesn't wait on a second render.
 */
export function useShareImage(fileName: string): { ref: React.RefObject<HTMLDivElement | null>; image: ShareImage } {
  const ref = useRef<HTMLDivElement>(null);
  const cache = useRef<{ key: string; blob: Promise<Blob> } | null>(null);
  const [busy, setBusy] = useState(false);

  const getBlob = useCallback(() => {
    if (cache.current?.key === fileName) return cache.current.blob;
    const node = ref.current;
    if (!node) return Promise.reject(new Error("The image isn't on screen."));
    const blob = toBlob(node, { pixelRatio: 3, cacheBust: true }).then((b) => {
      if (!b) throw new Error("Couldn't create the image.");
      return b;
    });
    const entry = { key: fileName, blob };
    cache.current = entry;
    blob.catch(() => { if (cache.current === entry) cache.current = null; });
    return blob;
  }, [fileName]);

  const save = useCallback(async () => {
    setBusy(true);
    try {
      downloadBlob(await getBlob(), fileName);
    } finally {
      setBusy(false);
    }
  }, [getBlob, fileName]);

  // The ref is returned apart from `image`, which is passed down while rendering.
  return { ref, image: { fileName, busy, getBlob, save } };
}
