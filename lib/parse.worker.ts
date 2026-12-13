/// <reference lib="webworker" />
import { ExportFormatError, parseExport, type NormalizedConversation } from "./parsers";

export type WorkerRequest = { files: File[] };
export type WorkerResponse =
  | { ok: true; conversations: NormalizedConversation[]; errors: string[] }
  | { ok: false; error: string };

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const conversations: NormalizedConversation[] = [];
  const errors: string[] = [];
  for (const file of e.data.files) {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      conversations.push(...parseExport(file.name, bytes));
    } catch (err) {
      const msg = err instanceof ExportFormatError ? err.message : "Something went wrong reading this file.";
      errors.push(`${file.name}: ${msg}`);
    }
  }
  const res: WorkerResponse =
    conversations.length > 0
      ? { ok: true, conversations, errors }
      : { ok: false, error: errors[0] ?? "No conversations found in that export." };
  self.postMessage(res);
};
