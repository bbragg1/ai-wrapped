import { unzipSync, strFromU8 } from "fflate";
import { isChatGPTExport, parseChatGPT } from "./chatgpt";
import { isClaudeExport, parseClaude } from "./claude";
import {
  isArtifactsFile,
  isClaudeProjectFile,
  isCloudTranscripts,
  isLocalClaudeCodeLog,
  parseArtifacts,
  parseClaudeProject,
  parseCloudClaudeCode,
  parseLocalClaudeCode,
  type Artifact,
  type ClaudeProject,
  type CodeSession,
} from "./code";
import { ExportFormatError, ExportManifestError, type ExportDownload, type NormalizedConversation } from "./types";

const ANY_JSON = /\.jsonl?$/i;
/**
 * Export files we deliberately never read: account details, login history (IP addresses) and
 * Claude's memory text. Filtered before unzipping, so they are not even decompressed.
 */
const IGNORED = /(^|\/)(users|login_history)\.json$|(^|\/)memories\//i;
/** Other claude_code_cloud files (channels, agents, saved files): recognized, not used. */
const CLOUD_EXTRAS = /(^|\/)claude_code_cloud\//i;

export interface ParsedBundle {
  conversations: NormalizedConversation[];
  codeSessions: CodeSession[];
  artifacts: Artifact[];
  projects: ClaudeProject[];
}

export const emptyBundle = (): ParsedBundle => ({ conversations: [], codeSessions: [], artifacts: [], projects: [] });

/** Parse a .json or .jsonl document; undefined when it isn't valid JSON. */
function parseDoc(name: string, doc: string): unknown {
  try {
    if (/\.jsonl$/i.test(name)) {
      // Claude Code logs can end mid-line if a session was still running; skip lines that don't parse.
      const out: unknown[] = [];
      for (const line of doc.split(/\r?\n/)) {
        if (!line.trim()) continue;
        try {
          out.push(JSON.parse(line));
        } catch {
          /* partial line */
        }
      }
      return out;
    }
    return JSON.parse(doc);
  } catch {
    return undefined;
  }
}

/**
 * Normalize the shapes a conversations file can take: an array of conversations (classic
 * conversations.json), one conversation per file (split exports), or an object wrapping the array.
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

  // Point people at the files this site reads; skip account metadata and memories.
  const useful = all.filter((f) => /^(conversations|claude_code|frames|projects)/i.test(f.category || f.filename));
  const downloads = (useful.length ? useful : all).map(({ url, filename }) => ({ url, filename }));
  const created = Date.parse(String((data as { created_at?: unknown }).created_at ?? ""));
  return { downloads, expiresAt: Number.isNaN(created) ? undefined : created + 24 * 60 * 60 * 1000 };
}

/**
 * Sort one parsed document into the bundle. Local Claude Code log records are collected rather
 * than parsed, so sessions spread over several files are parsed together and counted once.
 * Returns whether the document was recognized.
 */
function classify(path: string, data: unknown, bundle: ParsedBundle, localRecords: unknown[]): boolean {
  if (data === undefined) return false;
  if (Array.isArray(data) && /\.jsonl$/i.test(path) && isLocalClaudeCodeLog(data)) {
    localRecords.push(...data);
    return true;
  }
  if (isCloudTranscripts(data)) {
    bundle.codeSessions.push(...parseCloudClaudeCode(data.claude_code_cloud));
    return true;
  }
  if (CLOUD_EXTRAS.test(path)) return true;
  if (isArtifactsFile(data)) {
    bundle.artifacts.push(...parseArtifacts(data.artifacts));
    return true;
  }
  if (isClaudeProjectFile(data)) {
    const p = parseClaudeProject(data);
    if (p) bundle.projects.push(p);
    return true;
  }
  const convs = conversationsIn(data);
  if (convs) {
    bundle.conversations.push(...convs);
    return true;
  }
  return false;
}

export interface InputFile {
  name: string;
  bytes: Uint8Array;
}

/**
 * Parse everything dropped at once: export ZIPs, bare JSON files and Claude Code .jsonl logs.
 * Files that can't be read add a message to `errors`; a manifest throws ExportManifestError
 * only when nothing else was usable.
 */
export function parseFiles(files: InputFile[]): { bundle: ParsedBundle; errors: string[] } {
  const bundle = emptyBundle();
  const localRecords: unknown[] = [];
  const errors: string[] = [];
  let manifest: ExportManifestError | null = null;

  for (const { name, bytes } of files) {
    try {
      const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b; // "PK"
      if (!isZip) {
        if (!ANY_JSON.test(name)) throw new ExportFormatError("Upload the .zip export (or the conversations.json inside it).");
        if (IGNORED.test(name)) continue;
        const data = parseDoc(name, strFromU8(bytes));
        if (data === undefined)
          throw new ExportFormatError("That file isn't valid JSON. Try uploading the ZIP as you downloaded it.");
        const m = manifestDownloads(data);
        if (m) {
          manifest = new ExportManifestError(
            "That's the download list from your export, not your data. Download the files below, then drop them here.",
            m.downloads,
            m.expiresAt,
          );
          continue;
        }
        if (!classify(name, data, bundle, localRecords))
          throw new ExportFormatError("We don't recognize this file. Upload the ZIP from a ChatGPT or Claude data export.");
        continue;
      }

      let sawIgnored = false;
      const entries = unzipSync(bytes, {
        filter: (f) => {
          if (IGNORED.test(f.name)) {
            sawIgnored = true;
            return false;
          }
          return ANY_JSON.test(f.name);
        },
      });
      let recognized = sawIgnored;
      for (const n of Object.keys(entries).sort()) {
        if (classify(n, parseDoc(n, strFromU8(entries[n])), bundle, localRecords)) recognized = true;
      }
      if (!recognized)
        throw new ExportFormatError("Nothing we recognize in that ZIP. Is it a ChatGPT or Claude data export?");
    } catch (err) {
      if (!(err instanceof ExportFormatError)) throw err;
      errors.push(`${name}: ${err.message}`);
    }
  }

  if (localRecords.length) bundle.codeSessions.push(...parseLocalClaudeCode(localRecords));

  const usable = bundle.conversations.length + bundle.codeSessions.length + bundle.artifacts.length + bundle.projects.length;
  if (manifest && usable === 0) throw manifest;
  return { bundle, errors };
}

/** Parse a single export file and return its conversations (throws if the file isn't usable). */
export function parseExport(name: string, bytes: Uint8Array): NormalizedConversation[] {
  const { bundle, errors } = parseFiles([{ name, bytes }]);
  if (errors.length) throw new ExportFormatError(errors[0].slice(name.length + 2));
  return bundle.conversations;
}

export * from "./types";
export * from "./code";

/** Add newly dropped data to what's already loaded. A re-dropped item replaces its earlier copy. */
export function mergeBundles(prev: ParsedBundle, next: ParsedBundle): ParsedBundle {
  const byKey = <T,>(items: T[], key: (t: T) => string) => [...new Map(items.map((t) => [key(t), t])).values()];
  return {
    conversations: byKey([...prev.conversations, ...next.conversations], (c) => `${c.provider}:${c.id}`),
    codeSessions: byKey([...prev.codeSessions, ...next.codeSessions], (s) => s.id),
    artifacts: byKey([...prev.artifacts, ...next.artifacts], (a) => `${a.title}|${a.createdAt}`),
    projects: byKey([...prev.projects, ...next.projects], (p) => `${p.name}|${p.createdAt}`),
  };
}
