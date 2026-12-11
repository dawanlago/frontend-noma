import Link from "next/link";
import EntityAvatar from "@/components/base/Avatar";
import { KindBadge, notePreview } from "@/components/notes/noteUi";
import { timeAgo } from "@/lib/activity";
import type { Note, NoteSpace } from "@/types";

export const spaceLabel = (space?: NoteSpace) => (space ? space.name.replace(/^Espaço\s+/i, "") : "");

/** Um post do mural (abre a nota). Usado no mural, no mural expandido e no Diário de bordo. */
export function MuralPost({ note, spaces, currentUserId, now, className = "" }: { note: Note; spaces: NoteSpace[]; currentUserId: string; now: number; className?: string }) {
  const title = note.title || "Sem título";
  // Publicação rápida: o título é a primeira linha do texto (não repete no resumo).
  const full = notePreview(note, 140);
  const preview = full.startsWith(title.replace(/\.\.\.$/, "")) ? full.slice(title.replace(/\.\.\.$/, "").length).trim() : full;
  const total = note.checklist?.length || 0;
  const done = (note.checklist || []).filter((item) => item.done).length;
  const space = spaces.find((item) => item._id === note.spaceId);
  const mentions = [...(note.linkNames?.tasks || []).map((task) => task.title), ...(note.linkNames?.leads || []).map((lead) => lead.name)].filter(Boolean);
  return (
    <Link
      href={`/anotacoes?pagina=${note._id}`}
      className={`block rounded-2xl bg-charcoal/[0.04] px-3.5 py-3 transition hover:bg-charcoal/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/30 ${className}`}
    >
      <div className="flex items-center gap-2.5">
        <EntityAvatar name={note.ownerName || "?"} image={note.ownerAvatar} size={30} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12.5px] font-semibold text-charcoal">{note.ownerId === currentUserId ? "Você" : note.ownerName || "—"}</p>
          <p className="truncate text-[11px] text-charcoal/45">
            {note.createdAt ? `há ${timeAgo(note.createdAt, now)}`.replace(/^há agora$/, "agora") : ""}
            {space ? ` · ${spaceLabel(space)}` : ""}
          </p>
        </div>
        <KindBadge kind={note.kind || "nota"} size="sm" />
      </div>
      <p className="mt-2 text-[13.5px] font-semibold leading-snug text-charcoal">{title}</p>
      {preview ? <p className="mt-0.5 line-clamp-3 text-[12.5px] leading-snug text-charcoal/60">{preview}</p> : null}
      {mentions.length ? <p className="mt-1.5 truncate text-[11px] text-tan">↳ {mentions.join(" · ")}</p> : null}
      {note.kind === "parecer" && total ? (
        <div className="mt-2">
          <div className="h-1 overflow-hidden rounded-full bg-charcoal/[0.08]">
            <div className="h-full rounded-full bg-tan" style={{ width: `${Math.round((done / total) * 100)}%` }} />
          </div>
          <p className="mt-1 text-[11px] text-charcoal/45">
            {done} de {total} conferidos
          </p>
        </div>
      ) : null}
    </Link>
  );
}
