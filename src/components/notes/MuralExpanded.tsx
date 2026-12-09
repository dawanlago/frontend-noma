import { useCallback, useEffect, useRef, useState } from "react";
import { MuralPost, spaceLabel } from "@/components/notes/MuralPost";
import { PillOption } from "@/components/notes/noteUi";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import type { Note, NoteKind, NoteListParams, NoteSpace, User } from "@/types";

/*
 * Mural expandido de um espaço (abre no espaço do mural de onde veio; dá para trocar de espaço):
 * publicações compartilhadas só daquele espaço, com filtros de autor e tipo, e "Carregar mais"
 * (pagina pela data de criação). Clicar num post abre a nota.
 */

const PAGE = 24;

interface Props {
  open: boolean;
  onClose: () => void;
  spaces: NoteSpace[];
  currentUserId: string;
  /** Espaço do mural de onde o expandido foi aberto. */
  initialSpaceId?: string;
}

export default function MuralExpanded({ open, onClose, spaces, currentUserId, initialSpaceId = "" }: Props) {
  const [spaceId, setSpaceId] = useState(initialSpaceId);

  // Abre sempre no espaço do mural de onde veio.
  useEffect(() => {
    if (open) setSpaceId(initialSpaceId || spaces.find((space) => space.isMember || space.canManage)?._id || "");
  }, [open, initialSpaceId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [kind, setKind] = useState<"" | NoteKind>("");
  const [authorId, setAuthorId] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const request = useRef(0);

  useEffect(() => {
    if (!open || users.length) return;
    resources.users
      .list()
      .then(setUsers)
      .catch(() => setUsers([]));
  }, [open, users.length]);

  const load = useCallback(
    async (before?: string) => {
      const id = ++request.current;
      setLoading(true);
      setError("");
      const params: NoteListParams = { shared: "1", sort: "recent", limit: PAGE };
      if (spaceId) params.spaceId = spaceId;
      if (kind) params.kind = kind;
      if (authorId) params.authorId = authorId;
      if (before) params.before = before;
      try {
        const page = await resources.notes.list(params);
        if (id !== request.current) return;
        setNotes((current) => (before ? [...current, ...page.filter((note) => !current.some((item) => item._id === note._id))] : page));
        setHasMore(page.length === PAGE);
      } catch (err) {
        if (id === request.current) setError(apiError(err, "Não foi possível carregar o mural."));
      } finally {
        if (id === request.current) setLoading(false);
      }
    },
    [spaceId, kind, authorId],
  );

  useEffect(() => {
    if (!open || !spaceId) return;
    setNow(Date.now());
    void load();
  }, [open, load, spaceId]);

  const memberSpaces = spaces.filter((space) => space.isMember || space.canManage);
  const last = notes[notes.length - 1];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Mural · ${spaceLabel(spaces.find((space) => space._id === spaceId)) || "Espaço"}`}
      description="Tudo o que foi compartilhado neste espaço, mais novo primeiro."
      size="xl"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {memberSpaces.map((space) => (
            <PillOption key={space._id} active={spaceId === space._id} onClick={() => setSpaceId(space._id)}>
              <span className="text-[12px]">{spaceLabel(space)}</span>
            </PillOption>
          ))}
          <span className="mx-1 hidden h-5 w-px bg-charcoal/10 sm:inline-block" aria-hidden />
          {(
            [
              ["", "Todos os tipos"],
              ["nota", "Notas"],
              ["parecer", "Pareceres"],
            ] as const
          ).map(([value, label]) => (
            <PillOption key={value || "todos"} active={kind === value} onClick={() => setKind(value)}>
              <span className="text-[12px]">{label}</span>
            </PillOption>
          ))}
        </div>
        <div className="w-full lg:w-64">
          <Select
            value={authorId}
            onChange={setAuthorId}
            placeholder="Todos os autores"
            options={[{ value: "", label: "Todos os autores" }, ...users.map((user) => ({ value: user._id, label: user._id === currentUserId ? `${user.name} (você)` : user.name }))]}
          />
        </div>
      </div>

      {error ? <p className="mt-3 text-sm text-burgundy">{error}</p> : null}

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {notes.map((note) => (
          <MuralPost key={note._id} note={note} spaces={spaces} currentUserId={currentUserId} now={now} className="h-full" />
        ))}
        {loading && !notes.length ? Array.from({ length: 6 }, (_, index) => <div key={index} className="skeleton h-28 rounded-2xl" />) : null}
      </div>
      {!loading && !notes.length && !error ? (
        <p className="mt-2 rounded-2xl border border-dashed border-charcoal/10 px-4 py-8 text-center text-[13px] text-charcoal/45">Nada no mural com esses filtros.</p>
      ) : null}
      {hasMore && last ? (
        <div className="mt-4 flex justify-center">
          <button type="button" className="btn-secondary rounded-full px-5" disabled={loading} onClick={() => void load(last.createdAt || last.updatedAt)}>
            {loading ? "Carregando..." : "Carregar mais"}
          </button>
        </div>
      ) : null}
    </Modal>
  );
}
