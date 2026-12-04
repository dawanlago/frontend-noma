import { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineAdjustmentsHorizontal, HiOutlineCalendarDays, HiOutlinePlus } from "react-icons/hi2";
import PhasesEditor from "@/components/projects/PhasesEditor";
import ProjectFormModal from "@/components/projects/ProjectFormModal";
import { PeopleAvatars, ProgressBar, ProjectKindBadge, StatusChip } from "@/components/projects/ProjectBits";
import OwnerFilter, { useOwnerName } from "@/components/tools/OwnerFilter";
import FilterBar, { type FilterChip } from "@/components/ui/FilterBar";
import ListHeader from "@/components/ui/ListHeader";
import MetricCard from "@/components/ui/MetricCard";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { useAsyncData } from "@/hooks/useAsyncData";
import { apiError } from "@/lib/errors";
import { ACTIVE_STATUSES, PROJECT_STATUSES, projectsApi, type Project, type ProjectPhase } from "@/lib/projects";
import { formatDateOnly } from "@/utils/format";

const NO_CLIENT = "Sem cliente";

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

function ProjectCard({ project }: { project: Project }) {
  const { progress } = project;
  return (
    <Link
      href={`/projetos/${project._id}`}
      className="card group flex min-w-0 flex-col gap-3 p-4 transition duration-200 hover:border-tan/30 hover:shadow-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[14px] font-semibold text-charcoal group-hover:text-tan">{project.name}</p>
          <p className="truncate text-xs text-charcoal/50">{project.clientName || NO_CLIENT}</p>
        </div>
        <StatusChip status={project.status} />
      </div>
      <div className="-mt-1 flex flex-wrap gap-1">
        <ProjectKindBadge project={project} showEnd={project.kind === "recorrente"} />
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
              className={`chip !px-2 !py-0.5 !font-medium ${percent >= 100 ? "bg-sage/[0.12] text-sage" : percent > 0 ? "bg-tan/10 text-tan" : "bg-charcoal/[0.05] text-charcoal/50"}`}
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
        <span className={`flex shrink-0 items-center gap-1 text-xs ${project.late ? "font-semibold text-burgundy" : "text-charcoal/55"}`}>
          <HiOutlineCalendarDays className="h-3.5 w-3.5" />
          {project.dueDate ? formatDateOnly(project.dueDate) : "Sem prazo"}
          {project.late ? " · atrasado" : ""}
        </span>
      </div>
      <p className="-mt-1 text-[11px] text-charcoal/45">
        {progress.tasksDone}/{progress.tasksTotal} demanda{progress.tasksTotal === 1 ? "" : "s"} concluída{progress.tasksTotal === 1 ? "" : "s"}
      </p>
    </Link>
  );
}

function TemplateModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [phases, setPhases] = useState<ProjectPhase[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError("");
    projectsApi
      .template()
      .then((list) => setPhases(list.map((phase) => ({ ...phase, manualProgress: 0 }))))
      .catch((err) => setError(apiError(err, "Não foi possível carregar as etapas.")));
  }, [open]);

  async function save() {
    setSaving(true);
    try {
      await projectsApi.saveTemplate(phases.filter((phase) => phase.name.trim()));
      onClose();
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar as etapas."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Etapas padrão"
      description="Etapas que todo projeto novo recebe. Cada projeto pode ajustar as suas depois."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" disabled={saving} onClick={() => void save()}>
            {saving ? "Salvando..." : "Salvar etapas"}
          </button>
        </>
      }
    >
      <PhasesEditor phases={phases} onChange={setPhases} />
      {error ? <p className="mt-3 text-sm text-burgundy">{error}</p> : null}
    </Modal>
  );
}

