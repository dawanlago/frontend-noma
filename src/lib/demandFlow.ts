/*
 * Regras das demandas nas etapas (espelho de backend src/lib/demandFlow.ts):
 * - etapa final (Finalizado, Concluído, Entregue, Publicado): mover para ela conclui a demanda;
 * - "Pedir alteração" só fora da Caixa de entrada e das etapas até a Edição; volta por padrão para a Edição.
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
  const index = phases.findIndex((phase) => phase._id === phaseId);
  if (index < 0) return false;
  if (isInboxPhaseName(phases[index].name)) return false;
  const editIndex = phases.findIndex((phase) => isEditPhaseName(phase.name));
  return !(editIndex >= 0 && index <= editIndex);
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
