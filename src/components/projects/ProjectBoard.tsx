import { lateLabel } from "@/lib/projects";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import {
  HiOutlineArchiveBox,
  HiOutlineArrowUturnLeft,
  HiOutlineCheck,
  HiOutlineCheckCircle,
  HiOutlineChevronDown,
  HiOutlineClock,
  HiOutlineEllipsisHorizontal,
  HiOutlineEye,
  HiOutlinePhoto,
  HiOutlinePlus,
} from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import BoardCover from "@/components/projects/BoardCover";
import ComplexityStars from "@/components/projects/ComplexityStars";
import { BoardColumn, BoardScroller, DragAware, DropList, EmptyColumn, boardCardClass, columnMax, reorderIds, useBoardDrag, type BoardDrop } from "@/components/projects/BoardKit";
import { deliveryMonth, monthLabel, type BoardStage, type BoardStats } from "@/lib/projectBoard";
import { contractLabel, type Project } from "@/lib/projects";
import { formatDuration } from "@/lib/time";

interface ProjectBoardProps {
  stages: BoardStage[];
  /** Cartões já filtrados (busca, ocultos, arquivados), na ordem escolhida. */
  projects: Project[];
  stats: BoardStats;
  /** Etapa de cada projeto (já resolvida). */
  stageOf: (project: Project) => string;
  selectedId: string;
  /** Ordem manual ligada (arrastar dentro da coluna com outra ordem liga a manual: ver `onReorder`). */
  manual: boolean;
  /** Altura máxima das colunas (px): crescem com os cartões até ela e rolam por dentro. */
  height?: number;
  collapsed: string[];
  onToggleCollapse: (stageId: string) => void;
  /** Clique no cartão (abre a página do projeto). */
  onSelect: (project: Project) => void;
  /** "Prévia" no menu do cartão (janela rápida). */
  onPreview?: (project: Project) => void;
  /** "Trocar capa" no menu do cartão. */
  onCover?: (project: Project) => void;
  /** Troca de etapa; `orderedIds` = nova ordem da coluna de destino (só na ordem manual). */
  onMove: (project: Project, stageId: string, orderedIds?: string[]) => void;
  /** Nova ordem de uma coluna (com outra ordem escolhida, a página passa para "Manual"). */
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

/** Menu "⋯" do cartão: prévia rápida e mover para outra etapa. */
function CardMenu({
  project,
  stages,
  currentStage,
  onMove,
  onPreview,
  onCover,
  onArchive,
}: {
  project: Project;
  stages: BoardStage[];
  currentStage: string;
  onMove: (stageId: string) => void;
  onPreview?: () => void;
  onCover?: () => void;
  onArchive: () => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <button
        type="button"
        className="btn-ghost !h-7 !w-7 shrink-0 text-charcoal/55 hover:text-charcoal"
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        aria-label={`Mais ações: ${project.name}`}
        title="Mais ações"
        onClick={(event) => {
          event.stopPropagation();
          setAnchor(event.currentTarget);
        }}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <HiOutlineEllipsisHorizontal className="h-4 w-4" />
      </button>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        onClick={(event) => event.stopPropagation()}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        {onPreview ? (
          <MenuItem
            onClick={() => {
              setAnchor(null);
              onPreview();
            }}
          >
            <span className="flex items-center gap-2 text-[13px]">
              <HiOutlineEye className="h-4 w-4" /> Prévia rápida
            </span>
          </MenuItem>
        ) : null}
        {onCover ? (
          <MenuItem
            onClick={() => {
              setAnchor(null);
              onCover();
            }}
          >
            <span className="flex items-center gap-2 text-[13px]">
              <HiOutlinePhoto className="h-4 w-4" /> {project.cover ? "Trocar capa" : "Adicionar capa"}
            </span>
          </MenuItem>
        ) : null}
        <MenuItem
          onClick={() => {
            setAnchor(null);
            onArchive();
          }}
        >
          <span className="flex items-center gap-2 text-[13px]">
            {project.archivedAt ? <HiOutlineArrowUturnLeft className="h-4 w-4" /> : <HiOutlineArchiveBox className="h-4 w-4" />}
            {project.archivedAt ? "Desarquivar quadro" : "Arquivar quadro"}
          </span>
        </MenuItem>
        <li className="px-4 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-charcoal/45" role="presentation">
          Mover para
        </li>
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
  onSelect: () => void;
  dragProps: ReturnType<ReturnType<typeof useBoardDrag>["cardProps"]>;
}

function cardA11y(project: Project, onSelect: () => void, dragProps: CardProps["dragProps"]) {
  return {
    tabIndex: 0,
    "aria-label": `${project.name}${project.clientName ? ` · ${project.clientName}` : ""}`,
    "aria-description": "Enter abre o projeto. Alt + setas move o cartão.",
    onClick: onSelect,
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      dragProps.onKeyDown(event);
      if (event.defaultPrevented) return;
      if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        onSelect();
      }
    },
  };
}

