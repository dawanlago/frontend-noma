import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineArrowLeft, HiOutlineLink, HiOutlinePaperClip, HiOutlineXMark } from "react-icons/hi2";
import ChecklistTemplates, { loadChecklistTemplates, suggestedTemplate } from "@/components/notes/ChecklistTemplates";
import NoteDemandsPanel from "@/components/notes/NoteDemandsPanel";
import LeadMentions from "@/components/notes/LeadMentions";
import ParecerDemands from "@/components/notes/ParecerDemands";
import { PillOption, SpaceModal, Toggle, peopleLabel } from "@/components/notes/noteUi";
import Select from "@/components/ui/Select";
import { confirmDialog } from "@/components/ui/DialogHost";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspaceMode } from "@/contexts/WorkspaceModeContext";
import { useAsyncData } from "@/hooks/useAsyncData";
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
import type { Note, NoteAttachment, NoteChecklistItem, NoteKind, NoteLeadMention, NoteLinks, NoteMention, NotePermission, NoteSpace } from "@/types";
import { formatDateTime } from "@/utils/format";

/*
 * Nota / parecer em página inteira (/anotacoes/nova e /anotacoes/<id>).
 * Salva sozinho: a nota nova só é criada quando ganha título, texto, vínculo ou anexo; depois
 * cada mudança vai num PATCH em fila (o texto leva a revisão para não sobrescrever outra pessoa).
 */

const NoteEditor = dynamic(() => import("@/components/notes/NoteEditor"), {
  ssr: false,
  loading: () => <div className="skeleton min-h-[360px] flex-1" />,
});

const AUTOSAVE_MS = 900;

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

