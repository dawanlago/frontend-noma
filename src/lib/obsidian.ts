import { resources } from "@/lib/resources";

export interface ObsidianImportResult {
  created: number;
  updated: number;
  unchanged: number;
  /** Mudaram no Obsidian e também aqui: ficam como estão no Noma. */
  conflicts: string[];
}

export interface VaultFile {
  /** Caminho dentro da pasta escolhida. */
  path: string;
  folder: string;
  file: File;
}

const MAX_CHARS = 400_000;
const BATCH_FILES = 100;
const BATCH_CHARS = 1_200_000;

/** Notas .md da pasta escolhida (sem as pastas internas do Obsidian). */
export function readVault(list: FileList): { vault: string; files: VaultFile[] } {
  let vault = "";
  const files: VaultFile[] = [];
  for (const file of Array.from(list)) {
    const parts = (file.webkitRelativePath || file.name).normalize("NFC").split("/");
    if (parts.length > 1) vault = parts.shift() || "";
    if (!/\.md$/i.test(file.name) || parts.some((part) => part.startsWith("."))) continue;
    files.push({ path: parts.join("/"), folder: parts.slice(0, -1).join("/"), file });
  }
  files.sort((a, b) => a.path.localeCompare(b.path, "pt-BR"));
  return { vault: vault || "Obsidian", files };
}

/** Envia em partes e, no fim, liga as notas entre si. Notas grandes demais voltam em `skipped`. */
export async function importVault(
  vault: string,
  files: VaultFile[],
  target: { spaceId?: string; shared: boolean },
  onProgress: (sent: number) => void,
): Promise<ObsidianImportResult & { skipped: string[] }> {
  const total = { created: 0, updated: 0, unchanged: 0, conflicts: [] as string[], skipped: [] as string[] };
  let batch: { path: string; content: string }[] = [];
  let size = 0;
  let sent = 0;
  const flush = async () => {
    if (!batch.length) return;
    const result = await resources.notes.obsidian.import({ vault, files: batch, ...target });
    total.created += result.created;
    total.updated += result.updated;
    total.unchanged += result.unchanged;
    total.conflicts.push(...result.conflicts);
    sent += batch.length;
    onProgress(sent);
    batch = [];
    size = 0;
  };
  for (const item of files) {
    const content = await item.file.text();
    if (content.length > MAX_CHARS) {
      total.skipped.push(item.path);
      continue;
    }
    if (batch.length >= BATCH_FILES || size + content.length > BATCH_CHARS) await flush();
    batch.push({ path: item.path, content });
    size += content.length;
  }
  await flush();
  if (sent) await resources.notes.obsidian.link(vault);
  return total;
}
