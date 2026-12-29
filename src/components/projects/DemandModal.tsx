import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import Link from "next/link";
import { createPortal } from "react-dom";
import {
  HiCheck,
  HiOutlineArrowPath,
  HiOutlineArrowTopRightOnSquare,
  HiOutlineChatBubbleLeftRight,
  HiOutlineClock,
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlineXMark,
  HiStar,
} from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import ChangeRequestDialog from "@/components/projects/ChangeRequestDialog";
import DailyUpdates from "@/components/projects/DailyUpdates";
import FilesPanel from "@/components/projects/FilesPanel";
import TaskLabels from "@/components/projects/TaskLabels";
import TaskSteps from "@/components/tasks/TaskSteps";
import TimerWidget from "@/components/time/TimerWidget";
import DateInput from "@/components/ui/DateInput";
import { confirmDialog } from "@/components/ui/DialogHost";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { canRequestChange, extraDeadlines, roundsText } from "@/lib/demandFlow";
import { useDemandTime } from "@/lib/demandTime";
import CompletionSpaceSelect from "@/components/tasks/CompletionSpaceSelect";
import { finishPayload } from "@/components/projects/FinishDialog";
import UserMultiSelect from "@/components/tasks/UserMultiSelect";
import { apiError } from "@/lib/errors";
import { ALL_SECTIONS, projectsApi, type ProjectDetail, type ProjectTask } from "@/lib/projects";
import { resources } from "@/lib/resources";
import { tasksApi, type TaskPayload } from "@/lib/tasks";
import { formatDuration } from "@/lib/time";
import type { Task, TaskPerson, User } from "@/types";
import { formatDateOnly, formatDateTime, todayISO } from "@/utils/format";

export const DEMAND_TITLE_HINT = "Padrão: PX.MÊS - Vídeo N - Cliente";

/* -------------------------------------------------------------------------- */
/* Peças reutilizáveis                                                         */
/* -------------------------------------------------------------------------- */

/** Dificuldade de 1 a 5 estrelas (0 = sem nota). Com `onChange`, clicar marca; clicar na mesma estrela limpa. */
export function DifficultyStars({ value = 0, onChange, size = "md", className = "" }: { value?: number; onChange?: (value: number) => void; size?: "sm" | "md"; className?: string }) {
  const icon = size === "sm" ? "h-3 w-3" : "h-5 w-5";
  if (!onChange) {
    if (!value) return null;
    return (
      <span className={`inline-flex items-center gap-px text-gold ${className}`} role="img" aria-label={`Dificuldade ${value} de 5`} title={`Dificuldade ${value} de 5`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <HiStar key={n} className={`${icon} ${n <= value ? "" : "text-charcoal/15"}`} />
        ))}
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center ${className}`} role="radiogroup" aria-label="Dificuldade">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} estrela${n === 1 ? "" : "s"}`}
          title={value === n ? "Clique de novo para limpar" : `Dificuldade ${n} de 5`}
          className={`rounded p-0.5 transition hover:scale-110 ${n <= value ? "text-gold" : "text-charcoal/20 hover:text-gold/60"}`}
          onClick={() => onChange(value === n ? 0 : n)}
        >
          <HiStar className={icon} />
        </button>
      ))}
    </span>
  );
}

/** Campo de texto que salva ao sair (ou Enter); Esc desfaz. */
function InlineInput({
  value,
  onSave,
  placeholder,
  ariaLabel,
  className = "",
  multiline = false,
}: {
  value: string;
  onSave: (value: string) => void;
  placeholder?: string;
  ariaLabel: string;
  className?: string;
  multiline?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(value);
  }, [value]);
  const commit = () => {
    focused.current = false;
    if (draft.trim() !== value.trim()) onSave(draft.trim());
  };
  const common = {
    value: draft,
    placeholder,
    "aria-label": ariaLabel,
    onFocus: () => {
      focused.current = true;
    },
    onBlur: commit,
  };
  if (multiline) {
    return (
      <textarea
        {...common}
        className={`input-search min-h-[90px] resize-y ${className}`}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            setDraft(value);
            event.currentTarget.blur();
          }
        }}
      />
    );
  }
  return (
    <input
      {...common}
      className={`input-search ${className}`}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          event.stopPropagation();
          setDraft(value);
          focused.current = false;
          event.currentTarget.blur();
        }
      }}
    />
  );
}

