import type { Task } from "@/types";
import type { TaskPayload } from "./tasks";

/** Colunas do quadro de Atividades (e a ordem dos cartões de resumo/filtro). */
export type BoardColumn = "overdue" | "pending" | "today" | "done";

export const BOARD_COLUMNS: { key: BoardColumn; label: string; tone: string }[] = [
  { key: "overdue", label: "Atrasadas", tone: "text-burgundy" },
  { key: "pending", label: "Pendentes", tone: "text-tan" },
  { key: "today", label: "Para hoje", tone: "text-gold" },
  { key: "done", label: "Concluídas", tone: "text-sage" },
];

function addDays(iso: string, days: number) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Coluna de uma atividade: concluída; atrasada (data passada); para hoje; pendente (futura ou sem data). */
export function boardColumnOf(task: Pick<Task, "done" | "dueDate">, today: string): BoardColumn {
  if (task.done) return "done";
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
export function boardMove(task: Pick<Task, "done" | "dueDate">, target: BoardColumn, today: string): Pick<TaskPayload, "done" | "dueDate"> | null {
  if (boardColumnOf(task, today) === target) return null;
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
