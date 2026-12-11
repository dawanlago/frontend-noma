import { useCallback, useEffect, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  HiCheck,
  HiOutlineArrowPath,
  HiOutlineArrowTopRightOnSquare,
  HiOutlineArrowUpTray,
  HiOutlineDocumentDuplicate,
  HiOutlineEye,
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlineXMark,
} from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import { ContractChip, PipelineChip, ProgressBar, StatusChip } from "@/components/projects/ProjectBits";
import DemandImportModal from "@/components/projects/DemandImportModal";
import SaveTemplateDialog from "@/components/projects/SaveTemplateDialog";
import DemandModal, { DifficultyStars } from "@/components/projects/DemandModal";
import FilesPanel from "@/components/projects/FilesPanel";
import { MemberAccessButton, memberSections, withMemberSections } from "@/components/projects/MemberAccess";
import CardSortSelect from "@/components/projects/CardSortSelect";
import InlineTitle from "@/components/projects/InlineTitle";
import TaskLabels, { TaskLabelFilter, TaskLabelManager } from "@/components/projects/TaskLabels";
import RecordNotes from "@/components/notes/RecordNotes";
import { StepsIndicator } from "@/components/tasks/TaskSteps";
import { confirmDialog } from "@/components/ui/DialogHost";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import ComplexityStars from "@/components/projects/ComplexityStars";
import { LAST_PROJECT_KEY, boardApi, readCardSort, saveCardSort, sortCards, type BoardStage, type CardSort } from "@/lib/projectBoard";
import {
  PROJECT_STATUSES,
  contractLabel,
  projectsApi,
  type DemandTemplate,
  type LinkableDoc,
  type LinkedDoc,
  type ProjectDetail,
  type ProjectPayload,
  type ProjectPhase,
  type ProjectStatus,
  type ProjectTask,
} from "@/lib/projects";
import { resources } from "@/lib/resources";
import { roundsText } from "@/lib/demandFlow";
import type { User } from "@/types";
import { formatDateOnly, todayISO } from "@/utils/format";

/** Equipe do projeto (`memberIds`), quando o servidor já guarda a equipe além de responsável e supervisão. */
type ProjectWithTeam = ProjectDetail & { memberIds?: string[] };

function TaskCard({
  task,
  selected,
  dragging,
  onToggle,
  onSelect,
  onOpen,
  onRemove,
  onRename,
  onLabelsChange,
  onDragStart,
  onDragEnd,
}: {
  task: ProjectTask;
  selected: boolean;
  dragging: boolean;
  onToggle: () => void;
  onSelect: () => void;
  onOpen: () => void;
  onRemove: () => void;
  /** Renomear clicando no nome (Enter salva, Esc cancela). */
  onRename: (title: string) => Promise<unknown>;
  /** Etiquetas salvas (atualiza a tela). */
  onLabelsChange: (labelIds: string[]) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const today = todayISO();
  const late = !task.done && task.dueDate && task.dueDate < today;
  const people = [task.ownerName, ...(task.assignees || []).map((person) => person.name)].filter(Boolean);
  return (
    <li
      draggable
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", task._id);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget) onOpen();
      }}
      tabIndex={0}
      aria-label={`Abrir demanda ${task.title}`}
      aria-current={selected ? "true" : undefined}
      title="Clique para abrir a demanda"
      className={`group cursor-pointer rounded-2xl border bg-surface p-3 transition active:cursor-grabbing ${
        selected ? "border-tan ring-1 ring-tan/40" : "border-charcoal/[0.08] hover:border-tan/40"
      } ${dragging ? "opacity-40" : ""}`}
    >
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          aria-label={task.done ? "Reabrir demanda" : "Concluir demanda"}
          onClick={(event) => {
            event.stopPropagation();
            onToggle();
          }}
          onDoubleClick={(event) => event.stopPropagation()}
          className={`mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border transition ${task.done ? "border-tan bg-tan text-on-accent" : "border-charcoal/25 bg-surface hover:border-tan"}`}
        >
          {task.done ? <HiCheck className="h-3 w-3" /> : null}
        </button>
        <p className={`min-w-0 flex-1 break-words text-[13px] font-semibold leading-snug ${task.done ? "text-charcoal/40 line-through" : "text-charcoal"}`}>
          <InlineTitle value={task.title} onSave={onRename} onStart={onSelect} inputClassName="w-full text-[13px] font-semibold" />
        </p>
        <button
          type="button"
          className="-mr-1 -mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-charcoal/35 opacity-0 transition hover:bg-burgundy/[0.08] hover:text-burgundy focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
          aria-label="Excluir demanda"
          onClick={(event) => {
            event.stopPropagation();
            onRemove();
          }}
          onDoubleClick={(event) => event.stopPropagation()}
        >
          <HiOutlineTrash className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 pl-[28px] text-[11.5px] text-charcoal/50">
        <span className="min-w-0 truncate">{people.join(", ") || "Sem responsável"}</span>
        {task.dueDate ? (
          <span className={`shrink-0 tabular-nums ${task.done ? "" : late ? "font-semibold text-burgundy" : task.dueDate === today ? "font-semibold text-gold" : ""}`}>
            {formatDateOnly(task.dueDate)}
          </span>
        ) : null}
      </div>
      {task.steps?.length ? <StepsIndicator steps={task.steps} className="mt-1.5 pl-[28px]" /> : null}
      {task.difficulty || task.adjustmentRounds || task.changeRequestOpen ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 pl-[28px] text-[11px]">
          <DifficultyStars value={task.difficulty} size="sm" />
          {task.adjustmentRounds ? (
            <span className={`inline-flex items-center gap-1 font-semibold tabular-nums ${task.changeRequestOpen && !task.done ? "text-burgundy" : "text-charcoal/55"}`} title={roundsText(task.adjustmentRounds)}>
              <HiOutlineArrowPath className="h-3 w-3" />
              {task.adjustmentRounds} {task.adjustmentRounds === 1 ? "rodada" : "rodadas"}
            </span>
          ) : null}
        </div>
      ) : null}
      {task.projectId ? (
        <TaskLabels projectId={task.projectId} taskId={task._id} labels={task.labelIds} onChange={onLabelsChange} small className="mt-1.5 pl-[28px]" />
      ) : null}
    </li>
  );
}

