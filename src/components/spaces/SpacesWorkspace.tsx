import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  HiOutlineArrowUpTray,
  HiOutlineBell,
  HiOutlineChatBubbleLeftRight,
  HiOutlineChevronDown,
  HiOutlineChevronLeft,
  HiOutlineClipboardDocumentCheck,
  HiOutlineCog6Tooth,
  HiOutlineMagnifyingGlass,
  HiOutlinePencilSquare,
  HiOutlinePlus,
  HiOutlineUsers,
  HiOutlineXMark,
} from "react-icons/hi2";
import NotesMural from "@/components/notes/NotesMural";
import { canEditPage } from "@/components/notes/NotePageEditor";
import { KIND_LETTER } from "@/components/notes/noteUi";
import ObsidianImport from "@/components/spaces/ObsidianImport";
import SpaceAlertsPanel from "@/components/spaces/SpaceAlertsPanel";
import SpacePeople from "@/components/spaces/SpacePeople";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspaceMode } from "@/contexts/WorkspaceModeContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import { uploadToCloudinary } from "@/lib/upload";
import type { Note, NoteKind, NoteSpace } from "@/types";

/*
 * Espaços (antigas "Anotações" / "Notas e pareceres"), em três painéis no estilo Notion:
 * - Esquerda: árvore de espaços (grupos que abrem e fecham, contador de páginas, "+" por espaço),
 *   busca por página, filtro por tipo (Todas, Notas, Pareceres, Docs) e "+ Novo espaço".
 *   Página não compartilhada com o espaço mostra "Só eu".
 * - Centro: a página aberta (NotePageEditor), com o modo Editar.
 * - Direita: começa fechado; abre por "Mural e conversa" (ou Pessoas / Avisos do cabeçalho), com as abas
 *   Mural, Conversa, Pessoas e Avisos — tudo do espaço da página.
 * Responsivo: acima de 1180 px os três painéis; até 1180 px o painel direito substitui a página;
 * até 760 px um painel por vez, com "‹ Páginas" para voltar.
 * Endereço: ?pagina=<id> abre a página; ?espaco=<id>&aba=mural|conversa|pessoas|avisos abre o painel
 * (links dos avisos); ?nova=1&espaco=&tipo= abre uma página nova.
 */

const NotePageEditor = dynamic(() => import("@/components/notes/NotePageEditor"), {
  ssr: false,
  loading: () => <div className="skeleton h-[420px] rounded-3xl" />,
});

type KindFilter = "todas" | NoteKind;
type RightTab = "mural" | "conversa" | "pessoas" | "avisos";
type MobilePane = "tree" | "page" | "right";

const KIND_FILTERS: { value: KindFilter; label: string }[] = [
  { value: "todas", label: "Todas" },
  { value: "nota", label: "Notas" },
  { value: "parecer", label: "Pareceres" },
  { value: "documento", label: "Docs" },
];

const RIGHT_TABS: { value: RightTab; label: string }[] = [
  { value: "mural", label: "Mural" },
  { value: "conversa", label: "Conversa" },
  { value: "pessoas", label: "Pessoas" },
  { value: "avisos", label: "Avisos" },
];

const NO_SPACE = "sem-espaco";

const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const shortName = (space?: NoteSpace) => (space ? space.name.replace(/^Espaço\s+/i, "") : "Sem espaço");
const isRightTab = (value: unknown): value is RightTab => RIGHT_TABS.some((tab) => tab.value === value);

interface Selection {
  spaceId: string;
  /** Página aberta (vazio = nenhuma ou página nova ainda não salva). */
  pageId: string;
  /** Chave do editor: muda ao abrir outra página, não quando a página nova é criada. */
  editorKey: string;
  preset?: { spaceId?: string; kind?: NoteKind };
}

