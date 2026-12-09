import { useEffect, useMemo, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import {
  HiOutlineArrowLeft,
  HiOutlineArrowUpTray,
  HiOutlineChatBubbleLeftRight,
  HiOutlineChevronDown,
  HiOutlineClipboardDocumentCheck,
  HiOutlineCog6Tooth,
  HiOutlineDocumentText,
  HiOutlineMagnifyingGlass,
  HiOutlinePaperClip,
  HiOutlinePencilSquare,
  HiOutlinePlus,
  HiOutlineScale,
} from "react-icons/hi2";
import MentionTextarea from "@/components/notes/MentionTextarea";
import NotesMural, { type SpacePanelTab } from "@/components/notes/NotesMural";
import { withMentionLinks, type Mentionable } from "@/lib/mentionables";
import Modal from "@/components/ui/Modal";
import {
  KindBadge,
  PillOption,
  SpaceModal,
  Toggle,
  notePreview,
  peopleLabel,
  shortDate,
} from "@/components/notes/noteUi";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspaceMode } from "@/contexts/WorkspaceModeContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import { uploadToCloudinary } from "@/lib/upload";
import type { Note, NoteKind, NoteSpace } from "@/types";

/*
 * Notas e pareceres: à esquerda, um cartão por espaço (grupo de pessoas) com as notas que a pessoa vê;
 * à direita, o painel do espaço escolhido — Mural (notas compartilhadas com ele) ou Conversa (chat do espaço).
 * Cada espaço tem o seu mural e a sua conversa (no celular: abas Espaços | Mural | Conversa).
 * ?espaco=<id>&aba=conversa|mural abre direto no espaço/aba (links dos avisos).
 * O interruptor de cada linha compartilha a nota com o espaço (só quem escreveu muda).
 * Notas antigas, sem espaço, ficam no cartão "Sem espaço".
 */

type KindFilter = "todas" | NoteKind | "documentos";

const KIND_FILTERS: { value: KindFilter; label: string }[] = [
  { value: "todas", label: "Todas" },
  { value: "nota", label: "Notas" },
  { value: "parecer", label: "Pareceres" },
  { value: "documentos", label: "Documentos" },
];

const normalize = (value: string) =>
  value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function NoteRow({
  note,
  isOwner,
  onOpen,
  onToggle,
}: {
  note: Note;
  isOwner: boolean;
  onOpen: () => void;
  onToggle: (shared: boolean) => void;
}) {
  const preview = notePreview(note);
  return (
    <div
      role="link"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter") onOpen();
      }}
      className="flex cursor-pointer items-center gap-3.5 rounded-2xl bg-charcoal/[0.04] px-4 py-3.5 transition hover:bg-charcoal/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/30"
    >
      <KindBadge kind={note.kind || "nota"} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold text-charcoal">
          {note.title || "Sem título"}
        </p>
        {preview ? (
          <p className="truncate text-[12.5px] text-charcoal/55">{preview}</p>
        ) : null}
        <p className="mt-0.5 flex min-w-0 items-center gap-1 truncate text-[11.5px] text-charcoal/40">
          {shortDate(note.createdAt || note.updatedAt)} ·{" "}
          {note.ownerName || "—"}
          {note.attachments?.length ? (
            <span className="inline-flex shrink-0 items-center gap-0.5 text-tan/80">
              · <HiOutlinePaperClip className="h-3 w-3" />
              {note.attachments.length}
            </span>
          ) : null}
        </p>
      </div>
      <Toggle
        checked={note.shared}
        label={
          note.shared
            ? "Deixar de compartilhar com o grupo"
            : "Compartilhar com o grupo"
        }
        disabled={!isOwner || !note.spaceId}
        title={
          !isOwner
            ? "Só quem escreveu muda o compartilhamento"
            : !note.spaceId
              ? "Escolha um espaço para compartilhar"
              : undefined
        }
        onChange={onToggle}
      />
    </div>
  );
}