function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="mb-1 text-[11.5px] text-charcoal/55">{label}</p>
      {children}
    </div>
  );
}

const LINKS: { key: "videosUrl" | "scriptUrl" | "briefingUrl" | "finalUrl"; label: string }[] = [
  { key: "videosUrl", label: "Vídeos para edição" },
  { key: "scriptUrl", label: "Roteiro" },
  { key: "briefingUrl", label: "Briefing" },
  { key: "finalUrl", label: "Vídeo final" },
];

function relativeTime(at: string) {
  const minutes = Math.round((Date.now() - new Date(at).getTime()) / 60000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours}h`;
  return formatDateTime(at);
}

/* -------------------------------------------------------------------------- */
/* Janela da demanda                                                           */
/* -------------------------------------------------------------------------- */

export interface DemandModalProps {
  projectId: string;
  taskId: string;
  /** Projeto já carregado (etapas, cliente, equipe). Sem ele, a janela busca. */
  project?: ProjectDetail | null;
  onClose: () => void;
  /** Demanda salva (atualiza o cartão no quadro). */
  onChanged?: (task: ProjectTask) => void;
  onDeleted?: (taskId: string) => void;
  /** Abre já com o formulário de "Pedir alteração". */
  startChange?: boolean;
}

/**
 * Demanda aberta por cima da página (estilo cartão do Trello): todos os dados editáveis na hora,
 * etapas, arquivos, comentários, registro de atividades, tempo e "Pedir alteração".
 * Esc ou o fundo fecham. Uso: `<DemandModal projectId={p} taskId={t} project={project} onClose={...} />`.
 */
export default function DemandModal({ projectId, taskId, project: given, onClose, onChanged, onDeleted, startChange = false }: DemandModalProps) {
  const { user, isAdmin, seesAll } = useAuth();
  const [project, setProject] = useState<ProjectDetail | null>(given || null);
  const [task, setTask] = useState<Task | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [changeOpen, setChangeOpen] = useState(startChange);
  // Celular: só o essencial aparece; o resto abre em "Mais detalhes".
  const [details, setDetails] = useState(false);
  const [timeKey, setTimeKey] = useState(0);
  const time = useDemandTime(taskId, timeKey);
  const panel = useRef<HTMLDivElement>(null);
  // Quadro com cartões simples: só descrição, checklist, comentários e atividade (dá para abrir o resto).
  const [showAll, setShowAll] = useState(startChange);
  const simple = Boolean(project?.simpleCards) && !showAll;
  const manager = isAdmin || seesAll("projetos");

  useEffect(() => {
    if (given) setProject(given);
  }, [given]);

  useEffect(() => {
    let alive = true;
    setTask(null);
    setError("");
    Promise.all([tasksApi.get(taskId), given ? Promise.resolve(null) : projectsApi.get(projectId)])
      .then(([taskData, projectData]) => {
        if (!alive) return;
        setTask(taskData);
        if (projectData) setProject(projectData);
      })
      .catch((err) => alive && setError(apiError(err, "Demanda não encontrada.")));
    return () => {
      alive = false;
    };
    // O projeto dado só importa na primeira carga (evita recarregar a demanda a cada atualização do quadro).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId, projectId]);

  useEffect(() => {
    resources.users
      .list()
      .then((list) => setUsers(list.filter((item) => item.isActive !== false)))
      .catch(() => setUsers([]));
  }, []);

  // Esc fecha; a página de trás não rola enquanto a janela está aberta.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  const people = useMemo<TaskPerson[]>(() => {
    const byId = new Map<string, TaskPerson>(users.map((item) => [item._id, { _id: item._id, name: item.name, avatarUrl: item.avatarUrl }]));
    if (task) {
      if (!byId.has(task.ownerId)) byId.set(task.ownerId, { _id: task.ownerId, name: task.ownerName || "—", avatarUrl: task.ownerAvatar });
      for (const person of task.assignees || []) if (!byId.has(person._id)) byId.set(person._id, person);
    }
    const team = new Set([project?.ownerId, project?.supervisorId, ...((project as ProjectDetail & { memberIds?: string[] })?.memberIds || [])].filter(Boolean) as string[]);
    return [...byId.values()].sort((a, b) => Number(team.has(b._id)) - Number(team.has(a._id)) || a.name.localeCompare(b.name, "pt-BR"));
  }, [users, task, project]);

  // O que outras pessoas mudam aparece com a janela aberta.
  const busy = useRef(false);
  busy.current = saving || sending || changeOpen;
  useLiveRefresh(Boolean(task), (free) => {
    if (busy.current) return;
    void tasksApi
      .get(taskId)
      .then((fresh) => {
        if (free() && !busy.current) setTask(fresh);
      })
      .catch(() => undefined);
  });

  const publish = useCallback(
    (saved: Task) => {
      setTask(saved);
      onChanged?.(saved as ProjectTask);
    },
    [onChanged],
  );

  async function patch(payload: TaskPayload, fallback = "Não foi possível salvar a demanda.") {
    if (!task) return;
    setNotice("");
    setSaving(true);
    // Mostra na hora; a resposta do servidor (com o que outras pessoas salvaram) substitui.
    setTask((current) => (current ? ({ ...current, ...payload } as Task) : current));
    try {
      publish(await tasksApi.update(task._id, payload));
    } catch (err) {
      setNotice(apiError(err, fallback));
      tasksApi.get(task._id).then(setTask).catch(() => undefined);
    } finally {
      setSaving(false);
    }
  }

  async function toggleDone() {
    if (!task) return;
    if (task.done) return void patch({ done: false });
    const payload = await finishPayload({ projectId, taskId: task._id, phases: project?.phases || [], phaseId: task.phaseId, finish: project?.finishPhaseId });
    if (payload) await patch(payload);
  }

  async function sendComment(event: React.FormEvent) {
    event.preventDefault();
    if (!task || !comment.trim()) return;
    setSending(true);
    try {
      const saved = await tasksApi.addComment(task._id, comment.trim());
      setTask((current) => (current ? { ...current, comments: saved.comments } : current));
      setComment("");
    } catch (err) {
      setNotice(apiError(err, "Não foi possível comentar."));
    } finally {
      setSending(false);
    }
  }

  async function removeComment(commentId: string) {
    if (!task) return;
    try {
      const saved = await tasksApi.removeComment(task._id, commentId);
      setTask((current) => (current ? { ...current, comments: saved.comments } : current));
    } catch (err) {
      setNotice(apiError(err, "Não foi possível apagar o comentário."));
    }
  }

  async function remove() {
    if (!task) return;
    if (!(await confirmDialog({ title: `Excluir a demanda "${task.title}"?`, confirmLabel: "Excluir", danger: true }))) return;
    try {
      await tasksApi.remove(task._id);
      onDeleted?.(task._id);
      onClose();
    } catch (err) {
      setNotice(apiError(err, "Não foi possível excluir a demanda."));
    }
  }

  const phases = project?.phases || [];
  const sections = project?.access?.sections || ALL_SECTIONS;
  const allowChange = Boolean(task && canRequestChange(phases, task.phaseId));
  const late = Boolean(task && !task.done && task.dueDate && task.dueDate < todayISO());
  const comments = [...(task?.comments || [])].reverse();
  const extra = task ? extraDeadlines(task) : 0;
  const more = details ? "" : "max-sm:hidden";
  const filledLinks = LINKS.filter((link) => /^https?:\/\//i.test(task?.[link.key] || ""));
  const history = [...(task?.history || [])].reverse();

  // No <body>: fica acima do menu lateral e do cabeçalho (fora do contexto de empilhamento da página).
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[1200] flex items-stretch justify-center bg-black/55 backdrop-blur-[2px] sm:items-start sm:overflow-y-auto sm:px-4 sm:py-8" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={task ? `Demanda ${task.title}` : "Demanda"}
        className={`relative flex w-full ${simple ? "max-w-[720px]" : "max-w-[980px]"} flex-col overflow-y-auto bg-surface shadow-2xl outline-none sm:overflow-visible sm:rounded-3xl`}
      >
        <button type="button" className="btn-ghost absolute right-3 top-3 z-10 !h-9 !w-9" aria-label="Fechar demanda" onClick={onClose}>
          <HiOutlineXMark className="h-5 w-5" />
        </button>

        {error ? (
          <div className="p-6">
            <p className="text-sm text-burgundy">{error}</p>
            <button type="button" className="btn-secondary mt-4" onClick={onClose}>
              Fechar
            </button>
          </div>
        ) : !task || !project ? (
          <div className="space-y-3 p-6">
            <div className="skeleton h-8 w-2/3" />
            <div className="skeleton h-40" />
            <div className="skeleton h-40" />
          </div>
        ) : (
          <>
            <header className="border-b border-charcoal/[0.07] px-4 pb-4 pt-5 sm:px-6">
              <p className="pr-10 text-[11.5px] text-charcoal/50">
                {project.name}
                {saving ? <span className="ml-2 text-tan">· salvando…</span> : null}
              </p>
              <div className="mt-1.5 flex items-start gap-3 pr-10">
                <button
                  type="button"
                  aria-label={task.done ? "Reabrir demanda" : "Concluir demanda"}
                  title={task.done ? "Reabrir" : "Concluir"}
                  onClick={() => void toggleDone()}
                  className={`mt-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition ${task.done ? "border-tan bg-tan text-on-accent" : "border-charcoal/25 bg-surface hover:border-tan"}`}
                >
                  {task.done ? <HiCheck className="h-4 w-4" /> : null}
                </button>
                <div className="min-w-0 flex-1">
                  <InlineInput
                    value={task.title}
                    ariaLabel="Título da demanda"
                    onSave={(title) => (title ? void patch({ title }) : undefined)}
                    className={`!border-transparent !bg-transparent !px-1 !text-xl font-semibold tracking-tight hover:!border-charcoal/[0.1] focus:!border-tan sm:!text-2xl ${task.done ? "text-charcoal/50 line-through" : "text-charcoal"}`}
                  />
                  {simple ? null : <p className="mt-0.5 px-1 text-[11px] text-charcoal/40 max-sm:hidden">{DEMAND_TITLE_HINT}</p>}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 sm:pl-9">
                <div className="w-48">
                  <Select
                    value={task.phaseId || ""}
                    placeholder="Sem etapa"
                    onChange={(phaseId) => void patch({ phaseId })}
                    options={phases.map((phase) => ({ value: phase._id, label: phase.name }))}
                  />
                </div>
                {task.done ? <span className="chip bg-sage/[0.12] text-sage">Concluída{task.doneAt ? ` · ${formatDateTime(task.doneAt)}` : ""}</span> : null}
                {late ? <span className="chip bg-burgundy/[0.08] text-burgundy">Atrasada</span> : null}
                {task.changeRequestOpen ? <span className="chip bg-burgundy/[0.08] text-burgundy">Alteração pedida</span> : null}
                {task.adjustmentRounds ? <span className="chip bg-charcoal/[0.06] text-charcoal/70">{roundsText(task.adjustmentRounds)}</span> : null}
                {extra ? (
                  <span className="chip bg-charcoal/[0.06] text-charcoal/70" title={`Prazo original: ${formatDateOnly(task.deadlines![0].dueDate) || "sem prazo"}`}>
                    +{extra} {extra === 1 ? "prazo" : "prazos"}
                  </span>
                ) : null}
                {!simple && allowChange ? (
                  <button type="button" className="btn-secondary ml-auto !px-3 !py-1.5 text-[12.5px] max-sm:hidden" onClick={() => setChangeOpen(true)}>
                    <HiOutlineArrowPath className="h-4 w-4" /> Pedir alteração
                  </button>
                ) : null}
              </div>
              <TaskLabels
                className="mt-2 sm:pl-9"
                projectId={projectId}
                taskId={task._id}
                labels={task.labelIds}
                onChange={(labelIds) => publish({ ...task, labelIds })}
              />
            </header>

            {notice ? <p className="mx-4 mt-4 rounded-lg border border-burgundy/20 bg-burgundy/[0.06] px-4 py-3 text-sm text-burgundy sm:mx-6">{notice}</p> : null}

            <div className={`grid grid-cols-1 gap-6 p-4 sm:p-6 ${simple ? "" : "lg:grid-cols-[minmax(0,1fr)_280px]"}`}>
              <div className="flex min-w-0 flex-col gap-6">
                {simple ? null : (
                <>
                <section aria-label="Dados da demanda" className="grid grid-cols-2 gap-x-3 gap-y-3 sm:gap-x-4">
                  <Field label="Cliente" className={`max-sm:col-span-2 ${more}`}>
                    <InlineInput value={task.clientName || ""} placeholder={project.clientName || "Cliente"} ariaLabel="Cliente" onSave={(clientName) => void patch({ clientName })} />
                  </Field>
                  <Field label="Responsável" className="max-sm:order-first">
                    <Select value={task.ownerId} onChange={(ownerId) => ownerId && void patch({ ownerId })} options={people.map((person) => ({ value: person._id, label: person.name }))} />
                  </Field>
                  <div className={`col-span-2 ${more}`}>
                    <p className="mb-1 text-[11.5px] text-charcoal/55">Membros</p>
                      <UserMultiSelect
                        users={people}
                        value={task.assigneeIds || []}
                        exclude={[task.ownerId]}
                        addLabel="Adicionar membro"
                        onChange={(assigneeIds) => {
                          const assignees = people.filter((person) => assigneeIds.includes(person._id));
                          setTask((current) => (current ? { ...current, assignees } : current));
                          void patch({ assigneeIds });
                        }}
                      />
                  </div>
                  <Field label="Tipo de entrega" className={`max-sm:col-span-2 ${more}`}>
                    <InlineInput value={task.deliveryType || ""} placeholder="Reels, institucional, carrossel…" ariaLabel="Tipo de entrega" onSave={(deliveryType) => void patch({ deliveryType })} />
                  </Field>
                  <Field label="Formato e duração" className={`max-sm:col-span-2 ${more}`}>
                    <InlineInput value={task.format || ""} placeholder="9:16 · 30s" ariaLabel="Formato e duração" onSave={(format) => void patch({ format })} />
                  </Field>
                  <Field label="Entrou na ilha de edição" className={`max-sm:col-span-2 ${more}`}>
                    <DateInput className="input-search" value={task.editStartDate || ""} aria-label="Entrou na ilha de edição" onChange={(editStartDate) => void patch({ editStartDate })} />
                  </Field>
                  <Field label="Prazo de entrega" className="max-sm:order-first">
                    <DateInput className={`input-search ${late ? "!text-burgundy" : ""}`} value={task.dueDate || ""} aria-label="Prazo de entrega" onChange={(dueDate) => void patch({ dueDate })} />
                  </Field>
                  <Field label="Espaço que recebe a conclusão" className={`max-sm:col-span-2 ${more}`}>
                    <CompletionSpaceSelect value={task.completionSpaceOff ? "none" : task.completionSpaceId || ""} hasProject onChange={(completionSpace) => void patch({ completionSpace })} />
                  </Field>
                  <Field label="Dificuldade (para estimar o tempo)" className={`max-sm:col-span-2 ${more}`}>
                    <DifficultyStars value={task.difficulty || 0} onChange={(difficulty) => void patch({ difficulty })} />
                  </Field>
                </section>

                {filledLinks.length && !details ? (
                  <div className="flex flex-wrap gap-2 sm:hidden">
                    {filledLinks.map((link) => (
                      <a key={link.key} href={task[link.key]} target="_blank" rel="noopener noreferrer" className="pill">
                        <HiOutlineArrowTopRightOnSquare className="h-3.5 w-3.5" /> {link.label}
                      </a>
                    ))}
                  </div>
                ) : null}

                <section aria-label="Links da demanda" className={more}>
                  <p className="label-caps mb-2">Links</p>
                  <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
                    {LINKS.map((link) => {
                      const value = task[link.key] || "";
                      return (
                        <Field key={link.key} label={link.label}>
                          <div className="flex items-center gap-1.5">
                            <InlineInput value={value} placeholder="Cole o link" ariaLabel={link.label} onSave={(next) => void patch({ [link.key]: next })} className="min-w-0 flex-1" />
                            {/^https?:\/\//i.test(value) ? (
                              <a href={value} target="_blank" rel="noopener noreferrer" className="btn-ghost shrink-0 text-tan" aria-label={`Abrir ${link.label}`} title={`Abrir ${link.label}`}>
                                <HiOutlineArrowTopRightOnSquare className="h-4 w-4" />
                              </a>
                            ) : null}
                          </div>
                        </Field>
                      );
                    })}
                  </div>
                </section>

                <section aria-label="Campos extras" className={more}>
                  <p className="label-caps mb-2">Campos extras</p>
                  <ExtraFields fields={task.customFields || []} onSave={(customFields) => void patch({ customFields })} />
                </section>
                </>
                )}

                <section>
                  <p className="label-caps mb-2">{simple ? "Descrição" : "Observações"}</p>
                  <InlineInput multiline value={task.notes || ""} placeholder={simple ? "Escreva os detalhes deste cartão" : "Combinados com o cliente, detalhes de edição, pendências"} ariaLabel={simple ? "Descrição" : "Observações"} onSave={(notes) => void patch({ notes })} />
                </section>

                <section aria-label="Etapas da demanda">
                  <TaskSteps title={simple ? "Checklist" : undefined} task={task} people={people} onChange={(saved) => publish({ ...task, steps: saved.steps })} />
                </section>

                <section aria-label="Comentários">
                  <p className="label-caps mb-3 flex items-center gap-1.5">
                    <HiOutlineChatBubbleLeftRight className="h-4 w-4" /> Comentários e atualizações
                  </p>
                  <form onSubmit={sendComment} className="flex items-start gap-2.5">
                    <EntityAvatar name={user?.name || "?"} image={user?.avatarUrl} size={28} />
                    <div className="min-w-0 flex-1">
                      <textarea
                        className="input-search min-h-[56px] resize-y"
                        placeholder="Escreva um comentário…"
                        aria-label="Novo comentário"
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
                  <ul className="mt-4 space-y-3">
                    {comments.map((item) => (
                      <li key={item._id} className="group flex items-start gap-2.5">
                        <EntityAvatar name={item.userName || "?"} image={users.find((person) => person._id === item.userId)?.avatarUrl} size={28} />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-charcoal/55">
                            <span className="font-semibold text-charcoal">{item.userName || "Alguém"}</span> <span title={formatDateTime(item.at)}>{relativeTime(item.at)}</span>
                          </p>
                          <p className={`mt-1 whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-sm text-charcoal ${item.text.startsWith("Pedido de alteração") ? "border border-burgundy/20 bg-burgundy/[0.05]" : "bg-beige"}`}>{item.text}</p>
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
                  </ul>
                </section>

                {!simple && sections.includes("atualizacoes") ? (
                  <section aria-label="Atualização do dia" className={more}>
                    <p className="label-caps mb-3">Atualização do dia</p>
                    <DailyUpdates projectId={projectId} taskId={task._id} limit={3} />
                  </section>
                ) : null}

                {history.length || manager ? (
                  <section aria-label="Registro de atividades" className={simple ? "" : more}>
                    <p className="label-caps mb-2">{simple ? "Atividade" : "Registro de atividades"}</p>
                    <ul className="space-y-1.5 text-[12.5px] text-charcoal/65">
                      {history.map((entry, index) => (
                        <li key={`${entry.at}-${index}`}>
                          <span className="font-semibold text-charcoal">{entry.userName || "Alguém"}</span> {entry.kind === "change_request" ? entry.text : `· ${entry.text}`}{" "}
                          <span className="text-charcoal/40">· {formatDateTime(entry.at)}</span>
                        </li>
                      ))}
                      {/* Data de criação: só para gestão e administração. */}
                      {manager && task.createdAt ? <li className="text-charcoal/45">Criada em {formatDateTime(task.createdAt)}</li> : null}
                    </ul>
                  </section>
                ) : null}

                {simple ? null : (
                  <button type="button" className="btn-secondary w-full sm:hidden" aria-expanded={details} onClick={() => setDetails(!details)}>
                    {details ? "Mostrar menos" : "Mais detalhes"}
                  </button>
                )}

                {simple ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-charcoal/[0.07] pt-4 text-[12.5px]">
                    <button type="button" className="font-semibold text-tan hover:underline" onClick={() => setShowAll(true)}>
                      Mostrar todos os campos
                    </button>
                    <button type="button" className="text-charcoal/55 underline hover:text-burgundy" onClick={() => void remove()}>
                      Excluir cartão
                    </button>
                  </div>
                ) : null}
              </div>

              {simple ? null : (
              <aside className={`min-w-0 space-y-4 ${more}`}>
                <section className="card-muted p-4">
                  <p className="label-caps mb-2 flex items-center gap-1.5">
                    <HiOutlineClock className="h-4 w-4" /> Tempo acumulado
                  </p>
                  <p className="stat-number">{time ? formatDuration(time.totalSec) : "—"}</p>
                  <div className="mt-3">
                    <TimerWidget variant="compact" projectId={projectId} taskId={task._id} label={task.title} showLines={false} />
                  </div>
                  <button type="button" className="mt-2 text-[11.5px] font-semibold text-tan hover:underline" onClick={() => setTimeKey((n) => n + 1)}>
                    Atualizar tempo
                  </button>
                </section>

                <section className="card-muted p-4">
                  <p className="label-caps mb-1">Rodadas de ajuste</p>
                  <p className="stat-number">{task.adjustmentRounds || 0}</p>
                  <p className="mt-1 text-[11.5px] text-charcoal/50">Cada “Pedir alteração” soma uma rodada e dá um prazo novo.</p>
                  {task.deadlines?.length ? (
                    <ul className="mt-2 space-y-1 text-[12px] text-charcoal/65">
                      {task.deadlines.map((round, index) => (
                        <li key={round.requestedAt || index}>
                          {index + 1}ª: prazo {formatDateOnly(round.dueDate) || "não definido"}, pronta em {formatDateOnly(round.deliveredAt)}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </section>

                {sections.includes("arquivos") ? (
                  <FilesPanel
                    className="card-muted p-4"
                    files={task.files || []}
                    onChange={(files) => setTask((current) => (current ? { ...current, files } : current))}
                    api={{
                      add: (payload) => tasksApi.addFile(task._id, payload),
                      rename: (fileId, name) => tasksApi.renameFile(task._id, fileId, name),
                      remove: (fileId) => tasksApi.removeFile(task._id, fileId),
                    }}
                  />
                ) : null}

                <div className="flex flex-col gap-2 px-1 text-[12.5px]">
                  <Link href={`/projetos/${projectId}/demandas/${task._id}`} className="font-semibold text-tan hover:underline">
                    Abrir página completa →
                  </Link>
                  <Link href={`/registro-de-tempo?taskId=${task._id}`} className="font-semibold text-tan hover:underline">
                    Ver registros de tempo →
                  </Link>
                  <button type="button" className="self-start text-charcoal/55 underline hover:text-burgundy" onClick={() => void remove()}>
                    Excluir demanda
                  </button>
                  {project.simpleCards ? (
                    <button type="button" className="self-start text-charcoal/55 underline hover:text-charcoal" onClick={() => setShowAll(false)}>
                      Voltar ao cartão simples
                    </button>
                  ) : null}
                </div>
              </aside>
              )}
            </div>

            {/* Celular: as ações do dia a dia ficam sempre à mão, sem rolar o cartão. */}
            <div className="sticky bottom-0 z-10 mt-auto flex gap-2 border-t border-charcoal/[0.08] bg-surface px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:hidden">
              {allowChange ? (
                <button type="button" className="btn-secondary flex-1" onClick={() => setChangeOpen(true)}>
                  <HiOutlineArrowPath className="h-4 w-4" /> Pedir alteração
                </button>
              ) : null}
              <button type="button" className={`${task.done ? "btn-secondary" : "btn-primary"} flex-1`} onClick={() => void toggleDone()}>
                <HiCheck className="h-4 w-4" /> {task.done ? "Reabrir" : "Concluir"}
              </button>
            </div>
            {changeOpen && allowChange ? <ChangeRequestDialog task={task} phases={phases} onClose={() => setChangeOpen(false)} onSaved={publish} /> : null}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Campos extras: nome do campo + valor; salva ao sair de cada campo. */
function ExtraFields({ fields, onSave }: { fields: { label: string; value: string }[]; onSave: (fields: { label: string; value: string }[]) => void }) {
  const [draft, setDraft] = useState(fields);
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) setDraft(fields);
  }, [fields]);
  const commit = (next = draft) => {
    editing.current = false;
    const clean = next.filter((field) => field.label.trim()).map((field) => ({ label: field.label.trim(), value: field.value.trim() }));
    if (JSON.stringify(clean) !== JSON.stringify(fields)) onSave(clean);
  };
  return (
    <div className="space-y-2">
      {draft.map((field, index) => (
        <div
          key={index}
          className="flex items-center gap-2"
          onFocus={() => {
            editing.current = true;
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) commit();
          }}
        >
          <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-[170px_1fr]">
            <input
              className="input-search !text-[12px] font-semibold"
              placeholder="Nome do campo"
              aria-label="Nome do campo"
              value={field.label}
              onChange={(event) => setDraft(draft.map((item, i) => (i === index ? { ...item, label: event.target.value } : item)))}
            />
            <input
              className="input-search"
              placeholder="Valor"
              aria-label={field.label || "Valor"}
              value={field.value}
              onChange={(event) => setDraft(draft.map((item, i) => (i === index ? { ...item, value: event.target.value } : item)))}
            />
          </div>
          <button
            type="button"
            className="btn-ghost shrink-0"
            aria-label={`Remover ${field.label || "campo"}`}
            onClick={() => {
              const next = draft.filter((_, i) => i !== index);
              setDraft(next);
              commit(next);
            }}
          >
            <HiOutlineXMark className="h-4 w-4" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setDraft([...draft, { label: "", value: "" }])}
        className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-charcoal/[0.18] px-3 py-2 text-[12.5px] text-charcoal/60 transition hover:border-tan/50 hover:text-tan"
      >
        <HiOutlinePlus className="h-3.5 w-3.5" /> Adicionar campo
      </button>
    </div>
  );
}
