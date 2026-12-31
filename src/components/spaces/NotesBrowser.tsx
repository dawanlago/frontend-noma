import { useState } from "react";
import { HiOutlineChevronDown, HiOutlineFolder, HiOutlineMagnifyingGlass, HiOutlinePlus } from "react-icons/hi2";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { OverflowMenu } from "@/components/projects/BoardKit";
import { DiaryTodayCard } from "@/components/spaces/PresencePanel";
import { confirmDialog } from "@/components/ui/DialogHost";
import type { DiaryArea } from "@/lib/diary";
import type { Note, NoteGroup, NoteKind } from "@/types";

/* Notas de um espaço: pastas à esquerda e a lista (fixadas em grupo próprio). Arrastar a nota até a pasta move. */

export type KindFilter = "todas" | NoteKind;
const KINDS: { value: KindFilter; label: string }[] = [
  { value: "todas", label: "Todos os tipos" },
  { value: "nota", label: "Notas" },
  { value: "parecer", label: "Pareceres" },
  { value: "documento", label: "Documentos" },
];
const DRAG_TYPE = "application/x-noma-note";
const noteDate = (note: Note) => new Date(note.updatedAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

interface FoldersProps {
  notes: Note[];
  folders: NoteGroup[];
  value: string;
  canCreate: boolean;
  canManage: (folder: NoteGroup) => boolean;
  onChange: (folderId: string) => void;
  onCreate: (name: string) => Promise<void>;
  onRename: (folder: NoteGroup, name: string) => Promise<void>;
  onRemove: (folder: NoteGroup) => Promise<void>;
  onDropNote: (noteId: string, folderId: string) => void;
}

export function NoteFolders({ notes, folders, value, canCreate, canManage, onChange, onCreate, onRename, onRemove, onDropNote }: FoldersProps) {
  /** Pasta sendo escrita: "nova" ou o id da que muda de nome. */
  const [editing, setEditing] = useState("");
  const [name, setName] = useState("");
  const [over, setOver] = useState("");

  async function save() {
    const target = editing;
    const clean = name.trim();
    setEditing("");
    if (!clean) return;
    if (target === "nova") return onCreate(clean);
    const folder = folders.find((item) => item._id === target);
    if (folder && folder.name !== clean) await onRename(folder, clean);
  }

  const nameInput = (
    <input
      autoFocus
      className="input-search !h-8 !rounded-lg !px-2.5 text-[13px]"
      value={name}
      maxLength={60}
      placeholder="Nome da pasta"
      aria-label="Nome da pasta"
      onChange={(event) => setName(event.target.value)}
      onBlur={() => void save()}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          setName("");
          setEditing("");
        }
      }}
    />
  );

  const row = (id: string, label: string, count: number, folder?: NoteGroup) => (
    <li
      key={id || "todas"}
      className={`group flex items-center rounded-lg transition ${over === (id || "todas") ? "bg-tan/20 ring-1 ring-tan" : value === id ? "bg-charcoal/[0.08]" : "hover:bg-charcoal/[0.04]"}`}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
        event.preventDefault();
        setOver(id || "todas");
      }}
      onDragLeave={() => setOver("")}
      onDrop={(event) => {
        event.preventDefault();
        setOver("");
        const noteId = event.dataTransfer.getData(DRAG_TYPE);
        if (noteId) onDropNote(noteId, id);
      }}
    >
      <button type="button" aria-current={value === id ? "true" : undefined} className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left text-[13px] font-medium text-charcoal" onClick={() => onChange(id)}>
        {folder ? <HiOutlineFolder className="h-4 w-4 shrink-0 text-charcoal/45" /> : null}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="shrink-0 text-[11.5px] tabular-nums text-charcoal/45">{count}</span>
      </button>
      {folder && canManage(folder) ? (
        <span className="shrink-0 lg:opacity-0 lg:focus-within:opacity-100 lg:group-hover:opacity-100">
          <OverflowMenu
            plain
            label={`Opções da pasta ${folder.name}`}
            items={[
              {
                label: "Renomear",
                onClick: () => {
                  setName(folder.name);
                  setEditing(folder._id);
                },
              },
              {
                label: "Apagar pasta",
                danger: true,
                onClick: () =>
                  void confirmDialog({ title: `Apagar a pasta "${folder.name}"?`, message: 'As notas não são apagadas: continuam em "Todas as notas".', confirmLabel: "Apagar pasta", danger: true }).then((ok) => {
                    if (ok) void onRemove(folder);
                  }),
              },
            ]}
          />
        </span>
      ) : null}
    </li>
  );

  return (
    <nav aria-label="Pastas" className="flex min-h-0 flex-1 flex-col">
      <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
        {row("", "Todas as notas", notes.length)}
        <li className="label-caps px-2.5 pb-1 pt-4">Pastas</li>
        {folders.map((folder) => (editing === folder._id ? <li key={folder._id}>{nameInput}</li> : row(folder._id, folder.name, notes.filter((note) => note.groupId === folder._id).length, folder)))}
        {editing === "nova" ? <li>{nameInput}</li> : null}
        {canCreate && editing !== "nova" ? (
          <li>
            <button
              type="button"
              className="w-full rounded-lg px-2.5 py-2 text-left text-[13px] font-semibold text-tan transition hover:bg-tan/10"
              onClick={() => {
                setName("");
                setEditing("nova");
              }}
            >
              + Nova pasta
            </button>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}

interface ListProps {
  notes: Note[];
  folders: NoteGroup[];
  folderId: string;
  selectedId: string;
  area?: DiaryArea;
  loading: boolean;
  canCreate: boolean;
  onFolderChange: (folderId: string) => void;
  onOpen: (note: Note) => void;
  onCreate: () => void;
}

const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function NoteList({ notes, folders, folderId, selectedId, area, loading, canCreate, onFolderChange, onOpen, onCreate }: ListProps) {
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<KindFilter>("todas");
  const [kindAnchor, setKindAnchor] = useState<HTMLElement | null>(null);
  const query = normalize(search.trim());
  const shown = notes
    .filter((note) => !folderId || note.groupId === folderId)
    .filter((note) => kind === "todas" || (note.kind || "nota") === kind)
    .filter((note) => !query || normalize(`${note.title} ${note.content}`).includes(query))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const pinned = shown.filter((note) => note.pinned);
  const others = shown.filter((note) => !note.pinned);
  const folderName = (note: Note) => folders.find((folder) => folder._id === note.groupId)?.name || "Sem pasta";

  const item = (note: Note) => (
    <li key={note._id}>
      <button
        type="button"
        draggable
        onDragStart={(event) => {
          event.dataTransfer.setData(DRAG_TYPE, note._id);
          event.dataTransfer.effectAllowed = "move";
        }}
        aria-current={selectedId === note._id ? "page" : undefined}
        className={`block w-full rounded-xl px-3 py-2.5 text-left transition ${selectedId === note._id ? "bg-charcoal/[0.08]" : "hover:bg-charcoal/[0.04]"}`}
        onClick={() => onOpen(note)}
      >
        <span className="block truncate text-[13.5px] font-semibold text-charcoal">{note.title || "Sem título"}</span>
        <span className="mt-0.5 block truncate text-[11.5px] text-charcoal/50">
          {folderName(note)} · {noteDate(note)}
          {note.kind === "parecer" ? " · Parecer" : note.kind === "documento" ? " · Documento" : ""}
          {note.shared ? "" : " · só eu"}
        </span>
      </button>
    </li>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 pb-2">
        {area ? <DiaryTodayCard area={area} /> : null}
        <div className="relative">
          <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/35" />
          <input className="input-search !h-9 rounded-xl !pl-9 text-[13px]" value={search} placeholder="Buscar nas notas" aria-label="Buscar nas notas" onChange={(event) => setSearch(event.target.value)} />
        </div>
        <div className="flex items-center gap-1.5">
          {/* No celular a coluna de pastas não cabe: vira seletor. */}
          <select className="input-search !h-8 min-w-0 flex-1 rounded-lg !px-2 !py-0 text-[12.5px] lg:hidden" value={folderId} aria-label="Pasta" onChange={(event) => onFolderChange(event.target.value)}>
            <option value="">Todas as notas</option>
            {folders.map((folder) => (
              <option key={folder._id} value={folder._id}>
                {folder.name}
              </option>
            ))}
          </select>
          <button type="button" className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12.5px] font-medium text-charcoal/60 transition hover:bg-charcoal/[0.05]" aria-haspopup="menu" onClick={(event) => setKindAnchor(event.currentTarget)}>
            {KINDS.find((option) => option.value === kind)?.label} <HiOutlineChevronDown className="h-3.5 w-3.5" />
          </button>
          <Menu anchorEl={kindAnchor} open={Boolean(kindAnchor)} onClose={() => setKindAnchor(null)}>
            {KINDS.map((option) => (
              <MenuItem
                key={option.value}
                selected={option.value === kind}
                onClick={() => {
                  setKind(option.value);
                  setKindAnchor(null);
                }}
              >
                {option.label}
              </MenuItem>
            ))}
          </Menu>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <div className="space-y-2">
            <div className="skeleton h-12 rounded-xl" />
            <div className="skeleton h-12 rounded-xl" />
          </div>
        ) : null}
        {pinned.length ? (
          <section>
            <p className="label-caps px-3 pb-1 pt-2">Fixadas</p>
            <ul className="space-y-0.5">{pinned.map(item)}</ul>
          </section>
        ) : null}
        {others.length ? (
          <section>
            {pinned.length ? <p className="label-caps px-3 pb-1 pt-4">Outras</p> : null}
            <ul className="space-y-0.5">{others.map(item)}</ul>
          </section>
        ) : null}
        {!loading && !shown.length ? (
          <div className="px-3 py-6 text-center text-[13px] text-charcoal/50">
            <p>{query || kind !== "todas" ? "Nada encontrado." : folderId ? "Esta pasta está vazia." : "Nenhuma nota ainda."}</p>
            {canCreate && !query ? (
              <button type="button" className="mt-2 inline-flex items-center gap-1 font-semibold text-tan" onClick={onCreate}>
                <HiOutlinePlus className="h-4 w-4" /> Nova nota
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
