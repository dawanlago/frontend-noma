import Link from "next/link";
import HubCard from "@/components/hub/HubCard";
import type { MyDashboard } from "@/lib/myDashboard";
import { statusInfo } from "@/lib/projects";
import { formatDateOnly } from "@/utils/format";

/** Projetos em andamento da pessoa (responsável, supervisão, equipe ou com demandas dela). */
export default function ProjectsCard({ data, className = "" }: { data: MyDashboard; className?: string }) {
  const { active, activeCount, doneCount } = data.projects;
  return (
    <HubCard
      title="Projetos"
      className={className}
      action={
        <Link href="/projetos" className="text-[12px] font-semibold text-charcoal/50 transition hover:text-charcoal">
          Ver todos
        </Link>
      }
    >
      <p className="-mt-2 mb-2 text-[12px] text-charcoal/50">
        {activeCount} em andamento · {doneCount} {doneCount === 1 ? "concluído" : "concluídos"}
      </p>
      {active.length ? (
        <ul className="-my-1">
          {active.map((project) => {
            const status = statusInfo(project.status);
            return (
              <li key={project._id} className="border-b border-charcoal/[0.06] last:border-b-0">
                <Link href={`/projetos/${project._id}`} className="flex items-center gap-3 py-2.5 transition hover:opacity-80">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-charcoal">{project.name}</p>
                    <p className="truncate text-[11.5px] text-charcoal/50">
                      {[project.clientName, project.dueDate ? `até ${formatDateOnly(project.dueDate)}` : "", project.openTasks ? `${project.openTasks} abertas` : ""]
                        .filter(Boolean)
                        .join(" · ") || "Sem prazo"}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${status?.chip || ""}`}>{status?.label || project.status}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-6 text-center text-[13px] text-charcoal/50">Nenhum projeto em andamento.</p>
      )}
    </HubCard>
  );
}
