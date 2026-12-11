import { useMemo, useState, type DragEvent } from "react";
import Link from "next/link";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import {
  HiOutlineArchiveBox,
  HiOutlineArrowUturnLeft,
  HiOutlineCheck,
  HiOutlineCheckCircle,
  HiOutlineChevronDown,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineClock,
  HiOutlinePlus,
} from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import ComplexityStars from "@/components/projects/ComplexityStars";
import { deliveryMonth, monthLabel, type BoardStage, type BoardStats } from "@/lib/projectBoard";
import { contractLabel, type Project } from "@/lib/projects";
import { formatDuration } from "@/lib/time";

const DRAG_TYPE = "text/project-id";

interface ProjectBoardProps {
  stages: BoardStage[];
  /** Cartões já filtrados (busca, ocultos, arquivados), na ordem escolhida. */
  projects: Project[];
  stats: BoardStats;
  /** Etapa de cada projeto (já resolvida). */
  stageOf: (project: Project) => string;
  selectedId: string;
  /** Ordem manual ligada: arrastar dentro da coluna muda a ordem. */
  manual: boolean;
  /** Altura do quadro (px): colunas do mesmo tamanho, com rolagem dentro de cada uma. */
  height?: number;
  collapsed: string[];
  onToggleCollapse: (stageId: string) => void;
  onSelect: (project: Project) => void;
  /** Troca de etapa; `orderedIds` = nova ordem da coluna de destino (só na ordem manual). */
  onMove: (project: Project, stageId: string, orderedIds?: string[]) => void;
  onReorder: (stageId: string, orderedIds: string[]) => void;
  onArchive: (projects: Project[], archived: boolean) => void;
  /** Pode criar cartões (botão "Adicionar cartão" de cada coluna). */
  canCreate?: boolean;
}

function finishedLabel(project: Project) {
  const value = project.deliveredAt || project.completedAt;
  if (!value) return "Finalizado";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Finalizado" : `Finalizado em ${date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "")}`;
}