/** Cartão de projeto nas etapas abertas. */
function OpenCard({
  project,
  stats,
  selected,
  stages,
  currentStage,
  onSelect,
  onMove,
  onPreview,
  onCover,
  onArchive,
  dragProps,
}: CardProps & { onArchive: () => void; stages: BoardStage[]; currentStage: string; onMove: (stageId: string) => void; onPreview?: () => void; onCover?: () => void }) {
  const updates = stats?.updates || 0;
  return (
    <article {...dragProps} {...cardA11y(project, onSelect, dragProps)} aria-current={selected ? "true" : undefined} className={boardCardClass({ selected, extra: project.archivedAt ? "opacity-60" : "" })}>
      {project.cover ? (
        <div className="-mx-3 -mt-3 mb-2.5 overflow-hidden rounded-t-[inherit]">
          <BoardCover id={project._id} cover={project.cover} className="h-20 w-full" />
        </div>
      ) : null}
      <div className="flex items-start gap-1">
        <p className="min-w-0 flex-1 break-words text-[13.5px] font-semibold leading-snug text-charcoal">{project.name}</p>
        <span className="-mr-1.5 -mt-1">
          <CardMenu project={project} stages={stages} currentStage={currentStage} onMove={onMove} onPreview={onPreview} onCover={onCover} onArchive={onArchive} />
        </span>
      </div>
      <p className={`mt-0.5 text-[11.5px] leading-snug ${project.late ? "font-semibold text-burgundy" : "text-charcoal/55"}`}>
        {project.clientName ? `Cliente: ${project.clientName} · ` : ""}
        {contractLabel(project)}
        {project.late ? ` · ${lateLabel(project).toLowerCase()}` : ""}
        {project.archivedAt ? " · arquivado" : ""}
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
        <span title={`Responsável: ${project.ownerName || "—"}`}>
          <EntityAvatar name={project.ownerName || "?"} image={project.ownerAvatar} size={22} />
        </span>
      </div>
    </article>
  );
}

/** Cartão compacto da etapa final (entregue), com arquivar/desarquivar. */
function DoneCard({ project, selected, onSelect, dragProps, onArchive }: CardProps & { onArchive: (archived: boolean) => void }) {
  const archived = Boolean(project.archivedAt);
  return (
    <article
      {...dragProps}
      {...cardA11y(project, onSelect, dragProps)}
      aria-current={selected ? "true" : undefined}
      className={boardCardClass({ selected, extra: `group flex items-start gap-2 !px-3 !py-2.5 ${archived ? "opacity-60" : ""}` })}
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
 * Quadro estilo Trello: colunas do mesmo tamanho, que crescem com os cartões até o fim da tela e rolam
 * por dentro. Arrastar (mouse, toque longo ou Alt + setas) troca a etapa e muda a ordem na coluna.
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
  onPreview,
  onCover,
  onMove,
  onReorder,
  onArchive,
  canCreate = true,
}: ProjectBoardProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [closedMonths, setClosedMonths] = useState<string[]>([]);

  const columns = useMemo(
    () => stages.map((stage) => ({ stage, items: projects.filter((project) => stageOf(project) === stage._id) })),
    [stages, projects, stageOf],
  );

  function drop({ id, from, to, index }: BoardDrop) {
    const project = projects.find((item) => item._id === id);
    const column = columns.find((entry) => entry.stage._id === to);
    if (!project || !column) return;
    const ids = column.items.map((item) => item._id);
    const ordered = reorderIds(ids, id, index);
    if (from !== to) onMove(project, to, manual ? ordered : undefined);
    else if (ordered.join() !== ids.join()) onReorder(to, ordered);
  }

  const { store, cardProps } = useBoardDrag({ rootRef, onDrop: drop });

  return (
    <BoardScroller ref={rootRef} store={store} height={height}>
      {columns.map(({ stage, items }) => {
        const renderCard = (project: Project) => {
          const shared: CardProps = {
            project,
            stats: stats[project._id],
            selected: project._id === selectedId,
            onSelect: () => onSelect(project),
            dragProps: cardProps(project._id, stage._id),
          };
          return stage.done ? (
            <DoneCard key={project._id} {...shared} onArchive={(archived) => onArchive([project], archived)} />
          ) : (
            <OpenCard
              key={project._id}
              {...shared}
              stages={stages}
              currentStage={stage._id}
              onMove={(stageId) => onMove(project, stageId)}
              onArchive={() => onArchive([project], !project.archivedAt)}
              onPreview={onPreview ? () => onPreview(project) : undefined}
              onCover={onCover ? () => onCover(project) : undefined}
            />
          );
        };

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

        return (
          <BoardColumn
            key={stage._id}
            id={stage._id}
            label={stage.name}
            title={stage.name}
            count={items.length}
            maxHeight={columnMax(height)}
            collapsed={collapsed.includes(stage._id)}
            onToggleCollapse={() => onToggleCollapse(stage._id)}
            store={store}
            footer={
              canCreate ? (
                <Link
                  href={{ pathname: "/projetos/novo", query: { etapa: stage._id } }}
                  className="flex items-center gap-1.5 rounded-xl px-2 py-2 text-[12.5px] font-medium text-charcoal/60 transition hover:bg-charcoal/[0.05] hover:text-charcoal"
                >
                  <HiOutlinePlus className="h-4 w-4" /> Adicionar cartão
                </Link>
              ) : null
            }
          >
            <DragAware store={store} col={stage._id}>
              {({ isOver }) => stage.done && groups.length > 0 && !isOver ? (
              groups.map(([month, list]) => {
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
                    {closed ? null : list.map(renderCard)}
                  </div>
                );
              })
            ) : (
              <DropList items={items} colId={stage._id} store={store} getId={(project) => project._id} render={renderCard} empty={<EmptyColumn />} />
            )}
            </DragAware>
          </BoardColumn>
        );
      })}
    </BoardScroller>
  );
}