interface TemplateOption {
  value: string;
  label: string;
  title: string;
}

interface ColumnAddOptions {
  fromTaskId?: string;
  copyPeople?: boolean;
}

/**
 * "+ Nova demanda" tracejado; vira campo ao clicar (Enter cria, Esc cancela).
 * "Usar modelo": parte de uma demanda salva como modelo ("Salvar como modelo" na demanda), copiando
 * descrição, cartão e etapas da demanda; responsáveis só se marcar.
 */
function ColumnAdd({ onAdd, templates }: { onAdd: (title: string, options: ColumnAddOptions) => Promise<void>; templates: TemplateOption[] }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [fromTaskId, setFromTaskId] = useState("");
  const [copyPeople, setCopyPeople] = useState(false);
  const [picking, setPicking] = useState(false);
  const source = templates.find((item) => item.value === fromTaskId);

  function reset() {
    setTitle("");
    setFromTaskId("");
    setCopyPeople(false);
    setPicking(false);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onAdd(title.trim(), fromTaskId ? { fromTaskId, copyPeople } : {});
      reset();
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 flex w-full items-center gap-1.5 rounded-2xl border border-dashed border-charcoal/[0.15] px-3 py-2.5 text-left text-[12.5px] text-charcoal/55 transition hover:border-tan/50 hover:text-tan"
      >
        <HiOutlinePlus className="h-3.5 w-3.5" /> Nova demanda
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="mt-2">
      <div className="flex items-center gap-1.5">
        <input
          autoFocus
          className="input-search min-w-0 flex-1 !rounded-2xl !py-2"
          placeholder="Título da demanda"
          aria-label="Nova demanda"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              reset();
              setOpen(false);
            }
          }}
          onBlur={(event) => {
            // Fecha só se o foco sai do formulário (o seletor de modelo fica dentro dele).
            if (!title.trim() && !fromTaskId && !picking && !event.currentTarget.form?.contains(event.relatedTarget as Node)) setOpen(false);
          }}
        />
        <button type="submit" className="btn-primary !px-2.5 !py-2" disabled={saving || !title.trim()} aria-label="Adicionar demanda">
          <HiOutlinePlus className="h-4 w-4" />
        </button>
      </div>
      {source ? (
        <div className="mt-1.5 rounded-xl bg-charcoal/[0.04] px-2.5 py-2 text-[11.5px] text-charcoal/65">
          <div className="flex items-center gap-1.5">
            <HiOutlineDocumentDuplicate className="h-3.5 w-3.5 shrink-0 text-tan" />
            <span className="min-w-0 flex-1 truncate">Modelo: {source.label}</span>
            <button type="button" className="btn-ghost !h-5 !w-5" aria-label="Não usar modelo" onClick={() => setFromTaskId("")}>
              <HiOutlineXMark className="h-3 w-3" />
            </button>
          </div>
          <label className="mt-1 flex cursor-pointer items-center gap-1.5">
            <input type="checkbox" className="h-3.5 w-3.5 accent-[hsl(var(--c-tan))]" checked={copyPeople} onChange={(event) => setCopyPeople(event.target.checked)} />
            Copiar responsáveis
          </label>
        </div>
      ) : templates.length ? (
        picking ? (
          <div className="mt-1.5">
            <Select
              value=""
              placeholder="Escolha a demanda modelo"
              onChange={(value) => {
                const option = templates.find((item) => item.value === value);
                setPicking(false);
                if (!option) return;
                setFromTaskId(option.value);
                if (!title.trim()) setTitle(option.title);
              }}
              options={templates}
            />
          </div>
        ) : (
          <button type="button" className="mt-1 inline-flex items-center gap-1 text-[11.5px] font-semibold text-tan hover:underline" onClick={() => setPicking(true)}>
            <HiOutlineDocumentDuplicate className="h-3.5 w-3.5" /> Usar modelo
          </button>
        )
      ) : null}
    </form>
  );
}

