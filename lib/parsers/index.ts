import { unzipSync, strFromU8 } from "fflate";
import { isChatGPTExport, parseChatGPT } from "./chatgpt";
import { isClaudeExport, parseClaude } from "./claude";
import { ExportFormatError, type NormalizedConversation } from "./types";

const CONVERSATION_FILE = /(^|\/)conversations[^/]*\.json$/i;

function parseJsonDocs(docs: string[]): NormalizedConversation[] {
  const out: NormalizedConversation[] = [];
  for (const doc of docs) {
    let data: unknown;
    try {
      data = JSON.parse(doc);
    } catch {
      throw new ExportFormatError("That file isn't valid JSON. Try uploading the ZIP as you downloaded it.");
    }
    if (Array.isArray(data) && data.length === 0) continue;
    if (isChatGPTExport(data)) out.push(...parseChatGPT(data));
    else if (isClaudeExport(data)) out.push(...parseClaude(data));
    else
      throw new ExportFormatError(
        "We don't recognize this file. Upload the ZIP from a ChatGPT or Claude data export.",
      );
  }
  return out;
}

/** Parse an export: a ZIP (as downloaded) or a bare conversations.json. */
export function parseExport(name: string, bytes: Uint8Array): NormalizedConversation[] {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b; // "PK"
  if (!isZip) {
    if (!/\.json$/i.test(name))
      throw new ExportFormatError("Upload the .zip export (or the conversations.json inside it).");
    return parseJsonDocs([strFromU8(bytes)]);
  }

  const files = unzipSync(bytes, { filter: (f) => CONVERSATION_FILE.test(f.name) });
  const names = Object.keys(files).sort();
  if (names.length === 0)
    throw new ExportFormatError("No conversations.json found in that ZIP. Is it a ChatGPT or Claude data export?");
  return parseJsonDocs(names.map((n) => strFromU8(files[n])));
}

export * from "./types";
