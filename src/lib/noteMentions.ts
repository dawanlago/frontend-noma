import { tasksApi } from "./tasks";
import type { NoteChecklistItem, NoteMention } from "@/types";

/*
 * Demandas mencionadas nos pareceres: marcar uma etapa (ou a demanda inteira) pelo parecer
 * grava direto na demanda. A rota da demanda confere o acesso.
 */

/** PATCH /tasks/:id/steps/:stepId { done } (contrato das etapas da demanda). */
export async function setTaskStepDone(taskId: string, stepId: string, done: boolean) {
  await tasksApi.updateStep(taskId, stepId, { done });
}

/** Marca/desmarca a demanda como concluída. */
export async function setTaskDone(taskId: string, done: boolean) {
  await tasksApi.update(taskId, { done });
}

/** Atualiza o estado local depois de marcar uma etapa ou a demanda (sem stepId). */
export function applyMentionTick(mentions: NoteMention[], taskId: string, stepId: string | undefined, done: boolean) {
  return mentions.map((mention) => {
    if (mention._id !== taskId) return mention;
    if (!stepId) return { ...mention, done };
    return { ...mention, steps: mention.steps.map((step) => (step._id === stepId ? { ...step, done } : step)) };
  });
}

/** Itens do checklist ligados à mesma etapa/demanda acompanham a marcação. */
export function applyChecklistTick(checklist: NoteChecklistItem[], taskId: string, stepId: string | undefined, done: boolean) {
  return checklist.map((item) => (item.taskId === taskId && (item.stepId || undefined) === stepId ? { ...item, done } : item));
}

/** Rótulo do vínculo de um item do checklist. */
export function checklistLinkLabel(item: NoteChecklistItem, mentions: NoteMention[]) {
  if (!item.taskId) return "";
  const task = mentions.find((mention) => mention._id === item.taskId);
  if (!task) return "Demanda";
  if (!item.stepId) return `${task.title} (demanda)`;
  const step = task.steps.find((entry) => entry._id === item.stepId);
  return step ? `${task.title} › ${step.text}` : task.title;
}
