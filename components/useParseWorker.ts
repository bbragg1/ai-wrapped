"use client";

import { useEffect, useRef } from "react";
import type { WorkerResponse } from "@/lib/parse.worker";

/** Parse dropped files off the main thread. Starting a new parse cancels one still running. */
export function useParseWorker() {
  const ref = useRef<Worker | null>(null);
  useEffect(() => () => ref.current?.terminate(), []);

  return (files: File[], done: (res: WorkerResponse) => void) => {
    ref.current?.terminate();
    const worker = new Worker(new URL("../lib/parse.worker.ts", import.meta.url), { type: "module" });
    ref.current = worker;
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      worker.terminate();
      done(e.data);
    };
    worker.onerror = () => {
      worker.terminate();
      done({ ok: false, error: "Your browser couldn't read that file. Try a desktop browser." });
    };
    worker.postMessage({ files });
  };
}
