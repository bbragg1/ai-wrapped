import { unzipSync, strFromU8 } from "fflate";
import { isChatGPTExport, parseChatGPT } from "./chatgpt";
import { isClaudeExport, parseClaude } from "./claude";
import { ExportFormatError, ExportManifestError, type ExportDownload, type NormalizedConversation } from "./types";

const CONVERSATION_FILE = /(^|\/)conversations[^/]*\.jsonl?$/i;
const ANY_JSON = /\.jsonl?$/i;

/** Parse a .json or .jsonl document; undefined when it isn't valid JSON. */
function parseDoc(name: string, doc: string): unknown {
  try {
    if (/\.jsonl$/i.test(name))
      return doc.split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));
    return JSON.parse(doc);
  } catch {
    return undefined;
  }
}

/**
 * Normalize the shapes an export file can take into a list of conversations:
 * an array of them (classic conversations.json), a single conversation per
 * file (split exports), or an object wrapping the array.
 */
function conversationsIn(data: unknown): NormalizedConversation[] | null {
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const obj = data as Record<string, unknown>;
    if (Array.isArray(obj.conversations)) return conversationsIn(obj.conversations);
    data = [data];
  }
  if (Array.isArray(data) && data.length === 0) return [];
  if (isChatGPTExport(data)) return parseChatGPT(data);
  if (isClaudeExport(data)) return parseClaude(data);
  return null;
}

/** Claude's newer exports email a manifest listing download links instead of the data itself. */
function manifestDownloads(data: unknown): { downloads: ExportDownload[]; expiresAt?: number } | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const files = (data as { data_files?: unknown }).data_files;
  if (!Array.isArray(files)) return null;

  const all: (ExportDownload & { category: string })[] = [];
  for (const f of files) {
    if (!f || typeof f !== "object") continue;
    const { export_url, filename, category } = f as Record<string, unknown>;
    if (typeof export_url !== "string" || typeof filename !== "string") continue;
    let url: URL;
    try {
      url = new URL(export_url);
    } catch {
      continue;
    }
    if (url.protocol !== "https:") continue;
    all.push({ url: url.href, filename, category: typeof category === "string" ? category : "" });
  }
  if (all.length === 0) return null;

  const convs = all.filter((f) => f.category === "conversations" || /^conversations/i.test(f.filename));
  const downloads = (convs.length ? convs : all).map(({ url, filename }) => ({ url, filename }));
  const created = Date.parse(String((data as { created_at?: unknown }).created_at ?? ""));
  return { downloads, expiresAt: Number.isNaN(created) ? undefined : created + 24 * 60 * 60 * 1000 };
}

/** Parse an export: a ZIP (as downloaded) or a bare conversations.json. */
export function parseExport(name: string, bytes: Uint8Array): NormalizedConversation[] {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b; // "PK"
  if (!isZip) {
    if (!ANY_JSON.test(name))
      throw new ExportFormatError("Upload the .zip export (or the conversations.json inside it).");
    const data = parseDoc(name, strFromU8(bytes));
    if (data === undefined)
      throw new ExportFormatError("That file isn't valid JSON. Try uploading the ZIP as you downloaded it.");
    const manifest = manifestDownloads(data);
    if (manifest)
      throw new ExportManifestError(
        "That's the download list from your export, not your chats. Download your conversations below, then drop that ZIP here.",
        manifest.downloads,
        manifest.expiresAt,
      );
    const convs = conversationsIn(data);
    if (!convs)
      throw new ExportFormatError("We don't recognize this file. Upload the ZIP from a ChatGPT or Claude data export.");
    return convs;
  }

  // Prefer files named conversations*.json; split exports may use other names, so fall back to every JSON file.
  let files = unzipSync(bytes, { filter: (f) => CONVERSATION_FILE.test(f.name) });
  if (Object.keys(files).length === 0) files = unzipSync(bytes, { filter: (f) => ANY_JSON.test(f.name) });

  const out: NormalizedConversation[] = [];
  let recognized = false;
  for (const n of Object.keys(files).sort()) {
    const convs = conversationsIn(parseDoc(n, strFromU8(files[n])));
    if (!convs) continue;
    recognized = true;
    out.push(...convs);
  }
  if (!recognized)
    throw new ExportFormatError("No conversations found in that ZIP. For Claude, use the conversations ZIP from your export.");
  return out;
}

export * from "./types";
