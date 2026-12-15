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
  HiOutlinePencilSquare,
  HiOutlinePlus,
  HiOutlineTag,
  HiOutlineTrash,
  HiOutlineUserGroup,
  HiOutlineXMark,
} from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import DemandImportModal from "@/components/projects/DemandImportModal";
import SaveTemplateDialog from "@/components/projects/SaveTemplateDialog";
import DemandModal, { DifficultyStars } from "@/components/projects/DemandModal";
import FilesPanel from "@/components/projects/FilesPanel";
import { MemberAccessButton, memberSections, withMemberSections } from "@/components/projects/MemberAccess";
import CardSortSelect from "@/components/projects/CardSortSelect";
import InlineTitle from "@/components/projects/InlineTitle";
import TaskLabels, { TaskLabelManager } from "@/components/projects/TaskLabels";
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
import { canRequestChange, roundsText } from "@/lib/demandFlow";
import { announceTaskChange, onTaskChange } from "@/lib/taskSync";
import { useTaskLabels } from "@/lib/taskLabels";
import { BoardColumn, BoardScroller, DropList, EmptyColumn, OverflowMenu, boardCardClass, reorderIds, useBoardDrag, useFillHeight, type BoardDrop } from "@/components/projects/BoardKit";
import ProjectsNav from "@/components/projects/ProjectsNav";
import ProjectSwitcher from "@/components/projects/ProjectSwitcher";
import type { User } from "@/types";
import { formatDateOnly, todayISO } from "@/utils/format";

