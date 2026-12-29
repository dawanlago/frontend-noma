import { lateLabel } from "@/lib/projects";
import { useMemo, useState } from "react";
import Link from "next/link";
import { HiOutlineCalendarDays } from "react-icons/hi2";
import BoardCover from "@/components/projects/BoardCover";
import ComplexityStars from "@/components/projects/ComplexityStars";
import { ContractChip, PeopleAvatars, ProgressBar, StatusChip } from "@/components/projects/ProjectBits";
import FilterBar, { type FilterChip } from "@/components/ui/FilterBar";
import Select from "@/components/ui/Select";
import { ACTIVE_STATUSES, PROJECT_STATUSES, type Project } from "@/lib/projects";
import { formatDateOnly } from "@/utils/format";

const NO_CLIENT = "Sem cliente";

function ProjectRow({ project, onOpen }: { project: Project; onOpen?: (project: Project) => void }) {
  return (
    <li>
      <Link
        href={`/projetos/${project._id}`}
        onClick={(event) => {
          // Clique simples abre aqui; Ctrl/⌘/botão do meio seguem o link (nova aba).
          if (!onOpen || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          onOpen(project);
        }}
        className="group flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 transition hover:bg-charcoal/[0.035] sm:flex-nowrap"
      >
        <BoardCover id={project._id} cover={project.cover} className="h-10 w-14 shrink-0 rounded-lg" />
        <span className="min-w-[120px] flex-1">
          <span className="block truncate text-[13.5px] font-semibold text-charcoal group-hover:text-tan">{project.name}</span>
          <span className="block truncate text-[11.5px] text-charcoal/55">{project.clientName || NO_CLIENT}</span>
        </span>
        <span className="hidden shrink-0 items-center gap-1.5 [@container_(min-width:900px)]:flex">
          <ContractChip project={project} />
          <ComplexityStars value={project.complexity} size="xs" />
        </span>
        <span className="w-28 shrink-0 max-sm:order-last max-sm:w-full">
          <ProgressBar percent={project.progress.percent} late={project.late} size="sm" />
        </span>
        <span className={`flex w-28 shrink-0 items-center gap-1 text-xs max-md:hidden ${project.late ? "font-semibold text-burgundy" : "text-charcoal/60"}`} title={lateLabel(project) || "Prazo do projeto"}>
          <HiOutlineCalendarDays className="h-3.5 w-3.5" />
          {project.lateTasks ? `${project.lateTasks} ${project.lateTasks === 1 ? "atrasada" : "atrasadas"}` : project.dueDate ? formatDateOnly(project.dueDate) : "Sem prazo"}
        </span>
        <span className="shrink-0 max-sm:hidden">
          <PeopleAvatars ownerName={project.ownerName} ownerAvatar={project.ownerAvatar} supervisorName={project.supervisorName} supervisorAvatar={project.supervisorAvatar} />
        </span>
        <span className="flex shrink-0 justify-end lg:w-28">
          <StatusChip status={project.status} />
        </span>
      </Link>
    </li>
  );
}

// Colunas pela largura da lista (os painéis laterais estreitam a área, não a tela).
const LIST = "[container-type:inline-size] card divide-y divide-charcoal/[0.07] overflow-hidden !p-0";

/** Visão em lista: filtros por status e cliente, agrupada por cliente. */
export default function ProjectListView({ projects, onOpen }: { projects: Project[]; onOpen?: (project: Project) => void }) {
  const [status, setStatus] = useState("active");
  const [client, setClient] = useState("");
  const [grouped, setGrouped] = useState(true);

  const active = useMemo(() => projects.filter((project) => ACTIVE_STATUSES.includes(project.status)), [projects]);
  const clientOptions = useMemo(
    () => [...new Set(projects.map((project) => project.clientName || NO_CLIENT))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [projects],
  );

  const visible = useMemo(() => {
    return projects.filter((project) => {
      if (status === "active" && !ACTIVE_STATUSES.includes(project.status)) return false;
      if (status === "late" && !project.late) return false;
      if (status !== "active" && status !== "late" && status !== "all" && project.status !== status) return false;
      if (client && (project.clientName || NO_CLIENT) !== client) return false;
      return true;
    });
  }, [projects, status, client]);

  const groups = useMemo(() => {
    const map = new Map<string, Project[]>();
    for (const project of visible) {
      const key = project.clientName || NO_CLIENT;
      map.set(key, [...(map.get(key) || []), project]);
    }
    return [...map.entries()]
      .map(([name, items]) => ({
        name,
        items,
        average: Math.round(items.reduce((sum, project) => sum + project.progress.percent, 0) / items.length),
      }))
      .sort((a, b) => (a.name === NO_CLIENT ? 1 : b.name === NO_CLIENT ? -1 : a.name.localeCompare(b.name, "pt-BR")));
  }, [visible]);

  const chips: FilterChip[] = [];
  if (client) chips.push({ key: "client", label: client, onRemove: () => setClient("") });

  const statusOptions = [
    { value: "active", label: `Ativos (${active.length})` },
    { value: "late", label: `Atrasados (${active.filter((project) => project.late).length})` },
    ...PROJECT_STATUSES.map((item) => ({
      value: item.value,
      label: `${item.label} (${projects.filter((project) => project.status === item.value).length})`,
    })),
    { value: "all", label: `Todos (${projects.length})` },
  ];

  return (
    <div>
      <FilterBar
        count={`${visible.length} quadro${visible.length === 1 ? "" : "s"}${grouped ? ` · ${groups.length} cliente${groups.length === 1 ? "" : "s"}` : ""}`}
        chips={chips}
        aside={
          <button type="button" className="text-xs font-semibold text-tan hover:underline" onClick={() => setGrouped((value) => !value)}>
            {grouped ? "Ver sem agrupar" : "Agrupar por cliente"}
          </button>
        }
      >
        <Select value={status} onChange={setStatus} options={statusOptions} />
        <Select
          value={client}
          onChange={setClient}
          placeholder="Todos os clientes"
          options={[{ value: "", label: "Todos os clientes" }, ...clientOptions.map((name) => ({ value: name, label: name }))]}
        />
      </FilterBar>

      {!visible.length ? (
        <div className="card p-8 text-center">
          <p className="text-sm font-semibold text-charcoal">Nenhum quadro aqui.</p>
          <p className="mt-1 text-sm text-charcoal/60">Mude os filtros ou crie um cartão novo.</p>
        </div>
      ) : grouped ? (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.name}>
              <div className="mb-2.5 flex items-center gap-3">
                <h2 className="min-w-0 truncate text-[14px] font-semibold text-charcoal">{group.name}</h2>
                <span className="text-xs text-charcoal/55">
                  {group.items.length} quadro{group.items.length === 1 ? "" : "s"}
                </span>
                <div className="ml-auto w-40 sm:w-56">
                  <ProgressBar percent={group.average} size="sm" />
                </div>
              </div>
              <ul className={LIST}>
                {group.items.map((project) => (
                  <ProjectRow key={project._id} project={project} onOpen={onOpen} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <ul className={LIST}>
          {visible.map((project) => (
            <ProjectRow key={project._id} project={project} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </div>
  );
}