function MoveMenu({ stages, currentStage, onMove }: { stages: BoardStage[]; currentStage: string; onMove: (stageId: string) => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <button
        type="button"
        className="pill !px-2.5 !py-1 !text-[11.5px]"
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        onClick={(event) => {
          event.stopPropagation();
          setAnchor(event.currentTarget);
        }}
      >
        Mover
      </button>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        onClick={(event) => event.stopPropagation()}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        {stages.map((stage) => (
          <MenuItem
            key={stage._id}
            selected={stage._id === currentStage}
            onClick={() => {
              setAnchor(null);
              if (stage._id !== currentStage) onMove(stage._id);
            }}
          >
            <span className="flex w-full items-center justify-between gap-6 text-[13px]">
              {stage.name}
              {stage._id === currentStage ? <HiOutlineCheck className="h-4 w-4" aria-label="etapa atual" /> : null}
            </span>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

interface CardProps {
  project: Project;
  stats?: BoardStats[string];
  selected: boolean;
  dragging: boolean;
  onSelect: () => void;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onDragOverCard: (event: DragEvent<HTMLElement>) => void;
}

function cardA11y(project: Project, onSelect: () => void) {
  return {
    tabIndex: 0,
    "aria-label": `${project.name}${project.clientName ? ` · ${project.clientName}` : ""}`,
    onClick: onSelect,
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        onSelect();
      }
    },
  };
}

/** Cartão de projeto nas etapas abertas. */
function BoardCard({
  project,
  stats,
  selected,
  dragging,
  stages,
  currentStage,
  onSelect,
  onMove,
  onDragStart,
  onDragEnd,
  onDragOverCard,
}: CardProps & { stages: BoardStage[]; currentStage: string; onMove: (stageId: string) => void }) {
  const updates = stats?.updates || 0;
  return (
    <article
      draggable
      data-card-id={project._id}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOverCard}
      {...cardA11y(project, onSelect)}
      aria-current={selected ? "true" : undefined}
      className={`card-muted shrink-0 cursor-pointer border p-3 transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40 ${
        selected ? "border-gold/70 shadow-soft" : "border-transparent hover:border-charcoal/[0.12]"
      } ${dragging ? "opacity-40" : ""}`}
    >
      <p className="break-words text-[13.5px] font-semibold leading-snug text-charcoal">
        {project.name}
      </p>
      <p className={`mt-0.5 text-[11.5px] leading-snug ${project.late ? "font-semibold text-burgundy" : "text-charcoal/55"}`}>
        {project.clientName ? `Cliente: ${project.clientName} · ` : ""}
        {contractLabel(project)}
        {project.late ? " · atrasado" : ""}
      </p>
      {project.deliveryType || project.complexity ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {project.deliveryType ? <span className="chip bg-charcoal/[0.08] text-charcoal/80">{project.deliveryType}</span> : null}
          <ComplexityStars value={project.complexity} size="xs" />
        </div>
      ) : null}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1 text-[11.5px] text-charcoal/55">
          <HiOutlineClock className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate">
            {formatDuration(stats?.sec || 0)}
            {updates ? ` · ${updates} atualiz.` : ""}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <MoveMenu stages={stages} currentStage={currentStage} onMove={onMove} />
          <span title={`Responsável: ${project.ownerName || "—"}`}>
            <EntityAvatar name={project.ownerName || "?"} image={project.ownerAvatar} size={22} />
          </span>
        </span>
      </div>
    </article>
  );
}

/** Cartão compacto da etapa final (entregue), com arquivar/desarquivar. */
function DoneCard({
  project,
  selected,
  dragging,
  onSelect,
  onDragStart,
  onDragEnd,
  onDragOverCard,
  onArchive,
}: CardProps & { onArchive: (archived: boolean) => void }) {
  const archived = Boolean(project.archivedAt);
  return (
    <article
      draggable
      data-card-id={project._id}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOverCard}
      {...cardA11y(project, onSelect)}
      aria-current={selected ? "true" : undefined}
      className={`group card-muted flex shrink-0 cursor-pointer items-start gap-2 border px-3 py-2.5 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40 ${
        selected ? "border-gold/70" : "border-transparent hover:border-charcoal/[0.12]"
      } ${dragging ? "opacity-40" : ""} ${archived ? "opacity-60" : ""}`}
    >
      <HiOutlineCheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-sage" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="break-words text-[12.5px] font-semibold leading-snug text-charcoal">{project.name}</p>
        <p className="mt-0.5 text-[11px] text-charcoal/55">
          {finishedLabel(project)}
          {archived ? " · arquivado" : ""}
        </p>
        <ComplexityStars value={project.complexity} size="xs" />
      </div>
      <button
        type="button"
        className="btn-ghost !h-7 !w-7 shrink-0 opacity-70 hover:opacity-100"
        title={archived ? "Desarquivar" : "Arquivar"}
        aria-label={archived ? `Desarquivar ${project.name}` : `Arquivar ${project.name}`}
        onClick={(event) => {
          event.stopPropagation();
          onArchive(!archived);
        }}
      >
        {archived ? <HiOutlineArrowUturnLeft className="h-3.5 w-3.5" /> : <HiOutlineArchiveBox className="h-3.5 w-3.5" />}
      </button>
    </article>
  );
}

/**
 * Quadro fixo (como o CRM): colunas do mesmo tamanho e altura, rolagem dentro de cada coluna e
 * rolagem lateral do quadro. Arrastar troca a etapa; na ordem manual, arrastar dentro da coluna muda a ordem.
 * Colunas podem ser recolhidas. A etapa final agrupa os cartões por mês ("Arquivar mês").
 */