/** "+ Etapa" no fim das colunas: nome e peso (opcional), salva nas etapas do projeto. */
function AddPhaseColumn({ onAdd }: { onAdd: (name: string, weight: number) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [weight, setWeight] = useState("1");
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onAdd(name.trim(), Math.min(1000, Math.max(0, Math.round(Number(weight) || 0))));
      setName("");
      setWeight("1");
      setOpen(false);
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-[min(80vw,220px)] shrink-0 snap-start items-center justify-center gap-1.5 self-stretch rounded-2xl border border-dashed border-charcoal/[0.15] px-3 py-4 text-[13px] font-semibold text-charcoal/55 transition hover:border-tan/50 hover:text-tan sm:w-[220px]"
      >
        <HiOutlinePlus className="h-4 w-4" /> Etapa
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="card-muted flex w-[min(80vw,240px)] shrink-0 snap-start flex-col gap-2 p-3 sm:w-[240px]" aria-label="Nova etapa do projeto">
      <p className="text-[13px] font-semibold text-charcoal">Nova etapa</p>
      <input
        autoFocus
        className="input-search !py-2"
        placeholder="Nome da etapa"
        aria-label="Nome da etapa"
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
      />
      <label className="flex items-center gap-2 text-[12px] text-charcoal/60">
        Peso
        <input
          type="number"
          min={0}
          max={1000}
          className="input-search !w-20 !px-2 !py-1.5 text-center"
          aria-label="Peso da etapa"
          value={weight}
          onChange={(event) => setWeight(event.target.value)}
        />
        <span className="text-[11px] text-charcoal/45">(opcional)</span>
      </label>
      <div className="flex justify-end gap-1.5">
        <button type="button" className="btn-secondary !px-3 !py-1.5 text-[12.5px]" onClick={() => setOpen(false)}>
          Cancelar
        </button>
        <button type="submit" className="btn-primary !px-3 !py-1.5 text-[12.5px]" disabled={saving || !name.trim()}>
          {saving ? "Salvando…" : "Adicionar"}
        </button>
      </div>
    </form>
  );
}

function ManualPercent({ value, onSave }: { value: number; onSave: (value: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  function commit() {
    const next = Math.min(100, Math.max(0, Math.round(Number(draft) || 0)));
    setDraft(String(next));
    if (next !== value) onSave(next);
  }
  return (
    <label className="flex items-center gap-1.5" title="Etapa sem demandas: informe o andamento manualmente">
      % manual
      <input
        type="number"
        min={0}
        max={100}
        step={5}
        className="input-search !w-14 !px-2 !py-1 text-center !text-xs"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
        }}
      />
    </label>
  );
}

