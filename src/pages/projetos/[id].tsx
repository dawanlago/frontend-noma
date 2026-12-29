import { lateLabel } from "@/lib/projects";
import { useCallback, useEffect, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import Popover from "@mui/material/Popover";
import {
  HiCheck,
  HiOutlineArchiveBox,
  HiOutlineArrowPath,
  HiOutlineArrowTopRightOnSquare,
  HiOutlineArrowDownTray,
  HiOutlineArrowUpTray,
  HiOutlineChatBubbleBottomCenterText,
  HiOutlineCheckCircle,
  HiOutlineDocumentDuplicate,
  HiOutlineDocumentText,
  HiOutlineEye,
  HiOutlineFunnel,
  HiOutlineInformationCircle,
  HiOutlineMagnifyingGlass,
  HiOutlinePaperClip,
  HiOutlinePencilSquare,
  HiOutlinePhoto,
  HiOutlineRectangleStack,
  HiOutlinePlus,
  HiOutlineTag,
  HiOutlineTrash,
  HiOutlineUserPlus,
  HiOutlineXMark,
} from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import DemandImportModal from "@/components/projects/DemandImportModal";
import SaveTemplateDialog from "@/components/projects/SaveTemplateDialog";
import DemandModal, { DifficultyStars } from "@/components/projects/DemandModal";
import FilesPanel from "@/components/projects/FilesPanel";
import { MemberAccessButton, memberSections, withMemberSections } from "@/components/projects/MemberAccess";
import BoardWorkspace, { DOCK_SPACE, useBoardPanels } from "@/components/projects/BoardWorkspace";
import { CoverDialog } from "@/components/projects/BoardCover";
import FinishSettings from "@/components/projects/FinishSettings";
import { finishPayload, type FinishPayload } from "@/components/projects/FinishDialog";
import CardSortSelect from "@/components/projects/CardSortSelect";
import InlineTitle from "@/components/projects/InlineTitle";
import TaskLabels, { TaskLabelManager } from "@/components/projects/TaskLabels";
import RecordNotes from "@/components/notes/RecordNotes";
import { AvatarStack, taskPeople } from "@/components/tasks/TaskBits";
import { StepsIndicator } from "@/components/tasks/TaskSteps";
import { confirmDialog } from "@/components/ui/DialogHost";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { rememberBoard } from "@/lib/boards";
import { apiError } from "@/lib/errors";
import ComplexityStars from "@/components/projects/ComplexityStars";
import { LAST_PROJECT_KEY, boardApi, readCardSort, saveCardSort, sortCards, type BoardStage, type CardSort } from "@/lib/projectBoard";
import {
  ALL_SECTIONS,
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
import { BoardColumn, BoardScroller, DropList, EmptyColumn, OverflowMenu, boardCardClass, columnMax, reorderIds, useBoardDrag, useDragStore, useFillHeight, type BoardDrop } from "@/components/projects/BoardKit";
import ProjectsNav from "@/components/projects/ProjectsNav";
import ProjectSwitcher from "@/components/projects/ProjectSwitcher";
import type { User } from "@/types";
import { formatDateOnly, todayISO } from "@/utils/format";

/** Coluna das demandas sem etapa. */
const NO_PHASE = "sem-etapa";
/** Opção "todas" do filtro de etiqueta (o Select trata "" como vazio). */
const ALL_LABELS = "*";
/** Sem acento e sem maiúsculas (busca). */
const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Equipe do projeto (`memberIds`), quando o servidor já guarda a equipe além de responsável e supervisão. */
type ProjectWithTeam = ProjectDetail & { memberIds?: string[] };

function TaskCard({
  task,
  selected,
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
  const people = taskPeople(task);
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
      className={boardCardClass({ selected, extra: "group" })}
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
        {people.length ? (
          <span className="flex min-w-0 items-center gap-1.5">
            <AvatarStack people={people} max={4} size={22} />
            {people.length === 1 ? <span className="min-w-0 truncate">{people[0].name}</span> : null}
          </span>
        ) : (
          <span>Sem responsável</span>
        )}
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

type Panel = "" | "sobre" | "equipe" | "documentos" | "anotacoes" | "arquivos";

/** Ícone da barra do quadro que abre um painel lateral. */
function TopIcon({ label, count, onClick, children }: { label: string; count?: number; onClick: (event: React.MouseEvent<HTMLButtonElement>) => void; children: React.ReactNode }) {
  return (
    <button type="button" className="btn-ghost relative !h-9 !w-9 shrink-0" aria-label={count ? `${label} (${count})` : label} title={label} aria-haspopup="dialog" onClick={onClick}>
      {children}
      {count ? <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-tan px-1 text-[9.5px] font-semibold tabular-nums text-on-accent">{count}</span> : null}
    </button>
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
  const [panel, setPanel] = useState<Panel>("");
  const [filtersAnchor, setFiltersAnchor] = useState<HTMLElement | null>(null);
  const [coverOpen, setCoverOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  // Barra flutuante: caixa de entrada, planejador e quadro.
  const workspace = useBoardPanels();
  // Arrastar demandas entre as colunas (etapas) e mudar a ordem (BoardKit). Coluna "sem-etapa" = sem etapa.
  const boardRef = useRef<HTMLDivElement>(null);
  const dropHandler = useRef<(drop: BoardDrop) => void>(() => undefined);
  const dragStore = useDragStore();
  const { cardProps } = useBoardDrag({ store: dragStore, rootRef: boardRef, onDrop: (drop) => dropHandler.current(drop) });
  const [collapsed, setCollapsed] = useState<string[]>([]);
  // Pipeline: etapa do projeto no quadro de projetos.
  const [stageName, setStageName] = useState("");
  // Ordem das demandas nas colunas (lembrada no navegador) e filtro por etiqueta.
  const [demandSort, setDemandSort] = useState<CardSort>("manual");
  const [labelFilter, setLabelFilter] = useState("");
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [query, setQuery] = useState("");
  // Outro quadro: começa sem busca.
  useEffect(() => setQuery(""), [id]);
  const allLabels = useTaskLabels();
  useEffect(() => setDemandSort(readCardSort("noma:projeto:demandas:ordem")), []);

  const projectId = project?._id || "";
  const boardStageId = project?.boardStageId || "";
  const projectDone = project?.status === "concluido";
  // "Página do projeto" na barra do quadro volta para este projeto.
  useEffect(() => {
    if (!projectId) return;
    rememberBoard(projectId);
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
      if (document.visibilityState !== "visible" || dragStore.get().dragId) return;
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
  }, [id, dragStore]);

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
  const columnHeight = useFillHeight(boardRef, [Boolean(project), error, notice, saved, Boolean(query.trim()), workspace.panels.board], { bottom: DOCK_SPACE });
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

  function updateTask(task: ProjectTask, patch: Partial<ProjectTask>, extra: Pick<FinishPayload, "stay" | "finishNotice" | "completionSpace"> = {}) {
    // Mostra na hora; o progresso volta recalculado do servidor.
    setProject((current) => (current ? { ...current, tasks: current.tasks.map((item) => (item._id === task._id ? { ...item, ...patch } : item)) } : current));
    void run(async () => {
      await projectsApi.updateTask(project!._id, task._id, {
        ...(patch.done !== undefined ? { done: patch.done } : {}),
        ...(patch.phaseId !== undefined ? { phaseId: patch.phaseId } : {}),
        ...extra,
      });
      announceTaskChange({ taskId: task._id, projectId: project!._id });
    }, "Não foi possível atualizar a demanda.");
  }

  /** Concluir leva o cartão para a etapa escolhida (pergunta se o quadro não tem um destino fixo). */
  async function toggleDone(task: ProjectTask) {
    if (task.done) {
      updateTask(task, { done: false });
      return;
    }
    const payload = await finishPayload({ projectId: project!._id, taskId: task._id, phases: project!.phases, phaseId: task.phaseId, finish: project!.finishPhaseId });
    if (!payload) return;
    const { done, phaseId, ...extra } = payload;
    updateTask(task, { done, ...(phaseId ? { phaseId } : {}) }, extra);
  }

  async function exportDemands() {
    setExporting(true);
    setNotice("");
    try {
      const url = URL.createObjectURL(await projectsApi.exportDemands(project!._id));
      const link = document.createElement("a");
      link.href = url;
      link.download = `Demandas - ${project!.name.replace(/[\\/:*?"<>|]+/g, " ").trim()}.xlsx`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      setNotice(apiError(err, "Não foi possível exportar as demandas."));
    } finally {
      setExporting(false);
    }
  }

  async function toggleArchive() {
    const archived = !project!.archivedAt;
    if (archived && !(await confirmDialog({ title: `Arquivar o quadro "${project!.name}"?`, message: "Ele sai do CRM de quadros e da visão geral, com tudo guardado. Para ver de novo: CRM de quadros → ⋯ → Mostrar arquivados.", confirmLabel: "Arquivar" }))) return;
    await run(async () => {
      await boardApi.archive([project!._id], archived);
      setSaved(archived ? "Quadro arquivado. Para voltar, use ⋯ → Desarquivar quadro." : "Quadro de volta ao CRM de quadros.");
    }, archived ? "Não foi possível arquivar o quadro." : "Não foi possível desarquivar o quadro.");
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
    const inColumn = (item: ProjectTask) => (to === NO_PHASE ? isOrphan(item) : item.phaseId === to);
    const ids = sortedTasks.filter(inColumn).map((item) => item._id);
    // Com busca ou filtro, a posição vale para os cartões visíveis: acha o vizinho na coluna completa.
    const visible = shownTasks.filter((item) => inColumn(item) && item._id !== taskId).map((item) => item._id);
    const rest = ids.filter((item) => item !== taskId);
    const at = index < visible.length ? rest.indexOf(visible[index]) : visible.length ? rest.indexOf(visible[visible.length - 1]) + 1 : rest.length;
    const ordered = reorderIds(ids, taskId, at);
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

  const sortedTasks = sortCards(project.tasks, demandSort, (task) => ({ name: task.title, createdAt: task.createdAt, dueDate: task.dueDate, position: task.boardPosition }));
  /** Demandas que aparecem nas colunas: busca (todas as palavras), filtro por etiqueta e a ordem escolhida. */
  const words = fold(query).split(/\s+/).filter(Boolean);
  const labelNames = new Map(allLabels.map((label) => [label._id, label.name]));
  const shownTasks = sortedTasks.filter((task) => {
    if (labelFilter && !task.labelIds?.includes(labelFilter)) return false;
    if (!words.length) return true;
    const text = fold(
      [task.title, task.clientName, task.deliveryType, task.format, ...taskPeople(task).map((person) => person.name), ...(task.labelIds || []).map((labelId) => labelNames.get(labelId))].filter(Boolean).join(" "),
    );
    return words.every((word) => text.includes(word));
  });
  const isOrphan = (task: ProjectTask) => !task.phaseId || !project.phases.some((phase) => phase._id === task.phaseId);
  const usedLabelIds = new Set(project.tasks.flatMap((task) => task.labelIds || []));
  const labelOptions = [{ value: ALL_LABELS, label: "Todas as etiquetas" }, ...allLabels.filter((label) => usedLabelIds.has(label._id)).map((label) => ({ value: label._id, label: label.name }))];
  const orphanTasks = shownTasks.filter(isOrphan);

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
  const sections = project.access?.sections || ALL_SECTIONS;

  const hasDocs = sections.includes("proposta") || sections.includes("briefing") || sections.includes("roteiro");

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
    if (!userId) return;
    // Com equipe no servidor, entra na equipe; sem ela, a primeira pessoa vira a supervisão.
    if (hasTeamField) void update({ memberIds: [...memberIds, userId] });
    else if (!project!.supervisorId) void update({ supervisorId: userId });
    else setNotice("Este projeto já tem responsável e supervisão. Use “Editar quadro” para ajustar a equipe.");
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

      {/* Barra do quadro (estilo Trello): nome à esquerda, ícones à direita. Sem faixa de fundo. */}
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <ProjectsNav current="projeto" projectId={project._id} />
        <div className="flex min-w-0 flex-1 items-center gap-2.5 max-sm:basis-full">
          <div className="min-w-0 shrink">
            <ProjectSwitcher projectId={project._id} name={project.name} />
          </div>
          <div
            className={`flex w-24 shrink-0 items-center gap-2 ${project.archivedAt ? "lg:max-[1500px]:hidden" : ""}`}
            title={`${project.progress.tasksDone} de ${project.progress.tasksTotal} demandas concluídas · média das etapas pelo peso`}
          >
            <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-charcoal/[0.1]" role="progressbar" aria-label="Progresso do projeto" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
              <div className={`h-full rounded-full ${progress >= 100 ? "bg-sage" : project.late ? "bg-burgundy" : "bg-tan"} transition-[width] duration-500`} style={{ width: `${progress}%` }} />
            </div>
            <span className="text-[11.5px] font-semibold tabular-nums text-charcoal/70">{progress}%</span>
          </div>
          {project.archivedAt ? <span className="chip shrink-0 bg-charcoal/[0.08] text-charcoal/70">Arquivado</span> : null}
          {project.late ? <span className="shrink-0 text-[11.5px] font-semibold text-burgundy max-sm:hidden">{lateLabel(project)}</span> : null}
        </div>
        <label className="relative w-[132px] shrink-0 transition-[width] focus-within:w-[200px] max-sm:w-full 2xl:w-[190px]">
          <span className="sr-only">Buscar demanda neste quadro</span>
          <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" aria-hidden />
          <input
            type="search"
            className="input-search !py-1.5 !pl-9 !pr-8 [&::-webkit-search-cancel-button]:hidden"
            placeholder="Buscar demanda"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setQuery("");
            }}
          />
          {query ? (
            <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-charcoal/50 hover:text-charcoal" aria-label="Limpar busca" onClick={() => setQuery("")}>
              <HiOutlineXMark className="h-4 w-4" />
            </button>
          ) : null}
        </label>
        <div className="flex shrink-0 items-center gap-0.5 max-sm:w-full max-sm:justify-between">
          <button type="button" className="mr-1 shrink-0 rounded-full p-0.5 transition hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40" aria-label={`Equipe do quadro: ${team.map((person) => person.name).join(", ")}`} onClick={() => setPanel("equipe")}>
            <AvatarStack people={team.map((person) => ({ _id: person.id, name: person.name, avatarUrl: person.avatar || "" }))} max={4} size={28} />
          </button>
          <TopIcon label="Filtrar e ordenar" count={Number(Boolean(labelFilter)) + Number(demandSort !== "manual")} onClick={(event) => setFiltersAnchor(event.currentTarget)}>
            <HiOutlineFunnel className="h-[18px] w-[18px]" />
          </TopIcon>
          {hasDocs ? (
            <TopIcon label="Documentos" onClick={() => setPanel("documentos")}>
              <HiOutlineDocumentText className="h-[18px] w-[18px]" />
            </TopIcon>
          ) : null}
          <TopIcon label="Anotações" onClick={() => setPanel("anotacoes")}>
            <HiOutlineChatBubbleBottomCenterText className="h-[18px] w-[18px]" />
          </TopIcon>
          {sections.includes("arquivos") ? (
            <TopIcon label="Arquivos" count={project.files?.length || 0} onClick={() => setPanel("arquivos")}>
              <HiOutlinePaperClip className="h-[18px] w-[18px]" />
            </TopIcon>
          ) : null}
          <TopIcon label="Sobre o quadro" onClick={() => setPanel("sobre")}>
            <HiOutlineInformationCircle className="h-[18px] w-[18px]" />
          </TopIcon>
          <button type="button" className="btn-primary mx-1 shrink-0 !px-3 !py-1.5 text-[12.5px]" aria-label="Compartilhar" title="Compartilhar" onClick={() => setPanel("equipe")}>
            <HiOutlineUserPlus className="h-4 w-4" /> <span className="hidden min-[1500px]:inline">Compartilhar</span>
          </button>
          <OverflowMenu
            plain
            items={[
              { label: "Editar quadro", icon: <HiOutlinePencilSquare className="h-4 w-4" />, onClick: () => void router.push(`/projetos/${project._id}/editar`) },
              { label: "Trocar capa", icon: <HiOutlinePhoto className="h-4 w-4" />, onClick: () => setCoverOpen(true) },
              { label: "Ao concluir uma demanda", icon: <HiOutlineCheckCircle className="h-4 w-4" />, onClick: () => setFinishOpen(true) },
              { label: project.simpleCards ? "Usar cartões completos" : "Usar cartões simples", icon: <HiOutlineRectangleStack className="h-4 w-4" />, onClick: () => void update({ simpleCards: !project.simpleCards }) },
              { label: exporting ? "Exportando…" : "Exportar demandas (planilha)", icon: <HiOutlineArrowDownTray className="h-4 w-4" />, onClick: () => void exportDemands() },
              { label: "Importar demandas", icon: <HiOutlineArrowUpTray className="h-4 w-4" />, onClick: () => setImportOpen(true) },
              { label: "Salvar como modelo", icon: <HiOutlineDocumentDuplicate className="h-4 w-4" />, onClick: () => setSaveTemplateOpen(true) },
              { label: "Gerenciar etiquetas", icon: <HiOutlineTag className="h-4 w-4" />, onClick: () => setLabelsOpen(true) },
              { label: project.archivedAt ? "Desarquivar quadro" : "Arquivar quadro", icon: <HiOutlineArchiveBox className="h-4 w-4" />, onClick: () => void toggleArchive() },
              project.hiddenFromBoard ? { label: "Mostrar no CRM de quadros", icon: <HiOutlineEye className="h-4 w-4" />, onClick: () => void update({ hiddenFromBoard: false }) } : null,
            ]}
          />
        </div>
      </div>

      <Popover
        open={Boolean(filtersAnchor)}
        anchorEl={filtersAnchor}
        onClose={() => setFiltersAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { className: "!rounded-2xl", style: { width: 280, maxWidth: "calc(100vw - 24px)" } } }}
      >
        <div className="space-y-3 p-3">
          <div aria-label="Filtrar por etiqueta">
            <p className="label-caps mb-1">Etiqueta</p>
            <Select value={labelFilter || ALL_LABELS} onChange={(value) => setLabelFilter(value === ALL_LABELS ? "" : value)} options={labelOptions} />
          </div>
          <div>
            <p className="label-caps mb-1">Ordenar por</p>
            <CardSortSelect value={demandSort} onChange={changeDemandSort} className="[&>div]:w-full [&>span]:hidden" />
          </div>
        </div>
      </Popover>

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
      {words.length ? (
        <p className="mb-2 text-[12.5px] text-charcoal/55" role="status">
          {shownTasks.length ? `${shownTasks.length} ${shownTasks.length === 1 ? "demanda encontrada" : "demandas encontradas"}` : "Nenhuma demanda encontrada"} para “{query.trim()}”
          {labelFilter ? " com a etiqueta escolhida" : ""}.
        </p>
      ) : labelFilter && !shownTasks.length ? <p className="mb-2 text-[12.5px] text-charcoal/55">Nenhuma demanda com essa etiqueta.</p> : null}
      <TaskLabelManager open={labelsOpen} onClose={() => setLabelsOpen(false)} />

      {/* Etapas do projeto no mesmo formato do CRM de quadros (colunas e cartões iguais). */}
      <BoardWorkspace
        state={workspace}
        projectId={project._id}
        phases={project.phases}
        boardTasks={project.tasks}
        onOpenTask={selectTask}
        dragStore={dragStore}
        onInboxMoved={() => void reload()}
      >
      <section aria-label="Etapas do projeto">
        <BoardScroller ref={boardRef} store={dragStore} height={columnHeight}>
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
                maxHeight={columnMax(columnHeight)}
                collapsed={collapsed.includes(key)}
                onToggleCollapse={() => toggleCollapse(key)}
                store={dragStore}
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
                  store={dragStore}
                  getId={(task) => task._id}
                  empty={<EmptyColumn>{phase ? "Nenhuma demanda" : "Arraste uma demanda para cá"}</EmptyColumn>}
                  render={(task) => (
                    <TaskCard
                      key={task._id}
                      task={task}
                      selected={queryDemand === task._id}
                      onToggle={() => void toggleDone(task)}
                      onSelect={() => undefined}
                      onOpen={() => selectTask(task._id)}
                      onRemove={() => void removeTask(task)}
                      onRename={(title) => renameTask(task, title)}
                      onLabelsChange={(labelIds) => patchTaskLocal(task._id, { labelIds })}
                      onRequestChange={!project.simpleCards && canRequestChange(project.phases, task.phaseId) ? () => selectTask(task._id, true) : undefined}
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
      </BoardWorkspace>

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

      {/* Painéis abertos pelos ícones do topo. */}
      <Modal variant="drawer" open={panel === "equipe"} title="Compartilhar o quadro" description="Quem participa e o que cada pessoa vê." onClose={() => setPanel("")}>
        <div className="space-y-4">
          <Select value="" placeholder="Adicionar pessoa ao quadro" onChange={addPerson} options={addable} />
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
        </div>
      </Modal>

      <Modal variant="drawer" open={panel === "documentos"} title="Documentos" description="Proposta, briefing e roteiro ligados a este quadro." onClose={() => setPanel("")}>
        <div className="space-y-2.5">
          {sections.includes("proposta") ? (
          <DocumentLink
            label="Proposta"
            doc={project.proposal}
            href={(docId) => `/propostas?id=${docId}`}
            options={sortByLead(proposals)}
            canOpen={can("propostas")}
            onLink={(docId) => void update({ proposalId: docId })}
          />
          ) : null}
          {sections.includes("briefing") ? (
          <DocumentLink
            label="Briefing"
            doc={project.briefing}
            href={(docId) => `/briefing?id=${docId}`}
            options={sortByLead(briefings)}
            canOpen={can("briefing")}
            onLink={(docId) => void update({ briefingId: docId })}
          />
          ) : null}
          {sections.includes("roteiro") ? (
          <DocumentLink
            label="Roteiro"
            doc={project.script || null}
            href={(docId) => `/roteiros?id=${docId}`}
            options={scripts}
            canOpen
            onLink={(docId) => void update({ scriptId: docId })}
          />
          ) : null}
        </div>
      </Modal>

      <Modal
        variant="drawer"
        open={panel === "anotacoes"}
        title="Anotações"
        onClose={() => {
          if (notes !== project.notes) void update({ notes });
          setPanel("");
        }}
      >
        {sections.includes("anotacoes") ? (
          <div className="mb-5">
            <p className="label-caps mb-2">Anotações do quadro</p>
            <textarea
              className="input-search min-h-[180px] resize-y"
              placeholder="Combinados, links de material, observações da produção"
              aria-label="Anotações do quadro"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              onBlur={() => {
                if (notes !== project.notes) void update({ notes });
              }}
            />
            <p className="mt-1 text-[11px] text-charcoal/45">Salva ao sair do campo.</p>
          </div>
        ) : null}
        <RecordNotes type="project" id={project._id} />
      </Modal>

      <Modal variant="drawer" open={panel === "arquivos"} title="Arquivos" onClose={() => setPanel("")}>
        <FilesPanel
          className=""
          files={project.files || []}
          onChange={(files) => setProject((current) => (current ? { ...current, files } : current))}
          api={{
            add: (payload) => projectsApi.addFile(project._id, payload),
            rename: (fileId, name) => projectsApi.renameFile(project._id, fileId, name),
            remove: (fileId) => projectsApi.removeFile(project._id, fileId),
          }}
        />
      </Modal>

      <Modal variant="drawer" open={panel === "sobre"} title="Sobre o quadro" description={project.name} onClose={() => setPanel("")}>
        <dl className="space-y-4 text-[13.5px] text-charcoal">
          <div>
            <dt className="label-caps mb-1">Situação</dt>
            <dd>
              <Select value={project.status} onChange={(value) => void update({ status: value as ProjectStatus })} options={PROJECT_STATUSES} />
            </dd>
          </div>
          {sections.includes("cliente") ? (
            <div>
              <dt className="label-caps mb-1">Cliente</dt>
              <dd>
                {project.companyId || project.contactId ? (
                  <Link href={project.companyId ? `/empresas/${project.companyId}` : `/contatos/${project.contactId}`} className="font-medium text-tan hover:underline">
                    {project.clientName}
                  </Link>
                ) : (
                  project.clientName || "Sem cliente"
                )}
              </dd>
            </div>
          ) : null}
          {project.lead ? (
            <div>
              <dt className="label-caps mb-1">Negociação</dt>
              <dd>
                <Link href={`/crm/${project.lead._id}`} className="font-medium text-tan hover:underline">
                  {project.lead.name}
                </Link>
              </dd>
            </div>
          ) : null}
          <div>
            <dt className="label-caps mb-1">Contrato</dt>
            <dd>{contractLabel(project)}</dd>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <dt className="label-caps mb-1">Início</dt>
              <dd>{formatDateOnly(project.startDate) || "—"}</dd>
            </div>
            <div>
              <dt className="label-caps mb-1">Prazo</dt>
              <dd className={project.late && !project.lateTasks ? "font-semibold text-burgundy" : ""}>{formatDateOnly(project.dueDate || project.endDate) || "—"}</dd>
            </div>
          </div>
          {stageName ? (
            <div>
              <dt className="label-caps mb-1">Etapa no CRM de quadros</dt>
              <dd>{stageName}</dd>
            </div>
          ) : null}
          <div>
            <dt className="label-caps mb-1">Complexidade</dt>
            <dd>
              <ComplexityStars value={project.complexity || 0} onChange={(complexity) => void update({ complexity })} />
            </dd>
          </div>
        </dl>
      </Modal>

      <FinishSettings open={finishOpen} project={project} onClose={() => setFinishOpen(false)} onSave={(payload) => projectsApi.update(project._id, payload).then(setProject)} />
      <CoverDialog project={coverOpen ? project : null} onClose={() => setCoverOpen(false)} onSaved={(_id, cover) => setProject((current) => (current ? { ...current, cover } : current))} />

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
