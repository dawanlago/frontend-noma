import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { HiOutlineChevronDown, HiOutlineChevronLeft, HiOutlineMagnifyingGlass, HiOutlinePlus, HiOutlineXMark } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import NotesMural from "@/components/notes/NotesMural";
import SpaceChat from "@/components/notes/SpaceChat";
import { OverflowMenu } from "@/components/projects/BoardKit";
import { NoteFolders, NoteList } from "@/components/spaces/NotesBrowser";
import ObsidianImport from "@/components/spaces/ObsidianImport";
import PresencePanel, { PresenceDot, statusOf } from "@/components/spaces/PresencePanel";
import SpaceAlertsPanel from "@/components/spaces/SpaceAlertsPanel";
import SpacePeople from "@/components/spaces/SpacePeople";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { showToast } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspaceMode } from "@/contexts/WorkspaceModeContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { apiError } from "@/lib/errors";
import { obsidianFiles, obsidianZip } from "@/lib/obsidianExport";
import { diaryApi, type DiaryArea } from "@/lib/diary";
import { resources } from "@/lib/resources";
import { uploadToCloudinary } from "@/lib/upload";
import { mentions } from "@/lib/whiteboard/api";
import type { Note, NoteGroup, NoteKind, NoteSpace, SpacesLive } from "@/types";

/*
 * Espaços: cada espaço tem duas abas.
 * - Conversa: espaços com as não lidas à esquerda, o chat no centro (com os avisos automáticos do diário) e,
 *   à direita, quem está online e o diário de hoje.
 * - Notas: pastas, lista (fixadas em grupo próprio) e a nota aberta ao lado, com mapa mental.
 * Mural, avisos, documentos e configurações ficam no ⋯.
 * Endereço: ?pagina=<id> abre a nota; ?espaco=<id>&aba=conversa|notas|mural|pessoas|avisos abre o espaço
 * (links dos avisos); ?nova=1&espaco=&tipo= abre uma nota nova.
 */

const NotePageEditor = dynamic(() => import("@/components/notes/NotePageEditor"), {
  ssr: false,
  loading: () => <div className="skeleton h-[420px] rounded-3xl" />,
});

type Tab = "conversa" | "notas";
type Panel = "mural" | "pessoas" | "avisos" | "online" | "";

/** Notas que não estão em nenhum espaço (só a pessoa vê). */
const NO_SPACE = "sem-espaco";
const LIVE_MS = 20_000;
const MURAL_TITLE = "Atualização do dia";

const shortName = (space?: NoteSpace) => (space ? space.name.replace(/^Espaço\s+/i, "") : "Sem espaço");

/** Recado publicado no mural (os antigos são reconhecidos pelo título): aparece só no mural. */
const isMuralPost = (note: Note) => note.mural === true || (Boolean(note.spaceId) && note.shared && (note.kind || "nota") === "nota" && note.title.trim() === MURAL_TITLE);

interface OpenNote {
  /** Vazio = nota nova ainda não salva. */
  id: string;
  /** Muda ao abrir outra nota, não quando a nova é criada. */
  key: string;
  preset?: { spaceId?: string; kind?: NoteKind; groupId?: string };
}

