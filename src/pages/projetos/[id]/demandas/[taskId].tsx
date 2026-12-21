import { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineArrowTopRightOnSquare, HiOutlineChatBubbleLeftRight, HiOutlinePlus, HiOutlineTrash, HiOutlineXMark } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import DemandDocuments from "@/components/projects/DemandDocuments";
import { DEMAND_TITLE_HINT, DifficultyStars } from "@/components/projects/DemandModal";
import FilesPanel from "@/components/projects/FilesPanel";
import TaskLabels from "@/components/projects/TaskLabels";
import { confirmDialog } from "@/components/ui/DialogHost";
import TaskSteps from "@/components/tasks/TaskSteps";
import DateInput from "@/components/ui/DateInput";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { useDemandTime } from "@/lib/demandTime";
import { apiError } from "@/lib/errors";
import { finishPayload } from "@/components/projects/FinishDialog";
import { ALL_SECTIONS, projectsApi, type ProjectDetail, type ProjectTask } from "@/lib/projects";
import { resources } from "@/lib/resources";
import { tasksApi, type TaskPayload } from "@/lib/tasks";
import { formatDuration } from "@/lib/time";
import type { Task, TaskPerson, User } from "@/types";
import { formatDateOnly, formatDateTime, todayISO } from "@/utils/format";

type ProjectWithTeam = ProjectDetail & { memberIds?: string[] };

interface Draft {
  title: string;
  deliveryType: string;
  format: string;
  dueDate: string;
  materialsUrl: string;
  referenceUrl: string;
  customFields: { label: string; value: string }[];
  phaseId: string;
  ownerId: string;
  assigneeIds: string[];
  adjustmentRounds: number;
  done: boolean;
  notes: string;
  useStandardCard: boolean;
  clientName: string;
  editStartDate: string;
  difficulty: number;
  videosUrl: string;
  scriptUrl: string;
  briefingUrl: string;
  finalUrl: string;
}

function draftFrom(task: Task): Draft {
  return {
    title: task.title,
    deliveryType: task.deliveryType || "",
    format: task.format || "",
    dueDate: task.dueDate || "",
    materialsUrl: task.materialsUrl || "",
    referenceUrl: task.referenceUrl || "",
    customFields: (task.customFields || []).map((field) => ({ ...field })),
    phaseId: task.phaseId || "",
    ownerId: task.ownerId,
    assigneeIds: (task.assigneeIds || []).filter((id) => id !== task.ownerId),
    adjustmentRounds: task.adjustmentRounds || 0,
    done: task.done,
    notes: task.notes || "",
    useStandardCard: task.useStandardCard !== false,
    clientName: task.clientName || "",
    editStartDate: task.editStartDate || "",
    difficulty: task.difficulty || 0,
    videosUrl: task.videosUrl || "",
    scriptUrl: task.scriptUrl || "",
    briefingUrl: task.briefingUrl || "",
    finalUrl: task.finalUrl || "",
  };
}

function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[12px] text-charcoal/55">{label}</span>
      {children}
    </label>
  );
}

function SummaryRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-charcoal/[0.06] py-2.5 text-[13px] last:border-b-0">
      <dt className="text-charcoal/50">{label}</dt>
      <dd className="min-w-0 truncate text-right font-semibold text-charcoal">{children}</dd>
    </div>
  );
}

