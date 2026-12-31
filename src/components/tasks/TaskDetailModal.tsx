import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { HiCheck, HiOutlineArchiveBox, HiOutlineArrowTopRightOnSquare, HiOutlineArrowUturnLeft, HiOutlineChatBubbleLeftRight, HiOutlineTrash } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import CompletionSpaceSelect from "@/components/tasks/CompletionSpaceSelect";
import { finishTask } from "@/components/projects/FinishDialog";
import OptionSelect from "@/components/options/OptionSelect";
import Field from "@/components/tools/Field";
import { confirmDialog } from "@/components/ui/DialogHost";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import { isArchived } from "@/lib/taskArchive";
import { taskBoardHref, tasksApi, type TaskPayload } from "@/lib/tasks";
import type { Task, User } from "@/types";
import { formatDateTime, todayISO } from "@/utils/format";
import TaskSteps from "./TaskSteps";
import UserMultiSelect from "./UserMultiSelect";
import { ProjectBoardSwitch } from "./TaskBits";
import DateInput from "@/components/ui/DateInput";

export const DURATION_OPTIONS = [15, 30, 45, 60, 90, 120, 180, 240].map((minutes) => ({
  value: String(minutes),
  label: minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h${minutes % 60 ? String(minutes % 60) : ""}`,
}));

interface TaskDetailModalProps {
  /** Atividade aberta (null = fechado). */
  taskId: string | null;
  /** Dados já carregados na lista, mostrados enquanto o detalhe chega. */
  initial?: Task | null;
  onClose: () => void;
  onChanged?: (task: Task) => void;
  onDeleted?: (id: string) => void;
  /** Arquivar/desarquivar uma concluída (só na tela de Atividades). */
  onArchive?: (task: Task, archived: boolean) => Promise<void>;
}

function relativeTime(at: string) {
  const diff = Date.now() - new Date(at).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours}h`;
  return formatDateTime(at);
}

/**
 * Painel da atividade/demanda (estilo cartão do Trello): título, descrição, responsável, membros,
 * prazo, etapa, conclusão e comentários da equipe. Cada alteração é salva na hora.
 */
export default function TaskDetailModal({ taskId, initial, onClose, onChanged, onDeleted, onArchive }: TaskDetailModalProps) {
  const { user, isAdmin, seesAll } = useAuth();
  // Data de criação só para gestores e administradores.
  const showCreatedAt = isAdmin || seesAll("projetos");
  const [task, setTask] = useState<Task | null>(initial || null);
  const [users, setUsers] = useState<User[]>([]);
  const [title, setTitle] = useState(initial?.title || "");
  const [notes, setNotes] = useState(initial?.notes || "");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!taskId) return;
    setError("");
    setComment("");
    setTask(initial && initial._id === taskId ? initial : null);
    setTitle(initial?._id === taskId ? initial.title : "");
    setNotes(initial?._id === taskId ? initial.notes || "" : "");
    let alive = true;
    tasksApi
      .get(taskId)
      .then((data) => {
        if (!alive) return;
        setTask(data);
        setTitle(data.title);
        setNotes(data.notes || "");
      })
      .catch((err) => alive && setError(apiError(err, "Atividade não encontrada.")));
    return () => {
      alive = false;
    };
    // Recarrega só ao trocar de atividade.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  useEffect(() => {
    if (!taskId || users.length) return;
    resources.users
      .list()
      .then((list) => setUsers(list.filter((item) => item.isActive !== false)))
      .catch(() => setUsers([]));
  }, [taskId, users.length]);

  const userOptions = useMemo(() => {
    const options = users.map((item) => ({ value: item._id, label: item.name }));
    if (task && !options.some((item) => item.value === task.ownerId)) options.unshift({ value: task.ownerId, label: task.ownerName || "—" });
    return options;
  }, [users, task]);

  // Membros que não estão mais ativos continuam visíveis no chip.
  const memberUsers = useMemo(() => {
    const extra = (task?.assignees || []).filter((person) => !users.some((item) => item._id === person._id));
    return [...users, ...extra.map((person) => ({ _id: person._id, name: person.name, avatarUrl: person.avatarUrl }))];
  }, [users, task?.assignees]);

  // O que outras pessoas mudam aparece com a janela aberta.
  const saving = useRef(0);
  useLiveRefresh(Boolean(taskId && task), (free) => {
    if (!taskId || saving.current || sending) return;
    const typed = title !== task?.title || notes !== (task?.notes || "");
    void tasksApi
      .get(taskId)
      .then((fresh) => {
        if (!free() || saving.current) return;
        setTask(fresh);
        if (typed) return;
        setTitle(fresh.title);
        setNotes(fresh.notes || "");
      })
      .catch(() => undefined);
  });

  async function save(payload: TaskPayload) {
    if (!task) return;
    setError("");
    saving.current += 1;
    setTask({ ...task, ...payload } as Task);
    try {
      const saved = await tasksApi.update(task._id, payload);
      setTask(saved);
      onChanged?.(saved);
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar."));
    } finally {
      saving.current -= 1;
    }
  }

  async function toggleDone() {
    if (!task) return;
    const payload = task.done ? { done: false } : await finishTask(task);
    if (payload) await save(payload);
  }

  async function sendComment(event: React.FormEvent) {
    event.preventDefault();
    if (!task || !comment.trim()) return;
    setSending(true);
    setError("");
    try {
      const saved = await tasksApi.addComment(task._id, comment.trim());
      setTask(saved);
      setComment("");
      onChanged?.(saved);
    } catch (err) {
      setError(apiError(err, "Não foi possível comentar."));
    } finally {
      setSending(false);
    }
  }

  async function removeComment(commentId: string) {
    if (!task) return;
    if (!(await confirmDialog({ title: "Apagar este comentário?", confirmLabel: "Apagar", danger: true }))) return;
    try {
      const saved = await tasksApi.removeComment(task._id, commentId);
      setTask(saved);
      onChanged?.(saved);
    } catch (err) {
      setError(apiError(err, "Não foi possível apagar o comentário."));
    }
  }

  async function remove() {
    if (!task) return;
    if (!(await confirmDialog({ title: `Excluir "${task.title}"?`, confirmLabel: "Excluir", danger: true }))) return;
    try {
      await tasksApi.remove(task._id);
      onDeleted?.(task._id);
      onClose();
    } catch (err) {
      setError(apiError(err, "Não foi possível excluir."));
    }
  }

  const archived = Boolean(task && isArchived(task, todayISO()));
  const isDemand = Boolean(task?.projectId && !task.hiddenFromProjectBoard);
  const late = task && !task.done && task.dueDate && task.dueDate < todayISO();
  const comments = [...(task?.comments || [])].reverse();

  return (
    <Modal
      open={Boolean(taskId)}
      onClose={onClose}
      variant="drawer"
      size="lg"
      title={isDemand ? "Demanda" : "Atividade"}
      description={task?.projectName ? `Projeto ${task.projectName}` : task?.leadName ? `Negociação ${task.leadName}` : undefined}
      footer={
        task ? (
          <>
            <button type="button" className="btn-secondary mr-auto hover:!text-burgundy" onClick={() => void remove()}>
              <HiOutlineTrash className="h-4 w-4" /> Excluir
            </button>
            {onArchive && task.done ? (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  void onArchive(task, !archived);
                  onClose();
                }}
              >
                {archived ? <HiOutlineArrowUturnLeft className="h-4 w-4" /> : <HiOutlineArchiveBox className="h-4 w-4" />}
                {archived ? "Desarquivar" : "Arquivar"}
              </button>
            ) : null}
            <button type="button" className="btn-primary" onClick={onClose}>
              Fechar
            </button>
          </>
        ) : null
      }
    >
      {!task ? (
        error ? (
          <p className="text-sm text-burgundy">{error}</p>
        ) : (
          <div className="space-y-3">
            <div className="skeleton h-10" />
            <div className="skeleton h-32" />
          </div>
        )
      ) : (
        <div className="space-y-6">
          <div className="flex items-start gap-3">
            <button
              type="button"
              aria-label={task.done ? "Reabrir" : "Concluir"}
              title={task.done ? "Reabrir" : "Concluir"}
              onClick={() => void toggleDone()}
              className={`mt-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition ${task.done ? "border-sage bg-sage text-white" : "border-charcoal/25 hover:border-tan"}`}
            >
              {task.done ? <HiCheck className="h-4 w-4" /> : null}
            </button>
            <div className="min-w-0 flex-1">
              <textarea
                rows={1}
                className={`w-full resize-none rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-xl font-semibold leading-snug outline-none transition hover:border-charcoal/[0.1] focus:border-tan focus:bg-surface ${task.done ? "text-charcoal/45 line-through" : "text-charcoal"}`}
                aria-label="Título"
                value={title}
                onChange={(event) => setTitle(event.target.value.replace(/\n/g, ""))}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    event.currentTarget.blur();
                  }
                }}
                onBlur={() => {
                  if (title.trim() && title.trim() !== task.title) void save({ title: title.trim() });
                  else setTitle(task.title);
                }}
              />
              <div className="mt-1 flex flex-wrap items-center gap-2 px-1.5 text-xs">
                {task.done ? <span className="chip bg-sage/[0.12] text-sage">Concluída</span> : late ? <span className="chip bg-burgundy/[0.08] text-burgundy">Atrasada</span> : null}
                {task.projectId ? (
                  <Link href={taskBoardHref(task)} className="inline-flex items-center gap-1 font-semibold text-tan hover:underline">
                    {task.hiddenFromProjectBoard ? task.projectName || "Projeto" : `Abrir no quadro · ${task.projectName || "Projeto"}`} <HiOutlineArrowTopRightOnSquare className="h-3.5 w-3.5" />
                  </Link>
                ) : null}
                {task.leadId ? (
                  <Link href={`/crm/${task.leadId}`} className="inline-flex items-center gap-1 font-semibold text-tan hover:underline">
                    {task.leadName || "Negociação"} <HiOutlineArrowTopRightOnSquare className="h-3.5 w-3.5" />
                  </Link>
                ) : null}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Responsável" group>
              <Select value={task.ownerId} onChange={(ownerId) => void save({ ownerId })} options={userOptions} />
            </Field>
            <Field label="Tipo" group>
              <OptionSelect list="taskType" value={task.type || ""} onChange={(type) => void save({ type })} emptyLabel="Sem tipo" />
            </Field>
            <Field label="Prazo">
              <DateInput
                className={`input-search ${late ? "!border-burgundy/40 !text-burgundy" : ""}`}
                aria-label="Prazo"
                value={task.dueDate || ""}
                onChange={(dueDate) => void save({ dueDate })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Hora">
                <DateInput type="time" className="input-search" aria-label="Hora" value={task.time || ""} onChange={(time) => void save({ time })} />
              </Field>
              <Field label="Duração" group>
                <Select
                  value={String(task.duration || 60)}
                  onChange={(value) => void save({ duration: Number(value) })}
                  options={DURATION_OPTIONS.some((item) => item.value === String(task.duration || 60)) ? DURATION_OPTIONS : [...DURATION_OPTIONS, { value: String(task.duration), label: `${task.duration} min` }]}
                />
              </Field>
            </div>
            {task.projectId ? (
              <div className="sm:col-span-2">
                <ProjectBoardSwitch shown={!task.hiddenFromProjectBoard} onChange={(shown) => void save({ hiddenFromProjectBoard: !shown })} />
              </div>
            ) : null}
            {task.projectId && task.projectPhases?.length && !task.hiddenFromProjectBoard ? (
              <Field label="Etapa" group full>
                <Select
                  value={task.phaseId || ""}
                  onChange={(phaseId) => void save({ phaseId })}
                  options={[{ value: "", label: "Sem etapa" }, ...task.projectPhases.map((phase) => ({ value: phase._id, label: phase.name }))]}
                />
              </Field>
            ) : null}
            <Field label="Espaço" hint="Recebe a mensagem quando a atividade for concluída." group full>
              <CompletionSpaceSelect value={task.completionSpaceOff ? "none" : task.completionSpaceId || ""} hasProject={Boolean(task.projectId)} onChange={(completionSpace) => void save({ completionSpace })} />
            </Field>
            <Field label="Membros" hint="Pessoas mencionadas também veem a atividade e recebem aviso." group full>
              <UserMultiSelect
                users={memberUsers}
                value={task.assigneeIds || []}
                exclude={[task.ownerId]}
                onChange={(assigneeIds) => {
                  const assignees = memberUsers
                    .filter((item) => assigneeIds.includes(item._id))
                    .map((item) => ({ _id: item._id, name: item.name, avatarUrl: item.avatarUrl }));
                  setTask({ ...task, assigneeIds, assignees });
                  void save({ assigneeIds });
                }}
              />
            </Field>
          </div>

          <div>
            <p className="label-caps mb-2">Descrição</p>
            <textarea
              className="input-search min-h-[120px] resize-y leading-relaxed"
              placeholder="Detalhes, links, combinados, checklist…"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              onBlur={() => {
                if (notes !== (task.notes || "")) void save({ notes });
              }}
            />
            <p className="mt-1 text-[11px] text-charcoal/45">Salva ao sair do campo.</p>
          </div>

          <TaskSteps
            task={task}
            title={isDemand ? "Etapas da demanda" : "Etapas"}
            onChange={(saved) => {
              setTask((current) => (current ? { ...current, steps: saved.steps } : current));
              onChanged?.(saved);
            }}
          />

          {error ? <p className="rounded-lg border border-burgundy/20 bg-burgundy/[0.06] px-3 py-2 text-sm text-burgundy">{error}</p> : null}

          <div>
            <p className="label-caps mb-3 flex items-center gap-1.5">
              <HiOutlineChatBubbleLeftRight className="h-4 w-4" /> Comentários e atividade
            </p>
            <form onSubmit={sendComment} className="flex items-start gap-2.5">
              <EntityAvatar name={user?.name || "?"} image={user?.avatarUrl} size={30} />
              <div className="min-w-0 flex-1">
                <textarea
                  className="input-search min-h-[64px] resize-y"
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
                  <button type="submit" className="btn-primary mt-2 !py-1.5" disabled={sending}>
                    {sending ? "Enviando…" : "Comentar"}
                  </button>
                ) : null}
              </div>
            </form>
            <ul className="mt-4 space-y-4">
              {comments.map((item) => (
                <li key={item._id} className="group flex items-start gap-2.5">
                  <EntityAvatar name={item.userName || "?"} image={memberUsers.find((person) => person._id === item.userId)?.avatarUrl} size={30} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-charcoal/55">
                      <span className="font-semibold text-charcoal">{item.userName || "Alguém"}</span>{" "}
                      <span title={formatDateTime(item.at)}>{relativeTime(item.at)}</span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words rounded-lg bg-beige px-3 py-2 text-sm text-charcoal">{item.text}</p>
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
              {showCreatedAt || (task.done && task.doneAt) ? (
                <li className="flex items-center gap-2.5 text-xs text-charcoal/45">
                  <span className="flex w-[30px] justify-center">•</span>
                  {showCreatedAt ? `Criada em ${formatDateTime(task.createdAt)}` : ""}
                  {task.done && task.doneAt ? `${showCreatedAt ? " · c" : "C"}oncluída em ${formatDateTime(task.doneAt)}` : ""}
                </li>
              ) : null}
            </ul>
          </div>
        </div>
      )}
    </Modal>
  );
}
