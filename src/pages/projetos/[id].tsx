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
import { PeopleAvatars, ProgressBar, ProjectKindBadge, StatusChip } from "@/components/projects/ProjectBits";
import { AvatarStack, TaskIndicators, taskPeople } from "@/components/tasks/TaskBits";
import TaskDetailModal from "@/components/tasks/TaskDetailModal";
import { confirmDialog } from "@/components/ui/DialogHost";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import {
  PROJECT_STATUSES,
  durationLabel,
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

function TaskCard({
  task,
  dragging,
  onToggle,
  onOpen,
  onRemove,
  onDragStart,
  onDragEnd,
}: {
  task: ProjectTask;
  dragging: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onRemove: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const today = todayISO();
  const late = !task.done && task.dueDate && task.dueDate < today;
  return (
    <li
      draggable
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", task._id);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget) onOpen();
      }}
      tabIndex={0}
      aria-label={`Abrir demanda ${task.title}`}
      className={`group cursor-pointer rounded-xl border border-charcoal/[0.07] bg-surface p-3 shadow-sm transition active:cursor-grabbing ${dragging ? "opacity-40" : "hover:border-tan/30 hover:shadow-lift"}`}
    >
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          aria-label={task.done ? "Reabrir demanda" : "Concluir demanda"}
          onClick={(event) => {
            event.stopPropagation();
            onToggle();
          }}
          className={`mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border transition ${task.done ? "border-sage bg-sage text-white" : "border-charcoal/25 bg-surface hover:border-tan"}`}
        >
          {task.done ? <HiCheck className="h-3 w-3" /> : null}
        </button>
        <p className={`min-w-0 flex-1 break-words text-[13px] font-medium leading-snug ${task.done ? "text-charcoal/40 line-through" : "text-charcoal"}`}>{task.title}</p>
        <button
          type="button"
          className="-mr-1 -mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-charcoal/35 opacity-0 transition hover:bg-burgundy/[0.08] hover:text-burgundy focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
          aria-label="Excluir demanda"
          onClick={(event) => {
            event.stopPropagation();
            onRemove();
          }}
        >
          <HiOutlineTrash className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="mt-2.5 flex min-h-[22px] items-center gap-2 pl-[28px]">
        {task.dueDate ? (
          <span
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${task.done ? "bg-sage/[0.12] text-sage" : late ? "bg-burgundy/[0.08] text-burgundy" : task.dueDate === today ? "bg-gold/10 text-gold" : "bg-charcoal/[0.05] text-charcoal/60"}`}
          >
            <HiOutlineCalendarDays className="h-3 w-3" />
            {formatDateOnly(task.dueDate).slice(0, 5)}
            {task.time ? ` ${task.time}` : ""}
          </span>
        ) : null}
        <TaskIndicators task={task} />
        <span className="ml-auto">
          <AvatarStack people={taskPeople(task)} size={22} />
        </span>
      </div>
    </li>
  );
}

/** Campo no pé da coluna: escreve e Enter. Responsável e prazo se ajustam no cartão. */
function ColumnAdd({ onAdd }: { onAdd: (title: string) => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onAdd(title.trim());
      setTitle("");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-2 flex items-center gap-1.5">
      <input
        className="input-search min-w-0 flex-1 !border-transparent !bg-surface/70 !py-1.5 focus:!border-tan focus:!bg-surface"
        placeholder="+ Nova demanda"
        aria-label="Nova demanda"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      {title.trim() ? (
        <button type="submit" className="btn-primary !px-2.5 !py-1.5" disabled={saving} aria-label="Adicionar demanda">
          <HiOutlinePlus className="h-4 w-4" />
        </button>
      ) : null}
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
  // Arrastar demandas entre as colunas (etapas). "" = coluna "Sem etapa".
  const [dragId, setDragId] = useState("");
  const [dropPhase, setDropPhase] = useState<string | null>(null);
  // Demanda aberta no painel (estilo Trello). ?demanda=<id> abre direto (links dos avisos).
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);

  useEffect(() => {
    if (!router.isReady || typeof router.query.demanda !== "string") return;
    setOpenTaskId(router.query.demanda);
    void router.replace({ pathname: router.pathname, query: { id: router.query.id } }, undefined, { shallow: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.demanda]);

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
              <ProjectKindBadge project={project} showEnd />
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
          <p className="hidden text-[11.5px] text-charcoal/45 md:block">Arraste as demandas entre as etapas.</p>
        </div>
        <ProgressBar percent={project.progress.percent} late={project.late} size="lg" />
      </section>

      <section aria-label="Etapas do projeto" className="mb-6">
        <div className="-mx-3 snap-x snap-mandatory overflow-x-auto px-3 pb-3 sm:-mx-6 sm:snap-none sm:px-6 lg:-mx-7 lg:px-7">
          <div className="flex items-start gap-3">
            {[
              ...project.phases.map((phase, index) => ({ key: phase._id, phase, index })),
              ...(orphanTasks.length || !project.phases.length ? [{ key: "", phase: null, index: -1 }] : []),
            ].map(({ key, phase, index }) => {
              const item = phase ? project.progress.phases.find((entry) => entry.phaseId === phase._id) : undefined;
              const tasks = phase ? project.tasks.filter((task) => task.phaseId === phase._id) : orphanTasks;
              const dragged = dragId ? project.tasks.find((task) => task._id === dragId) : undefined;
              const canDrop = Boolean(dragged) && (dragged!.phaseId || "") !== key && !(key === "" && !project.phases.some((entry) => entry._id === dragged!.phaseId));
              const over = canDrop && dropPhase === key;
              return (
                <div
                  key={key || "sem-etapa"}
                  id={phase ? `etapa-${phase._id}` : undefined}
                  onDragOver={(event) => {
                    if (!canDrop) return;
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    if (dropPhase !== key) setDropPhase(key);
                  }}
                  onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropPhase((current) => (current === key ? null : current));
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (dragged && canDrop) updateTask(dragged, { phaseId: key });
                    setDragId("");
                    setDropPhase(null);
                  }}
                  className={`flex w-[min(86vw,300px)] shrink-0 snap-start flex-col rounded-2xl p-2.5 transition sm:w-[300px] ${over ? "bg-tan/[0.08] ring-2 ring-tan/40" : "bg-beige"}`}
                >
                  <header className="px-1.5 pb-2.5 pt-1">
                    <div className="flex items-center gap-2">
                      {phase ? (
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-surface text-[11px] font-semibold text-tan">{index + 1}</span>
                      ) : null}
                      <h2 className="min-w-0 flex-1 truncate text-[14px] font-semibold text-charcoal">{phase ? phase.name : project.phases.length ? "Sem etapa" : "Demandas"}</h2>
                      {phase ? <span className="text-[15px] font-semibold tabular-nums text-charcoal">{item?.percent || 0}%</span> : null}
                    </div>
                    {phase ? (
                      <>
                        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11.5px] text-charcoal/50">
                          <span>peso {phase.weight}</span>
                          {item?.manual ? (
                            <ManualPercent
                              value={phase.manualProgress}
                              onSave={(value) => savePhases(project.phases.map((entry) => (entry._id === phase._id ? { ...entry, manualProgress: value } : entry)))}
                            />
                          ) : (
                            <span>
                              {item?.done || 0}/{item?.total || 0} concluídas
                            </span>
                          )}
                        </div>
                        <div className="mt-2">
                          <ProgressBar percent={item?.percent || 0} size="sm" />
                        </div>
                      </>
                    ) : project.phases.length ? (
                      <p className="mt-1 text-[11.5px] text-charcoal/50">Não entram no % até ganharem uma etapa.</p>
                    ) : null}
                  </header>

                  <ul className="flex min-h-[56px] flex-col gap-2">
                    {tasks.map((task) => (
                      <TaskCard
                        key={task._id}
                        task={task}
                        dragging={dragId === task._id}
                        onToggle={() => updateTask(task, { done: !task.done })}
                        onOpen={() => setOpenTaskId(task._id)}
                        onRemove={() => void removeTask(task)}
                        onDragStart={() => setDragId(task._id)}
                        onDragEnd={() => {
                          setDragId("");
                          setDropPhase(null);
                        }}
                      />
                    ))}
                    {!tasks.length ? (
                      <li className="rounded-xl border border-dashed border-charcoal/[0.12] px-3 py-4 text-center text-[11.5px] text-charcoal/45">
                        {phase ? "Sem demandas. O andamento usa o % manual." : "Arraste uma demanda para cá."}
                      </li>
                    ) : null}
                  </ul>

                  {phase || !project.phases.length ? (
                    <ColumnAdd
                      onAdd={(title) =>
                        run(
                          () => projectsApi.addTask(project._id, { title, ownerId: defaultOwner, dueDate: "", ...(phase ? { phaseId: phase._id } : {}) }),
                          "Não foi possível criar a demanda.",
                        )
                      }
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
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
              <dt className="text-charcoal/55">Tipo</dt>
              <dd className="font-medium text-charcoal">{project.kind === "recorrente" ? "Recorrente" : "Único (avulso)"}</dd>
            </div>
            <div className="flex justify-between gap-3 py-2">
              <dt className="text-charcoal/55">{project.kind === "recorrente" ? "Duração do contrato" : "Duração"}</dt>
              <dd className="font-medium text-charcoal">{durationLabel(project.durationValue, project.durationUnit) || "—"}</dd>
            </div>
            {project.endDate ? (
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-charcoal/55">{project.kind === "recorrente" ? "Fim do contrato" : "Término previsto"}</dt>
                <dd className="font-medium text-charcoal">{formatDateOnly(project.endDate)}</dd>
              </div>
            ) : null}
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
      </div>

      <TaskDetailModal
        taskId={openTaskId}
        initial={openTaskId ? project.tasks.find((task) => task._id === openTaskId) || null : null}
        onClose={() => setOpenTaskId(null)}
        onChanged={(saved) => {
          setProject((current) => (current ? { ...current, tasks: current.tasks.map((item) => (item._id === saved._id ? { ...item, ...saved } : item)) } : current));
          void reload();
        }}
        onDeleted={() => void reload()}
      />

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