function relativeTime(at: string) {
  const minutes = Math.round((Date.now() - new Date(at).getTime()) / 60000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours}h`;
  return formatDateTime(at);
}

/** Informações da demanda (página inteira): dados do cartão, etapa, responsáveis, anexos e comentários. */
export default function DemandPage() {
  const router = useRouter();
  const projectId = typeof router.query.id === "string" ? router.query.id : "";
  const taskId = typeof router.query.taskId === "string" ? router.query.taskId : "";
  const { user, isAdmin, seesAll } = useAuth();
  // Data de criação: só para gestão e administração.
  const manager = isAdmin || seesAll("projetos");
  const [project, setProject] = useState<ProjectWithTeam | null>(null);
  const [task, setTask] = useState<Task | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [addingPerson, setAddingPerson] = useState(false);
  const time = useDemandTime(taskId);
  const backHref = `/projetos/${projectId}?demanda=${taskId}`;

  useEffect(() => {
    if (!projectId || !taskId) return;
    let alive = true;
    Promise.all([projectsApi.get(projectId), tasksApi.get(taskId)])
      .then(([projectData, taskData]) => {
        if (!alive) return;
        if (taskData.projectId && taskData.projectId !== projectId) {
          setError("Esta demanda não pertence a este projeto.");
          return;
        }
        setProject(projectData);
        setTask(taskData);
        setDraft(draftFrom(taskData));
      })
      .catch((err) => alive && setError(apiError(err, "Demanda não encontrada.")));
    return () => {
      alive = false;
    };
  }, [projectId, taskId]);

  useEffect(() => {
    resources.users
      .list()
      .then((list) => setUsers(list.filter((item) => item.isActive !== false)))
      .catch(() => setUsers([]));
  }, []);

  /** Pessoas sugeridas: equipe do projeto e quem já está na demanda. */
  const people = useMemo(() => {
    if (!project || !task) return [];
    const byId = new Map<string, TaskPerson>(users.map((item) => [item._id, { _id: item._id, name: item.name, avatarUrl: item.avatarUrl }]));
    const fromTask: TaskPerson[] = [
      { _id: task.ownerId, name: task.ownerName || "", avatarUrl: task.ownerAvatar },
      ...(task.assignees || []),
    ];
    for (const person of fromTask) if (!byId.has(person._id)) byId.set(person._id, person);
    const ids = [project.ownerId, project.supervisorId, ...(project.memberIds || []), ...fromTask.map((p) => p._id), ...(draft ? [draft.ownerId, ...draft.assigneeIds] : [])].filter(
      (id): id is string => Boolean(id),
    );
    return [...new Set(ids)].map((id) => byId.get(id)).filter((person): person is TaskPerson => Boolean(person));
  }, [project, task, users, draft]);

  if (error) {
    return (
      <div className="card p-6">
        <p className="text-sm text-burgundy">{error}</p>
        <Link href={projectId ? `/projetos/${projectId}` : "/projetos"} className="btn-secondary mt-4">
          ← Voltar ao projeto
        </Link>
      </div>
    );
  }
  if (!project || !task || !draft) return <div className="skeleton h-96" />;

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => (current ? { ...current, [key]: value } : current));
  const selected = [draft.ownerId, ...draft.assigneeIds];
  const phaseName = project.phases.find((phase) => phase._id === draft.phaseId)?.name || "Sem etapa";
  const ownerName = people.find((person) => person._id === draft.ownerId)?.name || "—";
  const late = !draft.done && draft.dueDate && draft.dueDate < todayISO();
  const situation = draft.done
    ? "Concluída"
    : late
      ? "Atrasada"
      : task.status === "doing" || (time?.totalSec || 0) > 0
        ? "Em andamento"
        : "A fazer";

  function togglePerson(personId: string) {
    setDraft((current) => {
      if (!current) return current;
      const all = [current.ownerId, ...current.assigneeIds];
      if (!all.includes(personId)) return { ...current, assigneeIds: [...current.assigneeIds, personId] };
      if (all.length === 1) return current; // sempre há um responsável
      const rest = all.filter((id) => id !== personId);
      return { ...current, ownerId: rest[0], assigneeIds: rest.slice(1) };
    });
  }

  function makeMain(personId: string) {
    setDraft((current) => {
      if (!current) return current;
      const all = [current.ownerId, ...current.assigneeIds];
      return { ...current, ownerId: personId, assigneeIds: all.filter((id) => id !== personId) };
    });
  }

  async function save() {
    if (!draft!.title.trim()) {
      setNotice("Informe o título da demanda.");
      return;
    }
    // Concluiu agora: pergunta para qual etapa vai (se o quadro não tem um destino fixo).
    const finish = draft!.done && !task!.done ? await finishPayload({ projectId, taskId: task!._id, phases: project!.phases, phaseId: draft!.phaseId, finish: project!.finishPhaseId }) : undefined;
    if (finish === null) return;
    setSaving(true);
    setNotice("");
    const payload: TaskPayload = {
      ...draft!,
      ...finish,
      title: draft!.title.trim(),
      customFields: draft!.customFields.filter((field) => field.label.trim()),
    };
    try {
      await tasksApi.update(task!._id, payload);
      void router.push(backHref);
    } catch (err) {
      setNotice(apiError(err, "Não foi possível salvar a demanda."));
      setSaving(false);
    }
  }

  async function remove() {
    if (!(await confirmDialog({ title: `Excluir a demanda "${task!.title}"?`, confirmLabel: "Excluir", danger: true }))) return;
    try {
      await tasksApi.remove(task!._id);
      void router.push(`/projetos/${projectId}`);
    } catch (err) {
      setNotice(apiError(err, "Não foi possível excluir a demanda."));
    }
  }

  async function sendComment(event: React.FormEvent) {
    event.preventDefault();
    if (!comment.trim()) return;
    setSending(true);
    try {
      const saved = await tasksApi.addComment(task!._id, comment.trim());
      setTask((current) => (current ? { ...current, comments: saved.comments } : current));
      setComment("");
    } catch (err) {
      setNotice(apiError(err, "Não foi possível comentar."));
    } finally {
      setSending(false);
    }
  }

  async function removeComment(commentId: string) {
    try {
      const saved = await tasksApi.removeComment(task!._id, commentId);
      setTask((current) => (current ? { ...current, comments: saved.comments } : current));
    } catch (err) {
      setNotice(apiError(err, "Não foi possível apagar o comentário."));
    }
  }

  const comments = [...(task.comments || [])].reverse();
  // O que a pessoa vê neste projeto (Equipe → "O que vê"); sem a informação, tudo.
  const sections = project.access?.sections || ALL_SECTIONS;
  // Etapas: equipe do projeto primeiro, depois os demais usuários.
  const stepPeople = [...people, ...users.filter((item) => !people.some((person) => person._id === item._id)).map((item) => ({ _id: item._id, name: item.name, avatarUrl: item.avatarUrl }))];
  const otherUsers = users.filter((item) => !people.some((person) => person._id === item._id)).map((item) => ({ value: item._id, label: item.name }));

  return (
    <>
      <Head>
        <title>{`${task.title} | ${project.name} | Noma`}</title>
      </Head>

      <div className="mb-6">
        <Link href={backHref} className="text-sm font-semibold text-tan hover:underline">
          ← Voltar ao projeto
        </Link>
        <p className="mt-3 text-[12px] text-charcoal/50">Informações da demanda · {project.name}</p>
        <h1 className="mt-0.5 break-words text-3xl font-semibold tracking-tight text-charcoal">{draft.title || task.title}</h1>
        <TaskLabels
          className="mt-2"
          projectId={project._id}
          taskId={task._id}
          labels={(task as ProjectTask).labelIds}
          onChange={(labelIds) => setTask((current) => (current ? ({ ...current, labelIds } as Task) : current))}
        />
      </div>

      {notice ? <p className="mb-4 rounded-lg border border-burgundy/20 bg-burgundy/[0.06] px-4 py-3 text-sm text-burgundy">{notice}</p> : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <section className="panel-glass p-5 sm:p-6">
            <p className="label-caps mb-4">Dados da demanda</p>

            <button
              type="button"
              role="switch"
              aria-checked={draft.useStandardCard}
              onClick={() => set("useStandardCard", !draft.useStandardCard)}
              className="card-muted flex w-full items-center justify-between gap-4 p-4 text-left"
            >
              <span>
                <span className="block text-sm font-semibold text-charcoal">Usar cartão padrão de demanda</span>
                <span className="mt-0.5 block text-[12px] text-charcoal/55">
                  Campos fixos: título, cliente, tipo, formato, prazo, link e materiais. Você ainda pode adicionar dados.
                </span>
              </span>
              <span className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ${draft.useStandardCard ? "bg-tan" : "bg-charcoal/20"}`}>
                <span className={`absolute h-5 w-5 rounded-full bg-surface shadow transition ${draft.useStandardCard ? "left-6" : "left-1"}`} />
              </span>
            </button>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Título">
                <input className="input-search" value={draft.title} placeholder="PX.MÊS - Vídeo N - Cliente" onChange={(event) => set("title", event.target.value)} />
                <span className="mt-1 block text-[11px] text-charcoal/40">{DEMAND_TITLE_HINT}</span>
              </Field>
              {draft.useStandardCard ? (
                <>
                  <Field label="Cliente">
                    <input className="input-search" placeholder={project.clientName || "Cliente"} value={draft.clientName} onChange={(event) => set("clientName", event.target.value)} />
                  </Field>
                  <Field label="Tipo de entrega">
                    <input className="input-search" placeholder="Reels, vídeo institucional, carrossel…" value={draft.deliveryType} onChange={(event) => set("deliveryType", event.target.value)} />
                  </Field>
                  <Field label="Formato e duração">
                    <input className="input-search" placeholder="9:16 · 30s" value={draft.format} onChange={(event) => set("format", event.target.value)} />
                  </Field>
                  <Field label="Entrou na ilha de edição">
                    <DateInput className="input-search" value={draft.editStartDate} onChange={(value) => set("editStartDate", value)} />
                  </Field>
                  <Field label="Prazo de entrega">
                    <DateInput className="input-search" value={draft.dueDate} onChange={(value) => set("dueDate", value)} />
                  </Field>
                  <Field label="Vídeos para edição (link)">
                    <input className="input-search" placeholder="Link do Drive" value={draft.videosUrl} onChange={(event) => set("videosUrl", event.target.value)} />
                  </Field>
                  <Field label="Roteiro (link)">
                    <input className="input-search" placeholder="Link do roteiro" value={draft.scriptUrl} onChange={(event) => set("scriptUrl", event.target.value)} />
                  </Field>
                  <Field label="Briefing (link)">
                    <input className="input-search" placeholder="Link do briefing" value={draft.briefingUrl} onChange={(event) => set("briefingUrl", event.target.value)} />
                  </Field>
                  <Field label="Vídeo final (link)">
                    <input className="input-search" placeholder="Link da entrega final" value={draft.finalUrl} onChange={(event) => set("finalUrl", event.target.value)} />
                  </Field>
                  <Field label="Referências (link)">
                    <input className="input-search" placeholder="Referências" value={draft.referenceUrl} onChange={(event) => set("referenceUrl", event.target.value)} />
                  </Field>
                  <div>
                    <span className="mb-1.5 block text-[12px] text-charcoal/55">Dificuldade</span>
                    <DifficultyStars value={draft.difficulty} onChange={(value) => set("difficulty", value)} />
                  </div>
                </>
              ) : (
                <Field label="Prazo de entrega">
                  <DateInput className="input-search" value={draft.dueDate} onChange={(value) => set("dueDate", value)} />
                </Field>
              )}
            </div>

            <div className="mt-6">
              <p className="mb-2 text-[12px] text-charcoal/55">Campos adicionados</p>
              <div className="space-y-3">
                {draft.customFields.map((field, index) => (
                  <div key={index} className="flex items-end gap-2">
                    <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-[200px_1fr]">
                      <input
                        className="input-search !text-[12px] font-semibold"
                        placeholder="Nome do dado"
                        aria-label="Nome do dado"
                        value={field.label}
                        onChange={(event) => set("customFields", draft.customFields.map((item, i) => (i === index ? { ...item, label: event.target.value } : item)))}
                      />
                      <input
                        className="input-search"
                        placeholder="Preencher"
                        aria-label={field.label || "Valor"}
                        value={field.value}
                        onChange={(event) => set("customFields", draft.customFields.map((item, i) => (i === index ? { ...item, value: event.target.value } : item)))}
                      />
                    </div>
                    {/^https?:\/\/\S+$/i.test(field.value.trim()) ? (
                      <a
                        href={field.value.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-ghost shrink-0 text-tan"
                        aria-label={`Abrir ${field.label || "link"}`}
                        title={`Abrir ${field.label || "link"}`}
                      >
                        <HiOutlineArrowTopRightOnSquare className="h-4 w-4" />
                      </a>
                    ) : null}
                    <button
                      type="button"
                      className="btn-ghost shrink-0"
                      aria-label={`Remover ${field.label || "dado"}`}
                      onClick={() => set("customFields", draft.customFields.filter((_, i) => i !== index))}
                    >
                      <HiOutlineXMark className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => set("customFields", [...draft.customFields, { label: "", value: "" }])}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-dashed border-charcoal/[0.18] px-4 py-2.5 text-[13px] text-charcoal/60 transition hover:border-tan/50 hover:text-tan"
              >
                <HiOutlinePlus className="h-3.5 w-3.5" /> Adicionar dado à demanda
              </button>
            </div>

            <div className="mt-6">
              <p className="mb-2 text-[12px] text-charcoal/55">Etapa</p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Etapa">
                {project.phases.map((phase) => (
                  <button key={phase._id} type="button" role="radio" aria-checked={draft.phaseId === phase._id} className="pill" onClick={() => set("phaseId", phase._id)}>
                    {phase.name}
                  </button>
                ))}
                {!project.phases.length ? <p className="text-xs text-charcoal/45">Este projeto não tem etapas.</p> : null}
              </div>
            </div>

            <div className="mt-6">
              <p className="mb-2 text-[12px] text-charcoal/55">Responsável</p>
              <div className="flex flex-wrap items-center gap-2">
                {people.map((person) => {
                  const active = selected.includes(person._id);
                  const main = person._id === draft.ownerId;
                  return (
                    <button
                      key={person._id}
                      type="button"
                      aria-pressed={active}
                      className="pill"
                      title={main ? "Responsável principal" : active ? "Clique para tirar da demanda" : "Clique para incluir na demanda"}
                      onClick={() => togglePerson(person._id)}
                    >
                      {person.name}
                      {main && selected.length > 1 ? <span className="text-[10px] font-semibold uppercase tracking-wide opacity-60">principal</span> : null}
                    </button>
                  );
                })}
                {addingPerson ? (
                  <div className="w-52">
                    <Select
                      value=""
                      placeholder="Outra pessoa"
                      onChange={(value) => {
                        setAddingPerson(false);
                        if (value) togglePerson(value);
                      }}
                      options={otherUsers}
                    />
                  </div>
                ) : otherUsers.length ? (
                  <button type="button" className="flex h-8 w-8 items-center justify-center rounded-full border border-tan/50 text-tan" aria-label="Adicionar outra pessoa" onClick={() => setAddingPerson(true)}>
                    <HiOutlinePlus className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
              {selected.length > 1 ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] text-charcoal/55">
                  Principal:
                  <div className="w-48">
                    <Select
                      value={draft.ownerId}
                      onChange={makeMain}
                      options={selected.map((personId) => ({ value: personId, label: people.find((person) => person._id === personId)?.name || "—" }))}
                    />
                  </div>
                </div>
              ) : null}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="text-[12px] text-charcoal/55">Rodadas de ajuste</span>
                <button
                  type="button"
                  className="btn-secondary !h-10 !w-10 !rounded-xl !p-0"
                  aria-label="Menos uma rodada"
                  onClick={() => set("adjustmentRounds", Math.max(0, draft.adjustmentRounds - 1))}
                >
                  −
                </button>
                <span className="w-6 text-center text-lg font-semibold tabular-nums text-charcoal" aria-live="polite">
                  {draft.adjustmentRounds}
                </span>
                <button
                  type="button"
                  className="btn-secondary !h-10 !w-10 !rounded-xl !p-0"
                  aria-label="Mais uma rodada"
                  onClick={() => set("adjustmentRounds", Math.min(99, draft.adjustmentRounds + 1))}
                >
                  +
                </button>
              </div>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-charcoal">
                <input type="checkbox" className="h-5 w-5 rounded-md accent-[hsl(var(--c-tan))]" checked={draft.done} onChange={(event) => set("done", event.target.checked)} />
                Demanda concluída
              </label>
            </div>

            <Field label="Observações" className="mt-6">
              <textarea
                className="input-search min-h-[110px] resize-y"
                placeholder="Combinados com o cliente, detalhes de edição, pendências"
                value={draft.notes}
                onChange={(event) => set("notes", event.target.value)}
              />
            </Field>
          </section>

          <section className="panel-glass p-5 sm:p-6" aria-label="Etapas da demanda">
            <TaskSteps task={task} people={stepPeople} onChange={(saved) => setTask((current) => (current ? { ...current, steps: saved.steps } : current))} />
            <p className="mt-3 text-[11px] text-charcoal/45">As etapas são salvas na hora. Concluir todas não conclui a demanda.</p>
          </section>

          <section className="panel-glass p-5 sm:p-6">
            <p className="label-caps mb-4 flex items-center gap-1.5">
              <HiOutlineChatBubbleLeftRight className="h-4 w-4" /> Comentários
            </p>
            <form onSubmit={sendComment} className="flex items-start gap-2.5">
              <EntityAvatar name={user?.name || "?"} image={user?.avatarUrl} size={30} />
              <div className="min-w-0 flex-1">
                <textarea
                  className="input-search min-h-[60px] resize-y"
                  placeholder="Escreva um comentário…"
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                      event.preventDefault();
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                />
                {comment.trim() ? (
                  <button type="submit" className="btn-secondary mt-2 !rounded-full" disabled={sending}>
                    {sending ? "Enviando…" : "Comentar"}
                  </button>
                ) : null}
              </div>
            </form>
            <ul className="mt-4 space-y-4">
              {comments.map((item) => (
                <li key={item._id} className="group flex items-start gap-2.5">
                  <EntityAvatar name={item.userName || "?"} image={users.find((person) => person._id === item.userId)?.avatarUrl} size={30} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-charcoal/55">
                      <span className="font-semibold text-charcoal">{item.userName || "Alguém"}</span>{" "}
                      <span title={formatDateTime(item.at)}>{relativeTime(item.at)}</span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-beige px-3 py-2 text-sm text-charcoal">{item.text}</p>
                  </div>
                  {item.userId === user?._id || isAdmin ? (
                    <button
                      type="button"
                      className="btn-ghost h-7 w-7 opacity-0 transition hover:text-burgundy focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                      aria-label="Apagar comentário"
                      onClick={() => void removeComment(item._id)}
                    >
                      <HiOutlineTrash className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </li>
              ))}
              {manager || (task.done && task.doneAt) ? (
                <li className="text-xs text-charcoal/45">
                  {manager ? `Criada em ${formatDateTime(task.createdAt)}` : ""}
                  {task.done && task.doneAt ? `${manager ? " · c" : "C"}oncluída em ${formatDateTime(task.doneAt)}` : ""}
                </li>
              ) : null}
            </ul>
          </section>
        </div>

        <aside className="min-w-0 space-y-5">
          <section className="panel-glass p-5">
            <p className="label-caps mb-2">Resumo</p>
            <dl>
              <SummaryRow label="Etapa">{phaseName}</SummaryRow>
              <SummaryRow label="Responsável">
                {ownerName}
                {selected.length > 1 ? ` +${selected.length - 1}` : ""}
              </SummaryRow>
              <SummaryRow label="Prazo">
                <span className={late ? "text-burgundy" : ""}>{draft.dueDate ? formatDateOnly(draft.dueDate) : "—"}</span>
              </SummaryRow>
              <SummaryRow label="Situação">{situation}</SummaryRow>
              {task.steps?.length ? (
                <SummaryRow label="Etapas">
                  {task.steps.filter((step) => step.done).length} de {task.steps.length}
                </SummaryRow>
              ) : null}
              <SummaryRow label="Tempo acumulado">{time ? formatDuration(time.totalSec) : "—"}</SummaryRow>
            </dl>
            <Link href={`/registro-de-tempo?taskId=${task._id}`} className="mt-3 inline-block text-[13px] font-semibold text-tan hover:underline">
              Ver registros de tempo →
            </Link>
            <Link href={`/anotacoes/pareceres?demanda=${task._id}`} className="mt-1.5 block text-[13px] font-semibold text-tan hover:underline">
              Ver pareceres desta demanda →
            </Link>
          </section>

          {sections.includes("roteiro") || sections.includes("briefing") || sections.includes("proposta") ? <DemandDocuments project={project} taskId={task._id} /> : null}

          {sections.includes("arquivos") ? (
            <FilesPanel
              files={task.files || []}
              onChange={(files) => setTask((current) => (current ? { ...current, files } : current))}
              api={{
                add: (payload) => tasksApi.addFile(task._id, payload),
                rename: (fileId, name) => tasksApi.renameFile(task._id, fileId, name),
                remove: (fileId) => tasksApi.removeFile(task._id, fileId),
              }}
            />
          ) : null}
        </aside>
      </div>

      <div className="mt-6 flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button type="button" className="self-start text-[13px] text-charcoal/60 underline hover:text-burgundy" onClick={() => void remove()}>
          Excluir demanda
        </button>
        <div className="flex items-center justify-end gap-2">
          <Link href={backHref} className="btn-secondary !rounded-full !px-5">
            Cancelar
          </Link>
          <button type="button" className="btn-primary !rounded-full !px-5" onClick={() => void save()} disabled={saving}>
            {saving ? "Salvando…" : "Salvar demanda"}
          </button>
        </div>
      </div>
    </>
  );
}