const wordCount = (markdown: string) => (markdown.replace(/[#>*_`~[\]()-]/g, " ").match(/[\p{L}\p{N}]+/gu) || []).length;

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

function SectionCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card rounded-3xl p-5">
      <p className="label-caps mb-4">{title}</p>
      {children}
    </section>
  );
}

export default function NotePage() {
  const router = useRouter();
  const { user } = useAuth();
  const { mode } = useWorkspaceMode();
  const currentUserId = user?._id || "";
  const routeId = typeof router.query.id === "string" ? router.query.id : "";
  const { data: users } = useAsyncData(() => resources.users.list());

  const [note, setNote] = useState<Note | null>(null);
  const [draft, setDraft] = useState<Draft>({ title: "", content: "", kind: "nota", spaceId: "", shared: false, checklist: [], syncSteps: true, review: EMPTY_REVIEW, links: {}, attachments: [] });
  const [spaces, setSpaces] = useState<NoteSpace[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [conflict, setConflict] = useState<Note | null | false>(false);
  const [editorKey, setEditorKey] = useState(0);
  const [newItem, setNewItem] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [spaceModal, setSpaceModal] = useState(false);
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
  const myPermission: NotePermission = isOwner ? "edit" : note?.shares.find((share) => share.userId === currentUserId)?.permission || "view";
  const canEdit = myPermission === "edit" && conflict === false;
  const memberSpaces = spaces.filter((space) => space.isMember || space.canManage || space._id === draft.spaceId);
  const currentSpace = spaces.find((space) => space._id === draft.spaceId);

  /* ---------- Carregar ---------- */

  useEffect(() => {
    resources.notes.spaces
      .list()
      .then(setSpaces)
      .catch(() => setSpaces([]));
  }, []);

  useEffect(() => {
    if (!router.isReady || !routeId) return;
    // A própria página trocou o endereço depois de criar a nota: nada a recarregar.
    if (noteRef.current?._id === routeId) return;
    setError("");
    setNotFound(false);
    setCreatedHere(false);
    if (routeId === "nova") {
      setNote(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    resources.notes
      .get(routeId)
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
        else setError(apiError(err, "Não foi possível abrir a nota."));
      })
      .finally(() => setLoading(false));
  }, [router.isReady, routeId]);

  // Nota nova: tipo e espaço vindos do link (?tipo=parecer&espaco=<id>) ou da área escolhida no topo.
  const presetDone = useRef(false);
  useEffect(() => {
    if (routeId !== "nova" || presetDone.current || !router.isReady || !spaces.length) return;
    presetDone.current = true;
    const wanted = typeof router.query.espaco === "string" ? router.query.espaco : "";
    const mine = spaces.filter((space) => space.isMember || space.canManage);
    const spaceId = mine.find((space) => space._id === wanted)?._id || mine.find((space) => space.mode === mode)?._id || mine[0]?._id || "";
    setDraft((current) => ({ ...current, spaceId }));
    if (router.query.tipo === "parecer") void changeKind("parecer", spaceId);
  }, [routeId, router.isReady, spaces]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- Salvamento automático ---------- */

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
          const created = await resources.notes.create({ ...full, spaceId: full.spaceId || undefined, shared: Boolean(full.spaceId) && full.shared });
          noteRef.current = created;
          setNote(created);
          if (created.mentions) setMentions(created.mentions);
          if (created.leadMentions) setLeadMentions(created.leadMentions);
          setSyncNotice(stepSyncMessage(created.stepSync));
          setCreatedHere(true);
          setSaveState(pendingRef.current ? "pending" : "saved");
          void router.replace(`/anotacoes/${created._id}`, undefined, { shallow: true });
          return;
        }
        setSaveState("saving");
        const payload: Record<string, unknown> = { ...job };
        if ("title" in job || "content" in job) payload.rev = current.rev ?? 0;
        if ("spaceId" in job) payload.spaceId = job.spaceId || "";
        const saved = await resources.notes.update(current._id, payload as Partial<Note>);
        noteRef.current = { ...current, ...saved };
        setNote(noteRef.current);
        // Menções ou checklist mudaram: a resposta traz as etapas atuais de cada demanda
        // (com outra alteração na fila, espera a resposta dela para não piscar o estado antigo).
        const touchesSteps = "links" in job || "checklist" in job || "syncSteps" in job || "kind" in job;
        if (touchesSteps && saved.mentions && !pendingRef.current) setMentions(saved.mentions);
        if ("links" in job && saved.leadMentions) setLeadMentions(saved.leadMentions);
        if (saved.stepSync) setSyncNotice(stepSyncMessage(saved.stepSync));
        setSaveState(pendingRef.current ? "pending" : "saved");
      } catch (err) {
        const response = (err as { response?: { status?: number; data?: { data?: Note | null } } }).response;
        setSaveState("idle");
        if (response?.status === 409) {
          setConflict(response.data?.data || null);
          pendingRef.current = null;
        } else {
          setError(apiError(err, "Não foi possível salvar a nota."));
        }
      }
    });
  }, [router]);

  function queueSave(changes: Changes, immediate = false) {
    if (!canEdit) return;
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
    };
  }, [flush]);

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
    void run(async () => setNote({ ...note, ...(await resources.notes.share(note._id, userId, permission)) }));
  }

  async function deleteNote() {
    if (!note || !isOwner) return;
    const ok = await confirmDialog({ title: `Excluir ${draft.kind === "parecer" ? "este parecer" : "esta nota"}?`, message: "Essa ação não pode ser desfeita.", confirmLabel: "Excluir", danger: true });
    if (!ok) return;
    void run(async () => {
      pendingRef.current = null;
      window.clearTimeout(timerRef.current);
      await resources.notes.remove(note._id);
      noteRef.current = null;
      void router.push("/anotacoes");
    });
  }

  async function finish() {
    flush();
    await queueRef.current;
    void router.push("/anotacoes");
  }

  /* ---------- Tela ---------- */

  const isParecer = draft.kind === "parecer";
  const heading = isNew || createdHere ? (isParecer ? "Novo parecer" : "Nova nota") : canEdit ? (isParecer ? "Editar parecer" : "Editar nota") : isParecer ? "Parecer" : "Nota";
  const doneCount = draft.checklist.filter((item) => item.done).length;
  const saveLabel = saveState === "pending" || saveState === "saving" ? "Salvando..." : saveState === "saved" ? "Salvo" : isNew ? "Começa a salvar quando você escrever" : "";

  if (notFound) {
    return (
      <div className="card mx-auto mt-10 max-w-md p-8 text-center">
        <p className="text-lg font-semibold text-charcoal">Nota não encontrada</p>
        <p className="mt-2 text-sm text-charcoal/55">Ela pode ter sido excluída ou não está compartilhada com você.</p>
        <Link href="/anotacoes" className="btn-primary mt-5 inline-flex">
          Voltar às anotações
        </Link>
      </div>
    );
  }

  return (
    <>
      <Head>
        <title>{`${heading} | Noma`}</title>
      </Head>

      <Link href="/anotacoes" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-tan hover:underline">
        <HiOutlineArrowLeft className="h-4 w-4" /> Voltar às anotações
      </Link>
      <p className="mt-4 text-[12px] text-charcoal/45">Anotações</p>
      <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-charcoal sm:text-[32px]">{heading}</h1>
      {note ? (
        <p className="mt-1 text-[12.5px] text-charcoal/45">
          {isOwner ? "Escrita por você" : `Escrita por ${note.ownerName}`}
          {!isOwner && myPermission === "view" ? " · somente leitura" : ""} · atualizada em {formatDateTime(note.updatedAt)}
        </p>
      ) : null}

      {error ? <p className="mt-3 text-sm text-burgundy">{error}</p> : null}
      {conflict !== false ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-burgundy/20 bg-burgundy/5 px-4 py-3 text-sm text-burgundy">
          <span>Esta nota foi alterada por outra pessoa — recarregue. O que você digitou depois disso não foi salvo.</span>
          <button type="button" className="btn-secondary shrink-0" onClick={() => void reloadConflict()}>
            Recarregar
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="skeleton h-[520px] rounded-3xl" />
          <div className="skeleton h-[420px] rounded-3xl" />
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-5">
            <section className="card flex flex-col rounded-3xl p-5 sm:p-7">
              <label className="mb-1.5 text-[12px] text-charcoal/50" htmlFor="note-title">
                Título
              </label>
              <input
                id="note-title"
                className="w-full rounded-2xl border border-transparent bg-charcoal/[0.05] px-4 py-3 text-[18px] font-semibold text-charcoal outline-none transition placeholder:text-charcoal/40 focus:border-tan/40 focus:ring-[3px] focus:ring-tan/15"
                value={draft.title}
                placeholder="(sem título)"
                readOnly={!canEdit}
                onChange={(event) => change({ title: event.target.value })}
                onBlur={flush}
              />

              {isParecer ? (
                <div className="mt-5 rounded-2xl border border-tan/20 bg-tan/10 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="chip bg-tan uppercase text-surface">Parecer</span>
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

              {currentSpace?.mode === "comercial" || leadMentions.length ? (
                <LeadMentions mentions={leadMentions} canEdit={canEdit} onAdd={addLead} onRemove={removeLead} />
              ) : null}

              <p className="mb-1.5 mt-5 text-[12px] text-charcoal/50">{isParecer ? "Justificativa e observações" : "Texto"}</p>
              <div className="flex min-h-[360px] flex-1 flex-col rounded-2xl bg-charcoal/[0.04] px-4 py-4 sm:px-5">
                <NoteEditor
                  key={editorKey}
                  content={draft.content}
                  editable={canEdit}
                  toolbar="simple"
                  placeholder="Escreva aqui. Use o tipo Parecer para registrar uma avaliação sobre um projeto, cliente ou demanda."
                  onChange={(content) => change({ content })}
                  onBlur={flush}
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-charcoal/45">
                <span>
                  {wordCount(draft.content)} {wordCount(draft.content) === 1 ? "palavra" : "palavras"}
                </span>
                <span>{saveLabel}</span>
              </div>
            </section>

            {note ? (
              <div>
                <NoteDemandsPanel
                  note={note}
                  users={users || []}
                  currentUserId={currentUserId}
                  beforeExtract={async () => {
                    flush();
                    await queueRef.current;
                  }}
                  onNoteChange={(saved) => setNote((current) => (current ? { ...current, ...saved, rev: saved.rev ?? current.rev } : saved))}
                />
              </div>
            ) : null}
          </div>

          <aside className="min-w-0 space-y-5">
            <SectionCard title="Classificação">
              <p className="mb-2 text-[12px] text-charcoal/50">Tipo</p>
              <div className="flex flex-wrap gap-2">
                <PillOption active={!isParecer} disabled={!canEdit} onClick={() => changeKind("nota")}>
                  Nota
                </PillOption>
                <PillOption active={isParecer} disabled={!canEdit} onClick={() => void changeKind("parecer")}>
                  Parecer
                </PillOption>
              </div>

              <p className="mb-2 mt-5 text-[12px] text-charcoal/50">Espaço</p>
              <div className="flex flex-wrap gap-2">
                {memberSpaces.map((space) => (
                  <PillOption key={space._id} active={draft.spaceId === space._id} disabled={!isOwner} onClick={() => changeSpace(space._id)}>
                    {space.name.replace(/^Espaço\s+/i, "")}
                  </PillOption>
                ))}
                {isOwner ? (
                  <PillOption active={!draft.spaceId} onClick={() => changeSpace("")}>
                    Sem espaço
                  </PillOption>
                ) : null}
                {isOwner ? (
                  <button
                    type="button"
                    className="rounded-full border border-dashed border-tan/60 px-4 py-2 text-[13px] font-semibold text-tan transition hover:bg-tan/10"
                    onClick={() => setSpaceModal(true)}
                  >
                    + Novo espaço
                  </button>
                ) : null}
              </div>

              <p className="mb-2 mt-5 text-[12px] text-charcoal/50">Vincular a (opcional)</p>
              {LINK_TYPES.some((type) => draft.links[type.key]) ? (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {LINK_TYPES.filter((type) => draft.links[type.key]).map((type) => (
                    <span key={type.key} className="chip max-w-full bg-charcoal/[0.07] text-charcoal/75">
                      <HiOutlineLink className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {type.label}: {linkLabels[type.key] || "—"}
                      </span>
                      {canEdit ? (
                        <button type="button" aria-label={`Remover vínculo com ${type.label}`} className="shrink-0 text-charcoal/40 hover:text-burgundy" onClick={() => setLink(type.key, undefined)}>
                          <HiOutlineXMark className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </span>
                  ))}
                </div>
              ) : null}
              {canEdit ? (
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
              ) : null}
            </SectionCard>

            <SectionCard title="Compartilhamento">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[14px] font-medium text-charcoal">Compartilhar com o grupo</p>
                <Toggle
                  checked={draft.shared && Boolean(draft.spaceId)}
                  disabled={!isOwner || !draft.spaceId}
                  label="Compartilhar com o grupo"
                  title={!isOwner ? "Só quem escreveu muda o compartilhamento" : !draft.spaceId ? "Escolha um espaço para compartilhar" : undefined}
                  onChange={(shared) => change({ shared }, true)}
                />
              </div>
              <p className="mt-2 text-[12.5px] text-charcoal/50">
                {draft.shared && currentSpace
                  ? `Todo o ${currentSpace.name} vê (${peopleLabel(currentSpace.memberIds.length)}).`
                  : isOwner
                    ? "Só você vê esta nota."
                    : `Compartilhada por ${note?.ownerName || "outra pessoa"}.`}
              </p>

              {note && isOwner ? (
                <details className="group mt-4 border-t border-charcoal/[0.07] pt-3">
                  <summary className="cursor-pointer list-none text-[12.5px] font-semibold text-charcoal/60 hover:text-charcoal">
                    Pessoas específicas {note.shares.length ? `· ${note.shares.length}` : ""}
                  </summary>
                  <div className="mt-3 space-y-2">
                    <Select
                      value={shareUserId}
                      onChange={setShareUserId}
                      placeholder="Escolher usuário"
                      options={(users || []).filter((item) => item._id !== currentUserId && !note.shares.some((share) => share.userId === item._id)).map((item) => ({ value: item._id, label: item.name }))}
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
                              setNote({ ...note, shares: note.shares.filter((item) => item.userId !== share.userId) });
                            })
                          }
                        >
                          Remover
                        </button>
                      </div>
                    ))}
                  </div>
                </details>
              ) : null}
            </SectionCard>

            <SectionCard title="Anexos">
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
                <>
                  <form
                    className="flex gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      addAttachment();
                    }}
                  >
                    <input className="input-search rounded-xl" value={attachInput} placeholder="Nome do arquivo ou link" onChange={(event) => setAttachInput(event.target.value)} />
                    <button type="submit" className="btn-primary shrink-0 rounded-full px-4" disabled={!attachInput.trim()}>
                      Anexar
                    </button>
                  </form>
                  <label className={`mt-2.5 inline-flex cursor-pointer items-center gap-1.5 text-[12.5px] font-semibold text-charcoal/55 hover:text-tan ${uploading ? "pointer-events-none opacity-60" : ""}`}>
                    <HiOutlinePaperClip className="h-4 w-4" />
                    {uploading ? "Enviando arquivo..." : "Enviar arquivo do computador"}
                    <input type="file" className="sr-only" onChange={(event) => void uploadFile(event)} />
                  </label>
                </>
              ) : draft.attachments.length === 0 ? (
                <p className="text-[12.5px] text-charcoal/45">Nenhum anexo.</p>
              ) : null}
            </SectionCard>

            <div className="flex flex-wrap justify-end gap-2">
              {note && isOwner ? (
                <button type="button" className="btn-secondary bg-transparent text-burgundy" onClick={() => void deleteNote()}>
                  Excluir
                </button>
              ) : null}
              <button type="button" className="btn-primary rounded-full px-5" onClick={() => void finish()}>
                {canEdit ? "Concluir" : "Voltar"}
              </button>
            </div>
          </aside>
        </div>
      )}

      <SpaceModal
        open={spaceModal}
        users={users || []}
        currentUserId={currentUserId}
        onClose={() => setSpaceModal(false)}
        onSaved={(saved) => {
          setSpaces((current) => [...current.filter((space) => space._id !== saved._id), saved]);
          changeSpace(saved._id);
        }}
      />
    </>
  );
}
