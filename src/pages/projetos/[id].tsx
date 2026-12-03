import { useCallback, useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  HiCheck,
  HiOutlineArrowTopRightOnSquare,
  HiOutlineCalendarDays,
  HiOutlinePencilSquare,
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlineXMark,
} from "react-icons/hi2";
import ProjectFormModal from "@/components/projects/ProjectFormModal";
import { PeopleAvatars, ProgressBar, StatusChip } from "@/components/projects/ProjectBits";
import { confirmDialog } from "@/components/ui/DialogHost";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import {
  PROJECT_STATUSES,
  projectsApi,
  type LinkableDoc,
  type LinkedDoc,
  type ProjectDetail,
  type ProjectPhase,
  type ProjectStatus,
  type ProjectTask,
} from "@/lib/projects";
import { resources } from "@/lib/resources";
import type { User } from "@/types";
import { formatCurrencyBRL, formatDateOnly, todayISO } from "@/utils/format";

type UserOption = { value: string; label: string };

function TaskRow({
  task,
  users,
  phases,
  onChange,
  onRemove,
}: {
  task: ProjectTask;
  users: UserOption[];
  phases: { _id: string; name: string }[];
  onChange: (patch: Partial<ProjectTask>) => void;
  onRemove: () => void;
}) {
  const late = !task.done && task.dueDate && task.dueDate < todayISO();
  return (
    <li className="group flex flex-col gap-2 rounded-xl px-2 py-2 transition hover:bg-beige sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <button
          type="button"
          aria-label={task.done ? "Reabrir demanda" : "Concluir demanda"}
          onClick={() => onChange({ done: !task.done })}
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${task.done ? "border-sage bg-sage text-white" : "border-charcoal/25 bg-surface hover:border-tan"}`}
        >
          {task.done ? <HiCheck className="h-3.5 w-3.5" /> : null}
        </button>
        <span className={`min-w-0 flex-1 text-[13px] ${task.done ? "text-charcoal/40 line-through" : "text-charcoal"}`}>{task.title}</span>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-7 sm:pl-0">
        <select
          className="input-search !w-36 !py-1 !text-xs"
          aria-label="Responsável"
          value={task.ownerId}
          onChange={(event) => onChange({ ownerId: event.target.value })}
        >
          {users.some((item) => item.value === task.ownerId) ? null : <option value={task.ownerId}>{task.ownerName || "—"}</option>}
          {users.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Prazo"
          className={`input-search !w-[8.5rem] !py-1 !text-xs ${late ? "!border-burgundy/40 !text-burgundy" : ""}`}
          value={task.dueDate}
          onChange={(event) => onChange({ dueDate: event.target.value })}
        />
        {phases.length > 1 || !task.phaseId ? (
          <select
            className="input-search !w-32 !py-1 !text-xs"
            aria-label="Etapa"
            value={task.phaseId || ""}
            onChange={(event) => onChange({ phaseId: event.target.value })}
          >
            <option value="">Sem etapa</option>
            {phases.map((phase) => (
              <option key={phase._id} value={phase._id}>
                {phase.name}
              </option>
            ))}
          </select>
        ) : null}
        <button type="button" className="btn-ghost !h-7 !w-7 hover:!text-burgundy" aria-label="Excluir demanda" onClick={onRemove}>
          <HiOutlineTrash className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
}

function AddTask({ users, defaultOwner, onAdd }: { users: UserOption[]; defaultOwner: string; onAdd: (payload: { title: string; ownerId: string; dueDate: string }) => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [ownerId, setOwnerId] = useState(defaultOwner);
  const [dueDate, setDueDate] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onAdd({ title: title.trim(), ownerId: ownerId || defaultOwner, dueDate });
      setTitle("");
      setDueDate("");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-2 flex flex-col gap-1.5 border-t border-charcoal/[0.06] pt-3 sm:flex-row sm:items-center">
      <input
        className="input-search min-w-0 flex-1 !py-1.5"
        placeholder="Nova demanda"
        aria-label="Nova demanda"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <div className="flex gap-1.5">
        <select className="input-search !w-36 !py-1.5 !text-xs" aria-label="Responsável da nova demanda" value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
          {users.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Prazo da nova demanda"
          className="input-search !w-[8.5rem] !py-1.5 !text-xs"
          value={dueDate}
          onChange={(event) => setDueDate(event.target.value)}
        />
        <button type="submit" className="btn-primary !px-2.5 !py-1.5" disabled={saving || !title.trim()} aria-label="Adicionar demanda">
          <HiOutlinePlus className="h-4 w-4" />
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
    <label className="flex items-center gap-1.5 text-xs text-charcoal/55" title="Etapa sem demandas: informe o andamento manualmente">
      % manual
      <input
        type="number"
        min={0}
        max={100}
        step={5}
        className="input-search !w-16 !px-2 !py-1 !text-xs"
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
  return (
    <div className="card-muted p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="label-caps">{label}</p>
        {doc && !picking ? (
          <div className="flex items-center gap-1">
            <button type="button" className="text-xs font-semibold text-tan hover:underline" onClick={() => setPicking(true)}>
              Trocar
            </button>
            <button type="button" className="btn-ghost !h-6 !w-6" aria-label={`Desvincular ${label.toLowerCase()}`} onClick={() => onLink("")}>
              <HiOutlineXMark className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}
      </div>
      {doc && !picking ? (
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-sm font-medium text-charcoal">{doc.title}</p>
          {canOpen ? (
            <Link href={href(doc._id)} className="btn-secondary shrink-0 !px-2.5 !py-1 !text-xs">
              Abrir <HiOutlineArrowTopRightOnSquare className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>
      ) : options === null ? (
        <p className="mt-1.5 text-xs text-charcoal/50">Carregando…</p>
      ) : options.length ? (
        <div className="mt-1.5">
          <Select
            value=""
            placeholder={`Vincular ${label.toLowerCase()} existente`}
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
      ) : (
        <p className="mt-1.5 text-xs text-charcoal/50">Nenhum documento disponível para vincular.</p>
      )}
    </div>
  );
}

export default function ProjectDetailPage() {
  const router = useRouter();
  const id = typeof router.query.id === "string" ? router.query.id : "";
  const { user, can } = useAuth();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [editOpen, setEditOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [proposals, setProposals] = useState<LinkableDoc[] | null>(null);
  const [briefings, setBriefings] = useState<LinkableDoc[] | null>(null);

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
  }, []);

  const userOptions = useMemo(() => users.map((item) => ({ value: item._id, label: item.name })), [users]);
  const phaseList = useMemo(() => (project?.phases || []).map((phase) => ({ _id: phase._id, name: phase.name })), [project?.phases]);

  /** Documentos da mesma negociação primeiro. */
  const sortByLead = useCallback(
    (list: LinkableDoc[] | null) => (list && project?.leadId ? [...list].sort((a, b) => Number(b.leadId === project.leadId) - Number(a.leadId === project.leadId)) : list),
    [project?.leadId],
  );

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

  async function run(action: () => Promise<unknown>, fallback: string) {
    setNotice("");
    try {
      await action();
      await reload();
    } catch (err) {
      setNotice(apiError(err, fallback));
    }
  }

  const update = (payload: Parameters<typeof projectsApi.update>[1]) =>
    run(async () => setProject(await projectsApi.update(project._id, payload)), "Não foi possível salvar o projeto.");

  function savePhases(phases: ProjectPhase[]) {
    void update({ phases });
  }

  function updateTask(task: ProjectTask, patch: Partial<ProjectTask>) {
    // Mostra na hora; o progresso volta recalculado do servidor.
    setProject((current) => (current ? { ...current, tasks: current.tasks.map((item) => (item._id === task._id ? { ...item, ...patch } : item)) } : current));
    void run(
      () =>
        projectsApi.updateTask(project!._id, task._id, {
          ...(patch.done !== undefined ? { done: patch.done } : {}),
          ...(patch.ownerId !== undefined ? { ownerId: patch.ownerId } : {}),
          ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate } : {}),
          ...(patch.phaseId !== undefined ? { phaseId: patch.phaseId } : {}),
        }),
      "Não foi possível atualizar a demanda.",
    );
  }

  async function removeTask(task: ProjectTask) {
    if (!(await confirmDialog({ title: `Excluir a demanda "${task.title}"?`, confirmLabel: "Excluir", danger: true }))) return;
    void run(() => projectsApi.removeTask(project!._id, task._id), "Não foi possível excluir a demanda.");
  }

  async function removeProject() {
    if (
      !(await confirmDialog({
        title: `Excluir o projeto "${project!.name}"?`,
        message: "As demandas continuam nas Atividades, sem projeto.",
        confirmLabel: "Excluir",
        danger: true,
      }))
    )
      return;
    try {
      await projectsApi.remove(project!._id);
      void router.push("/projetos");
    } catch (err) {
      setNotice(apiError(err, "Não foi possível excluir o projeto."));
    }
  }

  const orphanTasks = project.tasks.filter((task) => !task.phaseId || !project.phases.some((phase) => phase._id === task.phaseId));
  const defaultOwner = user?._id || project.ownerId;

  return (
    <>
      <Head>
        <title>{`${project.name} | Projetos | Noma`}</title>
      </Head>

      <div className="mb-6">
        <Link href="/projetos" className="text-sm font-semibold text-tan hover:underline">
          ← Projetos
        </Link>
        <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1 className="text-3xl font-semibold tracking-tight text-charcoal">{project.name}</h1>
            <p className="mt-1 text-sm text-charcoal/60">
              {project.companyId ? (
                <Link href={`/empresas/${project.companyId}`} className="font-medium text-tan hover:underline">
                  {project.clientName}
                </Link>
              ) : project.contactId ? (
                <Link href={`/contatos/${project.contactId}`} className="font-medium text-tan hover:underline">
                  {project.clientName}
                </Link>
              ) : (
                project.clientName || "Sem cliente"
              )}
              {project.lead ? (
                <>
                  {" · "}
                  <Link href={`/crm/${project.lead._id}`} className="hover:underline">
                    Negociação: {project.lead.name}
                  </Link>
                </>
              ) : null}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <StatusChip status={project.status} />
              {project.late ? <span className="chip bg-burgundy/[0.08] text-burgundy">Atrasado</span> : null}
              <span className="chip bg-charcoal/[0.06] text-charcoal/60">
                <HiOutlineCalendarDays className="h-3.5 w-3.5" />
                {project.dueDate ? `Entrega ${formatDateOnly(project.dueDate)}` : "Sem prazo"}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-44">
              <Select value={project.status} onChange={(value) => void update({ status: value as ProjectStatus })} options={PROJECT_STATUSES} />
            </div>
            <button type="button" className="btn-secondary" onClick={() => setEditOpen(true)}>
              <HiOutlinePencilSquare className="h-4 w-4" /> Editar
            </button>
            <button type="button" className="btn-secondary hover:!text-burgundy" onClick={() => void removeProject()} aria-label="Excluir projeto">
              <HiOutlineTrash className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {notice ? <p className="mb-4 rounded-lg border border-burgundy/20 bg-burgundy/[0.06] px-4 py-3 text-sm text-burgundy">{notice}</p> : null}

      <section className="card mb-5 p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="label-caps">Progresso do projeto</p>
            <p className="mt-1 text-xs text-charcoal/55">
              {project.progress.tasksDone} de {project.progress.tasksTotal} demanda{project.progress.tasksTotal === 1 ? "" : "s"} concluída
              {project.progress.tasksTotal === 1 ? "" : "s"} · média das etapas pelo peso
            </p>
          </div>
        </div>
        <ProgressBar percent={project.progress.percent} late={project.late} size="lg" />
        {project.phases.length ? (
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {project.phases.map((phase, index) => {
              const item = project.progress.phases.find((entry) => entry.phaseId === phase._id);
              return (
                <a key={phase._id} href={`#etapa-${phase._id}`} className="card-muted block p-3 transition hover:bg-beige/70">
                  <p className="truncate text-xs font-semibold text-charcoal">
                    {index + 1}. {phase.name}
                  </p>
                  <div className="mt-2">
                    <ProgressBar percent={item?.percent || 0} size="sm" />
                  </div>
                </a>
              );
            })}
          </div>
        ) : null}
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {project.phases.map((phase, index) => {
            const item = project.progress.phases.find((entry) => entry.phaseId === phase._id);
            const tasks = project.tasks.filter((task) => task.phaseId === phase._id);
            return (
              <section key={phase._id} id={`etapa-${phase._id}`} className="card scroll-mt-24 p-4 sm:p-5">
                <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-tan/10 text-xs font-semibold text-tan">{index + 1}</span>
                  <h2 className="min-w-0 flex-1 text-[15px] font-semibold text-charcoal">{phase.name}</h2>
                  <span className="text-xs text-charcoal/45">peso {phase.weight}</span>
                  {item?.manual ? (
                    <ManualPercent
                      value={phase.manualProgress}
                      onSave={(value) => savePhases(project.phases.map((entry) => (entry._id === phase._id ? { ...entry, manualProgress: value } : entry)))}
                    />
                  ) : (
                    <span className="text-xs text-charcoal/55">
                      {item?.done || 0}/{item?.total || 0}
                    </span>
                  )}
                </div>
                <ProgressBar percent={item?.percent || 0} size="sm" />
                {tasks.length ? (
                  <ul className="-mx-2 mt-3 space-y-0.5">
                    {tasks.map((task) => (
                      <TaskRow
                        key={task._id}
                        task={task}
                        users={userOptions}
                        phases={phaseList}
                        onChange={(patch) => updateTask(task, patch)}
                        onRemove={() => void removeTask(task)}
                      />
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-xs text-charcoal/45">Sem demandas nesta etapa. O andamento usa o % manual.</p>
                )}
                <AddTask
                  users={userOptions}
                  defaultOwner={defaultOwner}
                  onAdd={(payload) => run(() => projectsApi.addTask(project._id, { ...payload, phaseId: phase._id }), "Não foi possível criar a demanda.")}
                />
              </section>
            );
          })}

          {orphanTasks.length || !project.phases.length ? (
            <section className="card p-4 sm:p-5">
              <h2 className="mb-1 text-[15px] font-semibold text-charcoal">{project.phases.length ? "Demandas sem etapa" : "Demandas"}</h2>
              {project.phases.length ? <p className="text-xs text-charcoal/50">Não entram no % do projeto até ganharem uma etapa.</p> : null}
              {orphanTasks.length ? (
                <ul className="-mx-2 mt-3 space-y-0.5">
                  {orphanTasks.map((task) => (
                    <TaskRow
                      key={task._id}
                      task={task}
                      users={userOptions}
                      phases={phaseList}
                      onChange={(patch) => updateTask(task, patch)}
                      onRemove={() => void removeTask(task)}
                    />
                  ))}
                </ul>
              ) : null}
              {!project.phases.length ? (
                <AddTask
                  users={userOptions}
                  defaultOwner={defaultOwner}
                  onAdd={(payload) => run(() => projectsApi.addTask(project._id, payload), "Não foi possível criar a demanda.")}
                />
              ) : null}
            </section>
          ) : null}
        </div>

        <aside className="space-y-4">
          <section className="card p-4 sm:p-5">
            <p className="label-caps mb-3">Equipe</p>
            <PeopleAvatars
              ownerName={project.ownerName}
              ownerAvatar={project.ownerAvatar}
              supervisorName={project.supervisorName}
              supervisorAvatar={project.supervisorAvatar}
            />
            <label className="mt-4 block">
              <span className="mb-1.5 block text-[13px] font-semibold text-charcoal">Supervisão</span>
              <Select
                value={project.supervisorId || ""}
                placeholder="Sem supervisão"
                onChange={(value) => void update({ supervisorId: value })}
                options={[{ value: "", label: "Sem supervisão" }, ...userOptions]}
              />
            </label>
            <dl className="mt-4 divide-y divide-charcoal/[0.06] text-sm">
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-charcoal/55">Início</dt>
                <dd className="font-medium text-charcoal">{formatDateOnly(project.startDate) || "—"}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-charcoal/55">Entrega</dt>
                <dd className={`font-medium ${project.late ? "text-burgundy" : "text-charcoal"}`}>{formatDateOnly(project.dueDate) || "—"}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-charcoal/55">Valor</dt>
                <dd data-money className="font-medium text-charcoal">
                  {project.value ? formatCurrencyBRL(project.value) : "—"}
                </dd>
              </div>
            </dl>
          </section>

          <section className="card space-y-2.5 p-4 sm:p-5">
            <p className="label-caps mb-1">Documentos</p>
            <DocumentLink
              label="Proposta"
              doc={project.proposal}
              href={(docId) => `/propostas?id=${docId}`}
              options={sortByLead(proposals)}
              canOpen={can("propostas")}
              onLink={(docId) => void update({ proposalId: docId })}
            />
            <DocumentLink
              label="Briefing"
              doc={project.briefing}
              href={(docId) => `/briefing?id=${docId}`}
              options={sortByLead(briefings)}
              canOpen={can("briefing")}
              onLink={(docId) => void update({ briefingId: docId })}
            />
          </section>

          <section className="card p-4 sm:p-5">
            <p className="label-caps mb-2">Anotações</p>
            <textarea
              className="input-search min-h-[140px] resize-y"
              placeholder="Combinados, links de material, observações da produção…"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              onBlur={() => {
                if (notes !== project.notes) void update({ notes });
              }}
            />
            <p className="mt-1 text-[11px] text-charcoal/45">Salva ao sair do campo.</p>
          </section>
        </aside>
      </div>

      <ProjectFormModal
        open={editOpen}
        project={project}
        onClose={() => setEditOpen(false)}
        onSaved={(saved) => {
          setEditOpen(false);
          setProject(saved as ProjectDetail);
          setNotes(saved.notes);
        }}
      />
    </>
  );
}
