import { useEffect, useRef, useState } from "react";
import {
  HiCheck,
  HiOutlineBars3,
  HiOutlineCalendar,
  HiOutlineChevronDown,
  HiOutlineChevronUp,
  HiOutlinePlus,
  HiOutlineUserPlus,
  HiOutlineXMark,
} from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import DateInput from "@/components/ui/DateInput";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import { tasksApi } from "@/lib/tasks";
import type { Task, TaskPerson, TaskStep } from "@/types";
import { formatDateOnly, formatDateTime, todayISO } from "@/utils/format";

/** Pessoas ativas (uma busca por página, compartilhada entre as listas de etapas). */
let peopleCache: Promise<TaskPerson[]> | null = null;
function loadPeople() {
  if (!peopleCache) {
    peopleCache = resources.users
      .list()
      .then((list) =>
        list
          .filter((item) => item.isActive !== false)
          .map((item) => ({
            _id: item._id,
            name: item.name,
            avatarUrl: item.avatarUrl,
          })),
      )
      .catch(() => {
        peopleCache = null;
        return [];
      });
  }
  return peopleCache;
}

/** Prazo da etapa vencido (etapa não concluída). */
export function stepLate(
  step: Pick<TaskStep, "done" | "dueDate">,
  today = todayISO(),
) {
  return Boolean(!step.done && step.dueDate && step.dueDate < today);
}