function SpaceCard({
  title,
  subtitle,
  notes,
  emptyText,
  currentUserId,
  onOpen,
  onToggle,
  onManage,
  onAdd,
  onChat,
}: {
  title: string;
  subtitle?: string;
  notes: Note[];
  emptyText: string;
  currentUserId: string;
  onOpen: (note: Note) => void;
  onToggle: (note: Note, shared: boolean) => void;
  onManage?: () => void;
  onAdd?: () => void;
  onChat?: () => void;
}) {
  return (
    <section className="card flex min-w-0 flex-col p-5">
      <header className="mb-4 flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate text-[16px] font-semibold text-charcoal">
          {title}
        </h2>
        {subtitle ? (
          <span className="shrink-0 text-[12px] text-charcoal/45">
            {subtitle}
          </span>
        ) : null}
        {onChat ? (
          <button
            type="button"
            onClick={onChat}
            className="rounded-lg p-1.5 text-charcoal/40 transition hover:bg-charcoal/[0.06] hover:text-tan"
            aria-label={`Conversa de ${title}`}
            title="Conversa"
          >
            <HiOutlineChatBubbleLeftRight className="h-4 w-4" />
          </button>
        ) : null}
        {onAdd ? (
          <button
            type="button"
            onClick={onAdd}
            className="rounded-lg p-1.5 text-charcoal/40 transition hover:bg-charcoal/[0.06] hover:text-tan"
            aria-label={`Nova nota em ${title}`}
          >
            <HiOutlinePlus className="h-4 w-4" />
          </button>
        ) : null}
        {onManage ? (
          <button
            type="button"
            onClick={onManage}
            className="rounded-lg p-1.5 text-charcoal/40 transition hover:bg-charcoal/[0.06] hover:text-tan"
            aria-label={`Membros de ${title}`}
          >
            <HiOutlineCog6Tooth className="h-4 w-4" />
          </button>
        ) : null}
      </header>
      <div className="space-y-2.5">
        {notes.map((note) => (
          <NoteRow
            key={note._id}
            note={note}
            isOwner={note.ownerId === currentUserId}
            onOpen={() => onOpen(note)}
            onToggle={(shared) => onToggle(note, shared)}
          />
        ))}
        {notes.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-charcoal/10 px-4 py-6 text-center text-[13px] text-charcoal/40">
            {emptyText}
          </p>
        ) : null}
      </div>
    </section>
  );
}