export default function SpacesWorkspace() {
  const router = useRouter();
  const { user } = useAuth();
  const { spaceMode } = useWorkspaceMode();
  const currentUserId = user?._id || "";
  const isAdmin = user?.role === "admin";
  const { data: users } = useAsyncData(() => resources.users.list());

  const [spaces, setSpaces] = useState<NoteSpace[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [groups, setGroups] = useState<NoteGroup[]>([]);
  const [live, setLive] = useState<SpacesLive | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [spaceId, setSpaceId] = useState("");
  const [tab, setTab] = useState<Tab>("conversa");
  const [folderId, setFolderId] = useState("");
  const [open, setOpen] = useState<OpenNote | null>(null);
  const [panel, setPanel] = useState<Panel>("");
  const [chatSearch, setChatSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [spaceAnchor, setSpaceAnchor] = useState<HTMLElement | null>(null);
  const [spaceForm, setSpaceForm] = useState<{ space: NoteSpace | null; name: string } | null>(null);
  const [savingSpace, setSavingSpace] = useState(false);
  const [obsidianOpen, setObsidianOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const newCounter = useRef(0);
  const routeHandled = useRef("");

  const reloadNotes = useCallback(async () => {
    const [noteList, groupList] = await Promise.all([resources.notes.list(), resources.notes.groups.list()]);
    setNotes(noteList);
    setGroups(groupList);
  }, []);

  useEffect(() => {
    Promise.all([resources.notes.spaces.list().then(setSpaces), reloadNotes()])
      .catch((err) => setError(apiError(err, "Não foi possível carregar os espaços.")))
      .finally(() => setLoading(false));
  }, [reloadNotes]);

  // Presença e não lidas.
  const refreshLive = useCallback(() => {
    if (document.hidden || !navigator.onLine) return;
    resources.notes.live().then(setLive).catch(() => undefined);
  }, []);
  useEffect(() => {
    refreshLive();
    const timer = window.setInterval(refreshLive, LIVE_MS);
    document.addEventListener("visibilitychange", refreshLive);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshLive);
    };
  }, [refreshLive]);

  const spaceIds = useMemo(() => new Set(spaces.map((space) => space._id)), [spaces]);
  const writable = spaces.filter((space) => space.canWrite !== false && (space.isMember || space.myRole === "admin"));
  const defaultSpaceId = writable.find((space) => space.mode === spaceMode)?._id || writable[0]?._id || spaces[0]?._id || NO_SPACE;
  const spaceOfNote = (note: Note) => (note.spaceId && spaceIds.has(note.spaceId) ? note.spaceId : NO_SPACE);
  const space = spaces.find((item) => item._id === spaceId);
  const area: DiaryArea = space?.mode === "comercial" ? "comercial" : "producao";
  const spaceNotes = notes.filter((note) => spaceOfNote(note) === (spaceId || defaultSpaceId) && !isMuralPost(note));
  const hasLoose = notes.some((note) => spaceOfNote(note) === NO_SPACE && !isMuralPost(note));
  // Pastas do espaço e as minhas (de antes) que têm notas daqui; em "Sem espaço", as minhas.
  const folders = groups.filter((group) => (group.spaceId ? group.spaceId === spaceId : !space || spaceNotes.some((note) => note.groupId === group._id)));
  const canCreate = !space || space.canWrite !== false;
  const people = space?.people || space?.members || [];

  /* ---------- Endereço ---------- */

  function syncUrl(query: Record<string, string>) {
    routeHandled.current = JSON.stringify(query);
    void router.replace({ pathname: "/anotacoes", query }, undefined, { shallow: true });
  }

  useEffect(() => {
    if (loading || !router.isReady) return;
    const signature = JSON.stringify(router.query);
    if (routeHandled.current === signature) return;
    routeHandled.current = signature;
    const text = (value: unknown) => (typeof value === "string" ? value : "");
    const pagina = text(router.query.pagina);
    const espaco = text(router.query.espaco);
    const aba = text(router.query.aba);
    const target = espaco && (spaceIds.has(espaco) || espaco === NO_SPACE) ? espaco : "";
    if (router.query.nova === "1") {
      const kind = router.query.tipo === "parecer" || router.query.tipo === "documento" ? (router.query.tipo as NoteKind) : "nota";
      newNote(target || defaultSpaceId, kind, "");
      return;
    }
    if (pagina) {
      const note = notes.find((item) => item._id === pagina);
      setSpaceId(note ? spaceOfNote(note) : target || defaultSpaceId);
      setFolderId("");
      setOpen({ id: pagina, key: pagina });
      setTab("notas");
      return;
    }
    const next = target || spaceId || defaultSpaceId;
    setSpaceId(next);
    setTab(aba === "notas" || next === NO_SPACE ? "notas" : "conversa");
    if (aba === "mural" || aba === "pessoas" || aba === "avisos") setPanel(aba);
  }, [loading, router.isReady, router.query]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- Espaço e aba ---------- */

  function chooseSpace(id: string) {
    setSpaceAnchor(null);
    setSpaceId(id);
    setFolderId("");
    setOpen(null);
    setChatSearch("");
    setSearching(false);
    const nextTab = id === NO_SPACE ? "notas" : tab;
    setTab(nextTab);
    syncUrl({ espaco: id, aba: nextTab });
  }

  function chooseTab(next: Tab) {
    setTab(next);
    syncUrl(next === "notas" && open?.id ? { pagina: open.id } : { espaco: spaceId, aba: next });
  }

  const markSpaceRead = useCallback((id: string) => setLive((current) => (current ? { ...current, unread: { ...current.unread, [id]: 0 } } : current)), []);

  function favorite(userId: string, on: boolean) {
    setLive((current) => (current ? { ...current, favorites: on ? [...current.favorites, userId] : current.favorites.filter((id) => id !== userId) } : current));
    resources.notes.setFavorite(userId, on).catch((err) => {
      setError(apiError(err, "Não foi possível fixar a pessoa."));
      refreshLive();
    });
  }

  /* ---------- Notas ---------- */

  function openNote(note: Note) {
    setOpen({ id: note._id, key: note._id });
    syncUrl({ pagina: note._id });
  }

  function newNote(target: string, kind: NoteKind = "nota", folder = folderId) {
    newCounter.current += 1;
    setSpaceId(target);
    setTab("notas");
    setOpen({ id: "", key: `nova-${newCounter.current}`, preset: { spaceId: target === NO_SPACE ? "" : target, kind, groupId: folder || undefined } });
  }

  function closeNote() {
    setOpen(null);
    syncUrl({ espaco: spaceId, aba: "notas" });
  }

  /** Nota apagada: fecha, se ainda for a que está na tela. */
  const closeNoteIfOpen = (id: string) => {
    setOpen((current) => (current?.id === id ? null : current));
    if (new URLSearchParams(window.location.search).get("pagina") === id) syncUrl({ espaco: spaceId, aba: "notas" });
  };

  function upsertNote(note: Note) {
    setNotes((current) => (current.some((item) => item._id === note._id) ? current.map((item) => (item._id === note._id ? { ...item, ...note } : item)) : [note, ...current]));
  }

  function upsertSpace(next: NoteSpace) {
    setSpaces((current) => (current.some((item) => item._id === next._id) ? current.map((item) => (item._id === next._id ? next : item)) : [...current, next]));
  }

  async function attempt(action: () => Promise<void>, message: string) {
    setError("");
    try {
      await action();
    } catch (err) {
      setError(apiError(err, message));
    }
  }

  const dropNote = (noteId: string, target: string) =>
    void attempt(async () => {
      const note = notes.find((item) => item._id === noteId);
      if (!note || (note.groupId || "") === target) return;
      const saved = await resources.notes.move(noteId, target);
      // Sem pasta, o servidor não devolve o campo: limpa aqui também.
      upsertNote({ ...saved, groupId: saved.groupId });
      showToast({ message: target ? `Movida para ${folders.find((folder) => folder._id === target)?.name || "a pasta"}.` : "Nota sem pasta." });
    }, "Não foi possível mover a nota.");

  async function publishToMural(content: string, target: string) {
    setError("");
    try {
      upsertNote(await resources.notes.create({ title: MURAL_TITLE, content, kind: "nota", spaceId: target, shared: true, mural: true }));
    } catch (err) {
      setError(apiError(err, "Não foi possível publicar no mural."));
      throw err;
    }
  }

  /** Sobe um arquivo como nota do tipo Documento no espaço aberto. */
  async function uploadDocument(file: File) {
    setUploading(true);
    await attempt(async () => {
      const asset = await uploadToCloudinary(file, "arquivos", { fileName: file.name });
      const target = space && space.canWrite !== false ? space._id : "";
      const note = await resources.notes.create({
        title: file.name.replace(/\.[^.]+$/, "") || file.name,
        content: "",
        kind: "documento",
        spaceId: target || undefined,
        groupId: folderId || undefined,
        shared: false,
        attachments: [{ name: file.name, url: asset.url }],
      });
      upsertNote(note);
      setTab("notas");
      openNote(note);
    }, "Não foi possível enviar o documento.");
    setUploading(false);
  }

  const exportNotes = () =>
    void attempt(async () => {
      const ids = [...new Set(spaceNotes.flatMap((note) => [...note.content.matchAll(/\/quadros\/([a-f0-9]{24})/g)].map((match) => match[1])))];
      const found = ids.length ? await mentions.names([], ids).catch(() => ({})) : {};
      const names = Object.fromEntries(Object.entries(found).map(([id, value]) => [id, (value as { name: string }).name]));
      const files = obsidianFiles(spaceNotes, folders, names);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(obsidianZip(files));
      link.download = `Notas - ${shortName(space)}.zip`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      showToast({ message: `${files.length} ${files.length === 1 ? "nota exportada" : "notas exportadas"}. Descompacte na pasta do Obsidian.` });
    }, "Não foi possível exportar as notas.");

  /* ---------- Configuração do espaço ---------- */

  async function saveSpaceForm() {
    if (!spaceForm) return;
    const name = spaceForm.name.trim();
    if (!name) return;
    setSavingSpace(true);
    await attempt(async () => {
      if (spaceForm.space) upsertSpace(await resources.notes.spaces.update(spaceForm.space._id, { name }));
      else {
        const created = await resources.notes.spaces.create({ name });
        upsertSpace(created);
        // Espaço novo começa só com os administradores e quem criou: abre as pessoas para chamar a equipe.
        setSpaceId(created._id);
        setOpen(null);
        setFolderId("");
        setTab("conversa");
        setPanel("pessoas");
      }
      setSpaceForm(null);
    }, "Não foi possível salvar o espaço.");
    setSavingSpace(false);
  }

  async function deleteSpace(target: NoteSpace) {
    const ok = await confirmDialog({
      title: `Excluir "${target.name}"?`,
      message: "As notas do espaço não são apagadas: ficam sem espaço e deixam de ser compartilhadas.",
      confirmLabel: "Excluir",
      danger: true,
    });
    if (!ok) return;
    await attempt(async () => {
      await resources.notes.spaces.remove(target._id);
      setSpaces((current) => current.filter((item) => item._id !== target._id));
      setNotes((current) => current.map((note) => (note.spaceId === target._id ? { ...note, spaceId: undefined, shared: false } : note)));
      setSpaceForm(null);
      setOpen(null);
      const next = spaces.find((item) => item._id !== target._id)?._id || NO_SPACE;
      setSpaceId(next);
      setTab(next === NO_SPACE ? "notas" : "conversa");
    }, "Não foi possível excluir o espaço.");
  }

  /* ---------- Tela ---------- */

  const unread = (id: string) => live?.unread[id] || 0;
  const { data: today } = useAsyncData(() => diaryApi.card(area), [area]);
  const dayStarted = Boolean(today?.startedAt);
  const pane = "min-h-0 flex-col rounded-3xl bg-charcoal/[0.035] p-3";
  const height = "h-[calc(100dvh-var(--app-top)-215px)] min-h-[440px] lg:h-[calc(100dvh-var(--app-top)-150px)]";
  const noteOpen = Boolean(open);

  return (
    <>
      <Head>
        <title>Espaços | Noma</title>
      </Head>

      <header className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="min-w-0">
          <button type="button" className="flex max-w-full items-center gap-1.5 text-left text-[22px] font-semibold leading-tight tracking-tight text-charcoal sm:text-[26px]" aria-haspopup="menu" onClick={(event) => setSpaceAnchor(event.currentTarget)}>
            <span className="truncate">{loading ? "Espaços" : shortName(space)}</span>
            <HiOutlineChevronDown className="h-5 w-5 shrink-0 text-charcoal/50" />
          </button>
        </h1>
        <Menu anchorEl={spaceAnchor} open={Boolean(spaceAnchor)} onClose={() => setSpaceAnchor(null)}>
          {spaces.map((item) => (
            <MenuItem key={item._id} selected={item._id === spaceId} onClick={() => chooseSpace(item._id)}>
              <span className="mr-6 flex-1">{shortName(item)}</span>
              {unread(item._id) ? <span className="rounded-full bg-tan px-1.5 text-[11px] font-semibold text-on-accent">{unread(item._id)}</span> : null}
            </MenuItem>
          ))}
          {hasLoose || spaceId === NO_SPACE ? (
            <MenuItem selected={spaceId === NO_SPACE} onClick={() => chooseSpace(NO_SPACE)}>
              Sem espaço (só eu)
            </MenuItem>
          ) : null}
          <MenuItem
            onClick={() => {
              setSpaceAnchor(null);
              setSpaceForm({ space: null, name: "" });
            }}
          >
            <span className="font-semibold text-tan">+ Novo espaço</span>
          </MenuItem>
        </Menu>

        {space ? (
          <div className="flex items-center gap-2">
            <button type="button" className="flex items-center -space-x-1.5" aria-label="Ver quem está online" title="Quem está online" onClick={() => setPanel("online")}>
              {people.slice(0, 4).map((person) => (
                <span key={person._id} className="relative">
                  <EntityAvatar name={person.name} image={person.avatarUrl} size={28} />
                  <PresenceDot status={statusOf(live, person._id)} className="absolute -bottom-0.5 right-0" />
                </span>
              ))}
              {people.length > 4 ? <span className="pl-3 text-[12px] font-semibold text-charcoal/55">+{people.length - 4}</span> : null}
            </button>
            <button type="button" className="btn-secondary h-9 rounded-full px-3 text-[12.5px]" onClick={() => setPanel("pessoas")}>
              {space.canManage ? (
                <>
                  <HiOutlinePlus className="h-4 w-4" /> <span><span className="hidden sm:inline">Adicionar </span>pessoas</span>
                </>
              ) : (
                "Pessoas"
              )}
            </button>
          </div>
        ) : null}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {tab === "conversa" && space ? (
            <>
              {searching ? (
                <div className="relative">
                  <input
                    autoFocus
                    className="input-search !h-9 w-52 rounded-full !pr-8 text-[13px]"
                    value={chatSearch}
                    placeholder="Buscar na conversa"
                    aria-label="Buscar na conversa"
                    onChange={(event) => setChatSearch(event.target.value)}
                  />
                  <button
                    type="button"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-charcoal/45"
                    aria-label="Fechar busca"
                    onClick={() => {
                      setChatSearch("");
                      setSearching(false);
                    }}
                  >
                    <HiOutlineXMark className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button type="button" className="btn-secondary h-9 rounded-full px-3 text-[12.5px]" onClick={() => setSearching(true)}>
                  <HiOutlineMagnifyingGlass className="h-4 w-4" /> Buscar
                </button>
              )}
              <Link href={`/diario?area=${area}${dayStarted ? "" : "&iniciar=1"}`} className="btn-primary h-9 rounded-full px-4 text-[12.5px]">
                {dayStarted ? "Abrir diário" : area === "comercial" ? "▶ Iniciar o dia" : "▶ Iniciar edição"}
              </Link>
            </>
          ) : (
            <>
              <button type="button" className="btn-secondary hidden h-9 rounded-full px-3 text-[12.5px] md:inline-flex" onClick={() => setObsidianOpen(true)}>
                Importar do Obsidian
              </button>
              <button type="button" className="btn-secondary hidden h-9 rounded-full px-3 text-[12.5px] md:inline-flex" disabled={!spaceNotes.length} onClick={exportNotes}>
                Exportar para Obsidian
              </button>
              {canCreate ? (
                <button type="button" className="btn-primary h-9 rounded-full px-4 text-[12.5px]" onClick={() => newNote(spaceId || defaultSpaceId)}>
                  <HiOutlinePlus className="h-4 w-4" /> Nova nota
                </button>
              ) : null}
            </>
          )}
          <OverflowMenu
            label="Mais opções do espaço"
            items={[
              !!space && { label: "Mural", onClick: () => setPanel("mural") },
              !!space && { label: "Avisos do espaço", onClick: () => setPanel("avisos") },
              { label: uploading ? "Enviando documento..." : "Enviar documento", onClick: () => fileRef.current?.click() },
              { label: "Importar do Obsidian", onClick: () => setObsidianOpen(true) },
              spaceNotes.length > 0 && { label: "Exportar para Obsidian", onClick: exportNotes },
              { label: "Histórico de pareceres", onClick: () => void router.push("/anotacoes/pareceres") },
              !!space?.canManage && { label: "Renomear ou excluir espaço", onClick: () => setSpaceForm({ space, name: space.name }) },
            ]}
          />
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

      {space ? (
        <div role="tablist" aria-label="Abas do espaço" className="mb-3 flex gap-5 border-b border-charcoal/[0.08]">
          {(["conversa", "notas"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              className={`-mb-px border-b-2 pb-2 text-[14px] font-semibold transition ${tab === value ? "border-tan text-charcoal" : "border-transparent text-charcoal/50 hover:text-charcoal"}`}
              onClick={() => chooseTab(value)}
            >
              {value === "conversa" ? "Conversa" : "Notas"}
            </button>
          ))}
        </div>
      ) : null}

      {error ? <p className="mb-3 text-sm text-burgundy">{error}</p> : null}

      {loading ? (
        <div className={`skeleton rounded-3xl ${height}`} />
      ) : tab === "conversa" && space ? (
        <div className={`flex gap-3 ${height}`}>
          <aside className={`${pane} hidden w-[210px] shrink-0 lg:flex`} aria-label="Espaços">
            <p className="label-caps px-2.5 pb-1.5 pt-1">Espaços</p>
            <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
              {spaces.map((item) => (
                <li key={item._id}>
                  <button
                    type="button"
                    aria-current={item._id === spaceId ? "true" : undefined}
                    className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-charcoal transition ${item._id === spaceId ? "bg-charcoal/[0.08]" : "hover:bg-charcoal/[0.04]"}`}
                    onClick={() => chooseSpace(item._id)}
                  >
                    <span className={`min-w-0 flex-1 truncate ${unread(item._id) ? "font-semibold" : ""}`}>{shortName(item)}</span>
                    {unread(item._id) ? (
                      <span className="rounded-full bg-tan px-1.5 text-[11px] font-semibold text-on-accent" title={`${unread(item._id)} não lidas`}>
                        {unread(item._id)}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="rounded-lg px-2.5 py-2 text-left text-[13px] font-semibold text-tan transition hover:bg-tan/10" onClick={() => setSpaceForm({ space: null, name: "" })}>
              + Novo espaço
            </button>
          </aside>
          <section className={`${pane} flex min-w-0 flex-1 sm:px-4`} aria-label="Conversa">
            <SpaceChat
              key={space._id}
              spaceId={space._id}
              spaceName={shortName(space)}
              currentUserId={currentUserId}
              isAdmin={isAdmin}
              readOnly={space.canWrite === false}
              fill
              search={chatSearch}
              onRead={() => markSpaceRead(space._id)}
            />
          </section>
          <aside className={`${pane} hidden w-[250px] shrink-0 xl:flex`} aria-label="Pessoas do espaço">
            <PresencePanel space={space} live={live} currentUserId={currentUserId} area={area} onFavorite={favorite} />
          </aside>
        </div>
      ) : (
        <div className={`flex gap-3 ${height}`}>
          <aside className={`${pane} hidden w-[200px] shrink-0 lg:flex`}>
            <NoteFolders
              notes={spaceNotes}
              folders={folders}
              value={folderId}
              canCreate={canCreate}
              canManage={(folder) => (folder.spaceId ? canCreate : true)}
              onChange={setFolderId}
              onCreate={(name) =>
                attempt(async () => {
                  const created = await resources.notes.groups.create({ name, spaceId: space?._id });
                  // A pasta sem espaço só aparece em "Sem espaço"; aqui ela já nasce no lugar certo.
                  setGroups((current) => [...current, created]);
                  setFolderId(created._id);
                }, "Não foi possível criar a pasta.")
              }
              onRename={(folder, name) =>
                attempt(async () => {
                  const saved = await resources.notes.groups.update(folder._id, { name });
                  setGroups((current) => current.map((item) => (item._id === folder._id ? { ...item, ...saved } : item)));
                }, "Não foi possível renomear a pasta.")
              }
              onRemove={(folder) =>
                attempt(async () => {
                  await resources.notes.groups.remove(folder._id);
                  setGroups((current) => current.filter((item) => item._id !== folder._id));
                  setNotes((current) => current.map((note) => (note.groupId === folder._id ? { ...note, groupId: undefined } : note)));
                  if (folderId === folder._id) setFolderId("");
                }, "Não foi possível apagar a pasta.")
              }
              onDropNote={dropNote}
            />
          </aside>
          <aside className={`${pane} ${noteOpen ? "hidden md:flex" : "flex"} w-full md:w-[270px] md:shrink-0`} aria-label="Lista de notas">
            <NoteList
              key={spaceId}
              notes={spaceNotes}
              folders={folders}
              folderId={folderId}
              selectedId={open?.id || ""}
              area={space ? area : undefined}
              loading={false}
              canCreate={canCreate}
              onFolderChange={setFolderId}
              onOpen={openNote}
              onCreate={() => newNote(spaceId || defaultSpaceId)}
            />
          </aside>
          <section className={`${noteOpen ? "flex" : "hidden md:flex"} min-h-0 min-w-0 flex-1 flex-col overflow-y-auto rounded-3xl border border-charcoal/[0.07] bg-surface px-4 pb-6 pt-1 sm:px-6`} aria-label="Nota aberta">
            {open ? (
              <>
                <button type="button" className="inline-flex items-center gap-1 self-start pt-2 text-[13px] font-semibold text-tan md:hidden" onClick={closeNote}>
                  <HiOutlineChevronLeft className="h-4 w-4" /> Notas
                </button>
                <div className="min-h-0 flex-1">
                  <NotePageEditor
                    key={open.key}
                    noteId={open.id || undefined}
                    preset={open.preset}
                    spaces={spaces}
                    users={users || []}
                    groups={groups}
                    onCreated={(note) => {
                      upsertNote(note);
                      // A nota nova pode terminar de salvar depois que a pessoa já abriu outra.
                      setOpen((current) => (current?.key === open.key ? { ...current, id: note._id } : current));
                      if (window.location.pathname === "/anotacoes" && open.id === "") syncUrl({ pagina: note._id });
                    }}
                    onSaved={(note) => {
                      upsertNote(note);
                      if (note._id === open.id) setSpaceId(spaceOfNote(note));
                    }}
                    onDeleted={(id) => {
                      setNotes((current) => current.filter((note) => note._id !== id));
                      if (open.id === id) closeNoteIfOpen(id);
                    }}
                    onCreateSpace={() => setSpaceForm({ space: null, name: "" })}
                  />
                </div>
              </>
            ) : (
              <div className="m-auto max-w-xs py-10 text-center">
                <p className="text-[15px] font-semibold text-charcoal">Escolha uma nota na lista</p>
                <p className="mt-1 text-[13px] text-charcoal/55">{canCreate ? "Ou crie uma nova: ela salva sozinha enquanto você escreve." : "Você tem acesso só de leitura neste espaço."}</p>
              </div>
            )}
          </section>
        </div>
      )}

      <Modal open={panel === "pessoas" && Boolean(space)} onClose={() => setPanel("")} title={`Pessoas de ${shortName(space)}`} size="lg">
        {space ? <SpacePeople space={space} users={users || []} currentUserId={currentUserId} onChange={upsertSpace} /> : null}
      </Modal>
      <Modal open={panel === "online" && Boolean(space)} onClose={() => setPanel("")} title={shortName(space)}>
        {space ? <PresencePanel space={space} live={live} currentUserId={currentUserId} area={area} onFavorite={favorite} /> : null}
      </Modal>
      <Modal open={panel === "avisos" && Boolean(space)} onClose={() => setPanel("")} title={`Avisos de ${shortName(space)}`} size="lg">
        {space ? <SpaceAlertsPanel spaceId={space._id} /> : null}
      </Modal>
      <Modal open={panel === "mural" && Boolean(space)} onClose={() => setPanel("")} title={`Mural de ${shortName(space)}`} size="lg">
        {space ? (
          <NotesMural
            notes={notes}
            spaces={spaces}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
            spaceId={space._id}
            onSpaceChange={() => undefined}
            tab="mural"
            onTabChange={() => undefined}
            hideTabs
            embedded
            loading={loading}
            onPublish={publishToMural}
          />
        ) : null}
      </Modal>

      <ObsidianImport
        open={obsidianOpen}
        spaces={spaces}
        onClose={() => setObsidianOpen(false)}
        onImported={() => {
          void reloadNotes();
        }}
      />

      <Modal
        open={Boolean(spaceForm)}
        onClose={() => setSpaceForm(null)}
        title={spaceForm?.space ? "Configurar espaço" : "Novo espaço"}
        description={spaceForm?.space ? "Nome do espaço. As pessoas ficam no botão Adicionar pessoas." : "O espaço começa só com os administradores e você. Em seguida, chame a equipe."}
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