export default function ProjectsPage() {
  const router = useRouter();
  const [status, setStatus] = useState("active");
  const [client, setClient] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [search, setSearch] = useState("");
  const [grouped, setGrouped] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const ownerName = useOwnerName(ownerId, "projetos");
  // Todos os projetos de uma vez: o resumo do topo olha os ativos mesmo com outro filtro de status.
  const { data, isLoading, error } = useAsyncData(() => projectsApi.list({ ownerId: ownerId || undefined }), [ownerId]);
  const projects = useMemo(() => data || [], [data]);

  useEffect(() => {
    if (!router.isReady || router.query.novo !== "1") return;
    setCreateOpen(true);
    void router.replace({ pathname: router.pathname }, undefined, { shallow: true });
  }, [router]);

  const active = useMemo(() => projects.filter((project) => ACTIVE_STATUSES.includes(project.status)), [projects]);
  const summary = useMemo(() => {
    const clients = new Set(active.map((project) => project.clientName || NO_CLIENT));
    const average = active.length ? Math.round(active.reduce((sum, project) => sum + project.progress.percent, 0) / active.length) : 0;
    return { clients: clients.size, average, late: active.filter((project) => project.late).length };
  }, [active]);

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
  if (ownerId) chips.push({ key: "owner", label: ownerName || "Usuário", onRemove: () => setOwnerId("") });

  const statusOptions = [
    { value: "active", label: `Ativos (${active.length})` },
    { value: "late", label: `Atrasados (${summary.late})` },
    ...PROJECT_STATUSES.map((item) => ({
      value: item.value,
      label: `${item.label} (${projects.filter((project) => project.status === item.value).length})`,
    })),
    { value: "all", label: `Todos (${projects.length})` },
  ];

  return (
    <>
      <Head>
        <title>Projetos | Noma</title>
      </Head>
      <ListHeader
        title="Projetos"
        description="Clientes com projetos ativos e o andamento de cada um, etapa por etapa."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => setTemplateOpen(true)}>
              <HiOutlineAdjustmentsHorizontal className="h-4 w-4" /> Etapas padrão
            </button>
            <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
              <HiOutlinePlus className="h-4 w-4" /> Criar projeto
            </button>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label="Projetos ativos" value={String(active.length)} hint={`${summary.clients} cliente${summary.clients === 1 ? "" : "s"}`} />
        <MetricCard label="Progresso médio" value={`${summary.average}%`} hint="dos projetos ativos" tone="sage" />
        <MetricCard
          label="Atrasados"
          value={String(summary.late)}
          hint={summary.late ? "prazo vencido" : "tudo no prazo"}
          tone={summary.late ? "burgundy" : "default"}
        />
        <MetricCard
          label="Concluídos"
          value={String(projects.filter((project) => project.status === "concluido").length)}
          hint="no total"
          tone="gold"
        />
      </div>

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
        <OwnerFilter value={ownerId} onChange={setOwnerId} module="projetos" />
      </FilterBar>

      {error ? <p className="mb-3 text-sm text-burgundy">{error}</p> : null}
      {isLoading ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <div className="skeleton h-44" />
          <div className="skeleton h-44" />
          <div className="skeleton h-44" />
        </div>
      ) : !visible.length ? (
        <div className="card p-8 text-center">
          <p className="text-sm font-semibold text-charcoal">Nenhum projeto aqui.</p>
          <p className="mt-1 text-sm text-charcoal/55">
            Crie um projeto do zero ou a partir de uma negociação ganha no CRM.
          </p>
          <button type="button" className="btn-primary mt-4" onClick={() => setCreateOpen(true)}>
            <HiOutlinePlus className="h-4 w-4" /> Criar projeto
          </button>
        </div>
      ) : grouped ? (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.name}>
              <div className="mb-2.5 flex items-center gap-3">
                <h2 className="min-w-0 truncate text-[14px] font-semibold text-charcoal">{group.name}</h2>
                <span className="text-xs text-charcoal/50">
                  {group.items.length} projeto{group.items.length === 1 ? "" : "s"}
                </span>
                <div className="ml-auto w-40 sm:w-56">
                  <ProgressBar percent={group.average} size="sm" />
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {group.items.map((project) => (
                  <ProjectCard key={project._id} project={project} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((project) => (
            <ProjectCard key={project._id} project={project} />
          ))}
        </div>
      )}

      <ProjectFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={(project) => {
          setCreateOpen(false);
          void router.push(`/projetos/${project._id}`);
        }}
      />
      <TemplateModal open={templateOpen} onClose={() => setTemplateOpen(false)} />
    </>
  );
}
