import { api } from "./api";
import type { Task } from "@/types";

/** Campos editáveis de uma atividade/demanda (criação e painel de detalhes). */
export type TaskPayload = Partial<{
  title: string;
  type: string;
  dueDate: string;
  time: string;
  duration: number;
  done: boolean;
  notes: string;
  ownerId: string;
  assigneeIds: string[];
  leadId: string;
  projectId: string;
  phaseId: string;
}>;

/** Atividades com membros, comentários e detalhe (o CRUD simples segue em `resources.tasks`). */
export const tasksApi = {
  get: async (id: string) => (await api.get<{ data: Task }>(`/tasks/${id}`)).data.data,
  create: async (payload: TaskPayload) => (await api.post<{ data: Task }>("/tasks", payload)).data.data,
  update: async (id: string, payload: TaskPayload) => (await api.patch<{ data: Task }>(`/tasks/${id}`, payload)).data.data,
  remove: async (id: string) => {
    await api.delete(`/tasks/${id}`);
  },
  addComment: async (id: string, text: string) => (await api.post<{ data: Task }>(`/tasks/${id}/comments`, { text })).data.data,
  removeComment: async (id: string, commentId: string) => (await api.delete<{ data: Task }>(`/tasks/${id}/comments/${commentId}`)).data.data,
};
