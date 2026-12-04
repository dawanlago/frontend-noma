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

/* ---------- Checklist do parecer → etapas das demandas mencionadas ---------- */

/** Mesmo critério do servidor: sem diferença de maiúsculas, acentos e espaços. */
export function normalizeStepText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Prévia local (até a resposta do servidor chegar): marcar/desmarcar itens do checklist marca a
 * etapa de mesmo texto em cada demanda mencionada acessível; a que falta aparece como nova.
 * `force` = deixar no estado do item; sem `force` só acrescenta a etapa que faltar.
 */
export function previewChecklistOnMentions(mentions: NoteMention[], items: { text: string; done: boolean; force: boolean }[]) {
  return mentions.map((mention) => {
    if (!mention.accessible) return mention;
    let steps = mention.steps;
    for (const item of items) {
      const key = normalizeStepText(item.text);
      if (!key) continue;
      const hit = steps.some((step) => normalizeStepText(step.text) === key);
      if (hit) {
        if (item.force) steps = steps.map((step) => (normalizeStepText(step.text) === key ? { ...step, done: item.done } : step));
      } else {
        steps = [...steps, { _id: `novo:${key}`, text: item.text.trim(), done: item.done }];
      }
    }
    return steps === mention.steps ? mention : { ...mention, steps };
  });
}

/** Itens do checklist que valem para as demandas (sem vínculo próprio). */
export const syncableItems = (checklist: NoteChecklistItem[]) => checklist.filter((item) => !item.taskId && item.text.trim());

/** Resumo do que o servidor fez nas demandas (para mostrar abaixo das demandas). */
export function stepSyncMessage(sync?: { updated: { title: string }[]; skipped: { title: string }[] }) {
  if (!sync) return "";
  const parts: string[] = [];
  if (sync.updated.length) parts.push(`Etapas atualizadas em ${sync.updated.length === 1 ? `"${sync.updated[0].title}"` : `${sync.updated.length} demandas`}.`);
  if (sync.skipped.length) parts.push(`Sem permissão para alterar: ${sync.skipped.map((item) => item.title || "demanda").join(", ")}.`);
  return parts.join(" ");
}
