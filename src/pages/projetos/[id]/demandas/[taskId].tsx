import { useEffect, useMemo, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineArrowTopRightOnSquare, HiOutlineArrowUpTray, HiOutlineChatBubbleLeftRight, HiOutlinePlus, HiOutlineTrash, HiOutlineXMark } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import DemandDocuments from "@/components/projects/DemandDocuments";
import { confirmDialog } from "@/components/ui/DialogHost";
import TaskSteps from "@/components/tasks/TaskSteps";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { useDemandTime } from "@/lib/demandTime";
import { apiError } from "@/lib/errors";
import { projectsApi, type ProjectDetail } from "@/lib/projects";
import { resources } from "@/lib/resources";
import { tasksApi, type TaskPayload } from "@/lib/tasks";
import { formatDuration } from "@/lib/time";
import { uploadToCloudinary } from "@/lib/upload";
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
  attachments: { name: string; url: string }[];
  phaseId: string;
  ownerId: string;
  assigneeIds: string[];
  adjustmentRounds: number;
  done: boolean;
  notes: string;
  useStandardCard: boolean;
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
    attachments: (task.attachments || []).map((file) => ({ ...file })),
    phaseId: task.phaseId || "",
    ownerId: task.ownerId,
    assigneeIds: (task.assigneeIds || []).filter((id) => id !== task.ownerId),
    adjustmentRounds: task.adjustmentRounds || 0,
    done: task.done,
    notes: task.notes || "",
    useStandardCard: task.useStandardCard !== false,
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
  const { user, isAdmin } = useAuth();
  const [project, setProject] = useState<ProjectWithTeam | null>(null);
  const [task, setTask] = useState<Task | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [newFile, setNewFile] = useState("");
  const [uploading, setUploading] = useState(false);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [addingPerson, setAddingPerson] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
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

  function addAttachment() {
    const value = newFile.trim();
    if (!value) return;
    const isUrl = /^https?:\/\//i.test(value);
    set("attachments", [...draft!.attachments, { name: isUrl ? value.replace(/^https?:\/\//i, "") : value, url: isUrl ? value : "" }]);
    setNewFile("");
  }

  async function uploadFiles(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    setNotice("");
    try {
      const added: Draft["attachments"] = [];
      for (const file of Array.from(files)) {
        const asset = await uploadToCloudinary(file, "arquivos", { fileName: file.name });
        added.push({ name: file.name, url: asset.url });
      }
      setDraft((current) => (current ? { ...current, attachments: [...current.attachments, ...added] } : current));
    } catch (err) {
      setNotice(apiError(err, "Não foi possível enviar o arquivo."));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function save() {
    if (!draft!.title.trim()) {
      setNotice("Informe o título da demanda.");
      return;
    }
    setSaving(true);
    setNotice("");
    const payload: TaskPayload = {
      ...draft!,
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
                <input className="input-search" value={draft.title} onChange={(event) => set("title", event.target.value)} />
              </Field>
              {draft.useStandardCard ? (
                <>
                  <Field label="Cliente">
                    <input className="input-search opacity-80" value={project.clientName || "Sem cliente"} readOnly title="Cliente do projeto (altere em Editar projeto)" />
                  </Field>
                  <Field label="Tipo de entrega">
                    <input className="input-search" placeholder="Reels, vídeo institucional, carrossel…" value={draft.deliveryType} onChange={(event) => set("deliveryType", event.target.value)} />
                  </Field>
                  <Field label="Formato e duração">
                    <input className="input-search" placeholder="9:16 · 30s" value={draft.format} onChange={(event) => set("format", event.target.value)} />
                  </Field>
                  <Field label="Prazo de entrega">
                    <input type="date" className="input-search" value={draft.dueDate} onChange={(event) => set("dueDate", event.target.value)} />
                  </Field>
                  <Field label="Materiais (link)">
                    <input className="input-search" placeholder="Link do Drive" value={draft.materialsUrl} onChange={(event) => set("materialsUrl", event.target.value)} />
                  </Field>
                  <Field label="Link">
                    <input className="input-search" placeholder="Referências" value={draft.referenceUrl} onChange={(event) => set("referenceUrl", event.target.value)} />
                  </Field>
                </>
              ) : (
                <Field label="Prazo de entrega">
                  <input type="date" className="input-search" value={draft.dueDate} onChange={(event) => set("dueDate", event.target.value)} />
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
            <TaskSteps task={task} onChange={(saved) => setTask((current) => (current ? { ...current, steps: saved.steps } : current))} />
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
              <li className="text-xs text-charcoal/45">
                Criada em {formatDateTime(task.createdAt)}
                {task.done && task.doneAt ? ` · concluída em ${formatDateTime(task.doneAt)}` : ""}
              </li>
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

          <DemandDocuments project={project} taskId={task._id} />

          <section className="panel-glass p-5">
            <p className="label-caps mb-3">Arquivos e anexos</p>
            <ul className="space-y-2">
              {draft.attachments.map((file, index) => (
                <li key={`${file.name}-${index}`} className="card-muted flex items-center gap-2 px-3 py-2.5">
                  {file.url ? (
                    <a href={file.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-[13px] text-charcoal hover:text-tan hover:underline">
                      {file.name}
                    </a>
                  ) : (
                    <span className="min-w-0 flex-1 truncate text-[13px] text-charcoal">{file.name}</span>
                  )}
                  <button
                    type="button"
                    className="btn-ghost !h-6 !w-6"
                    aria-label={`Remover ${file.name}`}
                    onClick={() => set("attachments", draft.attachments.filter((_, i) => i !== index))}
                  >
                    <HiOutlineXMark className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center gap-2">
              <input
                className="input-search min-w-0 flex-1"
                placeholder="Nome do arquivo ou link"
                value={newFile}
                onChange={(event) => setNewFile(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addAttachment();
                  }
                }}
              />
              <button type="button" className="btn-primary shrink-0 !rounded-full !px-4" onClick={addAttachment} disabled={!newFile.trim()}>
                Anexar
              </button>
            </div>
            <input ref={fileInput} type="file" multiple className="hidden" onChange={(event) => void uploadFiles(event.target.files)} />
            <button
              type="button"
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-tan hover:underline disabled:opacity-60"
              onClick={() => fileInput.current?.click()}
              disabled={uploading}
            >
              <HiOutlineArrowUpTray className="h-3.5 w-3.5" />
              {uploading ? "Enviando…" : "Enviar arquivo do computador"}
            </button>
          </section>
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
          <button type="button" className="btn-primary !rounded-full !px-5" onClick={() => void save()} disabled={saving || uploading}>
            {saving ? "Salvando…" : "Salvar demanda"}
          </button>
        </div>
      </div>
    </>
  );
}
