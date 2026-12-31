import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import dynamic from "next/dynamic";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import {
  HiOutlineAdjustmentsHorizontal, HiOutlineArrowTopRightOnSquare, HiOutlineChevronDown, HiOutlineEllipsisHorizontal, HiOutlineLink, HiOutlinePaperClip, HiOutlineXMark } from "react-icons/hi2";
import ChecklistTemplates, { loadChecklistTemplates, suggestedTemplate } from "@/components/notes/ChecklistTemplates";
import NoteDemandsPanel from "@/components/notes/NoteDemandsPanel";
import LeadMentions from "@/components/notes/LeadMentions";
import ParecerDemands from "@/components/notes/ParecerDemands";
import { KIND_LABEL, PillOption, Toggle, peopleLabel } from "@/components/notes/noteUi";
import Select from "@/components/ui/Select";
import { confirmDialog } from "@/components/ui/DialogHost";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspaceMode } from "@/contexts/WorkspaceModeContext";
import { apiError } from "@/lib/errors";
import {
  applyChecklistTick,
  applyMentionTick,
  checklistLinkLabel,
  normalizeStepText,
  previewChecklistOnMentions,
  setTaskDone,
  setTaskStepDone,
  stepSyncMessage,
  syncableItems,
} from "@/lib/noteMentions";
import { projectsApi } from "@/lib/projects";
import { resources } from "@/lib/resources";
import { uploadToCloudinary } from "@/lib/upload";
import FileLink from "@/components/base/FileLink";
import { rememberMentionName, forgetMentionName } from "@/hooks/useMentionNames";
import { whiteboards } from "@/lib/whiteboard/api";
import type { Whiteboard } from "@/lib/whiteboard/types";
import type { Note, NoteAttachment, NoteChecklistItem, NoteGroup, NoteKind, NoteLeadMention, NoteLinks, NoteMention, NotePermission, NoteSpace, User } from "@/types";
import { formatDate } from "@/utils/format";

/*
 * Nota aberta nos Espaços (nota, parecer ou documento): abas Nota e Mapa mental, botões Fixada, Mover para e
 * Apagar, título, o texto e os anexos. "Detalhes" abre tipo, espaço, vínculos, pessoas e demandas do texto.
 * Salva sozinho: a página nova só é criada quando ganha título, texto, vínculo, anexo ou mapa; depois
 * cada mudança vai num PATCH em fila (o texto leva a revisão para não sobrescrever outra pessoa).
 * Ao sair, a nota que ficou em branco é descartada.
 * Quem é "Só leitura" no espaço (ou não escreveu e não recebeu "editar") só lê.
 */

const BoardFrame = dynamic(() => import("@/components/whiteboard/BoardFrame"), {
  ssr: false,
  loading: () => <div className="skeleton min-h-[360px] flex-1" />,
});

const NoteEditor = dynamic(() => import("@/components/notes/NoteEditor"), {
  ssr: false,
  loading: () => <div className="skeleton min-h-[360px] flex-1" />,
});

const AUTOSAVE_MS = 900;
/** Falha passageira ao salvar: nova tentativa. */
const RETRY_MS = 10_000;
const RETRY_MESSAGE = "Ainda não foi possível salvar. O texto continua aqui e o sistema vai tentar de novo.";

type Review = { result: string; steps: string; nextStep: string };
interface Draft {
  title: string;
  content: string;
  kind: NoteKind;
  spaceId: string;
  shared: boolean;
  checklist: NoteChecklistItem[];
  /** Checklist do parecer marca as etapas das demandas mencionadas. */
  syncSteps: boolean;
  review: Review;
  links: NoteLinks;
  attachments: NoteAttachment[];
  pinned: boolean;
  /** Guia fixado: quem responde pelas etapas. */
  responsibleId: string;
}
type Changes = Partial<Omit<Draft, "spaceId">> & { spaceId?: string | null };
type SaveState = "idle" | "pending" | "saving" | "saved";
type LinkKey = Exclude<keyof NoteLinks, "taskIds" | "leadIds">;
type LinkLabels = Partial<Record<LinkKey, string>>;

const EMPTY_REVIEW: Review = { result: "", steps: "", nextStep: "" };

const LINK_TYPES: { key: LinkKey; label: string }[] = [
  { key: "projectId", label: "Projeto" },
  { key: "contactId", label: "Cliente" },
  { key: "leadId", label: "Negociação" },
  { key: "taskId", label: "Demanda" },
];

const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function draftFrom(note: Note): Draft {
  return {
    title: note.title || "",
    content: note.content || "",
    kind: note.kind || "nota",
    spaceId: note.spaceId || "",
    shared: Boolean(note.shared),
    checklist: note.checklist || [],
    syncSteps: note.syncSteps !== false,
    review: { ...EMPTY_REVIEW, ...(note.review || {}) },
    links: note.links || {},
    attachments: note.attachments || [],
    pinned: Boolean(note.pinned),
    responsibleId: note.responsibleId || "",
  };
}

function labelsFrom(note: Note): LinkLabels {
  const names = note.linkNames || {};
  return { projectId: names.project, contactId: names.contact, taskId: names.task, leadId: names.lead };
}

/** Vale criar a nota nova? (só trocar o tipo ou o espaço não cria um rascunho vazio). */
const worthCreating = (draft: Draft) =>
  Boolean(
    draft.title.trim() ||
      draft.content.trim() ||
      draft.attachments.length ||
      Object.values(draft.links).some((value) => (Array.isArray(value) ? value.length > 0 : Boolean(value))),
  );

/** O que mudou no checklist e vale para as etapas das demandas (mesma regra do servidor). */
function checklistOps(before: NoteChecklistItem[], after: NoteChecklistItem[]) {
  const previous = syncableItems(before);
  const ops: { text: string; done: boolean; force: boolean }[] = [];
  for (const item of syncableItems(after)) {
    const key = normalizeStepText(item.text);
    const old = previous.find((entry) => (item._id && entry._id === item._id) || normalizeStepText(entry.text) === key);
    if (!old || normalizeStepText(old.text) !== key) ops.push({ text: item.text, done: item.done, force: item.done });
    else if (old.done !== item.done) ops.push({ text: item.text, done: item.done, force: true });
  }
  return ops;
}

const fullChecklistOps = (checklist: NoteChecklistItem[]) => syncableItems(checklist).map((item) => ({ text: item.text, done: item.done, force: item.done }));