export default function ProjectBoard({
  stages,
  projects,
  stats,
  stageOf,
  selectedId,
  manual,
  height,
  collapsed,
  onToggleCollapse,
  onSelect,
  onMove,
  onReorder,
  onArchive,
  canCreate = true,
}: ProjectBoardProps) {
  const [draggingId, setDraggingId] = useState("");
  // Onde o cartão vai cair: coluna e índice (antes de qual cartão).
  const [target, setTarget] = useState<{ stageId: string; index: number } | null>(null);
  const [closedMonths, setClosedMonths] = useState<string[]>([]);

  const columns = useMemo(
    () => stages.map((stage) => ({ stage, items: projects.filter((project) => stageOf(project) === stage._id) })),
    [stages, projects, stageOf],
  );

  function reset() {
    setDraggingId("");
    setTarget(null);
  }

  function dragStart(event: DragEvent<HTMLElement>, project: Project) {
    event.dataTransfer.setData(DRAG_TYPE, project._id);
    event.dataTransfer.effectAllowed = "move";
    setDraggingId(project._id);
  }

  /** Sobre um cartão: cai antes dele (metade de cima) ou depois (metade de baixo). */
  function overCard(event: DragEvent<HTMLElement>, stageId: string, index: number) {
    if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
    event.preventDefault();
    // A coluna não deve sobrescrever o índice calculado aqui.
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    const next = event.clientY > rect.top + rect.height / 2 ? index + 1 : index;
    if (target?.stageId !== stageId || target.index !== next) setTarget({ stageId, index: next });
  }

  function drop(event: DragEvent<HTMLElement>, stageId: string, items: Project[]) {
    event.preventDefault();
    const id = event.dataTransfer.getData(DRAG_TYPE) || draggingId;
    const index = target?.stageId === stageId ? target.index : items.length;
    reset();
    const project = projects.find((item) => item._id === id);
    if (!project) return;
    const from = stageOf(project);
    // Nova ordem da coluna de destino (o índice conta com o cartão ainda na lista, se for a mesma coluna).
    const ids = items.map((item) => item._id);
    const oldIndex = ids.indexOf(id);
    const without = ids.filter((item) => item !== id);
    const insertAt = oldIndex >= 0 && oldIndex < index ? index - 1 : index;
    const ordered = [...without.slice(0, insertAt), id, ...without.slice(insertAt)];
    if (from !== stageId) onMove(project, stageId, manual ? ordered : undefined);
    else if (manual && ordered.join() !== ids.join()) onReorder(stageId, ordered);
  }

  const DropLine = () => <div className="h-0.5 shrink-0 rounded-full bg-gold" aria-hidden />;

  return (
    <div
      className="-mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 pb-2 [scrollbar-width:thin] sm:mx-0 sm:snap-none sm:px-0"
      style={height ? { height } : undefined}
      onDragEnd={reset}
    >
      {columns.map(({ stage, items }) => {
        const isCollapsed = collapsed.includes(stage._id);
        const isOver = target?.stageId === stage._id && Boolean(draggingId);
        const commonDrop = {
          onDragOver: (event: DragEvent<HTMLElement>) => {
            if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
            event.preventDefault();
            if (target?.stageId !== stage._id) setTarget({ stageId: stage._id, index: items.length });
          },
          onDragLeave: (event: DragEvent<HTMLElement>) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) setTarget((current) => (current?.stageId === stage._id ? null : current));
          },
          onDrop: (event: DragEvent<HTMLElement>) => drop(event, stage._id, items),
        };

        if (isCollapsed) {
          return (
            <section
              key={stage._id}
              aria-label={`${stage.name} (recolhida)`}
              {...commonDrop}
              className={`flex w-12 shrink-0 flex-col items-center gap-3 rounded-2xl border bg-charcoal/[0.03] py-3 transition ${
                isOver ? "border-gold/60 bg-charcoal/[0.06]" : "border-charcoal/[0.08]"
              }`}
            >
              <button type="button" className="btn-ghost !h-7 !w-7" aria-label={`Expandir ${stage.name}`} title="Expandir coluna" onClick={() => onToggleCollapse(stage._id)}>
                <HiOutlineChevronRight className="h-4 w-4" />
              </button>
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-charcoal/[0.08] px-1.5 text-[11px] font-semibold tabular-nums text-charcoal/70">
                {items.length}
              </span>
              <span className="truncate text-[12.5px] font-semibold text-charcoal [writing-mode:vertical-rl]">{stage.name}</span>
            </section>
          );
        }

        // Etapa final: cartões agrupados por mês de entrega (mais recente primeiro).
        const groups = stage.done
          ? Object.entries(
              items.reduce<Record<string, Project[]>>((acc, project) => {
                const key = deliveryMonth(project);
                (acc[key] ||= []).push(project);
                return acc;
              }, {}),
            ).sort(([a], [b]) => b.localeCompare(a))
          : [];

        const renderCard = (project: Project, index: number) => {
          const shared: CardProps = {
            project,
            stats: stats[project._id],
            selected: project._id === selectedId,
            dragging: project._id === draggingId,
            onSelect: () => onSelect(project),
            onDragStart: (event) => dragStart(event, project),
            onDragEnd: reset,
            onDragOverCard: (event) => overCard(event, stage._id, index),
          };
          return (
            <div key={project._id} className="flex flex-col gap-2">
              {isOver && target?.index === index ? <DropLine /> : null}
              {stage.done ? (
                <DoneCard {...shared} onArchive={(archived) => onArchive([project], archived)} />
              ) : (
                <BoardCard {...shared} stages={stages} currentStage={stage._id} onMove={(stageId) => onMove(project, stageId)} />
              )}
            </div>
          );
        };

        return (
          <section
            key={stage._id}
            aria-label={stage.name}
            {...commonDrop}
            className={`flex w-[85vw] shrink-0 snap-start flex-col rounded-2xl border bg-charcoal/[0.03] transition sm:w-[288px] ${
              isOver ? "border-gold/60 bg-charcoal/[0.06]" : "border-charcoal/[0.08]"
            }`}
          >
            <header className="flex shrink-0 items-center justify-between gap-2 px-3 pb-2 pt-3">
              <h3 className="truncate text-[13px] font-semibold text-charcoal">{stage.name}</h3>
              <span className="flex items-center gap-1">
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-charcoal/[0.08] px-1.5 text-[11px] font-semibold tabular-nums text-charcoal/70">
                  {items.length}
                </span>
                <button type="button" className="btn-ghost !h-7 !w-7" aria-label={`Recolher ${stage.name}`} title="Recolher coluna" onClick={() => onToggleCollapse(stage._id)}>
                  <HiOutlineChevronLeft className="h-4 w-4" />
                </button>
              </span>
            </header>

            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-2 pb-2 [scrollbar-width:thin]">
              {stage.done
                ? groups.map(([month, list]) => {
                    const closed = closedMonths.includes(month);
                    const active = list.filter((project) => !project.archivedAt);
                    return (
                      <div key={month || "sem-data"} className="flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2 px-1 pt-1">
                          <button
                            type="button"
                            className="flex min-w-0 items-center gap-1 text-[12px] font-semibold text-charcoal"
                            aria-expanded={!closed}
                            onClick={() => setClosedMonths((current) => (closed ? current.filter((item) => item !== month) : [...current, month]))}
                          >
                            <HiOutlineChevronDown className={`h-3.5 w-3.5 shrink-0 transition ${closed ? "-rotate-90" : ""}`} aria-hidden />
                            <span className="truncate">{monthLabel(month)}</span>
                            <span className="ml-1 rounded-full bg-charcoal/[0.08] px-1.5 text-[10.5px] tabular-nums text-charcoal/70">{list.length}</span>
                          </button>
                          {active.length ? (
                            <button type="button" className="pill shrink-0 !px-2.5 !py-1 !text-[11px]" onClick={() => onArchive(active, true)}>
                              Arquivar mês
                            </button>
                          ) : null}
                        </div>
                        {closed ? null : list.map((project) => renderCard(project, items.indexOf(project)))}
                      </div>
                    );
                  })
                : items.map((project, index) => renderCard(project, index))}
              {isOver && target?.index === items.length && items.length ? <DropLine /> : null}
              {!items.length ? (
                <p className="rounded-xl border border-dashed border-charcoal/[0.12] px-3 py-5 text-center text-[12px] text-charcoal/45">Arraste um cartão para cá</p>
              ) : null}
            </div>

            {canCreate ? (
              <Link
                href={{ pathname: "/projetos/novo", query: { etapa: stage._id } }}
                className="mx-2 mb-2 flex shrink-0 items-center gap-1.5 rounded-xl px-2 py-2 text-[12.5px] font-medium text-charcoal/60 transition hover:bg-charcoal/[0.05] hover:text-charcoal"
              >
                <HiOutlinePlus className="h-4 w-4" /> Adicionar cartão
              </Link>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
