import { api } from "./api";
import type { Task } from "@/types";

export type ProjectStatus = "planejamento" | "em_andamento" | "pausado" | "concluido" | "cancelado";

export const PROJECT_STATUSES: { value: ProjectStatus; label: string; chip: string }[] = [
  { value: "planejamento", label: "Planejamento", chip: "bg-charcoal/[0.06] text-charcoal/65" },
  { value: "em_andamento", label: "Em andamento", chip: "bg-tan/10 text-tan" },
  { value: "pausado", label: "Pausado", chip: "bg-gold/10 text-gold" },
  { value: "concluido", label: "Concluído", chip: "bg-sage/[0.12] text-sage" },
  { value: "cancelado", label: "Cancelado", chip: "bg-burgundy/[0.08] text-burgundy" },
];

export const ACTIVE_STATUSES: ProjectStatus[] = ["planejamento", "em_andamento", "pausado"];

export function statusInfo(status: ProjectStatus) {
  return PROJECT_STATUSES.find((item) => item.value === status) || PROJECT_STATUSES[0];
}

export interface ProjectPhase {
  _id?: string;
  name: string;
  weight: number;
  manualProgress: number;
}

export interface PhaseProgress {
  phaseId: string;
  total: number;
  done: number;
  percent: number;
  /** Etapa sem demandas: o % vem do valor manual. */
  manual: boolean;
}

export interface ProjectProgress {
  percent: number;
  phases: PhaseProgress[];
  tasksTotal: number;
  tasksDone: number;
}

export interface Project {
  _id: string;
  ownerId: string;
  ownerName: string;
  ownerAvatar: string;
  supervisorId?: string;
  supervisorName: string;
  supervisorAvatar: string;
  name: string;
  contactId?: string;
  companyId?: string;
  clientName: string;
  leadId?: string;
  proposalId?: string;
  briefingId?: string;
  value: number;
  status: ProjectStatus;
  startDate: string;
  dueDate: string;
  phases: (ProjectPhase & { _id: string })[];
  notes: string;
  completedAt?: string;
  progress: ProjectProgress;
  late: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ProjectTask = Task & { projectId?: string; phaseId?: string; ownerAvatar?: string };

export interface LinkedDoc {
  _id: string;
  title: string;
  updatedAt: string;
}

export interface ProjectDetail extends Project {
  tasks: ProjectTask[];
  proposal: LinkedDoc | null;
  briefing: LinkedDoc | null;
  lead: { _id: string; name: string; status: string } | null;
}

export interface LinkableDoc extends LinkedDoc {
  leadId: string;
  clientName: string;
}

export type ProjectPayload = Partial<{
  name: string;
  contactId: string;
  companyId: string;
  clientName: string;
  leadId: string;
  proposalId: string;
  briefingId: string;
  value: number;
  status: ProjectStatus;
  startDate: string;
  dueDate: string;
  ownerId: string;
  supervisorId: string;
  notes: string;
  phases: ProjectPhase[];
}>;

export type ProjectTaskPayload = Partial<{
  title: string;
  ownerId: string;
  dueDate: string;
  phaseId: string;
  done: boolean;
  notes: string;
}>;

export const projectsApi = {
  list: async (params?: { status?: string; ownerId?: string }) =>
    (await api.get<{ data: Project[] }>("/projects", { params })).data.data,
  get: async (id: string) => (await api.get<{ data: ProjectDetail }>(`/projects/${id}`)).data.data,
  create: async (payload: ProjectPayload) => (await api.post<{ data: ProjectDetail }>("/projects", payload)).data.data,
  update: async (id: string, payload: ProjectPayload) => (await api.patch<{ data: ProjectDetail }>(`/projects/${id}`, payload)).data.data,
  remove: async (id: string) => {
    await api.delete(`/projects/${id}`);
  },
  fromLead: async (leadId: string) =>
    (await api.post<{ data: ProjectDetail; existing: boolean }>(`/projects/from-lead/${leadId}`, {})).data,
  addTask: async (id: string, payload: ProjectTaskPayload) =>
    (await api.post<{ data: ProjectTask }>(`/projects/${id}/tasks`, payload)).data.data,
  updateTask: async (id: string, taskId: string, payload: ProjectTaskPayload) =>
    (await api.patch<{ data: ProjectTask }>(`/projects/${id}/tasks/${taskId}`, payload)).data.data,
  removeTask: async (id: string, taskId: string) => {
    await api.delete(`/projects/${id}/tasks/${taskId}`);
  },
  template: async () => (await api.get<{ data: { phases: ProjectPhase[] } }>("/projects/template")).data.data.phases,
  saveTemplate: async (phases: ProjectPhase[]) =>
    (await api.put<{ data: { phases: ProjectPhase[] } }>("/projects/template", { phases })).data.data.phases,
  documents: async (tool: "proposal" | "briefing") =>
    (await api.get<{ data: LinkableDoc[] }>(`/projects/documents/${tool}`)).data.data,
};
