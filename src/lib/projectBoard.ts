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
  /** Descrição e etapas (checklist) copiadas para a demanda criada. */
  notes?: string;
  steps?: string[];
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
  /** Oculto: fora da lista de modelos ao criar cartão (fica em "Modelos ocultos"). */
  hidden?: boolean;
  createdAt: string;
}

/** Cartão existente no formato de modelo (GET /projects/:id/template-shape). */
export interface TemplateShape {
  name: string;
  recurrence: Recurrence;
  deliveryType: string;
  format: string;
  phases: TemplatePhase[];
}

export type CardTemplatePayload = Partial<Omit<CardTemplate, "_id" | "createdAt">>;

/** Modelos visíveis (lista ao criar) e ocultos (seção "Modelos ocultos"). */
export function splitTemplates(templates: CardTemplate[]) {
  return { visible: templates.filter((item) => !item.hidden), hidden: templates.filter((item) => item.hidden) };
}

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
  /** Exclui vários modelos de uma vez (limpeza de modelos repetidos). */
  removeTemplates: async (ids: string[]) =>
    (await api.post<{ data: { deleted: number } }>("/project-card-templates/bulk-delete", { ids })).data.data,
  renameTemplate: async (id: string, name: string) => (await api.patch<{ data: CardTemplate }>(`/project-card-templates/${id}`, { name })).data.data,
  setTemplateHidden: async (id: string, hidden: boolean) =>
    (await api.patch<{ data: CardTemplate }>(`/project-card-templates/${id}`, { hidden })).data.data,
  /** Salva um cartão existente como modelo; `hideProject` tira o cartão do quadro. */
  templateFromProject: async (projectId: string, payload: { name?: string; hideProject?: boolean }) =>
    (await api.post<{ data: CardTemplate; hiddenFromBoard: boolean }>(`/project-card-templates/from-project/${projectId}`, payload)).data,
  templateShape: async (projectId: string) => (await api.get<{ data: TemplateShape }>(`/projects/${projectId}/template-shape`)).data.data,
};

/* ---------- Ordem dos cartões (quadro, lista e demandas do projeto) ---------- */

export type CardSort = "manual" | "created" | "deadline" | "alpha";

export const CARD_SORTS: { value: CardSort; label: string }[] = [
  { value: "manual", label: "Padrão" },
  { value: "created", label: "Data de criação" },
  { value: "deadline", label: "Prazo de entrega" },
  { value: "alpha", label: "Ordem alfabética" },
];

export function isCardSort(value: unknown): value is CardSort {
  return typeof value === "string" && CARD_SORTS.some((item) => item.value === value);
}

/**
 * Ordena sem mudar a ordem original nos empates. "manual" mantém a ordem que veio do servidor;
 * criação = mais recentes primeiro; prazo = mais perto primeiro (sem prazo no fim); alfabética A→Z.
 */
export function sortCards<T>(items: T[], sort: CardSort, get: (item: T) => { name: string; createdAt?: string; dueDate?: string }): T[] {
  if (sort === "manual") return items;
  const indexed = items.map((item, index) => ({ item, index, key: get(item) }));
  indexed.sort((a, b) => {
    let diff = 0;
    if (sort === "created") diff = (b.key.createdAt || "").localeCompare(a.key.createdAt || "");
    else if (sort === "deadline") {
      const da = a.key.dueDate || "";
      const db = b.key.dueDate || "";
      diff = da && db ? da.localeCompare(db) : da ? -1 : db ? 1 : 0;
    } else diff = a.key.name.localeCompare(b.key.name, "pt-BR", { sensitivity: "base", numeric: true });
    return diff || a.index - b.index;
  });
  return indexed.map((entry) => entry.item);
}

/** Ordem escolhida, lembrada no navegador (cada tela com a sua chave). */
export function readCardSort(key: string): CardSort {
  try {
    const saved = localStorage.getItem(key);
    return isCardSort(saved) ? saved : "manual";
  } catch {
    return "manual";
  }
}

export function saveCardSort(key: string, sort: CardSort) {
  try {
    localStorage.setItem(key, sort);
  } catch {
    /* sem armazenamento local */
  }
}
