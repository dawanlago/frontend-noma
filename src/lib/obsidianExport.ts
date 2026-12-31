import { zipFiles } from "@/lib/zip";
import type { Note, NoteGroup } from "@/types";

/* Cópia das notas para o Obsidian: um .md por nota, na pasta dela, com as menções como [[links]]. */

const clean = (value: string) => value.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").replace(/^\.+/, "").trim().slice(0, 100);

export interface ExportFile {
  path: string;
  content: string;
}

export function obsidianFiles(notes: Note[], groups: NoteGroup[], boardNames: Record<string, string> = {}): ExportFile[] {
  const folderOf = new Map(groups.map((group) => [group._id, clean(group.name)]));
  const used = new Set<string>();
  const names = new Map<string, string>();
  for (const note of notes) {
    // Nome único na cópia inteira: o Obsidian acha a nota pelo nome, sem a pasta.
    const base = clean(note.title) || "Sem título";
    let name = base;
    for (let count = 2; used.has(name.toLowerCase()); count += 1) name = `${base} ${count}`;
    used.add(name.toLowerCase());
    names.set(note._id, name);
  }
  return notes.map((note) => {
    const folder = (note.groupId && folderOf.get(note.groupId)) || "";
    const checklist = (note.checklist || []).map((item) => `- [${item.done ? "x" : " "}] ${item.text}`).join("\n");
    const files = (note.attachments || []).map((item) => (item.url ? `- [${item.name}](${item.url})` : `- ${item.name}`)).join("\n");
    const text = (note.content || "")
      .replace(/\[@([^\]]*)\]\(\/(anotacoes|quadros)\/([a-f0-9]{24})\)/g, (_, label: string, kind: string, id: string) => {
        if (kind === "anotacoes" && names.has(id)) return `[[${names.get(id)}]]`;
        return (kind === "quadros" && boardNames[id]) || label;
      })
      // Pessoas, clientes e projetos não existem no Obsidian: fica o nome.
      .replace(/\[(@[^\]]*)\]\(\/[^)\s]*\)/g, "$1")
      .replace(/\+\+([^+\n]+(?:\+[^+\n]+)*)\+\+/g, "<u>$1</u>");
    return {
      path: `${folder ? `${folder}/` : ""}${names.get(note._id)}.md`,
      content: [text.trim(), checklist && `## Etapas\n\n${checklist}`, files && `## Anexos\n\n${files}`].filter(Boolean).join("\n\n") + "\n",
    };
  });
}

export const obsidianZip = (files: ExportFile[]) => zipFiles(files);