/** Coluna das demandas sem etapa. */
const NO_PHASE = "sem-etapa";
/** Opção "todas" do filtro de etiqueta (o Select trata "" como vazio). */
const ALL_LABELS = "*";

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
  onRequestChange,
  dragProps,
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
  /** "Pedir alteração" direto no cartão (só aparece onde é permitido). */
  onRequestChange?: () => void;
  /** Atributos de arrastar (BoardKit). */
  dragProps: ReturnType<ReturnType<typeof useBoardDrag>["cardProps"]>;
}) {
  const today = todayISO();
  const late = !task.done && task.dueDate && task.dueDate < today;
  const people = [task.ownerName, ...(task.assignees || []).map((person) => person.name)].filter(Boolean);
  return (
    <article
      {...dragProps}
      onClick={onOpen}
      onKeyDown={(event) => {
        dragProps.onKeyDown(event);
        if (event.defaultPrevented) return;
        if (event.key === "Enter" && event.target === event.currentTarget) onOpen();
      }}
      tabIndex={0}
      aria-label={`Abrir demanda ${task.title}`}
      aria-current={selected ? "true" : undefined}
      title="Clique para abrir · arraste para mudar de etapa ou de posição"
      className={boardCardClass({ selected, dragging, extra: "group" })}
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
      {onRequestChange ? (
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-full border border-charcoal/10 px-2.5 py-1 text-[11.5px] font-semibold text-charcoal/65 transition hover:border-tan hover:text-tan"
            onClick={(event) => {
              event.stopPropagation();
              onRequestChange();
            }}
            onDoubleClick={(event) => event.stopPropagation()}
          >
            <HiOutlineArrowPath className="h-3.5 w-3.5" /> Pedir alteração
          </button>
        </div>
      ) : null}
    </article>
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
        className="flex w-full items-center gap-1.5 rounded-xl px-2 py-2 text-left text-[12.5px] font-medium text-charcoal/60 transition hover:bg-charcoal/[0.05] hover:text-charcoal"
      >
        <HiOutlinePlus className="h-4 w-4" /> Nova demanda
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="pt-1">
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
        className="flex w-[min(80vw,220px)] shrink-0 snap-start items-center justify-center gap-1.5 self-start rounded-2xl border border-dashed border-charcoal/[0.15] px-3 py-3 text-[13px] font-semibold text-charcoal/55 transition hover:border-tan/50 hover:text-tan sm:w-[220px]"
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
  const { user, can } = useAuth();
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
  // Arrastar demandas entre as colunas (etapas) e mudar a ordem (BoardKit). Coluna "sem-etapa" = sem etapa.
  const boardRef = useRef<HTMLDivElement>(null);
  const dropHandler = useRef<(drop: BoardDrop) => void>(() => undefined);
  const { dragId, over, cardProps, dragging } = useBoardDrag({ rootRef: boardRef, onDrop: (drop) => dropHandler.current(drop) });
  const [collapsed, setCollapsed] = useState<string[]>([]);
  // Pipeline: etapa do projeto no quadro de projetos.
  const [stageName, setStageName] = useState("");
  // Ordem das demandas nas colunas (lembrada no navegador) e filtro por etiqueta.
  const [demandSort, setDemandSort] = useState<CardSort>("manual");
  const [labelFilter, setLabelFilter] = useState("");
  const [labelsOpen, setLabelsOpen] = useState(false);
  const allLabels = useTaskLabels();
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
    // Demanda alterada nas Atividades (nesta ou em outra aba): atualiza na hora (agrupando cliques seguidos).
    let pending = 0;
    const stopSync = onTaskChange((change) => {
      if (change.projectId && change.projectId !== id) return;
      window.clearTimeout(pending);
      pending = window.setTimeout(refresh, 300);
    });
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(pending);
      stopSync();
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
    delete rest.alteracao;
    void router.replace({ pathname: router.pathname, query: rest }, undefined, { shallow: true, scroll: false });
  }, [router]);
  useEffect(() => {
    if (!queryDemand) openedHere.current = false;
  }, [queryDemand]);
  const onDemandChanged = useCallback((saved: ProjectTask) => {
    setProject((current) => (current ? { ...current, tasks: current.tasks.map((item) => (item._id === saved._id ? { ...item, ...saved } : item)) } : current));
  }, []);

  // Colunas crescem com as demandas até o fim da tela (como no Trello) e rolam por dentro.
  const columnHeight = useFillHeight(boardRef, [Boolean(project), error, notice, saved]);
  const collapseKey = `noma:projeto:${id}:recolhidas`;
  useEffect(() => {
    if (!id) return;
    try {
      const saved = JSON.parse(localStorage.getItem(collapseKey) || "[]");
      setCollapsed(Array.isArray(saved) ? saved.filter((item): item is string => typeof item === "string") : []);
    } catch {
      setCollapsed([]);
    }
  }, [id, collapseKey]);
  function toggleCollapse(key: string) {
    setCollapsed((current) => {
      const next = current.includes(key) ? current.filter((item) => item !== key) : [...current, key];
      try {
        localStorage.setItem(collapseKey, JSON.stringify(next));
      } catch {
        /* sem armazenamento local */
      }
      return next;
    });
  }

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
  function selectTask(taskId: string, change = false) {
    if (queryDemand === taskId && !change) return;
    openedHere.current = !queryDemand;
    const query: Record<string, string | string[] | undefined> = { ...router.query, id, demanda: taskId };
    if (change) query.alteracao = "1";
    else delete query.alteracao;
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
    void run(async () => {
      await projectsApi.updateTask(project!._id, task._id, {
        ...(patch.done !== undefined ? { done: patch.done } : {}),
        ...(patch.phaseId !== undefined ? { phaseId: patch.phaseId } : {}),
      });
      announceTaskChange({ taskId: task._id, projectId: project!._id });
    }, "Não foi possível atualizar a demanda.");
  }

  function changeDemandSort(next: CardSort) {
    setDemandSort(next);
    saveCardSort("noma:projeto:demandas:ordem", next);
  }

  /**
   * Soltou uma demanda: muda de etapa (PATCH, que conclui/reabre na etapa final) e grava a ordem da coluna.
   * Arrastar dentro da coluna com outra ordem escolhida passa para "Manual".
   */
  function dropTask({ id: taskId, from, to, index }: BoardDrop) {
    const task = project!.tasks.find((item) => item._id === taskId);
    if (!task) return;
    const phaseId = to === NO_PHASE ? "" : to;
    const target = to === NO_PHASE ? orphanTasks : shownTasks.filter((item) => item.phaseId === to);
    const ids = target.map((item) => item._id);
    const ordered = reorderIds(ids, taskId, index);
    const moved = from !== to;
    if (!moved && ordered.join() === ids.join()) return;
    const keepOrder = demandSort === "manual" || !moved;
    if (!moved && demandSort !== "manual") {
      changeDemandSort("manual");
      setSaved("Ordem das demandas alterada para “Manual” para guardar a posição.");
    }
    setProject((current) =>
      current
        ? {
            ...current,
            tasks: current.tasks.map((item) => {
              const position = keepOrder ? ordered.indexOf(item._id) : -1;
              return {
                ...item,
                ...(item._id === taskId && moved ? { phaseId } : {}),
                ...(position >= 0 ? { boardPosition: position } : {}),
              };
            }),
          }
        : current,
    );
    void run(async () => {
      if (moved) await projectsApi.updateTask(project!._id, taskId, { phaseId });
      if (keepOrder) await boardApi.orderTasks(project!._id, ordered);
      announceTaskChange({ taskId, projectId: project!._id });
    }, moved ? "Não foi possível mover a demanda." : "Não foi possível mudar a ordem das demandas.");
  }
  dropHandler.current = dropTask;

  async function removeTask(task: ProjectTask) {
    if (!(await confirmDialog({ title: `Excluir a demanda "${task.title}"?`, confirmLabel: "Excluir", danger: true }))) return;
    void run(async () => {
      await projectsApi.removeTask(project!._id, task._id);
      announceTaskChange({ taskId: task._id, projectId: project!._id });
    }, "Não foi possível excluir a demanda.");
  }

  /** Demandas que aparecem nas colunas: filtro por etiqueta e a ordem escolhida. */
  const shownTasks = sortCards(
    labelFilter ? project.tasks.filter((task) => task.labelIds?.includes(labelFilter)) : project.tasks,
    demandSort,
    (task) => ({ name: task.title, createdAt: task.createdAt, dueDate: task.dueDate, position: task.boardPosition }),
  );
  const usedLabelIds = new Set(project.tasks.flatMap((task) => task.labelIds || []));
  const labelOptions = [{ value: ALL_LABELS, label: "Todas as etiquetas" }, ...allLabels.filter((label) => usedLabelIds.has(label._id)).map((label) => ({ value: label._id, label: label.name }))];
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
    ...(orphanTasks.length || !project.phases.length ? [{ key: NO_PHASE, phase: null, index: -1 }] : []),
  ];
  const progress = Math.min(100, Math.max(0, Math.round(project.progress.percent)));

  return (
    <>
      <Head>
        <title>{`${project.name} | Projetos | Noma`}</title>
      </Head>

      {/* Cabeçalho numa linha (fixo ao rolar): abas, troca de projeto, progresso e ações. */}
      <div className="sticky top-0 z-20 -mx-3 mb-2 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-charcoal/[0.08] bg-canvas/95 px-3 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-7 lg:top-[var(--app-top)] lg:px-7">
        <ProjectsNav current="projeto" projectId={project._id} />
        <div className="flex min-w-[200px] flex-1 items-center gap-3">
          <div className="min-w-0 shrink">
            <ProjectSwitcher projectId={project._id} name={project.name} />
          </div>
          <div
          className="flex w-28 shrink-0 items-center gap-2"
          title={`${project.progress.tasksDone} de ${project.progress.tasksTotal} demandas concluídas · média das etapas pelo peso`}
        >
          <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-charcoal/[0.08]" role="progressbar" aria-label="Progresso do projeto" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full rounded-full ${progress >= 100 ? "bg-sage" : project.late ? "bg-burgundy" : "bg-tan"} transition-[width] duration-500`} style={{ width: `${progress}%` }} />
          </div>
          <span className="text-[12px] font-semibold tabular-nums text-charcoal">{progress}%</span>
          </div>
        </div>
        <div className="flex items-center gap-2 max-sm:w-full lg:ml-auto">
          <div className="w-36 min-w-0 max-sm:flex-1 lg:max-xl:w-32" aria-label="Situação do projeto">
            <Select value={project.status} onChange={(value) => void update({ status: value as ProjectStatus })} options={PROJECT_STATUSES} />
          </div>
          <OverflowMenu
            items={[
              { label: "Importar demandas", icon: <HiOutlineArrowUpTray className="h-4 w-4" />, onClick: () => setImportOpen(true) },
              { label: "Salvar como modelo", icon: <HiOutlineDocumentDuplicate className="h-4 w-4" />, onClick: () => setSaveTemplateOpen(true) },
              { label: "Gerenciar etiquetas", icon: <HiOutlineTag className="h-4 w-4" />, onClick: () => setLabelsOpen(true) },
              project.hiddenFromBoard
                ? { label: "Mostrar no quadro de projetos", icon: <HiOutlineEye className="h-4 w-4" />, onClick: () => void update({ hiddenFromBoard: false }) }
                : null,
              { label: "Equipe, documentos e anotações", icon: <HiOutlineUserGroup className="h-4 w-4" />, onClick: () => document.getElementById("detalhes-do-projeto")?.scrollIntoView({ behavior: "smooth" }) },
            ]}
          />
          <Link href={`/projetos/${project._id}/editar`} className="btn-secondary shrink-0 !py-1.5" title="Editar projeto">
            <HiOutlinePencilSquare className="h-4 w-4" /> <span className="max-xl:sr-only">Editar</span>
          </Link>
        </div>
      </div>

      {/* Linha de detalhes + filtros das demandas (compacta). */}
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-charcoal/60">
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
          <Link href={`/crm/${project.lead._id}`} className="hover:underline" title="Negociação no CRM">
            Negociação: {project.lead.name}
          </Link>
        ) : null}
        <span>{contractLabel(project)}</span>
        {stageName ? <span title="Etapa no CRM de projetos">Pipeline: {stageName}</span> : null}
        {project.late ? <span className="font-semibold text-burgundy">Atrasado</span> : null}
        {project.dueDate && project.durationValue ? <span className={project.late ? "text-burgundy" : ""}>Deadline {formatDateOnly(project.dueDate)}</span> : null}
        <span className="flex items-center gap-1" title="Complexidade do projeto">
          <ComplexityStars value={project.complexity || 0} onChange={(complexity) => void update({ complexity })} />
        </span>
        {project.hiddenFromBoard ? <span className="text-charcoal/45">· oculto do quadro</span> : null}
        <div className="flex min-w-0 items-center gap-2 max-sm:w-full sm:ml-auto">
          {labelOptions.length > 1 ? (
            <div className="w-40 min-w-0 max-sm:flex-1" aria-label="Filtrar por etiqueta">
              <Select value={labelFilter || ALL_LABELS} onChange={(value) => setLabelFilter(value === ALL_LABELS ? "" : value)} options={labelOptions} />
            </div>
          ) : null}
          <CardSortSelect value={demandSort} onChange={changeDemandSort} className="min-w-0 max-sm:flex-1 [&>span]:hidden 2xl:[&>span]:flex" />
        </div>
      </div>

      {notice ? <p className="mb-2 rounded-lg border border-burgundy/20 bg-burgundy/[0.06] px-3 py-2 text-[13px] text-burgundy">{notice}</p> : null}
      {saved ? (
        <p className="mb-2 flex items-center gap-2 rounded-lg border border-sage/25 bg-sage/[0.08] px-3 py-2 text-[13px] text-charcoal" role="status">
          <HiCheck className="h-4 w-4 shrink-0 text-sage" />
          <span className="min-w-0 flex-1">{saved}</span>
          <button type="button" className="btn-ghost !h-6 !w-6" aria-label="Fechar aviso" onClick={() => setSaved("")}>
            <HiOutlineXMark className="h-3.5 w-3.5" />
          </button>
        </p>
      ) : null}
      {labelFilter && !shownTasks.length ? <p className="mb-2 text-[12.5px] text-charcoal/55">Nenhuma demanda com essa etiqueta.</p> : null}
      <TaskLabelManager open={labelsOpen} onClose={() => setLabelsOpen(false)} />

      {/* Etapas do projeto no mesmo formato do CRM de projetos (colunas e cartões iguais). */}
      <section aria-label="Etapas do projeto" className="mb-6">
        <BoardScroller ref={boardRef} dragging={dragging}>
          {columns.map(({ key, phase, index }) => {
            const item = phase ? project.progress.phases.find((entry) => entry.phaseId === phase._id) : undefined;
            const tasks = phase ? shownTasks.filter((task) => task.phaseId === phase._id) : orphanTasks;
            const percent = item?.percent || 0;
            const label = phase ? `${index + 1}. ${phase.name}` : project.phases.length ? "Sem etapa" : "Demandas";
            return (
              <BoardColumn
                key={key}
                id={key}
                label={label}
                title={label}
                count={tasks.length}
                maxHeight={columnHeight}
                collapsed={collapsed.includes(key)}
                onToggleCollapse={() => toggleCollapse(key)}
                highlight={over?.col === key}
                headerExtra={
                  phase ? (
                    <span
                      className={`text-[11.5px] font-semibold tabular-nums ${percent >= 100 ? "text-sage" : "text-charcoal/60"}`}
                      title={`Peso ${phase.weight} · ${item?.done || 0}/${item?.total || 0} concluídas`}
                    >
                      {percent}%
                    </span>
                  ) : null
                }
                subheader={
                  phase ? (
                    <>
                      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-charcoal/[0.08]">
                        <div className={`h-full rounded-full ${percent >= 100 ? "bg-sage" : "bg-tan"} transition-[width] duration-500`} style={{ width: `${percent}%` }} />
                      </div>
                      {item?.manual ? (
                        <div className="mt-1.5 text-[11.5px] text-charcoal/55">
                          <ManualPercent
                            value={phase.manualProgress}
                            onSave={(value) => savePhases(project.phases.map((entry) => (entry._id === phase._id ? { ...entry, manualProgress: value } : entry)))}
                          />
                        </div>
                      ) : null}
                    </>
                  ) : project.phases.length ? (
                    <p className="mt-0.5 text-[11px] text-charcoal/50">Não entram no % até ganharem uma etapa.</p>
                  ) : null
                }
                footer={
                  phase || !project.phases.length ? (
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
                          announceTaskChange({ taskId: created._id, projectId: project._id });
                          selectTask(created._id);
                        }, "Não foi possível criar a demanda.")
                      }
                    />
                  ) : null
                }
              >
                <DropList
                  items={tasks}
                  colId={key}
                  over={over}
                  dragId={dragId}
                  getId={(task) => task._id}
                  empty={<EmptyColumn>{phase ? "Nenhuma demanda" : "Arraste uma demanda para cá"}</EmptyColumn>}
                  render={(task) => (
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
                      onRequestChange={canRequestChange(project.phases, task.phaseId) ? () => selectTask(task._id, true) : undefined}
                      dragProps={cardProps(task._id, key)}
                    />
                  )}
                />
              </BoardColumn>
            );
          })}
          <AddPhaseColumn onAdd={addPhase} />
        </BoardScroller>
      </section>

      {queryDemand ? (
        <DemandModal
          projectId={project._id}
          taskId={queryDemand}
          project={project}
          onClose={closeDemand}
          startChange={router.query.alteracao === "1"}
          onChanged={onDemandChanged}
          onDeleted={() => void reload()}
        />
      ) : null}

      <div id="detalhes-do-projeto" className="grid scroll-mt-24 grid-cols-1 gap-4 lg:grid-cols-3">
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
