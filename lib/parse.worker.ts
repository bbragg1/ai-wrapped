/// <reference lib="webworker" />
import { ExportManifestError, parseFiles, type ExportDownload, type ParsedBundle } from "./parsers";

export type WorkerRequest = { files: File[] };
export type ManifestInfo = { downloads: ExportDownload[]; expired: boolean; message: string };
export type WorkerResponse =
  | { ok: true; bundle: ParsedBundle; errors: string[] }
  | { ok: false; error: string; manifest?: ManifestInfo };

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  let res: WorkerResponse;
  try {
    const inputs = await Promise.all(
      e.data.files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })),
    );
    const { bundle, errors } = parseFiles(inputs);
    const usable = bundle.conversations.length + bundle.codeSessions.length + bundle.artifacts.length + bundle.projects.length;
    res = usable > 0
      ? { ok: true, bundle, errors }
      : { ok: false, error: errors[0] ?? "No conversations found in that export." };
  } catch (err) {
    res = err instanceof ExportManifestError
      ? {
          ok: false,
          error: err.message,
          manifest: {
            downloads: err.downloads,
            expired: err.expiresAt !== undefined && err.expiresAt < Date.now(),
            message: err.message,
          },
        }
      : { ok: false, error: "Something went wrong reading those files." };
  }
  self.postMessage(res);
};
