/*
 * Turn a drop or a folder pick into the list of files worth parsing.
 *
 * Loose files (export ZIPs, JSON) are passed through. From folders we only take Claude Code
 * session logs, which are named <uuid>.jsonl. A dropped .claude folder holds much more than
 * that (settings, plugins, file history, prompt history), so only its projects/ folder is walked.
 */

const SESSION_LOG = /(^|[\\/])[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jsonl$/i;
const SKIP_DIRS = new Set(["node_modules", ".git", "subagents", "tool-results"]);

export const isSessionLog = (path: string) => SESSION_LOG.test(path);

/** Files from <input webkitdirectory>: keep session logs only. */
export function filesFromFolderInput(list: FileList | null): File[] {
  return [...(list ?? [])].filter((f) => {
    const path = f.webkitRelativePath || f.name;
    const parts = path.split("/");
    if (parts.some((p) => SKIP_DIRS.has(p))) return false;
    if (parts[0] === ".claude" && parts[1] !== "projects") return false;
    return isSessionLog(path);
  });
}

function readAll(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  // readEntries returns results in batches (about 100 at a time); call until it returns none.
  return new Promise((resolve, reject) => {
    const out: FileSystemEntry[] = [];
    const next = () =>
      reader.readEntries((batch) => {
        if (batch.length === 0) resolve(out);
        else {
          out.push(...batch);
          next();
        }
      }, reject);
    next();
  });
}

const fileOf = (entry: FileSystemFileEntry) => new Promise<File>((resolve, reject) => entry.file(resolve, reject));

async function walk(dir: FileSystemDirectoryEntry, out: File[]): Promise<void> {
  const entries = await readAll(dir.createReader());
  const onlyProjects = dir.name === ".claude";
  for (const e of entries) {
    if (e.isDirectory) {
      if (SKIP_DIRS.has(e.name) || (onlyProjects && e.name !== "projects")) continue;
      await walk(e as FileSystemDirectoryEntry, out);
    } else if (!onlyProjects && isSessionLog(e.name)) {
      out.push(await fileOf(e as FileSystemFileEntry));
    }
  }
}

/** Files from a drag and drop, walking into any dropped folders. */
export async function filesFromDrop(dt: DataTransfer): Promise<File[]> {
  // Grab entries synchronously: the DataTransfer is emptied once the drop handler yields.
  const items = [...dt.items].filter((i) => i.kind === "file");
  const entries = items.map((i) => i.webkitGetAsEntry?.() ?? null);
  const loose = items.map((i) => i.getAsFile());
  const out: File[] = [];
  for (let i = 0; i < items.length; i++) {
    const entry = entries[i];
    if (entry?.isDirectory) await walk(entry as FileSystemDirectoryEntry, out);
    else if (loose[i]) out.push(loose[i] as File);
  }
  return out;
}
