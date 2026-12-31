import { api } from "@/lib/api";

/** Evento do feed "Atividade da equipe" (GET /activity/feed). */
export interface ActivityEvent {
  id: string;
  kind: "task_created" | "task_done" | "task_moved" | "lead" | "note" | "time" | "project_update";
  /** Onde aconteceu ("Projetos", "CRM", "Notas"...). */
  module: string;
  text: string;
  actorName: string;
  actorId?: string;
  actorAvatar?: string;
  /** ISO. */
  at: string;
  link?: string;
}

export const activityApi = {
  /** `area`: só o que é dos projetos (operacional) ou de vendas (comercial). */
  feed: async (limit = 20, area?: "operacional" | "comercial") => {
    const response = await api.get<{ data: ActivityEvent[] }>("/activity/feed", { params: { limit, area } });
    return response.data.data;
  },
};

/** "agora", "4 min", "2 h", "3 d" (tempo desde o evento). */
export function timeAgo(iso: string, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "agora";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.floor(hours / 24)} d`;
}
