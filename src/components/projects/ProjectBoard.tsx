import { useState } from "react";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { HiOutlineCheck, HiOutlineClock } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import type { BoardStage, BoardStats } from "@/lib/projectBoard";
import { contractLabel, type Project } from "@/lib/projects";
import { formatDuration } from "@/lib/time";
import { formatDateOnly } from "@/utils/format";

interface ProjectBoardProps {
  stages: BoardStage[];
  projects: Project[];
  stats: BoardStats;
  /** Etapa de cada projeto (já resolvida). */
  stageOf: (project: Project) => string;
  selectedId: string;
  onSelect: (project: Project) => void;
  onMove: (project: Project, stageId: string) => void;
}

function BoardCard({
  project,
  stats,
  selected,
  stages,
  currentStage,
  onSelect,
  onMove,
}: {
  project: Project;
  stats?: BoardStats[string];
  selected: boolean;
  stages: BoardStage[];
  currentStage: string;
  onSelect: () => void;
  onMove: (stageId: string) => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const updates = stats?.updates || 0;
  return (
    <article
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData("text/project-id", project._id);
        event.dataTransfer.effectAllowed = "move";
      }}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onSelect();
        }
      }}
      tabIndex={0}
      aria-current={selected ? "true" : undefined}
      aria-label={`${project.name}${project.clientName ? ` · ${project.clientName}` : ""}`}
      className={`card-muted cursor-pointer border p-4 transition duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40 ${
        selected ? "border-gold/70 shadow-soft" : "border-transparent hover:border-charcoal/[0.12]"
      }`}
    >
      <p className="break-words text-[14px] font-semibold leading-snug text-charcoal">
        {project.name}
        {project.clientName ? <span className="text-charcoal/70"> · {project.clientName}</span> : null}
      </p>
      <p className={`mt-0.5 text-[11.5px] ${project.late ? "font-semibold text-burgundy" : "text-charcoal/55"}`}>
        {project.clientName ? `Cliente: ${project.clientName} · ` : ""}
        {contractLabel(project)}
        {project.late ? ` · atrasado${project.dueDate && project.durationValue ? ` (deadline do projeto ${formatDateOnly(project.dueDate)})` : ""}` : ""}
      </p>
      {project.deliveryType ? <span className="chip mt-2.5 bg-charcoal/[0.08] text-charcoal/80">{project.deliveryType}</span> : null}
      <p className="mt-2.5 flex items-center gap-1 text-[11.5px] text-charcoal/55">
        <HiOutlineClock className="h-3.5 w-3.5" aria-hidden />
        {formatDuration(stats?.sec || 0)} · {updates} atualizaç{updates === 1 ? "ão" : "ões"}
      </p>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span title={`Responsável: ${project.ownerName || "—"}`}>
          <EntityAvatar name={project.ownerName || "?"} image={project.ownerAvatar} size={26} />
        </span>
        <button
          type="button"
          className="pill !py-1.5"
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
      </div>
    </article>
  );
}

/** Quadro: colunas = etapas, cartões = projetos. "Mover" abre o menu de etapas; também dá para arrastar. */
export default function ProjectBoard({ stages, projects, stats, stageOf, selectedId, onSelect, onMove }: ProjectBoardProps) {
  const [over, setOver] = useState("");
  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-3 [scrollbar-width:thin]">
      <div
        className="grid grid-flow-col gap-4"
        style={{ gridAutoColumns: "minmax(250px, 1fr)", minWidth: stages.length > 4 ? `${stages.length * 262}px` : undefined }}
      >
        {stages.map((stage) => {
          const items = projects.filter((project) => stageOf(project) === stage._id);
          return (
            <section
              key={stage._id}
              aria-label={stage.name}
              onDragOver={(event) => {
                if (!event.dataTransfer.types.includes("text/project-id")) return;
                event.preventDefault();
                setOver(stage._id);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node)) setOver("");
              }}
              onDrop={(event) => {
                event.preventDefault();
                setOver("");
                const id = event.dataTransfer.getData("text/project-id");
                const project = projects.find((item) => item._id === id);
                if (project && stageOf(project) !== stage._id) onMove(project, stage._id);
              }}
              className={`min-w-0 rounded-2xl p-1 transition ${over === stage._id ? "bg-charcoal/[0.05] ring-1 ring-gold/50" : ""}`}
            >
              <header className="mb-3 flex items-center justify-between px-1">
                <h3 className="truncate text-[13px] font-semibold text-charcoal">{stage.name}</h3>
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-charcoal/[0.08] px-1.5 text-[11px] font-semibold tabular-nums text-charcoal/70">
                  {items.length}
                </span>
              </header>
              <div className="flex min-h-[90px] flex-col gap-3">
                {items.map((project) => (
                  <BoardCard
                    key={project._id}
                    project={project}
                    stats={stats[project._id]}
                    selected={project._id === selectedId}
                    stages={stages}
                    currentStage={stage._id}
                    onSelect={() => onSelect(project)}
                    onMove={(stageId) => onMove(project, stageId)}
                  />
                ))}
                {!items.length ? (
                  <p className="rounded-2xl border border-dashed border-charcoal/[0.12] px-3 py-6 text-center text-[12px] text-charcoal/45">
                    Arraste um cartão para cá
                  </p>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