function HeaderButton({ icon, label, count, active, onClick }: { icon: JSX.Element; label: string; count?: number; active?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold transition ${
        active ? "bg-charcoal text-surface" : "bg-charcoal/[0.06] text-charcoal/75 hover:bg-charcoal/10 hover:text-charcoal"
      }`}
    >
      <span className="text-[15px]">{icon}</span>
      <span className="hidden min-[420px]:inline">{label}</span>
      {count ? <span className={`rounded-full px-1.5 text-[10.5px] ${active ? "bg-surface/20" : "bg-tan text-on-accent"}`}>{count}</span> : null}
    </button>
  );
}

const MURAL_TITLE = "Atualização do dia";

/** Recado publicado no mural (os antigos são reconhecidos pelo título): aparece só no mural. */
const isMuralPost = (note: Note) => note.mural === true || (Boolean(note.spaceId) && note.shared && (note.kind || "nota") === "nota" && note.title.trim() === MURAL_TITLE);

export default function SpacesWorkspace() {
  const router = useRouter();
  const { user } = useAuth();
  const { spaceMode } = useWorkspaceMode();
  const currentUserId = user?._id || "";
  const isAdmin = user?.role === "admin";
  const { data: users } = useAsyncData(() => resources.users.list());

  const [spaces, setSpaces] = useState<NoteSpace[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<KindFilter>("todas");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [selection, setSelection] = useState<Selection | null>(null);
  const [editing, setEditing] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [rightTab, setRightTab] = useState<RightTab>("mural");
  const [mobilePane, setMobilePane] = useState<MobilePane>("tree");
  const [spaceForm, setSpaceForm] = useState<{ space: NoteSpace | null; name: string } | null>(null);
  const [savingSpace, setSavingSpace] = useState(false);
  const [obsidianOpen, setObsidianOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const newCounter = useRef(0);
  const routeHandled = useRef("");

  useEffect(() => {
    Promise.all([resources.notes.spaces.list(), resources.notes.list()])
      .then(([spaceList, noteList]) => {
        setSpaces(spaceList);
        setNotes(noteList);
      })
      .catch((err) => setError(apiError(err, "Não foi possível carregar os espaços.")))
      .finally(() => setLoading(false));
  }, []);

  const spaceIds = useMemo(() => new Set(spaces.map((space) => space._id)), [spaces]);
  const writableSpaces = spaces.filter((space) => space.canWrite !== false && (space.isMember || space.myRole === "admin"));
  const defaultSpaceId = writableSpaces.find((space) => space.mode === spaceMode)?._id || writableSpaces[0]?._id || spaces[0]?._id || "";
  const spaceOfNote = (note: Note) => (note.spaceId && spaceIds.has(note.spaceId) ? note.spaceId : NO_SPACE);

  /* ---------- Endereço (?pagina= / ?espaco=&aba= / ?nova=1) ---------- */

  const isNarrow = () => typeof window !== "undefined" && window.innerWidth <= 760;
  /** Até esta largura o painel da direita ocupa o lugar da página. */
  const rightCoversPage = () => typeof window !== "undefined" && window.innerWidth <= 1180;

  useEffect(() => {
    if (loading || !router.isReady) return;
    const signature = JSON.stringify(router.query);
    if (routeHandled.current === signature) return;
    routeHandled.current = signature;
    const pagina = typeof router.query.pagina === "string" ? router.query.pagina : "";
    const espaco = typeof router.query.espaco === "string" ? router.query.espaco : "";
    const aba = router.query.aba;
    if (router.query.nova === "1") {
      const kind = router.query.tipo === "parecer" || router.query.tipo === "documento" ? (router.query.tipo as NoteKind) : "nota";
      newPage(espaco && spaceIds.has(espaco) ? espaco : defaultSpaceId, kind);
      return;
    }
    if (pagina) {
      const note = notes.find((item) => item._id === pagina);
      openPage(pagina, note ? spaceOfNote(note) : espaco || "", false);
    } else if (espaco && spaceIds.has(espaco)) {
      setSelection((current) => (current?.spaceId === espaco ? current : { spaceId: espaco, pageId: "", editorKey: `space-${espaco}` }));
      setMobilePane("page");
    } else if (!selection) {
      // Primeira visita: abre a página mais recente do espaço da área escolhida no topo (no celular, a árvore).
      const first = notes.filter((note) => spaceOfNote(note) === defaultSpaceId && !isMuralPost(note)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      if (first && !isNarrow()) openPage(first._id, defaultSpaceId, false);
      else if (defaultSpaceId) setSelection({ spaceId: defaultSpaceId, pageId: "", editorKey: `space-${defaultSpaceId}` });
    }
    if (isRightTab(aba)) openRight(aba, espaco && spaceIds.has(espaco) ? espaco : undefined);
  }, [loading, router.isReady, router.query]); // eslint-disable-line react-hooks/exhaustive-deps

  function syncUrl(query: Record<string, string>) {
    routeHandled.current = JSON.stringify(query);
    void router.replace({ pathname: "/anotacoes", query }, undefined, { shallow: true });
  }

  /* ---------- Ações ---------- */

  function openPage(pageId: string, spaceId: string, updateUrl = true) {
    setSelection({ spaceId: spaceId === NO_SPACE ? "" : spaceId, pageId, editorKey: pageId });
    setEditing(false);
    setMobilePane("page");
    if (rightCoversPage()) setRightOpen(false);
    if (updateUrl) syncUrl({ pagina: pageId });
  }

  function newPage(spaceId: string, kind: NoteKind = "nota") {
    newCounter.current += 1;
    setSelection({ spaceId, pageId: "", editorKey: `nova-${newCounter.current}`, preset: { spaceId, kind } });
    setEditing(true);
    setMobilePane("page");
    if (rightCoversPage()) setRightOpen(false);
    if (spaceId) setCollapsed((current) => new Set([...current].filter((id) => id !== spaceId)));
  }

  function openRight(tab: RightTab, spaceId?: string) {
    if (spaceId) setSelection((current) => (current && current.spaceId === spaceId ? current : { spaceId, pageId: "", editorKey: `space-${spaceId}` }));
    setRightTab(tab);
    setRightOpen(true);
    setMobilePane("right");
  }

  function closeRight() {
    setRightOpen(false);
    setMobilePane("page");
  }

  function toggleGroup(id: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function upsertNote(note: Note) {
    setNotes((current) => (current.some((item) => item._id === note._id) ? current.map((item) => (item._id === note._id ? { ...item, ...note } : item)) : [note, ...current]));
  }

  function upsertSpace(space: NoteSpace) {
    setSpaces((current) => (current.some((item) => item._id === space._id) ? current.map((item) => (item._id === space._id ? space : item)) : [...current, space]));
  }

  async function publishToMural(content: string, spaceId: string) {
    setError("");
    try {
      const note = await resources.notes.create({ title: MURAL_TITLE, content, kind: "nota", spaceId, shared: true, mural: true });
      upsertNote(note);
    } catch (err) {
      setError(apiError(err, "Não foi possível publicar no mural."));
      throw err;
    }
  }

  /** Sobe um arquivo como página do tipo Documento no espaço aberto e abre a página. */
  async function uploadDocument(file: File) {
    setUploading(true);
    setError("");
    try {
      const asset = await uploadToCloudinary(file, "arquivos", { fileName: file.name });
      const target = currentSpace && currentSpace.canWrite !== false ? currentSpace._id : defaultSpaceId;
      const note = await resources.notes.create({
        title: file.name.replace(/\.[^.]+$/, "") || file.name,
        content: "",
        kind: "documento",
        spaceId: target || undefined,
        shared: false,
        attachments: [{ name: file.name, url: asset.url }],
      });
      upsertNote(note);
      openPage(note._id, target || NO_SPACE);
    } catch (err) {
      setError(apiError(err, "Não foi possível enviar o documento."));
    } finally {
      setUploading(false);
    }
  }

  async function saveSpaceForm() {
    if (!spaceForm) return;
    const name = spaceForm.name.trim();
    if (!name) return;
    setSavingSpace(true);
    try {
      if (spaceForm.space) {
        upsertSpace(await resources.notes.spaces.update(spaceForm.space._id, { name }));
      } else {
        const created = await resources.notes.spaces.create({ name });
        upsertSpace(created);
        // Espaço novo começa só com os administradores e quem criou: abre Pessoas para chamar a equipe.
        openRight("pessoas", created._id);
      }
      setSpaceForm(null);
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar o espaço."));
    } finally {
      setSavingSpace(false);
    }
  }

  async function deleteSpace(space: NoteSpace) {
    const ok = await confirmDialog({
      title: `Excluir "${space.name}"?`,
      message: "As páginas do espaço não são apagadas: ficam sem espaço e deixam de ser compartilhadas.",
      confirmLabel: "Excluir",
      danger: true,
    });
    if (!ok) return;
    try {
      await resources.notes.spaces.remove(space._id);
      setSpaces((current) => current.filter((item) => item._id !== space._id));
      setNotes((current) => current.map((note) => (note.spaceId === space._id ? { ...note, spaceId: undefined, shared: false } : note)));
      setSpaceForm(null);
      setSelection(null);
      setRightOpen(false);
    } catch (err) {
      setError(apiError(err, "Não foi possível excluir o espaço."));
    }
  }

  /* ---------- Árvore ---------- */

  const query = normalize(search.trim());
  const visibleNotes = useMemo(
    () =>
      notes
        .filter((note) => !isMuralPost(note))
        .filter((note) => kindFilter === "todas" || (note.kind || "nota") === kindFilter)
        .filter((note) => !query || normalize(`${note.title} ${note.content}`).includes(query))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || b.updatedAt.localeCompare(a.updatedAt)),
    [notes, kindFilter, query],
  );
  const groups = [
    ...spaces.map((space) => ({ id: space._id, space, label: shortName(space), pages: visibleNotes.filter((note) => note.spaceId === space._id) })),
    { id: NO_SPACE, space: undefined, label: "Sem espaço", pages: visibleNotes.filter((note) => spaceOfNote(note) === NO_SPACE) },
  ].filter((group) => group.space || group.pages.length);

  const currentSpace = spaces.find((space) => space._id === selection?.spaceId);
  const currentNote = notes.find((note) => note._id === selection?.pageId);
  const rightSpace = currentSpace || spaces.find((space) => space._id === defaultSpaceId);
  const muralCount = rightSpace ? notes.filter((note) => note.shared && note.spaceId === rightSpace._id).length : 0;
  const peopleCount = rightSpace ? (rightSpace.people?.length ?? rightSpace.memberIds.length) + (rightSpace.invites?.length || 0) : 0;
  const canEditCurrent = currentNote ? canEditPage(currentNote, spaces, currentUserId) : false;

  const headerActions = (
    <>
      <HeaderButton icon={<HiOutlineBell />} label="Avisos" active={rightOpen && rightTab === "avisos"} onClick={() => (rightOpen && rightTab === "avisos" ? closeRight() : openRight("avisos"))} />
      <HeaderButton icon={<HiOutlineUsers />} label="Pessoas" count={peopleCount} active={rightOpen && rightTab === "pessoas"} onClick={() => (rightOpen && rightTab === "pessoas" ? closeRight() : openRight("pessoas"))} />
      <HeaderButton
        icon={<HiOutlineChatBubbleLeftRight />}
        label="Mural e conversa"
        count={muralCount}
        active={rightOpen && (rightTab === "mural" || rightTab === "conversa")}
        onClick={() => (rightOpen && (rightTab === "mural" || rightTab === "conversa") ? closeRight() : openRight(rightTab === "conversa" ? "conversa" : "mural"))}
      />
      {selection && (selection.pageId ? canEditCurrent : true) && !editing && (selection.pageId || selection.preset) ? (
        <button type="button" className="btn-secondary h-9 rounded-full px-3.5 text-[12.5px]" onClick={() => setEditing(true)}>
          <HiOutlinePencilSquare className="h-4 w-4" /> Editar
        </button>
      ) : null}
    </>
  );

  const paneBase = "min-h-0 flex-col";
  const treeClass = `${paneBase} ${mobilePane === "tree" ? "flex" : "hidden min-[761px]:flex"} w-full min-[761px]:w-[264px] min-[761px]:shrink-0 min-[761px]:border-r min-[761px]:border-charcoal/[0.07]`;
  const centerClass = `${paneBase} hidden min-[1181px]:flex ${rightOpen ? "" : "min-[761px]:flex"} ${mobilePane === "page" ? "max-[760px]:flex" : ""} min-w-0 flex-1`;
  const rightClass = rightOpen
    ? `${paneBase} hidden min-[761px]:flex ${mobilePane === "right" ? "max-[760px]:flex" : ""} min-w-0 flex-1 min-[1181px]:w-[380px] min-[1181px]:flex-none min-[1181px]:border-l min-[1181px]:border-charcoal/[0.07]`
    : "hidden";

  return (
    <>
      <Head>
        <title>Espaços | Noma</title>
      </Head>

      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] text-charcoal/45">Rotina · espaços de trabalho</p>
          <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-charcoal sm:text-[30px]">Espaços</h1>
          <p className="mt-0.5 text-[13px] text-charcoal/55">Páginas, mural e conversa de cada equipe.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/anotacoes/pareceres" className="btn-ghost h-10 w-auto shrink-0 gap-1.5 px-3 text-[13px] font-semibold" title="Histórico de pareceres" aria-label="Histórico de pareceres">
            <HiOutlineClipboardDocumentCheck className="h-4 w-4" />
            <span className="hidden sm:inline">Histórico</span>
          </Link>
          <button type="button" className="btn-secondary h-10 rounded-full px-3" disabled={uploading} onClick={() => fileRef.current?.click()} title="Enviar documento (PDF, planilha, imagem)">
            <HiOutlineArrowUpTray className="h-4 w-4" />
            <span className="hidden sm:inline">{uploading ? "Enviando..." : "Enviar documento"}</span>
          </button>
          <button
            type="button"
            className="btn-primary h-10 rounded-full px-4"
            disabled={!writableSpaces.length && !spaces.length}
            onClick={() => newPage(currentSpace && currentSpace.canWrite !== false ? currentSpace._id : defaultSpaceId)}
          >
            <HiOutlinePlus className="h-4 w-4" /> Nova página
          </button>
          <input
            ref={fileRef}
            type="file"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void uploadDocument(file);
            }}
          />
        </div>
      </header>

      {error ? <p className="mb-3 text-sm text-burgundy">{error}</p> : null}

      <div className="card flex h-[calc(100dvh-236px)] min-h-[520px] overflow-hidden rounded-3xl p-0">
        {/* ---------- Esquerda: árvore ---------- */}
        <aside className={treeClass} aria-label="Espaços e páginas">
          <div className="space-y-2.5 p-3 pb-2">
            <div className="relative">
              <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/35" />
              <input className="input-search h-9 rounded-xl pl-9 text-[13px]" value={search} placeholder="Buscar página" aria-label="Buscar página" onChange={(event) => setSearch(event.target.value)} />
            </div>
            <div className="seg w-full" role="tablist" aria-label="Tipo de página">
              {KIND_FILTERS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="tab"
                  aria-selected={kindFilter === option.value}
                  className="seg-item flex-1 px-2 py-1 text-[11.5px]"
                  onClick={() => setKindFilter(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
            <p className="label-caps px-2 pb-1 pt-2">Espaços</p>
            {loading ? (
              <div className="space-y-2 px-2">
                <div className="skeleton h-7 rounded-lg" />
                <div className="skeleton h-7 rounded-lg" />
                <div className="skeleton h-7 rounded-lg" />
              </div>
            ) : (
              groups.map((group) => {
                const open = Boolean(query) || !collapsed.has(group.id);
                const canAdd = group.space && group.space.canWrite !== false;
                const activeSpace = selection?.spaceId === group.id && !selection.pageId;
                return (
                  <div key={group.id} className="mb-1">
                    <div className={`group/space flex items-center gap-1 rounded-lg pr-1 ${activeSpace ? "bg-charcoal/[0.06]" : "hover:bg-charcoal/[0.04]"}`}>
                      <button
                        type="button"
                        className="rounded p-1.5 text-charcoal/40 hover:text-charcoal"
                        aria-label={open ? `Fechar ${group.label}` : `Abrir ${group.label}`}
                        aria-expanded={open}
                        onClick={() => toggleGroup(group.id)}
                      >
                        <HiOutlineChevronDown className={`h-3.5 w-3.5 transition ${open ? "" : "-rotate-90"}`} />
                      </button>
                      <button
                        type="button"
                        className="min-w-0 flex-1 truncate py-1.5 text-left text-[13px] font-semibold text-charcoal"
                        onClick={() => {
                          if (!group.space) return toggleGroup(group.id);
                          setSelection({ spaceId: group.id, pageId: "", editorKey: `space-${group.id}` });
                          setEditing(false);
                          setMobilePane("page");
                          if (isNarrow()) setRightOpen(false);
                          syncUrl({ espaco: group.id });
                        }}
                      >
                        {group.label}
                      </button>
                      <span className="rounded-full bg-tan px-1.5 text-[10.5px] font-semibold text-on-accent" title={`${group.pages.length} páginas`}>
                        {group.pages.length}
                      </span>
                      {group.space?.canManage ? (
                        <button
                          type="button"
                          className="rounded p-1 text-charcoal/35 opacity-0 transition hover:text-charcoal focus:opacity-100 group-hover/space:opacity-100"
                          aria-label={`Configurar ${group.label}`}
                          onClick={() => setSpaceForm({ space: group.space!, name: group.space!.name })}
                        >
                          <HiOutlineCog6Tooth className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                      {canAdd ? (
                        <button
                          type="button"
                          className="flex h-6 w-6 items-center justify-center rounded-full bg-charcoal/[0.07] text-charcoal/60 transition hover:bg-tan hover:text-on-accent"
                          aria-label={`Nova página em ${group.label}`}
                          title={`Nova página em ${group.label}`}
                          onClick={() => newPage(group.id)}
                        >
                          <HiOutlinePlus className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                    {open ? (
                      <ul className="mt-0.5 space-y-px pl-3">
                        {group.pages.map((note) => {
                          const active = selection?.pageId === note._id;
                          const kind = note.kind || "nota";
                          return (
                            <li key={note._id}>
                              <button
                                type="button"
                                onClick={() => openPage(note._id, spaceOfNote(note))}
                                aria-current={active ? "page" : undefined}
                                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition ${active ? "bg-charcoal/[0.08] text-charcoal" : "text-charcoal/75 hover:bg-charcoal/[0.04]"}`}
                              >
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold ${
                                    kind === "parecer" ? "bg-tan text-on-accent" : kind === "documento" ? "border border-tan/50 text-tan" : "bg-charcoal/[0.08] text-charcoal/60"
                                  }`}
                                  aria-hidden
                                >
                                  {KIND_LETTER[kind] || "N"}
                                </span>
                                <span className="min-w-0 flex-1 truncate text-[12.5px]">{note.title || "Sem título"}</span>
                                {!note.shared ? (
                                  <span className="shrink-0 rounded-full border border-charcoal/15 px-1.5 text-[10px] text-charcoal/50" title="Só você vê esta página">
                                    Só eu
                                  </span>
                                ) : null}
                              </button>
                            </li>
                          );
                        })}
                        {group.pages.length === 0 ? <li className="px-2 py-1 text-[11.5px] text-charcoal/40">{query || kindFilter !== "todas" ? "Nada encontrado." : "Nenhuma página ainda."}</li> : null}
                      </ul>
                    ) : null}
                  </div>
                );
              })
            )}
          </nav>
          <div className="border-t border-charcoal/[0.07] p-2">
            <button type="button" className="w-full rounded-lg px-2 py-2 text-left text-[12.5px] font-semibold text-tan transition hover:bg-tan/10" onClick={() => setSpaceForm({ space: null, name: "" })}>
              + Novo espaço
            </button>
            <button type="button" className="w-full rounded-lg px-2 py-2 text-left text-[12.5px] font-semibold text-charcoal/65 transition hover:bg-charcoal/[0.05] hover:text-charcoal" onClick={() => setObsidianOpen(true)}>
              Trazer notas do Obsidian
            </button>
          </div>
        </aside>

        {/* ---------- Centro: página ---------- */}
        <section className={centerClass} aria-label="Página">
          <div className="flex items-center gap-2 border-b border-charcoal/[0.07] px-3 py-2 min-[761px]:hidden">
            <button type="button" className="inline-flex items-center gap-1 text-[13px] font-semibold text-tan" onClick={() => setMobilePane("tree")}>
              <HiOutlineChevronLeft className="h-4 w-4" /> Páginas
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-6">
            {loading ? (
              <div className="space-y-4">
                <div className="skeleton h-5 w-48 rounded-full" />
                <div className="skeleton h-10 w-2/3 rounded-2xl" />
                <div className="skeleton h-[300px] rounded-3xl" />
              </div>
            ) : selection && (selection.pageId || selection.preset) ? (
              <NotePageEditor
                key={selection.editorKey}
                noteId={selection.pageId || undefined}
                preset={selection.preset}
                spaces={spaces}
                users={users || []}
                editing={editing}
                onEditingChange={setEditing}
                actions={headerActions}
                onCreated={(note) => {
                  upsertNote(note);
                  setSelection((current) => (current ? { ...current, pageId: note._id, spaceId: note.spaceId || "" } : current));
                  syncUrl({ pagina: note._id });
                }}
                onSaved={(note) => {
                  upsertNote(note);
                  setSelection((current) => (current && current.pageId === note._id && (note.spaceId || "") !== current.spaceId ? { ...current, spaceId: note.spaceId || "" } : current));
                }}
                onDeleted={(id) => {
                  setNotes((current) => current.filter((note) => note._id !== id));
                  setSelection((current) => (current ? { spaceId: current.spaceId, pageId: "", editorKey: `space-${current.spaceId}` } : current));
                  setEditing(false);
                  syncUrl(selection.spaceId ? { espaco: selection.spaceId } : {});
                }}
                onCreateSpace={() => setSpaceForm({ space: null, name: "" })}
              />
            ) : (
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="pt-1.5 text-[12.5px] text-charcoal/50">{currentSpace ? shortName(currentSpace) : "Espaços"}</p>
                  {currentSpace ? <div className="flex flex-wrap items-center gap-1.5">{headerActions}</div> : null}
                </div>
                <h2 className="mt-4 text-[26px] font-semibold tracking-tight text-charcoal sm:text-[30px]">{currentSpace ? currentSpace.name : "Escolha um espaço"}</h2>
                <p className="mt-2 text-[13px] text-charcoal/55">
                  {currentSpace
                    ? currentSpace.canWrite === false
                      ? "Você tem acesso só de leitura neste espaço. Escolha uma página na lista."
                      : "Escolha uma página na lista ou crie uma nova neste espaço."
                    : "Escolha uma página na lista ou crie um espaço novo."}
                </p>
                {currentSpace && currentSpace.canWrite !== false ? (
                  <div className="mt-5 flex flex-wrap gap-2">
                    {(["nota", "parecer", "documento"] as NoteKind[]).map((kind) => (
                      <button key={kind} type="button" className="btn-secondary rounded-full px-4" onClick={() => newPage(currentSpace._id, kind)}>
                        <HiOutlinePlus className="h-4 w-4" /> {kind === "nota" ? "Nota" : kind === "parecer" ? "Parecer" : "Documento"}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </section>

        {/* ---------- Direita: Mural, Conversa, Pessoas, Avisos ---------- */}
        <aside className={rightClass} aria-label="Mural e conversa">
          <div className="flex items-center gap-2 border-b border-charcoal/[0.07] px-3 py-2.5">
            <button type="button" className="inline-flex items-center gap-1 text-[13px] font-semibold text-tan min-[1181px]:hidden" onClick={closeRight}>
              <HiOutlineChevronLeft className="h-4 w-4" /> {selection?.pageId ? "Página" : "Voltar"}
            </button>
            <p className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-charcoal max-[1180px]:text-right">{rightSpace?.name || "Espaço"}</p>
            <button type="button" className="hidden rounded-md p-1 text-charcoal/40 hover:text-charcoal min-[1181px]:block" aria-label="Fechar painel" onClick={closeRight}>
              <HiOutlineXMark className="h-4 w-4" />
            </button>
          </div>
          <div className="px-3 pt-3">
            <div className="seg w-full" role="tablist" aria-label="Painel do espaço">
              {RIGHT_TABS.map((tab) => (
                <button key={tab.value} type="button" role="tab" aria-selected={rightTab === tab.value} className="seg-item flex-1 px-2 py-1.5 text-[12px]" onClick={() => setRightTab(tab.value)}>
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3">
            {!rightSpace ? (
              <p className="text-[13px] text-charcoal/50">Escolha um espaço.</p>
            ) : rightTab === "mural" || rightTab === "conversa" ? (
              <NotesMural
                notes={notes}
                spaces={spaces}
                currentUserId={currentUserId}
                isAdmin={isAdmin}
                spaceId={rightSpace._id}
                onSpaceChange={() => undefined}
                tab={rightTab}
                onTabChange={(tab) => setRightTab(tab)}
                hideTabs
                embedded
                loading={loading}
                onPublish={publishToMural}
              />
            ) : rightTab === "pessoas" ? (
              <SpacePeople space={rightSpace} users={users || []} currentUserId={currentUserId} onChange={upsertSpace} />
            ) : (
              <SpaceAlertsPanel spaceId={rightSpace._id} />
            )}
          </div>
        </aside>
      </div>

      <ObsidianImport
        open={obsidianOpen}
        spaces={spaces}
        onClose={() => setObsidianOpen(false)}
        onImported={() => {
          void resources.notes.list().then(setNotes).catch(() => undefined);
        }}
      />

      <Modal
        open={Boolean(spaceForm)}
        onClose={() => setSpaceForm(null)}
        title={spaceForm?.space ? "Configurar espaço" : "Novo espaço"}
        description={spaceForm?.space ? "Nome do espaço. As pessoas ficam na aba Pessoas." : "O espaço começa só com os administradores e você. Depois, chame a equipe em Pessoas."}
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            {spaceForm?.space && !spaceForm.space.mode ? (
              <button type="button" className="text-[13px] font-semibold text-burgundy hover:underline" onClick={() => void deleteSpace(spaceForm.space!)}>
                Excluir espaço
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" className="btn-secondary" onClick={() => setSpaceForm(null)}>
                Cancelar
              </button>
              <button type="button" className="btn-primary" disabled={savingSpace || !spaceForm?.name.trim()} onClick={() => void saveSpaceForm()}>
                {savingSpace ? "Salvando..." : spaceForm?.space ? "Salvar" : "Criar espaço"}
              </button>
            </div>
          </div>
        }
      >
        {spaceForm ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void saveSpaceForm();
            }}
          >
            <label className="block">
              <span className="label-caps mb-1.5 block">Nome</span>
              <input className="input-search" value={spaceForm.name} autoFocus placeholder="Ex.: Reuniões" onChange={(event) => setSpaceForm({ ...spaceForm, name: event.target.value })} />
            </label>
          </form>
        ) : null}
      </Modal>
    </>
  );
}