export default function NotesPage() {
  const { user } = useAuth();
  const router = useRouter();
  const currentUserId = user?._id || "";
  const { mode } = useWorkspaceMode();
  const { data: users } = useAsyncData(() => resources.users.list());
  const [spaces, setSpaces] = useState<NoteSpace[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<KindFilter>("todas");
  const [spaceModal, setSpaceModal] = useState<{
    space: NoteSpace | null;
  } | null>(null);
  const [quick, setQuick] = useState<{
    title: string;
    content: string;
    kind: NoteKind;
    spaceId: string;
    shared: boolean;
  } | null>(null);
  const [quickMentions, setQuickMentions] = useState<Mentionable[]>([]);
  const [quickSaving, setQuickSaving] = useState(false);
  const [mobileTab, setMobileTab] = useState<"espacos" | SpacePanelTab>(
    "espacos",
  );
  const [panelTab, setPanelTab] = useState<SpacePanelTab>("mural");
  const [panelSpaceId, setPanelSpaceId] = useState("");
  const [newMenu, setNewMenu] = useState<HTMLElement | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const isAdmin = user?.role === "admin";

  // Links antigos (/anotacoes?nota=<id>, nas atividades criadas de uma ata) abrem a página da nota.
  const linkedNote =
    typeof router.query.nota === "string" ? router.query.nota : "";
  useEffect(() => {
    if (linkedNote) void router.replace(`/anotacoes/${linkedNote}`);
  }, [linkedNote]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    Promise.all([resources.notes.spaces.list(), resources.notes.list()])
      .then(([spaceList, noteList]) => {
        setSpaces(spaceList);
        setNotes(noteList);
      })
      .catch((err) =>
        setError(apiError(err, "Não foi possível carregar as notas.")),
      )
      .finally(() => setIsLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const query = normalize(search.trim());
    return notes
      .filter((note) =>
        kindFilter === "todas"
          ? true
          : kindFilter === "documentos"
            ? Boolean(note.attachments?.length)
            : (note.kind || "nota") === kindFilter,
      )
      .filter(
        (note) =>
          !query ||
          normalize(`${note.title} ${note.content} ${note.ownerName}`).includes(
            query,
          ),
      )
      .sort((a, b) =>
        (b.createdAt || b.updatedAt).localeCompare(a.createdAt || a.updatedAt),
      );
  }, [notes, search, kindFilter]);

  const spaceIds = new Set(spaces.map((space) => space._id));
  const withoutSpace = filtered.filter(
    (note) => !note.spaceId || !spaceIds.has(note.spaceId),
  );
  const memberSpaces = spaces.filter(
    (space) => space.isMember || space.canManage,
  );
  const defaultSpaceId =
    memberSpaces.find((space) => space.mode === mode)?._id ||
    memberSpaces[0]?._id ||
    "";

  // Painel do espaço: o do link (?espaco=&aba=) ou o da área escolhida no topo (Produção | Comercial).
  const linkedSpace =
    typeof router.query.espaco === "string" ? router.query.espaco : "";
  const linkedTab =
    router.query.aba === "conversa"
      ? "conversa"
      : router.query.aba === "mural"
        ? "mural"
        : "";
  useEffect(() => {
    if (!spaces.length) return;
    if (linkedSpace && spaces.some((space) => space._id === linkedSpace))
      setPanelSpaceId(linkedSpace);
    else if (
      !panelSpaceId ||
      !spaces.some((space) => space._id === panelSpaceId)
    )
      setPanelSpaceId(defaultSpaceId || spaces[0]._id);
    if (linkedTab) {
      setPanelTab(linkedTab);
      setMobileTab(linkedTab);
    }
  }, [spaces, linkedSpace, linkedTab]); // eslint-disable-line react-hooks/exhaustive-deps

  // Trocar a área no topo (Produção | Comercial) leva o painel ao espaço da área.
  useEffect(() => {
    if (!linkedSpace && defaultSpaceId) setPanelSpaceId(defaultSpaceId);
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  function showPanel(spaceId: string, tab: SpacePanelTab) {
    setPanelSpaceId(spaceId);
    setPanelTab(tab);
    setMobileTab(tab);
  }
  function toggleShare(note: Note, shared: boolean) {
    const previous = notes;
    setNotes((current) =>
      current.map((item) =>
        item._id === note._id ? { ...item, shared } : item,
      ),
    );
    resources.notes
      .update(note._id, { shared })
      .then((saved) =>
        setNotes((current) =>
          current.map((item) =>
            item._id === saved._id ? { ...item, ...saved } : item,
          ),
        ),
      )
      .catch((err) => {
        setNotes(previous);
        setError(apiError(err, "Não foi possível mudar o compartilhamento."));
      });
  }

  function openQuick(spaceId?: string, kind: NoteKind = "nota") {
    setQuickMentions([]);
    setQuick({
      title: "",
      content: "",
      kind,
      spaceId: spaceId || panelSpaceId || defaultSpaceId,
      shared: false,
    });
  }

  async function saveQuick() {
    if (!quick) return;
    if (!quick.title.trim() && !quick.content.trim()) {
      setError("Escreva um título ou um texto.");
      return;
    }
    setQuickSaving(true);
    setError("");
    try {
      const note = await resources.notes.create({
        title:
          quick.title.trim() ||
          (quick.kind === "parecer" ? "Novo parecer" : "Atualização do dia"),
        content: withMentionLinks(quick.content, quickMentions),
        kind: quick.kind,
        spaceId: quick.spaceId || undefined,
        shared: Boolean(quick.spaceId) && quick.shared,
      });
      setNotes((current) => [note, ...current]);
      setQuick(null);
    } catch (err) {
      setError(apiError(err, "Não foi possível criar a nota."));
    } finally {
      setQuickSaving(false);
    }
  }

  async function publishToMural(content: string, spaceId: string) {
    setError("");
    try {
      const note = await resources.notes.create({
        title: "Atualização do dia",
        content,
        kind: "nota",
        spaceId,
        shared: true,
      });
      setNotes((current) => [note, ...current]);
    } catch (err) {
      setError(apiError(err, "Não foi possível publicar no mural."));
      throw err;
    }
  }

  /** Sobe um documento (PDF, planilha, imagem...) como uma nota com o arquivo anexado e abre a nota. */
  async function uploadDocument(file: File) {
    setUploading(true);
    setError("");
    try {
      const asset = await uploadToCloudinary(file, "arquivos", {
        fileName: file.name,
      });
      const note = await resources.notes.create({
        title: file.name.replace(/\.[^.]+$/, "") || file.name,
        content: "",
        kind: "nota",
        spaceId: defaultSpaceId || undefined,
        shared: false,
        attachments: [{ name: file.name, url: asset.url }],
      });
      setNotes((current) => [note, ...current]);
      void router.push(`/anotacoes/${note._id}`);
    } catch (err) {
      setError(apiError(err, "Não foi possível enviar o documento."));
    } finally {
      setUploading(false);
    }
  }

  const fullPageHref = (spaceId?: string) =>
    spaceId ? `/anotacoes/nova?espaco=${spaceId}` : "/anotacoes/nova";

  return (
    <>
      <Head>
        <title>Notas e pareceres | Noma</title>
      </Head>

      <header className="mb-5 sm:mb-6">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
          <h1 className="w-full min-w-0 truncate text-[24px] font-semibold leading-tight tracking-tight text-charcoal sm:w-auto sm:flex-1 sm:text-[30px]">
            Notas e pareceres
          </h1>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Link
              href="/"
              className="btn-secondary h-10 shrink-0 rounded-full bg-transparent px-3 sm:px-4"
              aria-label="Voltar ao painel"
              title="Voltar ao painel"
            >
              <HiOutlineArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Painel</span>
            </Link>
            <Link
              href="/anotacoes/pareceres"
              className="btn-secondary h-10 shrink-0 rounded-full px-3 sm:px-4"
              aria-label="Histórico de pareceres"
              title="Histórico de pareceres"
            >
              <HiOutlineClipboardDocumentCheck className="h-4 w-4" />
              <span className="hidden sm:inline">Histórico</span>
            </Link>
            <button
              type="button"
              className="btn-primary h-10 flex-1 justify-center rounded-full pl-4 pr-3 sm:flex-none"
              aria-haspopup="menu"
              aria-expanded={Boolean(newMenu)}
              disabled={uploading}
              onClick={(event) => setNewMenu(event.currentTarget)}
            >
              <HiOutlinePlus className="h-4 w-4" />
              {uploading ? "Enviando..." : "Nova"}
              <HiOutlineChevronDown className="h-3.5 w-3.5 opacity-70" />
            </button>
            <input
              ref={fileRef}
              type="file"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              disabled={uploading}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void uploadDocument(file);
              }}
            />
          </div>
        </div>
        <p className="mt-2 sm:mt-1 text-[13px] text-charcoal/55 sm:text-[13.5px]">
          Espaços por grupo, com mural e conversa. Ative o interruptor para
          compartilhar.
        </p>
        <Menu
          anchorEl={newMenu}
          open={Boolean(newMenu)}
          onClose={() => setNewMenu(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
          slotProps={{
            paper: { sx: { minWidth: 240, mt: 0.75, borderRadius: "14px" } },
          }}
        >
          {(
            [
              {
                key: "rapida",
                icon: <HiOutlinePencilSquare />,
                label: "Nota rápida",
                hint: "Título e texto, sem sair daqui",
              },
              {
                key: "pagina",
                icon: <HiOutlineDocumentText />,
                label: "Página inteira",
                hint: "Editor completo, vínculos e anexos",
              },
              {
                key: "parecer",
                icon: <HiOutlineScale />,
                label: "Parecer",
                hint: "Avaliação com checklist",
              },
              {
                key: "documento",
                icon: <HiOutlineArrowUpTray />,
                label: "Enviar documento",
                hint: "PDF, planilha, imagem (até 10 MB)",
              },
            ] as const
          ).map((item) => (
            <MenuItem
              key={item.key}
              onClick={() => {
                setNewMenu(null);
                if (item.key === "rapida") openQuick();
                else if (item.key === "pagina")
                  void router.push(
                    fullPageHref(panelSpaceId || defaultSpaceId),
                  );
                else if (item.key === "parecer")
                  void router.push(
                    `${fullPageHref(panelSpaceId || defaultSpaceId)}${panelSpaceId || defaultSpaceId ? "&" : "?"}tipo=parecer`,
                  );
                else fileRef.current?.click();
              }}
              sx={{ gap: 1.5, py: 1.1, alignItems: "flex-start" }}
            >
              <span className="mt-0.5 text-[17px] text-tan">{item.icon}</span>
              <span className="min-w-0">
                <span className="block text-[13.5px] font-semibold text-charcoal">
                  {item.label}
                </span>
                <span className="block text-[11.5px] text-charcoal/50">
                  {item.hint}
                </span>
              </span>
            </MenuItem>
          ))}
        </Menu>
      </header>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/35" />
          <input
            className="input-search pl-9"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar notas e pareceres"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {KIND_FILTERS.map((option) => (
            <PillOption
              key={option.value}
              active={kindFilter === option.value}
              onClick={() => setKindFilter(option.value)}
            >
              {option.label}
            </PillOption>
          ))}
          <button
            type="button"
            className="rounded-full border border-dashed border-tan/60 px-4 py-2 text-[13px] font-semibold text-tan transition hover:bg-tan/10"
            onClick={() => setSpaceModal({ space: null })}
          >
            + Novo espaço
          </button>
        </div>
      </div>

      {error ? <p className="mb-4 text-sm text-burgundy">{error}</p> : null}

      <div
        className="mb-4 flex gap-1 rounded-full bg-charcoal/[0.05] p-1 lg:hidden"
        role="tablist"
        aria-label="Seções das anotações"
      >
        {(
          [
            ["espacos", "Espaços"],
            ["mural", "Mural"],
            ["conversa", "Conversa"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mobileTab === value}
            onClick={() => {
              setMobileTab(value);
              if (value !== "espacos") setPanelTab(value);
            }}
            className={`flex-1 rounded-full px-4 py-2 text-[13px] font-semibold transition ${mobileTab === value ? "bg-charcoal text-surface shadow-soft" : "text-charcoal/60"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
        <div
          className={`min-w-0 space-y-5 ${mobileTab === "espacos" ? "" : "hidden lg:block"}`}
        >
          {isLoading ? (
            <>
              <div className="skeleton h-64 rounded-3xl" />
              <div className="skeleton h-64 rounded-3xl" />
            </>
          ) : (
            <>
              {spaces.map((space) => (
                <SpaceCard
                  key={space._id}
                  title={space.name}
                  subtitle={peopleLabel(space.memberIds.length)}
                  notes={filtered.filter((note) => note.spaceId === space._id)}
                  emptyText={
                    search || kindFilter !== "todas"
                      ? "Nada encontrado neste espaço."
                      : "Nenhuma nota neste espaço ainda."
                  }
                  currentUserId={currentUserId}
                  onOpen={(note) => void router.push(`/anotacoes/${note._id}`)}
                  onToggle={toggleShare}
                  onAdd={
                    space.isMember || space.canManage
                      ? () => openQuick(space._id)
                      : undefined
                  }
                  onChat={() => showPanel(space._id, "conversa")}
                  onManage={() => setSpaceModal({ space })}
                />
              ))}
              {withoutSpace.length ? (
                <SpaceCard
                  title="Sem espaço"
                  subtitle="só você e quem você convidou"
                  notes={withoutSpace}
                  emptyText=""
                  currentUserId={currentUserId}
                  onOpen={(note) => void router.push(`/anotacoes/${note._id}`)}
                  onToggle={toggleShare}
                />
              ) : null}
            </>
          )}
        </div>

        <aside
          className={`min-w-0 lg:sticky lg:top-4 lg:flex lg:h-[calc(100vh-2rem)] lg:flex-col ${mobileTab !== "espacos" ? "flex flex-col" : "hidden lg:flex"}`}
        >
          <NotesMural
            notes={notes}
            spaces={spaces}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
            spaceId={panelSpaceId}
            onSpaceChange={setPanelSpaceId}
            tab={panelTab}
            onTabChange={(tab) => {
              setPanelTab(tab);
              if (mobileTab !== "espacos") setMobileTab(tab);
            }}
            loading={isLoading}
            onPublish={publishToMural}
          />
        </aside>
      </div>

      <p className="mt-5 text-[12.5px] text-charcoal/45">
        Ligado = compartilhado com o grupo. Nota = anotação do dia; Parecer =
        avaliação formal.
      </p>

      <SpaceModal
        open={Boolean(spaceModal)}
        space={spaceModal?.space}
        users={users || []}
        currentUserId={currentUserId}
        onClose={() => setSpaceModal(null)}
        onSaved={(saved) =>
          setSpaces((current) =>
            current.some((space) => space._id === saved._id)
              ? current.map((space) =>
                  space._id === saved._id ? saved : space,
                )
              : [...current, saved],
          )
        }
        onDeleted={(id) => {
          setSpaces((current) => current.filter((space) => space._id !== id));
          setNotes((current) =>
            current.map((note) =>
              note.spaceId === id
                ? { ...note, spaceId: undefined, shared: false }
                : note,
            ),
          );
        }}
      />

      <Modal
        open={Boolean(quick)}
        onClose={() => setQuick(null)}
        title="Nova nota"
        description="Uma anotação rápida. Para checklist, vínculos e anexos, escreva em página inteira."
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Link
              href={fullPageHref(quick?.spaceId)}
              className="text-[13px] font-semibold text-tan hover:underline"
            >
              Escrever em página inteira
            </Link>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setQuick(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={quickSaving}
                onClick={() => void saveQuick()}
              >
                {quickSaving ? "Salvando..." : "Publicar nota"}
              </button>
            </div>
          </div>
        }
      >
        {quick ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {(["nota", "parecer"] as NoteKind[]).map((kind) => (
                <PillOption
                  key={kind}
                  active={quick.kind === kind}
                  onClick={() => setQuick({ ...quick, kind })}
                >
                  {kind === "nota" ? "Nota" : "Parecer"}
                </PillOption>
              ))}
            </div>
            <input
              className="input-search"
              value={quick.title}
              autoFocus
              placeholder="Título (opcional)"
              onChange={(event) =>
                setQuick({ ...quick, title: event.target.value })
              }
            />
            <MentionTextarea
              className="input-search min-h-[140px] resize-y"
              value={quick.content}
              picked={quickMentions}
              onPick={setQuickMentions}
              placeholder="O que foi feito, travas e próximos passos · @ menciona pessoas, clientes e projetos"
              onChange={(content) => setQuick({ ...quick, content })}
            />
            <div>
              <p className="label-caps mb-1.5">Espaço</p>
              <div className="flex flex-wrap gap-1.5">
                {memberSpaces.map((space) => (
                  <PillOption
                    key={space._id}
                    active={quick.spaceId === space._id}
                    onClick={() => setQuick({ ...quick, spaceId: space._id })}
                  >
                    {space.name.replace(/^Espaço\s+/i, "")}
                  </PillOption>
                ))}
                <PillOption
                  active={!quick.spaceId}
                  onClick={() =>
                    setQuick({ ...quick, spaceId: "", shared: false })
                  }
                >
                  Sem espaço
                </PillOption>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-charcoal/[0.04] px-4 py-3">
              <div>
                <p className="text-[13.5px] font-medium text-charcoal">
                  Compartilhar com o grupo
                </p>
                <p className="text-[12px] text-charcoal/50">
                  {quick.shared && quick.spaceId
                    ? `Todo o ${spaces.find((space) => space._id === quick.spaceId)?.name || "espaço"} vê.`
                    : "Só você vê esta nota."}
                </p>
              </div>
              <Toggle
                checked={quick.shared && Boolean(quick.spaceId)}
                disabled={!quick.spaceId}
                label="Compartilhar com o grupo"
                onChange={(shared) => setQuick({ ...quick, shared })}
              />
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
