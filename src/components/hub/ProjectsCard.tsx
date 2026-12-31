import Link from "next/link";
import type { Project } from "@/lib/projects";
import HubCard from "./HubCard";

/** "Projetos em andamento" (Operacional): os atrasados e os de prazo mais próximo primeiro. */
export default function ProjectsCard({ projects, loading, className = "" }: { projects: Project[]; loading?: boolean; className?: string }) {
  const sorted = [...projects].sort(
    (a, b) => (b.lateTasks || 0) - (a.lateTasks || 0) || (a.endDate || a.dueDate || "9999").localeCompare(b.endDate || b.dueDate || "9999"),
  );
  const late = projects.reduce((sum, project) => sum + (project.lateTasks || 0), 0);
  const open = projects.reduce((sum, project) => sum + Math.max(0, project.progress.tasksTotal - project.progress.tasksDone), 0);
  return (
    <HubCard
      title="Projetos em andamento"
      className={className}
      action={
        <Link href="/projetos" className="pill px-3 py-1.5 text-[12px]">
          Abrir projetos
        </Link>
      }
    >
      <p className="mb-3 text-[12.5px] text-charcoal/55">
        {open} {open === 1 ? "demanda em aberto" : "demandas em aberto"}
        {late ? <span className="font-semibold text-burgundy"> · {late} {late === 1 ? "atrasada" : "atrasadas"}</span> : null}
      </p>
      {sorted.length ? (
        <ul className="noma-scroll min-h-0 flex-1 space-y-1 overflow-y-auto max-xl:max-h-80">
          {sorted.map((project) => {
            const percent = project.progress.percent;
            return (
              <li key={project._id}>
                <Link href={`/projetos/${project._id}`} className="block rounded-xl px-2 py-2 transition hover:bg-charcoal/[0.04]">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-[13px] font-medium text-charcoal">{project.name}</span>
                    <span className={`shrink-0 text-[11.5px] tabular-nums ${project.lateTasks ? "font-semibold text-burgundy" : "text-charcoal/50"}`}>
                      {project.lateTasks ? `${project.lateTasks} em atraso` : `${project.progress.tasksDone} de ${project.progress.tasksTotal}`}
                    </span>
                  </span>
                  <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-charcoal/[0.08]">
                    <span className="block h-full rounded-full bg-tan" style={{ width: `${percent}%` }} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-2xl bg-charcoal/[0.04] px-4 py-6 text-center text-[12.5px] text-charcoal/50">
          {loading ? "Carregando…" : "Nenhum projeto em andamento."}
        </p>
      )}
    </HubCard>
  );
}
