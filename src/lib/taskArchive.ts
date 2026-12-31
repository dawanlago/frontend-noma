import type { Task } from "@/types";

/*
 * Arquivo das Atividades. Uma concluída fica na tela até o último dia do mês em que foi concluída; na
 * virada do mês vai sozinha para "Arquivadas". A regra sai das datas (não há rotina que grave isso),
 * então vale na hora certa mesmo com o sistema fechado. Também dá para arquivar antes, à mão, e trazer
 * de volta: quem volta fica até o fim do mês corrente.
 */

type Archivable = Pick<Task, "done" | "doneAt" | "updatedAt" | "archivedAt" | "unarchivedAt">;

/** YYYY-MM no fuso do navegador. */
function monthOf(value: string) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function finishedAt(task: Archivable) {
  return task.doneAt || task.updatedAt;
}

/** Arquivada à mão. Concluir de novo depois de reabrir desfaz (o arquivamento é anterior à conclusão). */
export function archivedByHand(task: Archivable) {
  return Boolean(task.done && task.archivedAt && (!task.doneAt || Date.parse(task.archivedAt) >= Date.parse(task.doneAt)));
}

export function isArchived(task: Archivable, today: string) {
  if (!task.done) return false;
  if (archivedByHand(task)) return true;
  const finished = finishedAt(task);
  const kept = task.unarchivedAt && Date.parse(task.unarchivedAt) > Date.parse(finished) ? task.unarchivedAt : finished;
  return monthOf(kept) < today.slice(0, 7);
}

/** Mês da conclusão (YYYY-MM): agrupa a lista de arquivadas. */
export function finishedMonth(task: Archivable) {
  return monthOf(finishedAt(task));
}
