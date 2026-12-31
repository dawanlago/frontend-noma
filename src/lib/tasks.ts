import { api } from "./api";
import type { FileEntry, Task } from "@/types";
import type { FinishNotice } from "./finishNotice";
import { announceTaskChange } from "./taskSync";

/** Avisa as outras telas/abas (ex.: página do projeto) e devolve a atividade salva. */
function announced(task: Task) {
  if (task?._id && !task.offlinePending) announceTaskChange({ taskId: task._id, projectId: task.projectId || undefined });
  return task;
}

/** Novo arquivo (enviado ao Cloudinary) ou link. */
export type FileEntryPayload =
  | { kind: "file"; name: string; url: string; mime: string; size: number }
  | { kind: "link"; url: string; name?: string };

/** Campos editáveis de uma atividade/demanda (criação e painel de detalhes). */
export type TaskPayload = Partial<{
  title: string;
  type: string;
  dueDate: string;
  time: string;
  duration: number;
  done: boolean;
  /** Com `done`: a demanda fica na etapa em que está. */
  stay: boolean;
  /** Com `done`: quem avisar. */
  finishNotice: FinishNotice;
  /** Espaço que recebe a conclusão: "" = o do projeto, "none" = não publicar, ou o id. */
  completionSpace: string;
  notes: string;
  ownerId: string;
  assigneeIds: string[];
  leadId: string;
  projectId: string;
  phaseId: string;
  deliveryType: string;
  format: string;
  materialsUrl: string;
  referenceUrl: string;
  adjustmentRounds: number;
  customFields: { label: string; value: string }[];
  attachments: { name: string; url: string }[];
  useStandardCard: boolean;
  steps: { _id?: string; text: string; done?: boolean }[];
  editStartDate: string;
  difficulty: number;
  clientName: string;
  videosUrl: string;
  scriptUrl: string;
  briefingUrl: string;
  finalUrl: string;
  /** false = a atividade ligada ao projeto não aparece no quadro do projeto (colunas, progresso, visão geral). */
  hiddenFromProjectBoard: boolean;
}>;

/** Endereço da demanda no quadro do projeto: abre direto no cartão (fora do quadro, só o projeto). */
export function taskBoardHref(task: Pick<Task, "_id" | "projectId" | "hiddenFromProjectBoard">) {
  return `/projetos/${task.projectId}${task.hiddenFromProjectBoard ? "" : `?demanda=${task._id}`}`;
}

/** Atividades com membros, comentários e detalhe (o CRUD simples segue em `resources.tasks`). */
export const tasksApi = {
  get: async (id: string) => (await api.get<{ data: Task }>(`/tasks/${id}`)).data.data,
  create: async (payload: TaskPayload) => announced((await api.post<{ data: Task }>("/tasks", payload)).data.data),
  update: async (id: string, payload: TaskPayload) => announced((await api.patch<{ data: Task }>(`/tasks/${id}`, payload)).data.data),
  remove: async (id: string) => {
    await api.delete(`/tasks/${id}`);
    announceTaskChange({ taskId: id });
  },
  /** Arquiva (ou traz de volta) atividades concluídas na tela de Atividades. */
  archive: async (ids: string[], archived: boolean) =>
    (await api.post<{ data: Pick<Task, "_id" | "archivedAt" | "unarchivedAt">[] }>("/tasks/archive", { ids, archived })).data.data,
  addComment: async (id: string, text: string) => (await api.post<{ data: Task }>(`/tasks/${id}/comments`, { text })).data.data,
  removeComment: async (id: string, commentId: string) => (await api.delete<{ data: Task }>(`/tasks/${id}/comments/${commentId}`)).data.data,
  /** Etapas da demanda (checklist dentro do cartão). */
  addStep: async (id: string, text: string) => announced((await api.post<{ data: Task }>(`/tasks/${id}/steps`, { text })).data.data),
  updateStep: async (id: string, stepId: string, payload: { done?: boolean; text?: string; assigneeId?: string; dueDate?: string }) =>
    announced((await api.patch<{ data: Task }>(`/tasks/${id}/steps/${stepId}`, payload)).data.data),
  /** Nova ordem das etapas (arrastar). */
  reorderSteps: async (id: string, ids: string[]) => announced((await api.patch<{ data: Task }>(`/tasks/${id}/steps/order`, { ids })).data.data),
  /** Arquivos e links da demanda (devolvem a lista atualizada). */
  addFile: async (id: string, payload: FileEntryPayload) => (await api.post<{ data: FileEntry[] }>(`/tasks/${id}/files`, payload)).data.data,
  renameFile: async (id: string, fileId: string, name: string) => (await api.patch<{ data: FileEntry[] }>(`/tasks/${id}/files/${fileId}`, { name })).data.data,
  removeFile: async (id: string, fileId: string) => (await api.delete<{ data: FileEntry[] }>(`/tasks/${id}/files/${fileId}`)).data.data,
  /** "Pedir alteração": volta para a etapa escolhida (padrão: Edição), etiqueta "Alteração", +1 rodada e prazo novo. */
  requestChange: async (id: string, payload: { text: string; phaseId?: string; dueDate?: string }) =>
    announced((await api.post<{ data: Task }>(`/tasks/${id}/change-request`, payload)).data.data),
  removeStep: async (id: string, stepId: string) => announced((await api.delete<{ data: Task }>(`/tasks/${id}/steps/${stepId}`)).data.data),
};