function DocumentLink({
  label,
  doc,
  href,
  options,
  canOpen,
  onLink,
}: {
  label: string;
  doc: LinkedDoc | null;
  href: (id: string) => string;
  options: LinkableDoc[] | null;
  canOpen: boolean;
  onLink: (id: string) => void;
}) {
  const [picking, setPicking] = useState(false);
  if (doc && !picking) {
    return (
      <div className="card-muted flex items-center gap-2 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] text-charcoal/50">{label}</p>
          <p className="truncate text-[13px] font-medium text-charcoal">{doc.title}</p>
        </div>
        {canOpen ? (
          <Link href={href(doc._id)} className="btn-ghost !h-7 !w-7" aria-label={`Abrir ${label.toLowerCase()}`}>
            <HiOutlineArrowTopRightOnSquare className="h-4 w-4" />
          </Link>
        ) : null}
        <button type="button" className="text-xs font-semibold text-tan hover:underline" onClick={() => setPicking(true)}>
          Trocar
        </button>
        <button type="button" className="btn-ghost !h-7 !w-7" aria-label={`Desvincular ${label.toLowerCase()}`} onClick={() => onLink("")}>
          <HiOutlineXMark className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }
  if (options === null) return <div className="skeleton h-11" />;
  if (!options.length) {
    return (
      <p className="card-muted px-3 py-3 text-xs text-charcoal/50">
        {label} · nenhum documento disponível para vincular.
      </p>
    );
  }
  return (
    <div>
      <Select
        value=""
        placeholder={`${label} · vincular existente`}
        onChange={(id) => {
          setPicking(false);
          onLink(id);
        }}
        options={options.map((item) => ({ value: item._id, label: item.clientName ? `${item.title} · ${item.clientName}` : item.title }))}
      />
      {picking ? (
        <button type="button" className="mt-1 text-xs text-charcoal/55 hover:underline" onClick={() => setPicking(false)}>
          Cancelar
        </button>
      ) : null}
    </div>
  );
}

interface TeamPerson {
  id: string;
  name: string;
  avatar?: string;
  role: string;
  onRemove?: () => void;
}

export default function ProjectDetailPage() {
  const router = useRouter();
  const id = typeof router.query.id === "string" ? router.query.id : "";
  const queryDemand = typeof router.query.demanda === "string" ? router.query.demanda : "";
  const { user, can, seesAll } = useAuth();
  const [project, setProject] = useState<ProjectWithTeam | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saved, setSaved] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [notes, setNotes] = useState("");
  const [proposals, setProposals] = useState<LinkableDoc[] | null>(null);
  const [briefings, setBriefings] = useState<LinkableDoc[] | null>(null);
  const [scripts, setScripts] = useState<LinkableDoc[] | null>(null);
  const [demandTemplates, setDemandTemplates] = useState<DemandTemplate[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [addingPerson, setAddingPerson] = useState(false);
  // Arrastar demandas entre as colunas (etapas). "" = coluna "Sem etapa".
  const [dragId, setDragId] = useState("");
  const [dropPhase, setDropPhase] = useState<string | null>(null);
  // Pipeline: etapa do projeto no quadro de projetos.
  const [stageName, setStageName] = useState("");
  // Ordem das demandas nas colunas (lembrada no navegador) e filtro por etiqueta.
  const [demandSort, setDemandSort] = useState<CardSort>("manual");
  const [labelFilter, setLabelFilter] = useState("");
  const [labelsOpen, setLabelsOpen] = useState(false);
  useEffect(() => setDemandSort(readCardSort("noma:projeto:demandas:ordem")), []);

  const projectId = project?._id || "";
  const boardStageId = project?.boardStageId || "";
  const projectDone = project?.status === "concluido";
  // "Página do projeto" na barra do quadro volta para este projeto.
  useEffect(() => {
    if (!projectId) return;
    try {
      localStorage.setItem(LAST_PROJECT_KEY, projectId);
    } catch {
      /* sem armazenamento local */
    }
  }, [projectId]);
  useEffect(() => {
    if (!projectId) return;
    let alive = true;
    Promise.all([boardApi.stages(), boardStageId ? Promise.resolve(null) : boardApi.stats()])
      .then(([stages, stats]) => {
        if (!alive) return;
        // Mesma regra do quadro: etapa salva, a calculada pelo servidor ou a primeira (concluído = etapa final).
        const id = boardStageId || stats?.[projectId]?.stageId || "";
        const stage: BoardStage | undefined =
          stages.find((item) => item._id === id) || (projectDone ? stages.find((item) => item.done) : undefined) || stages[0];
        setStageName(stage?.name || "");
      })
      .catch(() => alive && setStageName(""));
    return () => {
      alive = false;
    };
  }, [projectId, boardStageId, projectDone]);

  const reload = useCallback(async () => {
    if (!id) return;
    try {
      const data = await projectsApi.get(id);
      setProject(data);
      setNotes(data.notes);
    } catch (err) {
      setError(apiError(err, "Projeto não encontrado."));
    }
  }, [id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Outras pessoas mexendo nas demandas: atualiza ao voltar para a aba e a cada 30s (sem mexer nas anotações em edição).
  const dragging = Boolean(dragId);
  useEffect(() => {
    if (!id) return;
    const refresh = () => {
      if (document.visibilityState !== "visible" || dragging) return;
      projectsApi
        .get(id)
        .then((data) => setProject(data))
        .catch(() => undefined);
    };
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [id, dragging]);

  useEffect(() => {
    resources.users
      .list()
      .then((list) => setUsers(list.filter((item) => item.isActive !== false)))
      .catch(() => setUsers([]));
    projectsApi
      .documents("proposal")
      .then(setProposals)
      .catch(() => setProposals([]));
    projectsApi
      .documents("briefing")
      .then(setBriefings)
      .catch(() => setBriefings([]));
    projectsApi
      .documents("script")
      .then(setScripts)
      .catch(() => setScripts([]));
    projectsApi
      .demandTemplates()
      .then(setDemandTemplates)
      .catch(() => setDemandTemplates([]));
  }, []);

  /** Documentos da mesma negociação primeiro. */
  const sortByLead = useCallback(
    (list: LinkableDoc[] | null) => (list && project?.leadId ? [...list].sort((a, b) => Number(b.leadId === project.leadId) - Number(a.leadId === project.leadId)) : list),
    [project?.leadId],
  );

  // Demanda aberta na janela (?demanda=): abrir empurra no histórico, então "voltar" fecha.
  const openedHere = useRef(false);
  const closeDemand = useCallback(() => {
    if (openedHere.current) {
      openedHere.current = false;
      router.back();
      return;
    }
    const rest = { ...router.query };
    delete rest.demanda;
    void router.replace({ pathname: router.pathname, query: rest }, undefined, { shallow: true, scroll: false });
  }, [router]);
  useEffect(() => {
    if (!queryDemand) openedHere.current = false;
  }, [queryDemand]);
  const onDemandChanged = useCallback((saved: ProjectTask) => {
    setProject((current) => (current ? { ...current, tasks: current.tasks.map((item) => (item._id === saved._id ? { ...item, ...saved } : item)) } : current));
  }, []);

  if (error) {
    return (
      <div className="card p-6">
        <p className="text-sm text-burgundy">{error}</p>
        <Link href="/projetos" className="btn-secondary mt-4">
          ← Voltar aos projetos
        </Link>
      </div>
    );
  }
  if (!project) return <div className="skeleton h-96" />;

  /** Abre a demanda por cima do quadro (?demanda=<id>). */
  function selectTask(taskId: string) {
    if (queryDemand === taskId) return;
    openedHere.current = !queryDemand;
    const query = { ...router.query, id, demanda: taskId };
    if (queryDemand) void router.replace({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false });
    else void router.push({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false });
  }

  async function run(action: () => Promise<unknown>, fallback: string) {
    setNotice("");
    try {
      await action();
      await reload();
    } catch (err) {
      setNotice(apiError(err, fallback));
    }
  }

  const update = (payload: ProjectPayload & { memberIds?: string[] }) =>
    run(async () => setProject(await projectsApi.update(project._id, payload)), "Não foi possível salvar o projeto.");

  function savePhases(phases: ProjectPhase[]) {
    void update({ phases });
  }

  function updateTask(task: ProjectTask, patch: Partial<ProjectTask>) {
    // Mostra na hora; o progresso volta recalculado do servidor.
    setProject((current) => (current ? { ...current, tasks: current.tasks.map((item) => (item._id === task._id ? { ...item, ...patch } : item)) } : current));
    void run(
      () =>
        projectsApi.updateTask(project!._id, task._id, {
          ...(patch.done !== undefined ? { done: patch.done } : {}),
          ...(patch.phaseId !== undefined ? { phaseId: patch.phaseId } : {}),
        }),
      "Não foi possível atualizar a demanda.",
    );
  }

  async function removeTask(task: ProjectTask) {
    if (!(await confirmDialog({ title: `Excluir a demanda "${task.title}"?`, confirmLabel: "Excluir", danger: true }))) return;
    void run(() => projectsApi.removeTask(project!._id, task._id), "Não foi possível excluir a demanda.");
  }

  /** Demandas que aparecem nas colunas: filtro por etiqueta e a ordem escolhida. */
  const shownTasks = sortCards(
    labelFilter ? project.tasks.filter((task) => task.labelIds?.includes(labelFilter)) : project.tasks,
    demandSort,
    (task) => ({ name: task.title, createdAt: task.createdAt, dueDate: task.dueDate }),
  );
  const usedLabelIds = new Set(project.tasks.flatMap((task) => task.labelIds || []));
  const orphanTasks = shownTasks.filter((task) => !task.phaseId || !project.phases.some((phase) => phase._id === task.phaseId));

  function patchTaskLocal(taskId: string, patch: Partial<ProjectTask>) {
    setProject((current) => (current ? { ...current, tasks: current.tasks.map((item) => (item._id === taskId ? { ...item, ...patch } : item)) } : current));
  }

  /** Renomear a demanda clicando no nome (PATCH só do título). */
  async function renameTask(task: ProjectTask, title: string) {
    setNotice("");
    try {
      const saved = await projectsApi.updateTask(project!._id, task._id, { title });
      patchTaskLocal(task._id, { title: saved.title });
    } catch (err) {
      setNotice(apiError(err, "Não foi possível renomear a demanda."));
      throw err;
    }
  }
  const defaultOwner = user?._id || project.ownerId;
  const userById = new Map(users.map((item) => [item._id, item]));
  const hasTeamField = Array.isArray(project.memberIds);
  const memberIds = project.memberIds || [];
  // O que quem está logado vê neste projeto (Equipe → "O que vê"); sem a informação, tudo.
  const sections = project.access?.sections || ["financeiro", "documentos", "informacoes", "demandas", "atualizacoes"];

  const team: TeamPerson[] = [
    { id: project.ownerId, name: project.ownerName || "Responsável", avatar: project.ownerAvatar, role: "responsável" },
    ...(project.supervisorId
      ? [
          {
            id: project.supervisorId,
            name: project.supervisorName || userById.get(project.supervisorId)?.name || "Supervisão",
            avatar: project.supervisorAvatar,
            role: "supervisão",
            onRemove: () => void update({ supervisorId: "" }),
          },
        ]
      : []),
    ...memberIds
      .filter((memberId) => memberId !== project.ownerId && memberId !== project.supervisorId)
      .map((memberId) => ({
        id: memberId,
        name: userById.get(memberId)?.name || "—",
        avatar: userById.get(memberId)?.avatarUrl,
        role: "equipe",
        onRemove: () => void update({ memberIds: memberIds.filter((item) => item !== memberId) }),
      })),
  ];
  const teamIds = new Set(team.map((person) => person.id));
  const addable = users.filter((item) => !teamIds.has(item._id)).map((item) => ({ value: item._id, label: item.name }));

  function addPerson(userId: string) {
    setAddingPerson(false);
    if (!userId) return;
    // Com equipe no servidor, entra na equipe; sem ela, a primeira pessoa vira a supervisão.
    if (hasTeamField) void update({ memberIds: [...memberIds, userId] });
    else if (!project!.supervisorId) void update({ supervisorId: userId });
    else setNotice("Este projeto já tem responsável e supervisão. Use “Editar” para ajustar a equipe.");
  }

  // "Usar modelo": só as demandas salvas como modelo (qualquer projeto visível). As demandas
  // criadas a partir delas não entram na lista (antes cada demanda nova aparecia como mais um modelo).
  const templateOptions: TemplateOption[] = demandTemplates.map((item) => ({
    value: item._id,
    title: item.title,
    label: `${item.title} · modelo${item.projectName ? ` (${item.projectName})` : ""}`,
  }));

  function addPhase(name: string, weight: number) {
    return run(
      () => projectsApi.update(project!._id, { phases: [...project!.phases, { name, weight, manualProgress: 0 }] }).then(setProject),
      "Não foi possível adicionar a etapa.",
    );
  }

  const columns = [
    ...project.phases.map((phase, index) => ({ key: phase._id, phase, index })),
    ...(orphanTasks.length || !project.phases.length ? [{ key: "", phase: null, index: -1 }] : []),
  ];

  return (
    <>
      <Head>
        <title>{`${project.name} | Projetos | Noma`}</title>
      </Head>

      {/* Barra de navegação dos projetos, fixa no topo ao rolar (como no CRM). */}
      <div className="sticky top-0 z-20 -mx-3 mb-4 flex flex-wrap items-center gap-2 border-b border-charcoal/[0.08] bg-canvas/95 px-3 py-2.5 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-7 lg:px-7">
        <nav className="seg max-w-full overflow-x-auto" aria-label="Projetos">
          <Link href="/projetos" className="seg-item" role="tab" aria-selected="false">
            CRM de projetos
          </Link>
          <span className="seg-item" role="tab" aria-selected="true" aria-current="page">
            Página do projeto
          </span>
          {seesAll("projetos") ? (
            <Link href="/projetos/visao-geral" className="seg-item" role="tab" aria-selected="false">
              Visão geral
            </Link>
          ) : null}
        </nav>
        <span className="min-w-0 truncate text-[13px] font-semibold text-charcoal/70">{project.name}</span>
      </div>

      <div className="mb-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1 className="break-words text-3xl font-semibold tracking-tight text-charcoal sm:text-4xl">{project.name}</h1>
            <p className="mt-1 text-sm">
              {project.companyId ? (
                <Link href={`/empresas/${project.companyId}`} className="font-medium text-tan hover:underline">
                  {project.clientName}
                </Link>
              ) : project.contactId ? (
                <Link href={`/contatos/${project.contactId}`} className="font-medium text-tan hover:underline">
                  {project.clientName}
                </Link>
              ) : (
                <span className="font-medium text-tan">{project.clientName || "Sem cliente"}</span>
              )}
              {project.lead ? (
                <>
                  <span className="text-charcoal/40"> · </span>
                  <Link href={`/crm/${project.lead._id}`} className="text-charcoal/60 hover:underline">
                    Negociação: {project.lead.name}
                  </Link>
                </>
              ) : null}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <StatusChip status={project.status} />
              {project.late ? <span className="chip bg-burgundy/[0.08] text-burgundy">Atrasado</span> : null}
              <PipelineChip stageName={stageName} />
              <ContractChip project={project} />
              <span className="flex items-center gap-1.5 text-[12px] text-charcoal/55">
                Complexidade
                <ComplexityStars value={project.complexity || 0} onChange={(complexity) => void update({ complexity })} />
              </span>
              {project.hiddenFromBoard ? (
                <button
                  type="button"
                  className="chip bg-charcoal/[0.06] text-charcoal/65 hover:text-tan"
                  title="Este cartão não aparece no quadro de projetos"
                  onClick={() => void update({ hiddenFromBoard: false })}
                >
                  <HiOutlineEye className="h-3.5 w-3.5" /> Oculto do quadro · mostrar
                </button>
              ) : null}
              {project.dueDate && project.durationValue ? (
                <span className={`chip ${project.late ? "bg-burgundy/[0.08] text-burgundy" : "bg-charcoal/[0.06] text-charcoal/65"}`}>Deadline do projeto {formatDateOnly(project.dueDate)}</span>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-44">
              <Select value={project.status} onChange={(value) => void update({ status: value as ProjectStatus })} options={PROJECT_STATUSES} />
            </div>
            <button type="button" className="btn-secondary !rounded-full !px-4" onClick={() => setImportOpen(true)}>
              <HiOutlineArrowUpTray className="h-4 w-4" /> Importar demandas
            </button>
            <button type="button" className="btn-secondary !rounded-full !px-4" onClick={() => setSaveTemplateOpen(true)}>
              <HiOutlineDocumentDuplicate className="h-4 w-4" /> Salvar como modelo
            </button>
            <Link href={`/projetos/${project._id}/editar`} className="btn-secondary !rounded-full !px-4">
              Editar
            </Link>
          </div>
        </div>
      </div>

      {notice ? <p className="mb-4 rounded-lg border border-burgundy/20 bg-burgundy/[0.06] px-4 py-3 text-sm text-burgundy">{notice}</p> : null}
      {saved ? (
        <p className="mb-4 flex items-center gap-2 rounded-lg border border-sage/25 bg-sage/[0.08] px-4 py-3 text-sm text-charcoal" role="status">
          <HiCheck className="h-4 w-4 shrink-0 text-sage" />
          <span className="min-w-0 flex-1">{saved}</span>
          <button type="button" className="btn-ghost !h-6 !w-6" aria-label="Fechar aviso" onClick={() => setSaved("")}>
            <HiOutlineXMark className="h-3.5 w-3.5" />
          </button>
        </p>
      ) : null}

      <section className="mb-6 border-t border-charcoal/[0.07] pt-5">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <p className="label-caps">Progresso do projeto</p>
          <p className="text-xs text-charcoal/50">
            {project.progress.tasksDone} de {project.progress.tasksTotal} demanda{project.progress.tasksTotal === 1 ? "" : "s"} concluída
            {project.progress.tasksTotal === 1 ? "" : "s"} · média das etapas pelo peso
          </p>
        </div>
        <ProgressBar percent={project.progress.percent} late={project.late} size="lg" />
      </section>

      <section aria-label="Etapas do projeto" className="mb-6 border-t border-charcoal/[0.07] pt-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <TaskLabelFilter value={labelFilter} onChange={setLabelFilter} usedIds={usedLabelIds} onManage={() => setLabelsOpen(true)} />
          <CardSortSelect
            value={demandSort}
            onChange={(next) => {
              setDemandSort(next);
              saveCardSort("noma:projeto:demandas:ordem", next);
            }}
          />
        </div>
        {labelFilter && !shownTasks.length ? <p className="mb-3 text-[12.5px] text-charcoal/55">Nenhuma demanda com essa etiqueta.</p> : null}
        <TaskLabelManager open={labelsOpen} onClose={() => setLabelsOpen(false)} />
        <div className="-mx-3 snap-x snap-mandatory overflow-x-auto px-3 pb-3 sm:-mx-6 sm:snap-none sm:px-6 lg:-mx-7 lg:px-7">
          <div className="flex items-start gap-4">
            {columns.map(({ key, phase, index }) => {
              const item = phase ? project.progress.phases.find((entry) => entry.phaseId === phase._id) : undefined;
              const tasks = phase ? shownTasks.filter((task) => task.phaseId === phase._id) : orphanTasks;
              const dragged = dragId ? project.tasks.find((task) => task._id === dragId) : undefined;
              const canDrop = Boolean(dragged) && (dragged!.phaseId || "") !== key && !(key === "" && !project.phases.some((entry) => entry._id === dragged!.phaseId));
              const over = canDrop && dropPhase === key;
              const percent = item?.percent || 0;
              return (
                <div
                  key={key || "sem-etapa"}
                  id={phase ? `etapa-${phase._id}` : undefined}
                  onDragOver={(event) => {
                    if (!canDrop) return;
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    if (dropPhase !== key) setDropPhase(key);
                  }}
                  onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropPhase((current) => (current === key ? null : current));
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (dragged && canDrop) updateTask(dragged, { phaseId: key });
                    setDragId("");
                    setDropPhase(null);
                  }}
                  className={`flex w-[min(80vw,280px)] shrink-0 snap-start flex-col rounded-2xl p-1.5 transition sm:w-[280px] ${over ? "bg-tan/[0.08] ring-2 ring-tan/40" : ""}`}
                >
                  <header className="px-0.5 pb-3">
                    <div className="flex items-center gap-2">
                      <h2 className="min-w-0 flex-1 truncate text-[14px] font-semibold text-charcoal">
                        {phase ? `${index + 1}. ${phase.name}` : project.phases.length ? "Sem etapa" : "Demandas"}
                      </h2>
                      {phase ? <span className="text-[14px] font-semibold tabular-nums text-charcoal">{percent}%</span> : null}
                    </div>
                    {phase ? (
                      <>
                        <div className="mt-1.5 flex min-h-[28px] items-center justify-between gap-2 text-[11.5px] text-charcoal/50">
                          <span>peso {phase.weight}</span>
                          {item?.manual ? (
                            <ManualPercent
                              value={phase.manualProgress}
                              onSave={(value) => savePhases(project.phases.map((entry) => (entry._id === phase._id ? { ...entry, manualProgress: value } : entry)))}
                            />
                          ) : (
                            <span>
                              {item?.done || 0}/{item?.total || 0} concluídas
                            </span>
                          )}
                        </div>
                        <div className="mt-2 h-1 overflow-hidden rounded-full bg-charcoal/[0.08]">
                          <div className={`h-full rounded-full ${percent >= 100 ? "bg-sage" : "bg-tan"} transition-[width] duration-500`} style={{ width: `${percent}%` }} />
                        </div>
                      </>
                    ) : project.phases.length ? (
                      <p className="mt-1 text-[11.5px] text-charcoal/50">Não entram no % até ganharem uma etapa.</p>
                    ) : null}
                  </header>

                  <ul className="flex flex-col gap-2">
                    {tasks.map((task) => (
                      <TaskCard
                        key={task._id}
                        task={task}
                        selected={queryDemand === task._id}
                        dragging={dragId === task._id}
                        onToggle={() => updateTask(task, { done: !task.done })}
                        onSelect={() => undefined}
                        onOpen={() => selectTask(task._id)}
                        onRemove={() => void removeTask(task)}
                        onRename={(title) => renameTask(task, title)}
                        onLabelsChange={(labelIds) => patchTaskLocal(task._id, { labelIds })}
                        onDragStart={() => setDragId(task._id)}
                        onDragEnd={() => {
                          setDragId("");
                          setDropPhase(null);
                        }}
                      />
                    ))}
                    {!tasks.length && !phase ? (
                      <li className="rounded-2xl border border-dashed border-charcoal/[0.12] px-3 py-4 text-center text-[11.5px] text-charcoal/45">
                        Arraste uma demanda para cá.
                      </li>
                    ) : null}
                  </ul>

                  {phase || !project.phases.length ? (
                    <ColumnAdd
                      templates={templateOptions}
                      onAdd={(title, options) =>
                        run(async () => {
                          const created = await projectsApi.addTask(project._id, {
                            title,
                            // Copiando responsáveis do modelo, o responsável vem dele.
                            ...(options.fromTaskId && options.copyPeople ? {} : { ownerId: defaultOwner }),
                            dueDate: "",
                            ...(phase ? { phaseId: phase._id } : {}),
                            ...options,
                          });
                          selectTask(created._id);
                        }, "Não foi possível criar a demanda.")
                      }
                    />
                  ) : null}
                </div>
              );
            })}
            <AddPhaseColumn onAdd={addPhase} />
          </div>
        </div>
        <p className="mt-1 hidden text-[11.5px] text-charcoal/40 md:block">Arraste as demandas entre as etapas · clique para abrir a demanda.</p>
      </section>

      {queryDemand ? (
        <DemandModal
          projectId={project._id}
          taskId={queryDemand}
          project={project}
          onClose={closeDemand}
          onChanged={onDemandChanged}
          onDeleted={() => void reload()}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="card p-4 sm:p-5">
          <p className="label-caps mb-3">Equipe</p>
          <ul className="space-y-2">
            {team.map((person) => (
              <li key={`${person.role}-${person.id}`} className="group flex items-center gap-2.5">
                <EntityAvatar name={person.name} image={person.avatar} size={30} />
                <p className="min-w-0 flex-1 truncate text-[13px] text-charcoal">
                  <span className="font-semibold">{person.name}</span> <span className="text-charcoal/50">· {person.role}</span>
                </p>
                {person.role === "equipe" && project.access?.canManage ? (
                  <MemberAccessButton
                    name={person.name}
                    sections={memberSections(project.memberAccess, person.id)}
                    onSave={(next) => update({ memberAccess: withMemberSections(project.memberAccess, person.id, next) })}
                  />
                ) : null}
                {person.onRemove ? (
                  <button type="button" className="btn-ghost !h-7 !w-7" aria-label={`Remover ${person.name}`} onClick={person.onRemove}>
                    <HiOutlineXMark className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          {addingPerson ? (
            <div className="mt-3">
              <Select value="" placeholder="Escolha a pessoa" onChange={addPerson} options={addable} />
              <button type="button" className="mt-1 text-xs text-charcoal/55 hover:underline" onClick={() => setAddingPerson(false)}>
                Cancelar
              </button>
            </div>
          ) : (
            <button type="button" className="mt-3 flex items-center gap-2.5 text-[13px] font-semibold text-tan hover:underline" onClick={() => setAddingPerson(true)}>
              <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full border border-tan/50">
                <HiOutlinePlus className="h-4 w-4" />
              </span>
              Adicionar pessoa
            </button>
          )}
          <p className="mt-4 text-xs text-charcoal/50">
            Início {formatDateOnly(project.startDate) || "—"} · {contractLabel(project)}
            {stageName ? ` · Pipeline: ${stageName}` : ""}
          </p>
        </section>

        {sections.includes("documentos") ? (
        <section className="card space-y-2.5 p-4 sm:p-5">
          <p className="label-caps mb-1">Documentos</p>
          <DocumentLink
            label="Proposta"
            doc={project.proposal}
            href={(docId) => `/propostas?id=${docId}`}
            options={sortByLead(proposals)}
            canOpen={can("propostas")}
            onLink={(docId) => void update({ proposalId: docId })}
          />
          <DocumentLink
            label="Briefing"
            doc={project.briefing}
            href={(docId) => `/briefing?id=${docId}`}
            options={sortByLead(briefings)}
            canOpen={can("briefing")}
            onLink={(docId) => void update({ briefingId: docId })}
          />
          <DocumentLink
            label="Roteiro"
            doc={project.script || null}
            href={(docId) => `/roteiros?id=${docId}`}
            options={scripts}
            canOpen={can("briefing")}
            onLink={(docId) => void update({ scriptId: docId })}
          />
        </section>
        ) : null}

        {sections.includes("informacoes") ? (
        <section className="card p-4 sm:p-5">
          <p className="label-caps mb-2">Anotações do projeto</p>
          <textarea
            className="input-search min-h-[110px] resize-y"
            placeholder="Combinados, links de material, observações da produção"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            onBlur={() => {
              if (notes !== project.notes) void update({ notes });
            }}
          />
          <p className="mt-1 text-[11px] text-charcoal/45">Salva ao sair do campo.</p>
        </section>
        ) : null}
      </div>

      {sections.includes("documentos") ? (
        <FilesPanel
          className="card mt-4 p-4 sm:p-5"
          files={project.files || []}
          onChange={(files) => setProject((current) => (current ? { ...current, files } : current))}
          api={{
            add: (payload) => projectsApi.addFile(project._id, payload),
            rename: (fileId, name) => projectsApi.renameFile(project._id, fileId, name),
            remove: (fileId) => projectsApi.removeFile(project._id, fileId),
          }}
        />
      ) : null}

      <div className="mt-4">
        <RecordNotes type="project" id={project._id} />
      </div>

      <DemandImportModal
        open={importOpen}
        projectId={project._id}
        phaseNames={project.phases.map((phase) => phase.name)}
        onClose={() => setImportOpen(false)}
        onImported={() => void reload()}
      />
      <SaveTemplateDialog
        open={saveTemplateOpen}
        projectId={project._id}
        projectName={project.name}
        hidden={project.hiddenFromBoard}
        onClose={() => setSaveTemplateOpen(false)}
        onSaved={(result) => {
          setSaveTemplateOpen(false);
          setNotice("");
          if (result.hiddenFromBoard !== Boolean(project.hiddenFromBoard)) void reload();
          setSaved(`Modelo “${result.name}” salvo. Ele aparece em “Novo cartão”.`);
        }}
      />
    </>
  );
}
