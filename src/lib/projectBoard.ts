import { api } from "./api";
import type { DurationUnit, Project, ProjectDetail, ProjectKind, ProjectPayload, ProjectStatus } from "./projects";

/** Etapa (coluna) do quadro de projetos. `done` = etapa de entrega (conclui o projeto). */
export interface BoardStage {
  _id: string;
  name: string;
  done: boolean;
}

/** Por projeto: etapa do quadro (já resolvida), tempo registrado e nº de atualizações. */
export type BoardStats = Record<string, { stageId: string; sec: number; updates: number }>;

export type Recurrence = "none" | "mensal" | "trimestral" | "semestral" | "anual";

export const RECURRENCES: { value: Recurrence; label: string; months: number }[] = [
  { value: "none", label: "Sem recorrência", months: 0 },
  { value: "mensal", label: "Mensal", months: 1 },
  { value: "trimestral", label: "Trimestral", months: 3 },
  { value: "semestral", label: "Semestral", months: 6 },
  { value: "anual", label: "Anual", months: 12 },
];

export function recurrenceLabel(value?: Recurrence) {
  return RECURRENCES.find((item) => item.value === value)?.label || "Sem recorrência";
}

/** Recorrência de um projeto (projetos antigos: recorrente sem campo = mensal). */
export function recurrenceOf(project: Pick<Project, "kind"> & { recurrence?: Recurrence }): Recurrence {
  if (project.recurrence && project.recurrence !== "none") return project.recurrence;
  return project.kind === "recorrente" ? "mensal" : "none";
}

/** Tipo e duração padrão ao escolher a recorrência (igual ao servidor). */
export function recurrenceShape(value: Recurrence): { kind: ProjectKind; durationValue: number; durationUnit: DurationUnit } {
  const months = RECURRENCES.find((item) => item.value === value)?.months || 0;
  return months ? { kind: "recorrente", durationValue: months, durationUnit: "meses" } : { kind: "unico", durationValue: 0, durationUnit: "dias" };
}

export interface TemplateDemand {
  title: string;
  type?: string;
  offsetDays?: number | null;
}

export interface TemplatePhase {
  name: string;
  weight: number;
  demands: TemplateDemand[];
}

export interface CardTemplate {
  _id: string;
  name: string;
  summary: string;
  recurrence: Recurrence;
  phases: TemplatePhase[];
  deliveryType: string;
  format: string;
  createdAt: string;
}

export type CardTemplatePayload = Partial<Omit<CardTemplate, "_id" | "createdAt">>;

export type CardPayload = Omit<ProjectPayload, "phases"> & {
  recurrence: Recurrence;
  phases: TemplatePhase[];
  deliveryType?: string;
  format?: string;
  leadId?: string;
  saveAsTemplate?: { name: string; summary?: string };
};

/** Status depois de mover (o servidor decide; usado para atualizar a tela na hora). */
export function statusAfterMove(status: ProjectStatus, target: BoardStage, stages: BoardStage[]): ProjectStatus {
  if (target.done) return "concluido";
  if (status === "concluido") return "em_andamento";
  if (status === "planejamento" && stages.findIndex((stage) => stage._id === target._id) > 0) return "em_andamento";
  return status;
}

export const boardApi = {
  stages: async () => (await api.get<{ data: { stages: BoardStage[] } }>("/projects/board")).data.data.stages,
  saveStages: async (stages: Partial<BoardStage>[]) =>
    (await api.put<{ data: { stages: BoardStage[] } }>("/projects/board", { stages })).data.data.stages,
  stats: async () => (await api.get<{ data: BoardStats }>("/projects/board/stats")).data.data,
  move: async (projectId: string, stageId: string) =>
    (await api.post<{ data: { _id: string; boardStageId: string; status: ProjectStatus } }>(`/projects/${projectId}/move`, { stageId })).data.data,
  createCard: async (payload: CardPayload) =>
    (await api.post<{ data: ProjectDetail; template: CardTemplate | null }>("/projects/cards", payload)).data,
  templates: async () => (await api.get<{ data: CardTemplate[] }>("/project-card-templates")).data.data,
  createTemplate: async (payload: CardTemplatePayload) =>
    (await api.post<{ data: CardTemplate }>("/project-card-templates", payload)).data.data,
  updateTemplate: async (id: string, payload: CardTemplatePayload) =>
    (await api.patch<{ data: CardTemplate }>(`/project-card-templates/${id}`, payload)).data.data,
  removeTemplate: async (id: string) => {
    await api.delete(`/project-card-templates/${id}`);
  },
};