/** Ligar um item do checklist a uma demanda mencionada (inteira) ou a uma etapa dela. */
function ItemLinkMenu({ item, mentions, onPick }: { item: NoteChecklistItem; mentions: NoteMention[]; onPick: (taskId?: string, stepId?: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const options = mentions.filter((mention) => mention.accessible);
  if (!options.length && !item.taskId) return null;
  const pick = (taskId?: string, stepId?: string) => {
    setOpen(false);
    onPick(taskId, stepId);
  };
  const row = (active: boolean) => `flex w-full items-center rounded-lg px-3 py-1.5 text-left text-[12.5px] hover:bg-charcoal/[0.05] ${active ? "font-semibold text-tan" : "text-charcoal"}`;
  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        type="button"
        className={`rounded-md p-1 transition ${item.taskId ? "text-tan" : "text-charcoal/35 hover:text-tan"}`}
        aria-label={`Ligar "${item.text}" a uma demanda`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <HiOutlineLink className="h-4 w-4" />
      </button>
      {open ? (
        <div className="absolute right-0 top-full z-30 mt-1 max-h-72 w-64 max-w-[80vw] overflow-y-auto rounded-xl border border-charcoal/10 bg-surface p-1 shadow-soft">
          <p className="px-3 pb-1 pt-1.5 text-[11px] text-charcoal/45">Marcar este item marca na demanda:</p>
          <button type="button" className={row(!item.taskId)} onClick={() => pick()}>
            Sem vínculo
          </button>
          {options.map((mention) => (
            <div key={mention._id} className="mt-1 border-t border-charcoal/[0.06] pt-1">
              <button type="button" className={row(item.taskId === mention._id && !item.stepId)} onClick={() => pick(mention._id)}>
                <span className="truncate">{mention.title} (concluir demanda)</span>
              </button>
              {mention.steps.map((step) => (
                <button key={step._id} type="button" className={`${row(item.taskId === mention._id && item.stepId === step._id)} pl-6`} onClick={() => pick(mention._id, step._id)}>
                  <span className="truncate">› {step.text}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}


export interface NotePageEditorProps {
  /** Página a abrir; vazio = página nova (criada ao escrever). Lida só ao montar: troque a `key` para abrir outra. */
  noteId?: string;
  /** Página nova: espaço e tipo escolhidos no "+" do espaço / "Nova página". */
  preset?: { spaceId?: string; kind?: NoteKind; groupId?: string };
  spaces: NoteSpace[];
  users: User[];
  /** Pastas para "Mover para" (as do espaço da nota e as próprias). */
  groups: NoteGroup[];
  /** A página foi criada agora (a área central passa a apontar para ela). */
  onCreated?: (note: Note) => void;
  /** Cada salvamento (para atualizar a árvore). */
  onSaved?: (note: Note) => void;
  onDeleted?: (id: string) => void;
  /** "+ Novo espaço" nos detalhes da nota. */
  onCreateSpace?: () => void;
}

const KINDS: NoteKind[] = ["nota", "parecer", "documento"];

/** Pode editar a página? (mesma regra do servidor). */
export function canEditPage(note: Note, spaces: NoteSpace[], userId: string) {
  if (note.ownerId === userId) return true;
  if (note.shares?.some((share) => share.userId === userId && share.permission === "edit")) return true;
  return Boolean(note.shared && note.spaceId && spaces.find((space) => space._id === note.spaceId)?.canWrite);
}

export default function NotePageEditor({ noteId, preset, spaces, users, groups, onCreated, onSaved, onDeleted, onCreateSpace }: NotePageEditorProps) {
  const { user } = useAuth();
  const { spaceMode: mode } = useWorkspaceMode();
  const currentUserId = user?._id || "";
  const onCreatedRef = useRef(onCreated);
  onCreatedRef.current = onCreated;
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;

  const [tab, setTab] = useState<"nota" | "mapa">("nota");
  /** undefined = ainda não carregado; null = a nota não tem mapa. */
  const [board, setBoard] = useState<Whiteboard | null | undefined>(undefined);
  /** Tipo, espaço, vínculos, pessoas e demandas. */
  const [showDetails, setShowDetails] = useState(Boolean(preset?.kind && preset.kind !== "nota"));
  const [moveAnchor, setMoveAnchor] = useState<HTMLElement | null>(null);
  /** Mexeu nesta visita: só assim uma nota em branco é descartada ao sair. */
  const touchedRef = useRef(false);
  const onDeletedRef = useRef(onDeleted);
  onDeletedRef.current = onDeleted;

  const [note, setNote] = useState<Note | null>(null);
  const [draft, setDraft] = useState<Draft>({ title: "", content: "", kind: "nota", spaceId: "", shared: false, checklist: [], syncSteps: true, review: EMPTY_REVIEW, links: {}, attachments: [], pinned: false, responsibleId: "" });
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [conflict, setConflict] = useState<Note | null | false>(false);
  const [editorKey, setEditorKey] = useState(0);
  const [newItem, setNewItem] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [attachInput, setAttachInput] = useState("");
  const [uploading, setUploading] = useState(false);
  const [linkLabels, setLinkLabels] = useState<LinkLabels>({});
  /** Demandas mencionadas (com as etapas atuais). */
  const [mentions, setMentions] = useState<NoteMention[]>([]);
  const mentionsRef = useRef(mentions);
  mentionsRef.current = mentions;
  /** Negociações mencionadas (espaço Comercial). */
  const [leadMentions, setLeadMentions] = useState<NoteLeadMention[]>([]);
  /** Resultado da última sincronização checklist → etapas. */
  const [syncNotice, setSyncNotice] = useState("");
  const [shareUserId, setShareUserId] = useState("");
  const [sharePermission, setSharePermission] = useState<NotePermission>("view");

  /** Criada nesta visita: o título continua "Nova nota"/"Novo parecer". */
  const [createdHere, setCreatedHere] = useState(false);
  const noteRef = useRef<Note | null>(null);
  noteRef.current = note;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const pendingRef = useRef<Changes | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const queueRef = useRef<Promise<void>>(Promise.resolve());

  const isNew = !note;
  const isOwner = isNew || note.ownerId === currentUserId;
  const currentSpace = spaces.find((space) => space._id === draft.spaceId);
  // Pode editar: quem escreveu, quem recebeu "edit" e, numa página compartilhada com o espaço, quem "Pode editar" nele.
  const myPermission: NotePermission =
    isOwner || note?.shares.find((share) => share.userId === currentUserId)?.permission === "edit" || (note?.shared && currentSpace?.canWrite) ? "edit" : "view";
  const canEdit = myPermission === "edit" && conflict === false;
  // Excluir: quem escreveu; numa página publicada num espaço, também quem administra o espaço
  // (admin da empresa ou quem criou o espaço: `canManage`). Mesma regra do backend.
  const noteSpace = note?.spaceId ? spaces.find((space) => space._id === note.spaceId) : undefined;
  const canDelete = Boolean(note) && (isOwner || Boolean(note?.shared && noteSpace?.canManage));
  const [moreAnchor, setMoreAnchor] = useState<HTMLElement | null>(null);
  // Só entram os espaços em que a pessoa pode publicar (quem é Só leitura não cria páginas lá).
  const memberSpaces = spaces.filter((space) => space.canWrite !== false && (space.isMember || space.canManage || space.myRole === "admin") || space._id === draft.spaceId);

  /* ---------- Carregar ---------- */

  // Monta uma vez por página (a área central troca a `key` ao abrir outra página).
  useEffect(() => {
    if (!noteId) {
      // Página nova: tipo e espaço vindos do "+" do espaço / "Nova página".
      const wanted = preset?.spaceId || "";
      const mine = spaces.filter((space) => space.canWrite !== false && (space.isMember || space.canManage));
      const spaceId = mine.find((space) => space._id === wanted)?._id || (wanted ? "" : mine.find((space) => space.mode === mode)?._id || mine[0]?._id || "");
      setDraft((current) => ({ ...current, spaceId: spaceId || wanted, title: "" }));
      draftRef.current = { ...draftRef.current, spaceId: spaceId || wanted };
      if (preset?.kind && preset.kind !== "nota") void changeKind(preset.kind, spaceId || wanted);
      setLoading(false);
      return;
    }
    setLoading(true);
    resources.notes
      .get(noteId)
      .then((loaded) => {
        setNote(loaded);
        setDraft(draftFrom(loaded));
        setLinkLabels(labelsFrom(loaded));
        setMentions(loaded.mentions || []);
        setLeadMentions(loaded.leadMentions || []);
        setDetailsOpen(Boolean(loaded.review && (loaded.review.result || loaded.review.steps || loaded.review.nextStep)));
        setEditorKey((current) => current + 1);
      })
      .catch((err) => {
        if ((err as { response?: { status?: number } }).response?.status === 404) setNotFound(true);
        else setError(apiError(err, "Não foi possível abrir a página."));
      })
      .finally(() => setLoading(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- Salvamento automático ---------- */

  /** Cria a página com o que já foi escrito. */
  const createNow = useCallback(async (full: Draft) => {
    const created = await resources.notes.create({ ...full, spaceId: full.spaceId || undefined, groupId: preset?.groupId, shared: Boolean(full.spaceId) && full.shared });
    noteRef.current = created;
    setNote(created);
    if (created.mentions) setMentions(created.mentions);
    if (created.leadMentions) setLeadMentions(created.leadMentions);
    setSyncNotice(stepSyncMessage(created.stepSync));
    setCreatedHere(true);
    onCreatedRef.current?.(created);
    return created;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const flushRef = useRef<() => void>(() => undefined);
  const createRef = useRef(createNow);
  createRef.current = createNow;
  const flush = useCallback(() => {
    window.clearTimeout(timerRef.current);
    const job = pendingRef.current;
    if (!job) return;
    pendingRef.current = null;
    queueRef.current = queueRef.current.then(async () => {
      const current = noteRef.current;
      try {
        if (!current) {
          const full = draftRef.current;
          if (!worthCreating(full)) {
            setSaveState("idle");
            return;
          }
          setSaveState("saving");
          await createRef.current(full);
          setSaveState(pendingRef.current ? "pending" : "saved");
          return;
        }
        setSaveState("saving");
        const payload: Record<string, unknown> = { ...job };
        if ("title" in job || "content" in job) payload.rev = current.rev ?? 0;
        if ("spaceId" in job) payload.spaceId = job.spaceId || "";
        const saved = await resources.notes.update(current._id, payload as Partial<Note>);
        noteRef.current = { ...current, ...saved };
        setNote(noteRef.current);
        onSavedRef.current?.(noteRef.current);
        if ("title" in job) rememberMentionName(saved._id, saved.title || "Sem título");
        // Menções ou checklist mudaram: a resposta traz as etapas atuais de cada demanda
        // (com outra alteração na fila, espera a resposta dela para não piscar o estado antigo).
        const touchesSteps = "links" in job || "checklist" in job || "syncSteps" in job || "kind" in job;
        if (touchesSteps && saved.mentions && !pendingRef.current) setMentions(saved.mentions);
        if ("links" in job && saved.leadMentions) setLeadMentions(saved.leadMentions);
        if (saved.stepSync) setSyncNotice(stepSyncMessage(saved.stepSync));
        setSaveState(pendingRef.current ? "pending" : "saved");
        setError((message) => (message === RETRY_MESSAGE ? "" : message));
      } catch (err) {
        const response = (err as { response?: { status?: number; data?: { data?: Note | null } } }).response;
        setSaveState("idle");
        if (response?.status === 409) {
          setConflict(response.data?.data || null);
          pendingRef.current = null;
        } else {
          // Nada se perde: o que não foi salvo volta para a fila e, se a falha for passageira, tenta de novo.
          pendingRef.current = { ...job, ...(pendingRef.current || {}) };
          setSaveState("pending");
          if (!response || (response.status || 500) >= 500) {
            window.clearTimeout(timerRef.current);
            timerRef.current = window.setTimeout(() => flushRef.current(), RETRY_MS);
            setError(RETRY_MESSAGE);
          } else {
            setError(apiError(err, "Não foi possível salvar a nota."));
          }
        }
      }
    });
  }, []);

  flushRef.current = flush;

  function queueSave(changes: Changes, immediate = false) {
    if (myPermission !== "edit" || conflict !== false) return;
    touchedRef.current = true;
    pendingRef.current = { ...(pendingRef.current || {}), ...changes };
    setSaveState("pending");
    window.clearTimeout(timerRef.current);
    if (immediate) flush();
    else timerRef.current = window.setTimeout(flush, AUTOSAVE_MS);
  }

  function change(changes: Partial<Draft>, immediate = false) {
    setDraft((current) => ({ ...current, ...changes }));
    draftRef.current = { ...draftRef.current, ...changes };
    queueSave(changes, immediate);
  }

  useEffect(() => {
    const onLeave = () => flush();
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("beforeunload", onLeave);
      flush();
      // Ficou em branco: não vira rascunho na lista (o servidor confere se está mesmo vazia).
      void queueRef.current.then(async () => {
        const left = noteRef.current;
        const blank = draftRef.current;
        if (!left || !touchedRef.current || pendingRef.current || worthCreating(blank) || blank.checklist.length) return;
        await resources.notes
          .discardBlank(left._id)
          .then(() => onDeletedRef.current?.(left._id))
          .catch(() => undefined);
      });
    };
  }, [flush]);

  /* ---------- Mapa mental ---------- */

  async function openMap() {
    setTab("mapa");
    flush();
    if (board !== undefined) return;
    await queueRef.current;
    const current = noteRef.current;
    if (!current) return setBoard(null);
    whiteboards
      .ofNote(current._id)
      .then(setBoard)
      .catch((err) => {
        setTab("nota");
        setError(apiError(err, "Não foi possível abrir o mapa mental."));
      });
  }

  /** Volta para o texto; na próxima abertura o mapa vem atualizado do servidor. */
  function openText() {
    setTab("nota");
    setBoard(undefined);
  }

  /** Primeiro cartão do mapa: a nota nova é criada junto. */
  async function createBoard(data: Parameters<NonNullable<React.ComponentProps<typeof BoardFrame>["create"]>>[0]) {
    flush();
    await queueRef.current;
    const owner =
      noteRef.current ||
      (await (async () => {
        const title = draftRef.current.title.trim() || "Mapa mental";
        setDraft((current) => ({ ...current, title }));
        draftRef.current = { ...draftRef.current, title };
        return createNow(draftRef.current);
      })());
    return whiteboards.create({ ...data, noteId: owner._id, name: owner.title || "Mapa mental" });
  }

  /* ---------- Fixar e mover ---------- */

  const folders = groups.filter((group) => !group.spaceId || group.spaceId === draft.spaceId);
  const folder = groups.find((group) => group._id === note?.groupId);

  function moveTo(groupId: string) {
    setMoveAnchor(null);
    if (!note) return;
    void run(async () => {
      const saved = await resources.notes.move(note._id, groupId);
      const next = { ...noteRef.current!, groupId: saved.groupId };
      noteRef.current = next;
      setNote(next);
      onSavedRef.current?.(next);
    });
  }

  async function reloadConflict() {
    if (!note) return;
    const server = conflict || (await resources.notes.get(note._id).catch(() => null));
    if (server) {
      setNote(server);
      setDraft(draftFrom(server));
      setLinkLabels(labelsFrom(server));
      setMentions(server.mentions || []);
      setLeadMentions(server.leadMentions || []);
    }
    setConflict(false);
    setSaveState("idle");
    setEditorKey((current) => current + 1);
  }

  /* ---------- Classificação ---------- */

  /** Virar parecer com o checklist vazio: carrega o modelo do espaço (ou o padrão da área). */
  async function changeKind(kind: NoteKind, spaceId = draftRef.current.spaceId) {
    const changes: Partial<Draft> = { kind };
    if (kind === "parecer" && !draftRef.current.checklist.length) {
      const spaceMode = spaces.find((space) => space._id === spaceId)?.mode || mode;
      const template = suggestedTemplate(await loadChecklistTemplates(), spaceId, spaceMode);
      if (template && !draftRef.current.checklist.length) changes.checklist = template.items.map((text) => ({ text, done: false }));
    }
    change(changes, true);
  }

  function changeSpace(spaceId: string) {
    if (!isOwner) return;
    const changes: Partial<Draft> = { spaceId };
    if (!spaceId) changes.shared = false;
    setDraft((current) => ({ ...current, ...changes }));
    draftRef.current = { ...draftRef.current, ...changes };
    queueSave({ spaceId: spaceId || null, shared: changes.shared ?? draftRef.current.shared }, true);
  }

  /** Prévia nas demandas mencionadas (o servidor aplica de verdade ao salvar). */
  function previewSteps(ops: { text: string; done: boolean; force: boolean }[], only?: string) {
    if (!ops.length || !draftRef.current.syncSteps || draftRef.current.kind !== "parecer") return;
    setMentions((current) => {
      const target = only ? current.filter((mention) => mention._id === only) : current;
      const next = previewChecklistOnMentions(target, ops);
      return current.map((mention) => next.find((item) => item._id === mention._id) || mention);
    });
  }

  function setChecklist(checklist: NoteChecklistItem[]) {
    previewSteps(checklistOps(draftRef.current.checklist, checklist));
    change({ checklist }, true);
  }

  function setSyncSteps(syncSteps: boolean) {
    change({ syncSteps }, true);
    if (syncSteps) previewSteps(fullChecklistOps(draftRef.current.checklist));
  }

  /* ---------- Negociações mencionadas ---------- */

  function addLead(lead: NoteLeadMention) {
    setLeadMentions((current) => [...current.filter((item) => item._id !== lead._id), lead]);
    change({ links: { ...draftRef.current.links, leadIds: [...new Set([...(draftRef.current.links.leadIds || []), lead._id])] } }, true);
  }

  function removeLead(leadId: string) {
    setLeadMentions((current) => current.filter((item) => item._id !== leadId));
    change({ links: { ...draftRef.current.links, leadIds: (draftRef.current.links.leadIds || []).filter((id) => id !== leadId) } }, true);
  }

  /* ---------- Demandas mencionadas ---------- */

  function setTaskIds(taskIds: string[]) {
    const links = { ...draftRef.current.links, taskIds };
    change({ links }, true);
  }

  function addMention(mention: NoteMention) {
    setMentions((current) => [...current.filter((item) => item._id !== mention._id), mention]);
    previewSteps(fullChecklistOps(draftRef.current.checklist), mention._id);
    setTaskIds([...new Set([...(draftRef.current.links.taskIds || []), mention._id])]);
  }

  function removeMention(taskId: string) {
    setMentions((current) => current.filter((item) => item._id !== taskId));
    const checklist = draftRef.current.checklist.map((item) => (item.taskId === taskId ? { ...item, taskId: undefined, stepId: undefined } : item));
    const links = { ...draftRef.current.links, taskIds: (draftRef.current.links.taskIds || []).filter((id) => id !== taskId) };
    change({ links, checklist }, true);
  }

  /** Marca a etapa (ou a demanda) na demanda e acompanha nos itens do checklist ligados a ela. */
  async function tickDemand(taskId: string, stepId: string | undefined, done: boolean) {
    if (stepId) await setTaskStepDone(taskId, stepId, done);
    else await setTaskDone(taskId, done);
    setMentions((current) => applyMentionTick(current, taskId, stepId, done));
    const checklist = applyChecklistTick(draftRef.current.checklist, taskId, stepId, done);
    if (checklist.some((item, index) => item.done !== draftRef.current.checklist[index]?.done)) change({ checklist }, true);
  }

  /** Marcar um item do checklist; ligado a uma demanda/etapa, marca lá também. */
  async function toggleItem(index: number) {
    const item = draftRef.current.checklist[index];
    if (!item) return;
    const done = !item.done;
    const mention = item.taskId ? mentionsRef.current.find((entry) => entry._id === item.taskId && entry.accessible) : undefined;
    if (item.taskId && mention) {
      setError("");
      try {
        await tickDemand(item.taskId, item.stepId, done);
      } catch (err) {
        setError(apiError(err, "Não foi possível marcar na demanda."));
        return;
      }
    }
    setChecklist(draftRef.current.checklist.map((entry, i) => (i === index ? { ...entry, done } : entry)));
  }

  function linkItem(index: number, taskId?: string, stepId?: string) {
    const mention = mentionsRef.current.find((entry) => entry._id === taskId);
    const state = mention ? (stepId ? mention.steps.find((step) => step._id === stepId)?.done : mention.done) : undefined;
    setChecklist(
      draftRef.current.checklist.map((entry, i) => (i === index ? { ...entry, taskId, stepId, done: state ?? entry.done } : entry)),
    );
  }

  function addItem() {
    const text = newItem.trim();
    if (!text) return;
    setChecklist([...draftRef.current.checklist, { text, done: false }]);
    setNewItem("");
  }

  /* ---------- Vínculos ---------- */

  const [linkQuery, setLinkQuery] = useState("");
  const [linkFocus, setLinkFocus] = useState(false);
  const [linkOptions, setLinkOptions] = useState<{ key: LinkKey; id: string; label: string }[] | null>(null);

  function loadLinkOptions() {
    if (linkOptions) return;
    setLinkOptions([]);
    void Promise.all([
      projectsApi.list().catch(() => []),
      resources.contacts.list().catch(() => []),
      resources.leads.list().catch(() => []),
      resources.tasks.list().catch(() => []),
    ]).then(([projects, contacts, leads, tasks]) =>
      setLinkOptions([
        ...projects.map((item) => ({ key: "projectId" as const, id: item._id, label: item.name })),
        ...contacts.map((item) => ({ key: "contactId" as const, id: item._id, label: item.name })),
        ...leads.map((item) => ({ key: "leadId" as const, id: item._id, label: item.name })),
        ...tasks.map((item) => ({ key: "taskId" as const, id: item._id, label: item.title })),
      ]),
    );
  }

  const linkResults = useMemo(() => {
    const query = normalize(linkQuery.trim());
    if (!linkOptions || !query) return [];
    return linkOptions.filter((option) => normalize(option.label || "").includes(query)).slice(0, 8);
  }, [linkOptions, linkQuery]);

  function setLink(key: LinkKey, id: string | undefined, label?: string) {
    const links = { ...draftRef.current.links };
    if (id) links[key] = id;
    else delete links[key];
    setLinkLabels((current) => ({ ...current, [key]: label }));
    change({ links }, true);
    setLinkQuery("");
  }

  /* ---------- Anexos ---------- */

  function addAttachment() {
    const value = attachInput.trim();
    if (!value) return;
    const isUrl = /^(https?:\/\/|www\.)/i.test(value) || /^[\w-]+(\.[\w-]+)+\/\S*/.test(value);
    const url = isUrl ? (/^https?:\/\//i.test(value) ? value : `https://${value}`) : "";
    change({ attachments: [...draftRef.current.attachments, { name: value, url }] }, true);
    setAttachInput("");
  }

  async function uploadFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const asset = await uploadToCloudinary(file, "arquivos", { fileName: file.name });
      change({ attachments: [...draftRef.current.attachments, { name: file.name, url: asset.url }] }, true);
    } catch (err) {
      setError(apiError(err, "Não foi possível enviar o arquivo."));
    } finally {
      setUploading(false);
    }
  }

  /* ---------- Compartilhamento individual (o antigo "compartilhar com alguém") ---------- */

  async function run(action: () => Promise<void>) {
    setError("");
    try {
      await action();
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar."));
    }
  }

  function shareWith(userId: string, permission: NotePermission) {
    if (!note) return;
    void run(async () => {
      const saved = { ...note, ...(await resources.notes.share(note._id, userId, permission)) };
      setNote(saved);
      onSavedRef.current?.(saved);
    });
  }

  async function deleteNote() {
    if (!note || !canDelete) return;
    const what = draft.kind === "parecer" ? "este parecer" : draft.kind === "documento" ? "este documento" : "esta nota";
    // Só a nota com conteúdo pede confirmação.
    const filled = worthCreating(draft) || draft.checklist.length > 0 || board;
    const ok =
      !filled ||
      (await confirmDialog(
        isOwner
          ? { title: `Apagar ${what}?`, message: board ? "O mapa mental continua em Quadros. O texto não pode ser recuperado." : "Essa ação não pode ser desfeita.", confirmLabel: "Apagar", danger: true }
          : {
              title: `Esta nota é de ${note.ownerName || "outra pessoa"}. Apagar mesmo assim?`,
              message: "Você administra este espaço, por isso pode apagá-la. Essa ação não pode ser desfeita.",
              confirmLabel: "Apagar mesmo assim",
              danger: true,
            },
      ));
    if (!ok) return;
    void run(async () => {
      pendingRef.current = null;
      window.clearTimeout(timerRef.current);
      await resources.notes.remove(note._id);
      noteRef.current = null;
      forgetMentionName(note._id);
      onDeleted?.(note._id);
    });
  }

  /* ---------- Tela ---------- */

  const isParecer = draft.kind === "parecer";
  const doneCount = draft.checklist.filter((item) => item.done).length;
  const saveLabel = saveState === "pending" || saveState === "saving" ? "Salvando..." : isNew ? "Começa a salvar quando você escrever" : "Salvo automaticamente";
  const spaceName = currentSpace?.name.replace(/^Espaço\s+/i, "") || "Sem espaço";
  const kindLabel = KIND_LABEL[draft.kind] || "Nota";
  const titleText = draft.title.trim() || (isNew || createdHere ? (isParecer ? "Novo parecer" : draft.kind === "documento" ? "Novo documento" : "Nova nota") : "Sem título");
  const canGuide = isOwner || user?.role === "admin" || user?.role === "manager" || Boolean(currentSpace?.canManage);
  const isGuide = draft.pinned && !isParecer && Boolean(draft.spaceId);
  const responsible = users.find((item) => item._id === draft.responsibleId);
  const canTickGuide = canEdit && (canGuide || draft.responsibleId === currentUserId || !draft.responsibleId);

  if (notFound) {
    return (
      <div className="mx-auto mt-10 max-w-md p-8 text-center">
        <p className="text-lg font-semibold text-charcoal">Página não encontrada</p>
        <p className="mt-2 text-sm text-charcoal/55">Ela pode ter sido excluída ou não está compartilhada com você.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-5 w-48 rounded-full" />
        <div className="skeleton h-10 w-2/3 rounded-2xl" />
        <div className="skeleton h-5 w-80 rounded-full" />
        <div className="skeleton h-[320px] rounded-3xl" />
      </div>
    );
  }

  return (
    <article className="flex min-h-full min-w-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-charcoal/[0.07]">
        <div role="tablist" aria-label="Conteúdo da nota" className="flex gap-4">
          {(
            [
              ["nota", "Nota"],
              ["mapa", "Mapa mental"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              className={`-mb-px border-b-2 py-2.5 text-[13.5px] font-semibold transition ${tab === value ? "border-tan text-charcoal" : "border-transparent text-charcoal/50 hover:text-charcoal"}`}
              onClick={() => (value === "mapa" ? tab !== "mapa" && void openMap() : openText())}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 py-1.5">
          {canEdit ? (
            <button type="button" className="btn-secondary h-8 rounded-full px-3 text-[12.5px]" aria-pressed={draft.pinned} onClick={() => change({ pinned: !draft.pinned }, true)}>
              {draft.pinned ? "Fixada ✓" : "Fixar"}
            </button>
          ) : null}
          {canEdit && note ? (
            <>
              <button type="button" className="btn-secondary h-8 max-w-[180px] rounded-full px-3 text-[12.5px]" aria-haspopup="menu" aria-expanded={Boolean(moveAnchor)} onClick={(event) => setMoveAnchor(event.currentTarget)}>
                <span className="truncate">{folder ? folder.name : "Mover para"}</span> <HiOutlineChevronDown className="h-3.5 w-3.5 shrink-0" />
              </button>
              <Menu anchorEl={moveAnchor} open={Boolean(moveAnchor)} onClose={() => setMoveAnchor(null)}>
                <MenuItem selected={!folder} onClick={() => moveTo("")}>
                  Sem pasta
                </MenuItem>
                {folders.map((group) => (
                  <MenuItem key={group._id} selected={group._id === folder?._id} onClick={() => moveTo(group._id)}>
                    {group.name}
                  </MenuItem>
                ))}
                {folders.length ? null : <MenuItem disabled>Crie uma pasta na lista ao lado</MenuItem>}
              </Menu>
            </>
          ) : null}
          {canDelete ? (
            <button type="button" className="btn-secondary h-8 rounded-full px-3 text-[12.5px]" onClick={() => void deleteNote()}>
              Apagar
            </button>
          ) : null}
          {canEdit ? (
            <button
              type="button"
              className={`flex h-8 w-8 items-center justify-center rounded-full transition ${showDetails ? "bg-charcoal/10 text-charcoal" : "text-charcoal/55 hover:bg-charcoal/[0.07] hover:text-charcoal"}`}
              aria-label="Detalhes da nota"
              title="Detalhes: tipo, espaço, vínculos e pessoas"
              aria-pressed={showDetails}
              onClick={() => setShowDetails((open) => !open)}
            >
              <HiOutlineAdjustmentsHorizontal className="h-[18px] w-[18px]" />
            </button>
          ) : null}
          {note?.source?.app === "obsidian" && note.ownerId === currentUserId ? (
            <>
              <button type="button" className="flex h-8 w-8 items-center justify-center rounded-full text-charcoal/55 hover:bg-charcoal/[0.07]" aria-label="Mais opções da nota" aria-haspopup="menu" onClick={(event) => setMoreAnchor(event.currentTarget)}>
                <HiOutlineEllipsisHorizontal className="h-5 w-5" />
              </button>
              <Menu anchorEl={moreAnchor} open={Boolean(moreAnchor)} onClose={() => setMoreAnchor(null)}>
                <MenuItem
                  component="a"
                  href={`obsidian://open?vault=${encodeURIComponent(note.source.vault)}&file=${encodeURIComponent(note.source.path)}`}
                  onClick={() => setMoreAnchor(null)}
                >
                  <HiOutlineArrowTopRightOnSquare className="mr-2.5 h-4 w-4" /> Abrir no Obsidian
                </MenuItem>
              </Menu>
            </>
          ) : null}
        </div>
      </div>

      {error ? <p className="mt-3 text-sm text-burgundy">{error}</p> : null}
      {tab === "mapa" ? (
        <div className="relative mt-3 flex min-h-[460px] flex-1 flex-col overflow-hidden rounded-2xl border border-charcoal/[0.07]">
          {board === undefined ? <div className="skeleton flex-1" /> : (
            <div className="absolute inset-0">
              <BoardFrame board={board} readOnly={!canEdit} create={createBoard} embedded name={draft.title || "Mapa mental"} />
            </div>
          )}
        </div>
      ) : (
      <>
      {canEdit ? (
        <input
          aria-label="Título"
          className="mt-4 w-full rounded-xl border border-transparent bg-transparent px-0 py-1 text-[26px] font-semibold leading-tight tracking-tight text-charcoal outline-none placeholder:text-charcoal/30 focus:border-transparent sm:text-[32px]"
          value={draft.title}
          placeholder={titleText}
          autoFocus={isNew}
          onChange={(event) => change({ title: event.target.value })}
          onBlur={flush}
        />
      ) : (
        <h1 className="mt-4 break-words text-[26px] font-semibold leading-tight tracking-tight text-charcoal sm:text-[32px]">{titleText}</h1>
      )}

      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] text-charcoal/50">
        {canEdit ? <span aria-live="polite">{saveLabel}</span> : <span className="chip bg-charcoal/[0.06] text-charcoal/60">Só leitura</span>}
        {draft.kind !== "nota" ? <span className={`chip ${isParecer ? "bg-tan text-on-accent" : "border border-tan/40 text-tan"}`}>{kindLabel}</span> : null}
        {note ? (
          <span>
            · {note.ownerId === currentUserId ? "Você" : note.ownerName || "—"} · {formatDate(note.updatedAt)}
          </span>
        ) : null}
      </div>

      <div className="mt-3 inline-flex max-w-full items-center gap-3 self-start rounded-full bg-charcoal/[0.05] py-1 pl-1 pr-4">
        <Toggle
          checked={draft.shared && Boolean(draft.spaceId)}
          disabled={!isOwner || !draft.spaceId || (!draft.shared && currentSpace?.canWrite === false)}
          label={`O ${currentSpace?.name || "espaço"} vê esta página`}
          title={!isOwner ? "Só quem escreveu muda o compartilhamento" : !draft.spaceId ? "Escolha um espaço para compartilhar" : undefined}
          onChange={(shared) => {
            setDraft((current) => ({ ...current, shared }));
            draftRef.current = { ...draftRef.current, shared };
            if (isOwner) {
              pendingRef.current = { ...(pendingRef.current || {}), shared };
              setSaveState("pending");
              flush();
            }
          }}
        />
        <span className="min-w-0 truncate text-[12.5px] text-charcoal/75">
          {draft.spaceId ? `O espaço ${spaceName} vê esta nota` : "Sem espaço: só você vê"}
          {draft.shared && currentSpace ? <span className="text-charcoal/45"> · {peopleLabel(currentSpace.memberIds.length)}</span> : null}
        </span>
      </div>

      {conflict !== false ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-burgundy/20 bg-burgundy/5 px-4 py-3 text-sm text-burgundy">
          <span>Esta página foi alterada por outra pessoa — recarregue. O que você digitou depois disso não foi salvo.</span>
          <button type="button" className="btn-secondary shrink-0" onClick={() => void reloadConflict()}>
            Recarregar
          </button>
        </div>
      ) : null}

      {canEdit && showDetails ? (
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-charcoal/[0.07] px-4 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="label-caps mr-1">Tipo</span>
            {KINDS.map((kind) => (
              <PillOption key={kind} active={draft.kind === kind} onClick={() => void changeKind(kind)}>
                {KIND_LABEL[kind]}
              </PillOption>
            ))}
          </div>
          {isOwner ? (
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="label-caps mr-1">Espaço</span>
              {memberSpaces.map((space) => (
                <PillOption key={space._id} active={draft.spaceId === space._id} onClick={() => changeSpace(space._id)}>
                  {space.name.replace(/^Espaço\s+/i, "")}
                </PillOption>
              ))}
              <PillOption active={!draft.spaceId} onClick={() => changeSpace("")}>
                Sem espaço
              </PillOption>
              {onCreateSpace ? (
                <button type="button" className="rounded-full border border-dashed border-tan/60 px-3 py-1.5 text-[12.5px] font-semibold text-tan transition hover:bg-tan/10" onClick={onCreateSpace}>
                  + Novo espaço
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {isGuide && (canGuide || draft.checklist.length || draft.responsibleId) ? (
        <section className="mt-5 rounded-2xl border border-charcoal/[0.08] p-4" aria-label="Guia fixado">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="label-caps mr-auto">Etapas do guia{draft.checklist.length ? ` · ${doneCount} de ${draft.checklist.length}` : ""}</p>
            {canGuide && canEdit ? (
              <div className="w-full sm:w-56">
                <Select
                  value={draft.responsibleId}
                  onChange={(responsibleId) => change({ responsibleId }, true)}
                  placeholder="Responsável"
                  options={[{ value: "", label: "Sem responsável" }, ...users.filter((item) => item.isActive !== false).map((item) => ({ value: item._id, label: item.name }))]}
                />
              </div>
            ) : responsible ? (
              <span className="text-[12.5px] text-charcoal/60">Responsável: {responsible.name}</span>
            ) : null}
          </div>
          <ul className="mt-2">
            {draft.checklist.map((item, index) => (
              <li key={item._id || `new-${index}`} className="group flex items-center gap-2.5 py-1.5">
                <input
                  type="checkbox"
                  className="h-[17px] w-[17px] shrink-0 accent-tan"
                  checked={item.done}
                  disabled={!canTickGuide}
                  aria-label={item.text}
                  onChange={() => void toggleItem(index)}
                />
                <span className={`min-w-0 flex-1 text-[14px] ${item.done ? "text-charcoal/45 line-through" : "text-charcoal"}`}>{item.text}</span>
                {canGuide && canEdit ? (
                  <button type="button" className="shrink-0 rounded-md p-1 text-charcoal/35 hover:text-burgundy" aria-label={`Remover ${item.text}`} onClick={() => setChecklist(draft.checklist.filter((_, i) => i !== index))}>
                    <HiOutlineXMark className="h-4 w-4" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          {canGuide && canEdit ? (
            <form
              className="mt-1 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                addItem();
              }}
            >
              <input className="input-search !py-1.5 text-[13px]" value={newItem} placeholder="Nova etapa" onChange={(event) => setNewItem(event.target.value)} />
              <button type="submit" className="btn-secondary shrink-0" disabled={!newItem.trim()}>
                Adicionar
              </button>
            </form>
          ) : null}
        </section>
      ) : null}

      {isParecer ? (
        <div className="mt-5 rounded-2xl border border-tan/20 bg-tan/10 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="chip bg-tan uppercase text-on-accent">Parecer</span>
            {canEdit ? <ChecklistTemplates checklist={draft.checklist} spaceId={draft.spaceId} onApply={setChecklist} /> : null}
          </div>
          <p className="mt-3 text-[12.5px] text-charcoal/55">
            Checklist do parecer · {doneCount} de {draft.checklist.length} conferidos
          </p>
          <div className="mt-2.5 space-y-2">
            {draft.checklist.map((item, index) => (
              <div key={item._id || `new-${index}`} className="flex items-center gap-3 rounded-xl bg-charcoal/[0.05] px-3.5 py-2.5">
                <input
                  type="checkbox"
                  className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-tan"
                  checked={item.done}
                  disabled={!canEdit}
                  aria-label={`Conferido: ${item.text}`}
                  onChange={() => void toggleItem(index)}
                />
                <span className="min-w-0 flex-1">
                  <span className={`block text-[14px] ${item.done ? "text-charcoal/45 line-through" : "text-charcoal"}`}>{item.text}</span>
                  {item.taskId ? <span className="block truncate text-[11px] text-tan">↳ {checklistLinkLabel(item, mentions)}</span> : null}
                </span>
                {canEdit ? <ItemLinkMenu item={item} mentions={mentions} onPick={(taskId, stepId) => linkItem(index, taskId, stepId)} /> : null}
                {canEdit ? (
                  <button
                    type="button"
                    className="shrink-0 rounded-md p-1 text-charcoal/40 transition hover:text-burgundy"
                    aria-label={`Remover ${item.text}`}
                    onClick={() => setChecklist(draft.checklist.filter((_, i) => i !== index))}
                  >
                    <HiOutlineXMark className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
          {canEdit ? (
            <form
              className="mt-3 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                addItem();
              }}
            >
              <input className="input-search rounded-xl" value={newItem} placeholder="Novo item do checklist" onChange={(event) => setNewItem(event.target.value)} />
              <button type="submit" className="btn-primary shrink-0 rounded-full px-4" disabled={!newItem.trim()}>
                + Item
              </button>
            </form>
          ) : null}
          <ParecerDemands
            mentions={mentions}
            projectId={draft.links.projectId}
            projectName={linkLabels.projectId}
            canEdit={canEdit}
            onAdd={addMention}
            onRemove={removeMention}
            onTick={tickDemand}
            syncSteps={draft.syncSteps}
            onSyncStepsChange={setSyncSteps}
            syncNotice={syncNotice}
          />
          <button type="button" className="mt-4 text-[13px] font-semibold text-tan hover:underline" onClick={() => setDetailsOpen((open) => !open)} aria-expanded={detailsOpen}>
            {detailsOpen ? "Menos detalhes" : "Mais detalhes (resultado, etapas, próximo passo)"}
          </button>
          {detailsOpen ? (
            <div className="mt-3 grid gap-3">
              {(
                [
                  ["result", "Resultado", "Aprovado, aprovado com ajustes, reprovado..."],
                  ["steps", "Etapas", "O que foi avaliado e em que ordem"],
                  ["nextStep", "Próximo passo", "Quem faz o quê e até quando"],
                ] as [keyof Review, string, string][]
              ).map(([key, label, placeholder]) => (
                <label key={key} className="block">
                  <span className="mb-1 block text-[12px] text-charcoal/50">{label}</span>
                  <textarea
                    className="input-search min-h-[64px] resize-y rounded-xl"
                    value={draft.review[key]}
                    placeholder={placeholder}
                    readOnly={!canEdit}
                    onChange={(event) => change({ review: { ...draft.review, [key]: event.target.value } })}
                    onBlur={flush}
                  />
                </label>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {(currentSpace?.mode === "comercial" && showDetails) || leadMentions.length ? (
        <LeadMentions mentions={leadMentions} canEdit={canEdit} onAdd={addLead} onRemove={removeLead} />
      ) : null}

      <div className="mt-4 flex min-h-[220px] flex-1 flex-col">
        <NoteEditor
          key={editorKey}
          content={draft.content}
          editable={canEdit}
          toolbar="simple"
          placeholder={isParecer ? "Justificativa e observações." : "Escreva aqui. Digite / para blocos e @ para mencionar."}
          onChange={(content) => change({ content })}
          onBlur={flush}
        />
        {!canEdit && !draft.content.trim() ? <p className="text-[13px] text-charcoal/40">Nota sem texto.</p> : null}
      </div>
      {draft.attachments.length || canEdit ? (
        <section className="mt-6">
          <p className="label-caps mb-2">Anexos</p>
          {draft.attachments.length ? (
            <ul className="mb-3 space-y-1.5">
              {draft.attachments.map((item, index) => (
                <li key={`${item.name}-${index}`} className="flex items-center gap-2 rounded-xl bg-charcoal/[0.05] px-3 py-2 text-[13px]">
                  <HiOutlinePaperClip className="h-4 w-4 shrink-0 text-charcoal/40" />
                  {item.url ? (
                    <FileLink href={item.url} className="min-w-0 flex-1 truncate text-charcoal hover:text-tan hover:underline">
                      {item.name}
                    </FileLink>
                  ) : (
                    <span className="min-w-0 flex-1 truncate text-charcoal">{item.name}</span>
                  )}
                  {canEdit ? (
                    <button
                      type="button"
                      aria-label={`Remover ${item.name}`}
                      className="shrink-0 text-charcoal/40 hover:text-burgundy"
                      onClick={() => change({ attachments: draft.attachments.filter((_, i) => i !== index) }, true)}
                    >
                      <HiOutlineXMark className="h-4 w-4" />
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {canEdit ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <form
                className="flex min-w-[240px] flex-1 gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  addAttachment();
                }}
              >
                <input className="input-search rounded-xl" value={attachInput} placeholder="Nome do arquivo ou link" onChange={(event) => setAttachInput(event.target.value)} />
                <button type="submit" className="btn-secondary shrink-0 rounded-full px-4" disabled={!attachInput.trim()}>
                  Anexar
                </button>
              </form>
              <label className={`inline-flex cursor-pointer items-center gap-1.5 text-[12.5px] font-semibold text-charcoal/55 hover:text-tan ${uploading ? "pointer-events-none opacity-60" : ""}`}>
                <HiOutlinePaperClip className="h-4 w-4" />
                {uploading ? "Enviando arquivo..." : "Enviar arquivo do computador"}
                <input type="file" className="sr-only" onChange={(event) => void uploadFile(event)} />
              </label>
            </div>
          ) : null}
        </section>
      ) : null}

      {canEdit && showDetails ? (
        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          <section>
            <p className="label-caps mb-2">Vincular a (opcional)</p>
            {LINK_TYPES.some((type) => draft.links[type.key]) ? (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {LINK_TYPES.filter((type) => draft.links[type.key]).map((type) => (
                  <span key={type.key} className="chip max-w-full bg-charcoal/[0.07] text-charcoal/75">
                    <HiOutlineLink className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      {type.label}: {linkLabels[type.key] || "—"}
                    </span>
                    <button type="button" aria-label={`Remover vínculo com ${type.label}`} className="shrink-0 text-charcoal/40 hover:text-burgundy" onClick={() => setLink(type.key, undefined)}>
                      <HiOutlineXMark className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
            <div className="relative">
              <input
                className="input-search rounded-xl"
                value={linkQuery}
                placeholder="Projeto, cliente ou demanda"
                onFocus={() => {
                  setLinkFocus(true);
                  loadLinkOptions();
                }}
                onBlur={() => window.setTimeout(() => setLinkFocus(false), 150)}
                onChange={(event) => setLinkQuery(event.target.value)}
              />
              {linkFocus && linkQuery.trim() ? (
                <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-charcoal/10 bg-surface p-1 shadow-soft">
                  {linkOptions && linkOptions.length === 0 ? <p className="px-3 py-2 text-[12.5px] text-charcoal/45">Carregando...</p> : null}
                  {linkOptions && linkOptions.length > 0 && linkResults.length === 0 ? <p className="px-3 py-2 text-[12.5px] text-charcoal/45">Nada encontrado.</p> : null}
                  {linkResults.map((option) => (
                    <button
                      key={`${option.key}:${option.id}`}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => setLink(option.key, option.id, option.label)}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] hover:bg-charcoal/[0.05]"
                    >
                      <span className="w-20 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-charcoal/40">{LINK_TYPES.find((type) => type.key === option.key)?.label}</span>
                      <span className="min-w-0 flex-1 truncate text-charcoal">{option.label}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </section>

          {note && isOwner ? (
            <section>
              <p className="label-caps mb-2">Pessoas específicas {note.shares.length ? `· ${note.shares.length}` : ""}</p>
              <div className="space-y-2">
                <Select
                  value={shareUserId}
                  onChange={setShareUserId}
                  placeholder="Escolher usuário"
                  options={users.filter((item) => item._id !== currentUserId && item.isActive !== false && !note.shares.some((share) => share.userId === item._id)).map((item) => ({ value: item._id, label: item.name }))}
                />
                <div className="flex gap-2">
                  <div className="flex-1">
                    <Select
                      value={sharePermission}
                      onChange={(value) => setSharePermission(value as NotePermission)}
                      options={[
                        { value: "view", label: "Visualizar" },
                        { value: "edit", label: "Editar" },
                      ]}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={!shareUserId}
                    onClick={() => {
                      shareWith(shareUserId, sharePermission);
                      setShareUserId("");
                    }}
                  >
                    Adicionar
                  </button>
                </div>
                {note.shares.map((share) => (
                  <div key={share.userId} className="flex items-center gap-2 text-[13px]">
                    <span className="min-w-0 flex-1 truncate text-charcoal/75">{share.name || "Usuário removido"}</span>
                    <span className="shrink-0 text-[11.5px] text-charcoal/45">{share.permission === "edit" ? "edita" : "vê"}</span>
                    <button
                      type="button"
                      className="shrink-0 text-[12px] text-burgundy"
                      onClick={() =>
                        void run(async () => {
                          await resources.notes.unshare(note._id, share.userId);
                          const saved = { ...note, shares: note.shares.filter((item) => item.userId !== share.userId) };
                          setNote(saved);
                          onSavedRef.current?.(saved);
                        })
                      }
                    >
                      Remover
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {note && canEdit && showDetails ? (
        <div className="mt-6">
          <NoteDemandsPanel
            note={note}
            users={users}
            currentUserId={currentUserId}
            beforeExtract={async () => {
              flush();
              await queueRef.current;
            }}
            onNoteChange={(saved) => setNote((current) => (current ? { ...current, ...saved, rev: saved.rev ?? current.rev } : saved))}
          />
        </div>
      ) : null}

      </>
      )}
    </article>
  );
}
