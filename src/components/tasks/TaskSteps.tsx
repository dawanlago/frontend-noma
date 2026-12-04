import { useState } from "react";
import { HiCheck, HiOutlinePlus, HiOutlineXMark } from "react-icons/hi2";
import { apiError } from "@/lib/errors";
import { tasksApi } from "@/lib/tasks";
import type { Task, TaskStep } from "@/types";
import { formatDateTime } from "@/utils/format";

/** "N de M" etapas concluídas. */
export function stepsCount(steps?: TaskStep[]) {
  const list = steps || [];
  return { done: list.filter((step) => step.done).length, total: list.length };
}

/** Indicador pequeno "2/5" com mini barra de progresso (cartões do quadro). */
export function StepsIndicator({ steps, className = "" }: { steps?: TaskStep[]; className?: string }) {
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
      <span className="relative h-1 w-8 overflow-hidden rounded-full bg-charcoal/[0.1]" aria-hidden>
        <span className={`absolute inset-y-0 left-0 rounded-full ${complete ? "bg-sage" : "bg-tan"}`} style={{ width: `${pct}%` }} />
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
}

/**
 * Etapas da demanda (checklist dentro do cartão): adicionar, marcar, renomear e excluir.
 * Cada alteração é salva na hora. Concluir todas as etapas não conclui a demanda.
 */
export default function TaskSteps({ task, onChange, title = "Etapas da demanda", compact = false }: TaskStepsProps) {
  const [steps, setSteps] = useState<TaskStep[]>(task.steps || []);
  const [taskId, setTaskId] = useState(task._id);
  const [source, setSource] = useState(task.steps);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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
    if (await run(() => tasksApi.addStep(task._id, value), "Não foi possível adicionar a etapa.")) setText("");
    setBusy(false);
  }

  function toggle(step: TaskStep) {
    setSteps((current) => current.map((item) => (item._id === step._id ? { ...item, done: !step.done } : item)));
    void run(() => tasksApi.updateStep(task._id, step._id, { done: !step.done }), "Não foi possível marcar a etapa.");
  }

  function rename() {
    if (!editing) return;
    const step = steps.find((item) => item._id === editing.id);
    const value = editing.text.trim();
    setEditing(null);
    if (!step || !value || value === step.text) return;
    setSteps((current) => current.map((item) => (item._id === step._id ? { ...item, text: value } : item)));
    void run(() => tasksApi.updateStep(task._id, step._id, { text: value }), "Não foi possível renomear a etapa.");
  }

  function remove(step: TaskStep) {
    setSteps((current) => current.filter((item) => item._id !== step._id));
    void run(() => tasksApi.removeStep(task._id, step._id), "Não foi possível excluir a etapa.");
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="label-caps">{title}</p>
        {total ? (
          <span className={`text-[12px] font-semibold tabular-nums ${done === total ? "text-sage" : "text-charcoal/55"}`}>
            {done} de {total}
          </span>
        ) : null}
      </div>
      {total ? (
        <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-charcoal/[0.08]" aria-hidden>
          <div className={`h-full rounded-full transition-all ${done === total ? "bg-sage" : "bg-tan"}`} style={{ width: `${Math.round((done / total) * 100)}%` }} />
        </div>
      ) : null}

      <ul className="space-y-1">
        {steps.map((step) => (
          <li key={step._id} className="group flex items-start gap-2.5 rounded-xl px-1.5 py-1.5 transition hover:bg-charcoal/[0.03]">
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
                onChange={(event) => setEditing({ id: step._id, text: event.target.value })}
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
              <div className="min-w-0 flex-1">
                {compact ? (
                  <span className={`block break-words text-sm ${step.done ? "text-charcoal/45 line-through" : "text-charcoal"}`}>{step.text}</span>
                ) : (
                  <button
                    type="button"
                    className={`block w-full break-words text-left text-sm ${step.done ? "text-charcoal/45 line-through" : "text-charcoal"}`}
                    title="Clique para renomear"
                    onClick={() => setEditing({ id: step._id, text: step.text })}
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
            {!compact && editing?.id !== step._id ? (
              <button
                type="button"
                className="btn-ghost !h-6 !w-6 shrink-0 opacity-0 transition hover:text-burgundy focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                aria-label={`Excluir etapa ${step.text}`}
                onClick={() => remove(step)}
              >
                <HiOutlineXMark className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </li>
        ))}
        {!total ? <li className="px-1.5 py-1 text-[13px] text-charcoal/45">Nenhuma etapa ainda.</li> : null}
      </ul>

      <form onSubmit={add} className="mt-2 flex items-center gap-2">
        <input
          className="input-search min-w-0 flex-1"
          placeholder="Nova etapa (ex.: roteiro, gravação, edição)"
          aria-label="Nova etapa"
          maxLength={300}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className="btn-secondary shrink-0 !rounded-full !px-3" disabled={!text.trim() || busy} aria-label="Adicionar etapa">
          <HiOutlinePlus className="h-4 w-4" />
          <span className="hidden sm:inline">Adicionar</span>
        </button>
      </form>
      {error ? <p className="mt-2 text-xs text-burgundy">{error}</p> : null}
    </div>
  );
}
