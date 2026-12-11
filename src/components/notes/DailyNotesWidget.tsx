import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { KindBadge, Toggle, notePreview } from "@/components/notes/noteUi";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspaceMode } from "@/contexts/WorkspaceModeContext";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import type { Note, NoteSpace } from "@/types";

interface Props {
  /** Só as notas deste espaço (vazio = todas as que a pessoa vê). */
  spaceId?: string;
  /** Espaço em que "Publicar nota" grava (padrão: o primeiro espaço de que a pessoa participa). */
  publishSpaceId?: string;
  /** Máximo de notas na lista. */
  limit?: number;
}

/**
 * "Notas do dia" do painel: atualização rápida do dia ("Publicar nota") e as notas criadas hoje
 * que a pessoa vê, com o selo Nota/Parecer e o interruptor de compartilhar com o grupo.
 * Não desenha o cartão em volta (o painel usa o HubCard com o título).
 */
export default function DailyNotesWidget({ spaceId, publishSpaceId, limit = 6 }: Props) {
  const { user } = useAuth();
  const router = useRouter();
  const { spaceMode: mode } = useWorkspaceMode();
  const [notes, setNotes] = useState<Note[]>([]);
  const [spaces, setSpaces] = useState<NoteSpace[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    Promise.all([resources.notes.today(spaceId), resources.notes.spaces.list().catch(() => [] as NoteSpace[])])
      .then(([today, spaceList]) => {
        if (!alive) return;
        setNotes(today);
        setSpaces(spaceList);
      })
      .catch((err) => alive && setError(apiError(err, "Não foi possível carregar as notas do dia.")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [spaceId]);

  // Padrão: o espaço da área escolhida no topo (Comercial/Produção), se a pessoa participa dele.
  const mine = spaces.filter((space) => space.isMember || space.canManage);
  const targetSpace = publishSpaceId || spaceId || mine.find((space) => space.mode === mode)?._id || mine[0]?._id || "";

  async function publish() {
    const content = text.trim();
    if (!content) return;
    setPublishing(true);
    setError("");
    try {
      const note = await resources.notes.create({ title: "Atualização do dia", content, kind: "nota", spaceId: targetSpace || undefined, shared: false });
      setNotes((current) => [note, ...current]);
      setText("");
    } catch (err) {
      setError(apiError(err, "Não foi possível publicar a nota."));
    } finally {
      setPublishing(false);
    }
  }

  function toggle(note: Note, shared: boolean) {
    setNotes((current) => current.map((item) => (item._id === note._id ? { ...item, shared } : item)));
    resources.notes.update(note._id, { shared }).catch((err) => {
      setNotes((current) => current.map((item) => (item._id === note._id ? { ...item, shared: note.shared } : item)));
      setError(apiError(err, "Não foi possível mudar o compartilhamento."));
    });
  }

  return (
    <div className="flex min-w-0 flex-col">
      <label htmlFor="daily-note" className="mb-1.5 text-[12px] text-charcoal/50">
        Atualização do dia
      </label>
      <textarea
        id="daily-note"
        className="input-search min-h-[72px] resize-y rounded-xl"
        value={text}
        placeholder="O que foi feito, travas e próximos passos"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void publish();
        }}
      />
      <div className="mt-2.5 flex justify-end">
        <button type="button" className="btn-secondary rounded-full px-4" disabled={!text.trim() || publishing} onClick={() => void publish()}>
          {publishing ? "Publicando..." : "Publicar nota"}
        </button>
      </div>

      {error ? <p className="mt-2 text-[12px] text-burgundy">{error}</p> : null}

      <div className="mt-4 space-y-2">
        {loading ? (
          <>
            <div className="skeleton h-16 rounded-2xl" />
            <div className="skeleton h-16 rounded-2xl" />
          </>
        ) : notes.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-charcoal/10 px-4 py-4 text-center text-[12.5px] text-charcoal/40">Nenhuma nota hoje ainda.</p>
        ) : (
          notes.slice(0, limit).map((note) => {
            const isOwner = note.ownerId === user?._id;
            const preview = notePreview(note, 70);
            return (
              <div
                key={note._id}
                role="link"
                tabIndex={0}
                onClick={() => void router.push(`/anotacoes/${note._id}`)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void router.push(`/anotacoes/${note._id}`);
                }}
                className="flex cursor-pointer items-center gap-3 rounded-2xl bg-charcoal/[0.04] px-3 py-2.5 transition hover:bg-charcoal/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/30"
              >
                <KindBadge kind={note.kind || "nota"} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-charcoal">{note.title || "Sem título"}</p>
                  <p className="truncate text-[11px] text-charcoal/45">{isOwner ? "Você" : note.ownerName}</p>
                  {preview ? <p className="line-clamp-2 text-[11.5px] leading-snug text-charcoal/55">{preview}</p> : null}
                </div>
                <Toggle
                  checked={note.shared}
                  label={note.shared ? "Deixar de compartilhar com o grupo" : "Compartilhar com o grupo"}
                  disabled={!isOwner || !note.spaceId}
                  title={!isOwner ? "Só quem escreveu muda o compartilhamento" : !note.spaceId ? "Sem espaço: abra a nota para escolher um" : undefined}
                  onChange={(shared) => toggle(note, shared)}
                />
              </div>
            );
          })
        )}
      </div>

      <p className="mt-3 text-[11.5px] text-charcoal/40">Ligado = compartilhado com o grupo.</p>
    </div>
  );
}
