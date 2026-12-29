import { lateLabel } from "@/lib/projects";
import Link from "next/link";
import { HiOutlineArchiveBox, HiOutlineArrowUturnLeft, HiOutlinePhoto, HiOutlinePlus } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import BoardCover from "@/components/projects/BoardCover";
import type { Project } from "@/lib/projects";
import { formatDateOnly } from "@/utils/format";

/** Galeria: cada quadro com a sua capa, como a tela de quadros do Trello. */
export default function ProjectGallery({ projects, stageName, onOpen, onCover, onArchive }: { projects: Project[]; stageName: (project: Project) => string; onOpen: (project: Project) => void; onCover: (project: Project) => void; onArchive: (project: Project) => void }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,230px),1fr))] gap-4">
      {projects.map((project) => {
        const percent = Math.min(100, Math.max(0, Math.round(project.progress?.percent || 0)));
        return (
          <li key={project._id} className={`group relative overflow-hidden rounded-2xl border border-charcoal/[0.08] bg-surface transition hover:border-tan/60 hover:shadow-soft ${project.archivedAt ? "opacity-60" : ""}`}>
            <Link
              href={`/projetos/${project._id}`}
              className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-tan/50"
              onClick={(event) => {
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onOpen(project);
              }}
            >
              <BoardCover id={project._id} cover={project.cover} className="h-32 w-full" />
              <div className="p-3.5">
                <p className="truncate text-[14px] font-semibold text-charcoal" title={project.name}>
                  {project.name}
                  {project.archivedAt ? " · arquivado" : ""}
                </p>
                <p className="mt-0.5 truncate text-[12px] text-charcoal/55">{[project.clientName, stageName(project)].filter(Boolean).join(" · ") || "Sem cliente"}</p>
                <div className="mt-3 flex items-center gap-2">
                  <span className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-charcoal/[0.1]">
                    <span className={`block h-full rounded-full ${percent >= 100 ? "bg-sage" : project.late ? "bg-burgundy" : "bg-tan"}`} style={{ width: `${percent}%` }} />
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums text-charcoal/60">{percent}%</span>
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2 text-[11.5px]">
                  <span className={project.late ? "font-semibold text-burgundy" : "text-charcoal/55"}>{lateLabel(project) || (project.dueDate ? `Prazo ${formatDateOnly(project.dueDate)}` : "Sem prazo")}</span>
                  <EntityAvatar name={project.ownerName || "?"} image={project.ownerAvatar} size={22} />
                </div>
              </div>
            </Link>
            <button
              type="button"
              className="absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-lg bg-black/55 px-2 py-1.5 text-[11.5px] font-semibold text-white opacity-0 transition hover:bg-black/75 focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
              onClick={() => onArchive(project)}
              aria-label={`${project.archivedAt ? "Desarquivar" : "Arquivar"} ${project.name}`}
            >
              {project.archivedAt ? <HiOutlineArrowUturnLeft className="h-4 w-4" aria-hidden /> : <HiOutlineArchiveBox className="h-4 w-4" aria-hidden />} {project.archivedAt ? "Desarquivar" : "Arquivar"}
            </button>
            <button
              type="button"
              className="absolute right-2 top-2 inline-flex items-center gap-1.5 rounded-lg bg-black/55 px-2 py-1.5 text-[11.5px] font-semibold text-white opacity-0 transition hover:bg-black/75 focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
              onClick={() => onCover(project)}
              aria-label={`Trocar a capa de ${project.name}`}
            >
              <HiOutlinePhoto className="h-4 w-4" aria-hidden /> Capa
            </button>
          </li>
        );
      })}
      <li>
        <Link
          href="/projetos/novo"
          className="flex h-full min-h-[180px] items-center justify-center gap-1.5 rounded-2xl border border-dashed border-charcoal/[0.18] text-[13px] font-semibold text-charcoal/60 transition hover:border-tan/60 hover:text-tan"
        >
          <HiOutlinePlus className="h-4 w-4" /> Novo quadro
        </Link>
      </li>
    </ul>
  );
}
