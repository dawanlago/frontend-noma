/*
 * Regras das demandas nas etapas (espelho de backend src/lib/demandFlow.ts):
 * - etapa final (Finalizado, Concluído, Entregue, Publicado): mover para ela conclui a demanda;
 * - "Pedir alteração" em qualquer etapa menos a Caixa de entrada; volta por padrão para a Edição.
 */

interface Phase {
  _id: string;
  name: string;
}

export const CHANGE_LABEL_NAME = "Alteração";

export function foldName(value: string) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function isFinalPhaseName(name: string) {
  return /^(\d+\.\s*)?(finalizad[oa]s?|concluid[oa]s?|entregues?|publicad[oa]s?|feit[oa]s?|done)\b/.test(foldName(name));
}

export function isInboxPhaseName(name: string) {
  const key = foldName(name);
  return key === "inbox" || key === "entrada" || key.startsWith("caixa de entrada");
}

export function isEditPhaseName(name: string) {
  return /\bedicao\b/.test(foldName(name));
}

export function defaultChangeTarget(phases: Phase[]) {
  return phases.find((phase) => isEditPhaseName(phase.name)) || phases.find((phase) => !isInboxPhaseName(phase.name) && !isFinalPhaseName(phase.name)) || phases[0];
}

export function canRequestChange(phases: Phase[], phaseId?: string) {
  const phase = phases.find((item) => item._id === phaseId);
  if (!phase) return true;
  return !isInboxPhaseName(phase.name);
}

/** Demanda com pedido de alteração aberto ou a etiqueta "Alteração" (e ainda não concluída). */
export function inChangeRequest(task: { done?: boolean; changeRequestOpen?: boolean; labelIds?: string[] }, changeLabelId?: string) {
  if (task.done) return false;
  return Boolean(task.changeRequestOpen || (changeLabelId && task.labelIds?.includes(changeLabelId)));
}

export function roundsText(rounds?: number) {
  if (!rounds) return "";
  return `${rounds} rodada${rounds === 1 ? "" : "s"} de ajuste`;
}

/** Soma dias úteis (segunda a sexta) a uma data AAAA-MM-DD. */
export function addBusinessDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  for (let left = days; left > 0; ) {
    value.setUTCDate(value.getUTCDate() + 1);
    if (value.getUTCDay() % 6 !== 0) left -= 1;
  }
  return value.toISOString().slice(0, 10);
}

/** Prazo sugerido para uma alteração: 2 dias úteis, sem encurtar o que já está combinado ("" = demanda sem prazo). */
export function suggestedDeadline(current: string, today: string) {
  if (!current) return "";
  const next = addBusinessDays(today, 2);
  return current > next ? current : next;
}

/** Prazos a mais dados por pedidos de alteração. */
export function extraDeadlines(task: { deadlines?: { dueDate: string; nextDue: string }[] }) {
  return (task.deadlines || []).filter((round) => round.nextDue && round.nextDue !== round.dueDate).length;
}
