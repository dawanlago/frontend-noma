import { api } from "./api";

/** Atualização do dia de um projeto/demanda (o que foi feito, travas e próximos passos). */
export interface ProjectUpdate {
  _id: string;
  projectId: string;
  taskId?: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

export const projectUpdatesApi = {
  list: async (projectId: string, taskId?: string) =>
    (await api.get<{ data: ProjectUpdate[] }>(`/projects/${projectId}/updates`, { params: taskId ? { taskId } : undefined })).data.data,
  create: async (projectId: string, payload: { text: string; taskId?: string }) =>
    (await api.post<{ data: ProjectUpdate }>(`/projects/${projectId}/updates`, payload)).data.data,
  remove: async (projectId: string, updateId: string) => {
    await api.delete(`/projects/${projectId}/updates/${updateId}`);
  },
};

/** "Hoje · 11:20", "Ontem · 09:05" ou "28/11 · 16:40". */
export function updateStamp(at: string, now = new Date()) {
  const date = new Date(at);
  const time = date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const day = (d: Date) => d.toLocaleDateString("en-CA");
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (day(date) === day(now)) return `Hoje · ${time}`;
  if (day(date) === day(yesterday)) return `Ontem · ${time}`;
  return `${date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} · ${time}`;
}
