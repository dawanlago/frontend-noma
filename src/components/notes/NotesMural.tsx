import { useEffect, useState } from "react";
import Link from "next/link";
import EntityAvatar from "@/components/base/Avatar";
import { KindBadge, PillOption, notePreview } from "@/components/notes/noteUi";
import { timeAgo } from "@/lib/activity";
import type { Note, NoteSpace } from "@/types";

/*
 * Mural das anotações: as atualizações compartilhadas nos espaços da pessoa, mais novas primeiro,
 * com uma caixa rápida "Publicar no mural" (nota já compartilhada com o espaço escolhido).
 */

interface Props {
  notes: Note[];
  spaces: NoteSpace[];
  currentUserId: string;
  /** Espaço sugerido para publicar (o da área escolhida no topo). */
  defaultSpaceId: string;
  loading?: boolean;
  onPublish: (content: string, spaceId: string) => Promise<void>;
  limit?: number;
}

const spaceLabel = (space?: NoteSpace) => (space ? space.name.replace(/^Espaço\s+/i, "") : "");

export default function NotesMural({ notes, spaces, currentUserId, defaultSpaceId, loading, onPublish, limit = 30 }: Props) {
  const [text, setText] = useState("");
  const [spaceId, setSpaceId] = useState(defaultSpaceId);
  const [publishing, setPublishing] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!spaceId && defaultSpaceId) setSpaceId(defaultSpaceId);
  }, [defaultSpaceId, spaceId]);

  // "há 5 min" atualiza sozinho.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const memberSpaces = spaces.filter((space) => space.isMember || space.canManage);
  const feed = notes
    .filter((note) => note.shared && note.spaceId)
    .sort((a, b) => (b.createdAt || b.updatedAt).localeCompare(a.createdAt || a.updatedAt))
    .slice(0, limit);

  async function publish() {
    const content = text.trim();
    if (!content || !spaceId) return;
    setPublishing(true);
    try {
      await onPublish(content, spaceId);
      setText("");
    } finally {
      setPublishing(false);
    }
  }

  return (
    <section className="card flex min-h-0 flex-col rounded-3xl p-5">
      <header className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-[16px] font-semibold text-charcoal">Mural</h2>
        <span className="text-[12px] text-charcoal/45">Atualizações dos seus espaços</span>
      </header>

      {memberSpaces.length ? (
        <div className="rounded-2xl bg-charcoal/[0.04] p-3">
          <textarea
            className="input-search min-h-[64px] resize-y rounded-xl"
            value={text}
            placeholder="Publicar no mural: o que foi feito, travas e próximos passos"
            aria-label="Publicar no mural"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void publish();
            }}
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap gap-1">
              {memberSpaces.map((space) => (
                <PillOption key={space._id} active={spaceId === space._id} onClick={() => setSpaceId(space._id)}>
                  <span className="text-[12px]">{spaceLabel(space)}</span>
                </PillOption>
              ))}
            </div>
            <button type="button" className="btn-primary shrink-0 rounded-full px-4" disabled={!text.trim() || !spaceId || publishing} onClick={() => void publish()}>
              {publishing ? "Publicando..." : "Publicar"}
            </button>
          </div>
        </div>
      ) : null}

      <div className="mt-4 min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
        {loading ? (
          <>
            <div className="skeleton h-20 rounded-2xl" />
            <div className="skeleton h-20 rounded-2xl" />
            <div className="skeleton h-20 rounded-2xl" />
          </>
        ) : feed.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-charcoal/10 px-4 py-6 text-center text-[12.5px] text-charcoal/40">
            Nada no mural ainda. Notas e pareceres compartilhados com o grupo aparecem aqui.
          </p>
        ) : (
          feed.map((note) => {
            const preview = notePreview(note, 140);
            const total = note.checklist?.length || 0;
            const done = (note.checklist || []).filter((item) => item.done).length;
            const space = spaces.find((item) => item._id === note.spaceId);
            return (
              <Link
                key={note._id}
                href={`/anotacoes/${note._id}`}
                className="block rounded-2xl bg-charcoal/[0.04] px-3.5 py-3 transition hover:bg-charcoal/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/30"
              >
                <div className="flex items-center gap-2.5">
                  <EntityAvatar name={note.ownerName || "?"} image={note.ownerAvatar} size={30} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold text-charcoal">{note.ownerId === currentUserId ? "Você" : note.ownerName || "—"}</p>
                    <p className="truncate text-[11px] text-charcoal/45">
                      {note.createdAt ? `há ${timeAgo(note.createdAt, now).replace(/^há agora$/, "agora")}` : ""}
                      {space ? ` · ${spaceLabel(space)}` : ""}
                    </p>
                  </div>
                  <KindBadge kind={note.kind || "nota"} size="sm" />
                </div>
                <p className="mt-2 text-[13.5px] font-semibold leading-snug text-charcoal">{note.title || "Sem título"}</p>
                {preview ? <p className="mt-0.5 line-clamp-3 text-[12.5px] leading-snug text-charcoal/60">{preview}</p> : null}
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
          })
        )}
      </div>
    </section>
  );
}