/** Responsável (foto) da etapa: escolher ou tirar. */
function StepAssignee({
  step,
  people,
  onPick,
}: {
  step: TaskStep;
  people: TaskPerson[];
  onPick: (personId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node))
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const person = step.assigneeId
    ? people.find((item) => item._id === step.assigneeId)
    : undefined;
  const name = step.assigneeName || person?.name || "";
  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        className={`flex h-7 items-center justify-center rounded-full transition ${step.assigneeId ? "" : "w-7 text-charcoal/35 hover:bg-charcoal/[0.05] hover:text-tan"}`}
        aria-label={
          name
            ? `Responsável pela etapa: ${name}. Trocar`
            : `Atribuir a etapa ${step.text}`
        }
        title={name ? `Responsável: ${name}` : "Atribuir a alguém"}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {step.assigneeId ? (
          <EntityAvatar
            name={name || "?"}
            image={step.assigneeAvatar || person?.avatarUrl}
            size={24}
          />
        ) : (
          <HiOutlineUserPlus className="h-4 w-4" />
        )}
      </button>
      {open ? (
        <ul
          role="listbox"
          aria-label="Responsável pela etapa"
          className="absolute right-0 top-8 z-30 max-h-64 w-56 overflow-auto rounded-xl border border-charcoal/[0.08] bg-surface p-1 shadow-lg"
        >
          {people.map((item) => (
            <li key={item._id}>
              <button
                type="button"
                role="option"
                aria-selected={item._id === step.assigneeId}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-charcoal/[0.05] ${item._id === step.assigneeId ? "font-semibold text-tan" : "text-charcoal"}`}
                onClick={() => {
                  setOpen(false);
                  if (item._id !== step.assigneeId) onPick(item._id);
                }}
              >
                <EntityAvatar
                  name={item.name}
                  image={item.avatarUrl}
                  size={22}
                />
                <span className="min-w-0 truncate">{item.name}</span>
              </button>
            </li>
          ))}
          {!people.length ? (
            <li className="px-2 py-1.5 text-[12px] text-charcoal/45">
              Carregando…
            </li>
          ) : null}
          {step.assigneeId ? (
            <li className="mt-1 border-t border-charcoal/[0.06] pt-1">
              <button
                type="button"
                className="w-full rounded-lg px-2 py-1.5 text-left text-[12.5px] text-charcoal/60 hover:bg-charcoal/[0.05] hover:text-burgundy"
                onClick={() => {
                  setOpen(false);
                  onPick("");
                }}
              >
                Tirar responsável
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

/** Prazo da etapa: chip com a data (vermelho se venceu); clique abre o calendário. */
function StepDue({
  step,
  onPick,
}: {
  step: TaskStep;
  onPick: (date: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const late = stepLate(step);
  if (editing) {
    return (
      <div
        className="w-[160px]"
        onBlur={(event) => {
          // Fecha quando o foco sai do campo e do botão "Limpar data".
          const box = event.currentTarget;
          window.setTimeout(() => {
            if (!box.contains(document.activeElement)) setEditing(false);
          }, 150);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" || event.key === "Enter") setEditing(false);
        }}
      >
        <DateInput
          className="input-search !h-7 !py-0 text-[12px]"
          aria-label={`Prazo da etapa ${step.text}`}
          clearLabel="Tirar prazo da etapa"
          value={step.dueDate || ""}
          autoFocus
          onChange={(date) => {
            if (date !== (step.dueDate || "")) onPick(date);
          }}
        />
      </div>
    );
  }
  return (
    <button
      type="button"
      className={`inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11.5px] font-semibold tabular-nums transition ${
        step.dueDate
          ? late
            ? "bg-burgundy/[0.08] text-burgundy"
            : "bg-charcoal/[0.05] text-charcoal/65 hover:text-tan"
          : "w-7 justify-center px-0 text-charcoal/35 hover:bg-charcoal/[0.05] hover:text-tan"
      }`}
      aria-label={
        step.dueDate
          ? `Prazo da etapa: ${formatDateOnly(step.dueDate)}${late ? " (atrasada)" : ""}. Alterar`
          : `Definir prazo da etapa ${step.text}`
      }
      title={
        step.dueDate
          ? late
            ? "Prazo da etapa vencido"
            : "Prazo da etapa"
          : "Definir prazo da etapa"
      }
      onClick={() => setEditing(true)}
    >
      <HiOutlineCalendar className="h-3.5 w-3.5 shrink-0" />
      {step.dueDate ? formatDateOnly(step.dueDate).slice(0, 5) : null}
    </button>
  );
}

/** "N de M" etapas concluídas. */
export function stepsCount(steps?: TaskStep[]) {
  const list = steps || [];
  return { done: list.filter((step) => step.done).length, total: list.length };
}

/** Indicador pequeno "2/5" com mini barra de progresso (cartões do quadro). */
export function StepsIndicator({
  steps,
  className = "",
}: {
  steps?: TaskStep[];
  className?: string;
}) {
  const { done, total } = stepsCount(steps);
  if (!total) return null;
  const pct = Math.round((done / total) * 100);
  const complete = done === total;
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[11px] font-semibold tabular-nums ${complete ? "text-sage" : "text-charcoal/55"} ${className}`}
      title={`${done} de ${total} etapas concluídas`}
      aria-label={`${done} de ${total} etapas concluídas`}
    >
      <HiCheck className="h-3 w-3" />
      {done}/{total}
      <span
        className="relative h-1 w-8 overflow-hidden rounded-full bg-charcoal/[0.1]"
        aria-hidden
      >
        <span
          className={`absolute inset-y-0 left-0 rounded-full ${complete ? "bg-sage" : "bg-tan"}`}
          style={{ width: `${pct}%` }}
        />
      </span>
    </span>
  );
}

interface TaskStepsProps {
  task: Pick<Task, "_id" | "steps">;
  /** Recebe a demanda atualizada pela API depois de cada alteração. */
  onChange?: (task: Task) => void;
  /** Título da seção (label-caps). */
  title?: string;
  /** Versão enxuta (sem renomear nem excluir). */
  compact?: boolean;
  /** Pessoas sugeridas para as etapas (padrão: todos os usuários ativos). */
  people?: TaskPerson[];
}

/**
 * Etapas da demanda (checklist dentro do cartão): adicionar, marcar, renomear, excluir,
 * arrastar para reordenar (no celular, setas), responsável e prazo de cada etapa.
 * Cada alteração é salva na hora. Concluir todas as etapas não conclui a demanda.
 */
export default function TaskSteps({
  task,
  onChange,
  title = "Etapas da demanda",
  compact = false,
  people: suggested,
}: TaskStepsProps) {
  const [steps, setSteps] = useState<TaskStep[]>(task.steps || []);
  const [taskId, setTaskId] = useState(task._id);
  const [source, setSource] = useState(task.steps);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [people, setPeople] = useState<TaskPerson[]>(suggested || []);
  // Arrastar: etapa segurada pela alça e ordem antes de começar (para salvar só se mudou).
  const [armed, setArmed] = useState("");
  const [dragId, setDragId] = useState("");
  const dragStart = useRef<string[]>([]);

  // Lista sugerida (pode vir recriada a cada render): compara pelo conteúdo.
  const suggestedKey = (suggested || [])
    .map((person) => `${person._id}:${person.name}:${person.avatarUrl || ""}`)
    .join("|");
  const suggestedRef = useRef(suggested);
  suggestedRef.current = suggested;
  useEffect(() => {
    if (suggestedRef.current?.length) {
      setPeople(suggestedRef.current);
      return;
    }
    let alive = true;
    void loadPeople().then((list) => alive && setPeople(list));
    return () => {
      alive = false;
    };
  }, [suggestedKey]);

  // Outra demanda ou dados novos vindos de fora.
  if (task._id !== taskId || task.steps !== source) {
    if (task._id !== taskId) {
      setEditing(null);
      setText("");
    }
    setTaskId(task._id);
    setSource(task.steps);
    setSteps(task.steps || []);
  }

  const { done, total } = stepsCount(steps);

  async function run(action: () => Promise<Task>, fallback: string) {
    setError("");
    try {
      const saved = await action();
      setSteps(saved.steps || []);
      onChange?.(saved);
      return true;
    } catch (err) {
      setError(apiError(err, fallback));
      setSteps(task.steps || []);
      return false;
    }
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    if (
      await run(
        () => tasksApi.addStep(task._id, value),
        "Não foi possível adicionar a etapa.",
      )
    )
      setText("");
    setBusy(false);
  }

  function toggle(step: TaskStep) {
    setSteps((current) =>
      current.map((item) =>
        item._id === step._id ? { ...item, done: !step.done } : item,
      ),
    );
    void run(
      () => tasksApi.updateStep(task._id, step._id, { done: !step.done }),
      "Não foi possível marcar a etapa.",
    );
  }

  function rename() {
    if (!editing) return;
    const step = steps.find((item) => item._id === editing.id);
    const value = editing.text.trim();
    setEditing(null);
    if (!step || !value || value === step.text) return;
    setSteps((current) =>
      current.map((item) =>
        item._id === step._id ? { ...item, text: value } : item,
      ),
    );
    void run(
      () => tasksApi.updateStep(task._id, step._id, { text: value }),
      "Não foi possível renomear a etapa.",
    );
  }

  function remove(step: TaskStep) {
    setSteps((current) => current.filter((item) => item._id !== step._id));
    void run(
      () => tasksApi.removeStep(task._id, step._id),
      "Não foi possível excluir a etapa.",
    );
  }

  function assign(step: TaskStep, personId: string) {
    const person = people.find((item) => item._id === personId);
    setSteps((current) =>
      current.map((item) =>
        item._id === step._id
          ? {
              ...item,
              assigneeId: personId || undefined,
              assigneeName: person?.name,
              assigneeAvatar: person?.avatarUrl,
            }
          : item,
      ),
    );
    void run(
      () => tasksApi.updateStep(task._id, step._id, { assigneeId: personId }),
      "Não foi possível atribuir a etapa.",
    );
  }

  function setDue(step: TaskStep, dueDate: string) {
    setSteps((current) =>
      current.map((item) =>
        item._id === step._id ? { ...item, dueDate } : item,
      ),
    );
    void run(
      () => tasksApi.updateStep(task._id, step._id, { dueDate }),
      "Não foi possível salvar o prazo da etapa.",
    );
  }

  function saveOrder(next: TaskStep[]) {
    void run(
      () =>
        tasksApi.reorderSteps(
          task._id,
          next.map((step) => step._id),
        ),
      "Não foi possível reordenar as etapas.",
    );
  }

  /** Setas (celular e teclado): sobe/desce uma posição e salva. */
  function move(step: TaskStep, delta: number) {
    const index = steps.findIndex((item) => item._id === step._id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= steps.length) return;
    const next = [...steps];
    next.splice(index, 1);
    next.splice(target, 0, step);
    setSteps(next);
    saveOrder(next);
  }

  /** Durante o arraste a lista já mostra a nova posição. */
  function dragOver(overId: string) {
    if (!dragId || overId === dragId) return;
    setSteps((current) => {
      const from = current.findIndex((item) => item._id === dragId);
      const to = current.findIndex((item) => item._id === overId);
      if (from < 0 || to < 0) return current;
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }

  function dragEnd() {
    const changed =
      steps.map((step) => step._id).join() !== dragStart.current.join();
    setDragId("");
    setArmed("");
    if (changed) saveOrder(steps);
  }

  const reorderable = steps.length > 1;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="label-caps">{title}</p>
        {total ? (
          <span
            className={`text-[12px] font-semibold tabular-nums ${done === total ? "text-sage" : "text-charcoal/55"}`}
          >
            {done} de {total}
          </span>
        ) : null}
      </div>
      {total ? (
        <div
          className="mb-3 h-1.5 overflow-hidden rounded-full bg-charcoal/[0.08]"
          aria-hidden
        >
          <div
            className={`h-full rounded-full transition-all ${done === total ? "bg-sage" : "bg-tan"}`}
            style={{ width: `${Math.round((done / total) * 100)}%` }}
          />
        </div>
      ) : null}

      <ul className="space-y-1">
        {steps.map((step, index) => (
          <li
            key={step._id}
            draggable={armed === step._id}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", step._id);
              dragStart.current = steps.map((item) => item._id);
              setDragId(step._id);
            }}
            onDragOver={(event) => {
              if (!dragId) return;
              event.preventDefault();
              dragOver(step._id);
            }}
            onDrop={(event) => event.preventDefault()}
            onDragEnd={dragEnd}
            className={`group flex flex-wrap items-start gap-1.5 rounded-xl px-1 py-1.5 transition hover:bg-charcoal/[0.03] ${dragId === step._id ? "bg-tan/[0.06] opacity-60 ring-1 ring-tan/30" : ""}`}
          >
            {reorderable ? (
              <>
                <span
                  className="mt-0.5 hidden h-5 w-4 shrink-0 cursor-grab items-center justify-center text-charcoal/25 transition hover:text-charcoal/60 active:cursor-grabbing [@media(hover:hover)]:flex"
                  aria-hidden
                  title="Arraste para reordenar"
                  onMouseDown={() => setArmed(step._id)}
                  onMouseUp={() => !dragId && setArmed("")}
                >
                  <HiOutlineBars3 className="h-4 w-4" />
                </span>
                <span className="flex shrink-0 flex-col [@media(hover:hover)]:sr-only [@media(hover:hover)]:focus-within:not-sr-only">
                  <button
                    type="button"
                    className="flex h-3.5 w-5 items-center justify-center text-charcoal/40 disabled:opacity-25"
                    aria-label={`Subir etapa ${step.text}`}
                    disabled={index === 0}
                    onClick={() => move(step, -1)}
                  >
                    <HiOutlineChevronUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    className="flex h-3.5 w-5 items-center justify-center text-charcoal/40 disabled:opacity-25"
                    aria-label={`Descer etapa ${step.text}`}
                    disabled={index === steps.length - 1}
                    onClick={() => move(step, 1)}
                  >
                    <HiOutlineChevronDown className="h-3 w-3" />
                  </button>
                </span>
              </>
            ) : null}
            <button
              type="button"
              role="checkbox"
              aria-checked={step.done}
              aria-label={step.text}
              onClick={() => toggle(step)}
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition ${step.done ? "border-sage bg-sage text-white" : "border-charcoal/25 hover:border-tan"}`}
            >
              {step.done ? <HiCheck className="h-3.5 w-3.5" /> : null}
            </button>
            {editing?.id === step._id ? (
              <input
                ref={(element) => {
                  // Ao abrir a edição: foca e seleciona o texto.
                  if (element && document.activeElement !== element) {
                    element.focus();
                    element.select();
                  }
                }}
                className="input-search !py-1 min-w-0 flex-1 text-sm"
                aria-label="Renomear etapa"
                value={editing.text}
                maxLength={300}
                onChange={(event) =>
                  setEditing({ id: step._id, text: event.target.value })
                }
                onBlur={rename}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    rename();
                  }
                  if (event.key === "Escape") setEditing(null);
                }}
              />
            ) : (
              <div className="min-w-[7rem] flex-1 pl-1">
                {compact ? (
                  <span
                    className={`block break-words text-sm ${step.done ? "text-charcoal/45 line-through" : "text-charcoal"}`}
                  >
                    {step.text}
                  </span>
                ) : (
                  <button
                    type="button"
                    className={`block w-full break-words text-left text-sm ${step.done ? "text-charcoal/45 line-through" : "text-charcoal"}`}
                    title="Clique para renomear"
                    onClick={() =>
                      setEditing({ id: step._id, text: step.text })
                    }
                  >
                    {step.text}
                  </button>
                )}
                {step.done && step.doneAt ? (
                  <span className="block text-[11px] text-charcoal/40">
                    {step.doneByName ? `${step.doneByName} · ` : ""}
                    {formatDateTime(step.doneAt)}
                  </span>
                ) : null}
              </div>
            )}
            {editing?.id !== step._id ? (
              <div className="ml-auto flex shrink-0 items-center gap-0.5">
                <StepDue step={step} onPick={(date) => setDue(step, date)} />
                <StepAssignee
                  step={step}
                  people={people}
                  onPick={(personId) => assign(step, personId)}
                />
                {!compact ? (
                  <button
                    type="button"
                    className="btn-ghost !h-6 !w-6 shrink-0 opacity-0 transition hover:text-burgundy focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                    aria-label={`Excluir etapa ${step.text}`}
                    onClick={() => remove(step)}
                  >
                    <HiOutlineXMark className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            ) : null}
          </li>
        ))}
        {!total ? (
          <li className="px-1.5 py-1 text-[13px] text-charcoal/45">
            Nenhuma etapa ainda.
          </li>
        ) : null}
      </ul>

      <form onSubmit={add} className="mt-2 flex items-center gap-2">
        <input
          className="input-search min-w-0 flex-1"
          placeholder={title === "Checklist" ? "Novo item" : "Nova etapa (ex.: roteiro, gravação, edição)"}
          aria-label="Nova etapa"
          maxLength={300}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button
          type="submit"
          className="btn-secondary shrink-0 !rounded-full !px-3"
          disabled={!text.trim() || busy}
          aria-label="Adicionar etapa"
        >
          <HiOutlinePlus className="h-4 w-4" />
          <span className="hidden sm:inline">Adicionar</span>
        </button>
      </form>
      {error ? <p className="mt-2 text-xs text-burgundy">{error}</p> : null}
    </div>
  );
}
