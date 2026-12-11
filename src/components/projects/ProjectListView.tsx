import { useMemo, useState } from "react";
import Link from "next/link";
import { HiOutlineCalendarDays } from "react-icons/hi2";
import ComplexityStars from "@/components/projects/ComplexityStars";
import { ContractChip, PeopleAvatars, ProgressBar, StatusChip } from "@/components/projects/ProjectBits";
import FilterBar, { type FilterChip } from "@/components/ui/FilterBar";
import Select from "@/components/ui/Select";
import { ACTIVE_STATUSES, PROJECT_STATUSES, type Project } from "@/lib/projects";
import { formatDateOnly } from "@/utils/format";

const NO_CLIENT = "Sem cliente";

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

function ProjectCard({ project, onOpen }: { project: Project; onOpen?: (project: Project) => void }) {
  const { progress } = project;
  return (
    <Link
      href={`/projetos/${project._id}`}
      onClick={(event) => {
        // Clique simples abre a janela do projeto; Ctrl/⌘/botão do meio seguem o link (nova aba).
        if (!onOpen || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onOpen(project);
      }}
      className="card group flex min-w-0 flex-col gap-3 p-4 transition duration-200 hover:border-tan/30 hover:shadow-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[14px] font-semibold text-charcoal group-hover:text-tan">{project.name}</p>
          <p className="truncate text-xs text-charcoal/55">{project.clientName || NO_CLIENT}</p>
        </div>
        <StatusChip status={project.status} />
      </div>
      <div className="-mt-1 flex flex-wrap items-center gap-1.5">
        <ContractChip project={project} />
        <ComplexityStars value={project.complexity} size="xs" />
      </div>
      <ProgressBar percent={progress.percent} late={project.late} />
      <div className="flex flex-wrap gap-1">
        {project.phases.map((phase) => {
          const item = progress.phases.find((entry) => entry.phaseId === phase._id);
          const percent = item?.percent || 0;
          return (
            <span
              key={phase._id}
              title={`${phase.name}: ${percent}%`}
              className={`chip !px-2 !py-0.5 !font-medium ${percent >= 100 ? "bg-sage/[0.12] text-sage" : percent > 0 ? "bg-tan/10 text-tan" : "bg-charcoal/[0.05] text-charcoal/55"}`}
            >
              {phase.name} {percent}%
            </span>
          );
        })}
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-charcoal/[0.06] pt-3">
        <PeopleAvatars
          ownerName={project.ownerName}
          ownerAvatar={project.ownerAvatar}
          supervisorName={project.supervisorName}
          supervisorAvatar={project.supervisorAvatar}
        />
        <span className={`flex shrink-0 items-center gap-1 text-xs ${project.late ? "font-semibold text-burgundy" : "text-charcoal/60"}`}>
          <HiOutlineCalendarDays className="h-3.5 w-3.5" />
          {project.dueDate ? `Deadline do projeto ${formatDateOnly(project.dueDate)}` : "Sem deadline do projeto"}
          {project.late ? " · atrasado" : ""}
        </span>
      </div>
    </Link>
  );
}

/** Visão em lista (a anterior): filtros por status e cliente, agrupada por cliente. */
export default function ProjectListView({ projects, onOpen }: { projects: Project[]; onOpen?: (project: Project) => void }) {
  const [status, setStatus] = useState("active");
  const [client, setClient] = useState("");
  const [search, setSearch] = useState("");
  const [grouped, setGrouped] = useState(true);

  const active = useMemo(() => projects.filter((project) => ACTIVE_STATUSES.includes(project.status)), [projects]);
  const clientOptions = useMemo(
    () => [...new Set(projects.map((project) => project.clientName || NO_CLIENT))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [projects],
  );

  const visible = useMemo(() => {
    const term = normalize(search.trim());
    return projects.filter((project) => {
      if (status === "active" && !ACTIVE_STATUSES.includes(project.status)) return false;
      if (status === "late" && !project.late) return false;
      if (status !== "active" && status !== "late" && status !== "all" && project.status !== status) return false;
      if (client && (project.clientName || NO_CLIENT) !== client) return false;
      if (term && !normalize(`${project.name} ${project.clientName}`).includes(term)) return false;
      return true;
    });
  }, [projects, status, client, search]);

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
        search={{ value: search, onChange: setSearch, placeholder: "Buscar projeto ou cliente" }}
        count={`${visible.length} projeto${visible.length === 1 ? "" : "s"}${grouped ? ` · ${groups.length} cliente${groups.length === 1 ? "" : "s"}` : ""}`}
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
          <p className="text-sm font-semibold text-charcoal">Nenhum projeto aqui.</p>
          <p className="mt-1 text-sm text-charcoal/60">Mude os filtros ou crie um cartão novo.</p>
        </div>
      ) : grouped ? (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.name}>
              <div className="mb-2.5 flex items-center gap-3">
                <h2 className="min-w-0 truncate text-[14px] font-semibold text-charcoal">{group.name}</h2>
                <span className="text-xs text-charcoal/55">
                  {group.items.length} projeto{group.items.length === 1 ? "" : "s"}
                </span>
                <div className="ml-auto w-40 sm:w-56">
                  <ProgressBar percent={group.average} size="sm" />
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {group.items.map((project) => (
                  <ProjectCard key={project._id} project={project} onOpen={onOpen} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((project) => (
            <ProjectCard key={project._id} project={project} onOpen={onOpen} />
          ))}
        </div>
      )}
    </div>
  );
}
