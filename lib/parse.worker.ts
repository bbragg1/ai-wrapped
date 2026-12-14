/// <reference lib="webworker" />
import {
  ExportFormatError,
  ExportManifestError,
  parseExport,
  type ExportDownload,
  type NormalizedConversation,
} from "./parsers";

export type WorkerRequest = { files: File[] };
export type ManifestInfo = { downloads: ExportDownload[]; expired: boolean; message: string };
export type WorkerResponse =
  | { ok: true; conversations: NormalizedConversation[]; errors: string[] }
  | { ok: false; error: string; manifest?: ManifestInfo };

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const conversations: NormalizedConversation[] = [];
  const errors: string[] = [];
  let manifest: ManifestInfo | undefined;
  for (const file of e.data.files) {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      conversations.push(...parseExport(file.name, bytes));
    } catch (err) {
      if (err instanceof ExportManifestError) {
        manifest = {
          downloads: err.downloads,
          expired: err.expiresAt !== undefined && err.expiresAt < Date.now(),
          message: err.message,
        };
        continue;
      }
      const msg = err instanceof ExportFormatError ? err.message : "Something went wrong reading this file.";
      errors.push(`${file.name}: ${msg}`);
    }
  }
  const res: WorkerResponse =
    conversations.length > 0
      ? { ok: true, conversations, errors }
      : manifest
        ? { ok: false, error: manifest.message, manifest }
        : { ok: false, error: errors[0] ?? "No conversations found in that export." };
  self.postMessage(res);
};
