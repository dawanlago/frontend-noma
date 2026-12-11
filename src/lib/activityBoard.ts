import type { Task } from "@/types";
import type { TaskPayload } from "./tasks";

/** Colunas do quadro de Atividades (e a ordem dos cartões de resumo/filtro). */
export type BoardColumn = "overdue" | "pending" | "today" | "changes" | "done";

export const BOARD_COLUMNS: { key: BoardColumn; label: string; tone: string }[] = [
  { key: "overdue", label: "Atrasadas", tone: "text-burgundy" },
  { key: "pending", label: "Pendentes", tone: "text-tan" },
  { key: "today", label: "Para hoje", tone: "text-gold" },
  { key: "changes", label: "Alterações", tone: "text-burgundy" },
  { key: "done", label: "Concluídas", tone: "text-sage" },
];

function addDays(iso: string, days: number) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Demanda em alteração: pedido de alteração aberto ou etiqueta "Alteração" (não concluída). */
export function inChanges(task: Pick<Task, "done" | "changeRequestOpen" | "labelIds">, changeLabelId?: string) {
  if (task.done) return false;
  return Boolean(task.changeRequestOpen || (changeLabelId && task.labelIds?.includes(changeLabelId)));
}

/**
 * Coluna de uma atividade: concluída; em alteração (demanda com pedido de alteração/etiqueta "Alteração");
 * atrasada (data passada); para hoje; pendente (futura ou sem data).
 */
export function boardColumnOf(task: Pick<Task, "done" | "dueDate" | "changeRequestOpen" | "labelIds">, today: string, changeLabelId?: string): BoardColumn {
  if (task.done) return "done";
  if (inChanges(task, changeLabelId)) return "changes";
  if (task.dueDate && task.dueDate < today) return "overdue";
  if (task.dueDate === today) return "today";
  return "pending";
}

/**
 * O que muda ao soltar uma atividade numa coluna (null = não dá para mover para lá):
 * - Concluídas: conclui;
 * - Para hoje: reabre (se preciso) e passa a data para hoje;
 * - Pendentes: reabre; se a data for hoje ou passada, adia para amanhã (sem data ou futura fica como está);
 * - Atrasadas: só reabrindo uma concluída cuja data já passou (não se "atrasa" uma atividade).
 */
export function boardMove(
  task: Pick<Task, "done" | "dueDate" | "changeRequestOpen" | "labelIds">,
  target: BoardColumn,
  today: string,
  changeLabelId?: string,
): Pick<TaskPayload, "done" | "dueDate"> | null {
  // "Alterações" só recebe demandas pelo "Pedir alteração" (na demanda), não arrastando.
  if (target === "changes") return null;
  if (boardColumnOf(task, today, changeLabelId) === target) return null;
  switch (target) {
    case "done":
      return { done: true };
    case "today":
      return { ...(task.done ? { done: false } : {}), dueDate: today };
    case "pending": {
      const keepsDate = !task.dueDate || task.dueDate > today;
      return { ...(task.done ? { done: false } : {}), ...(keepsDate ? {} : { dueDate: addDays(today, 1) }) };
    }
    case "overdue":
      return task.done && task.dueDate && task.dueDate < today ? { done: false } : null;
    default:
      return null;
  }
}
