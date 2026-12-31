import { api } from "@/lib/api";
import type { ApiItemResponse } from "@/lib/resources";


/* Diário de bordo: o dia de trabalho de cada pessoa, por área. As demandas vêm de Projetos; as atividades, do CRM. */

export type DiaryArea = "producao" | "comercial";

export interface DiaryPerson {
  _id: string;
  name: string;
  avatarUrl?: string;
}

export interface DiaryStage {
  id: string;
  name: string;
  done: boolean;
  doneAt?: string;
  byName?: string;
  dueDate?: string;
}

export interface DiaryDemand {
  _id: string;
  title: string;
  client: string;
  type: string;
  projectId?: string;
  projectName: string;
  phaseId: string;
  /** "steps" = etapas da demanda; "phases" = colunas do projeto. */
  source: "steps" | "phases" | "none";
  stages: DiaryStage[];
  /** Posição da etapa atual (igual ao total quando todas terminaram). */
  current: number;
  dueDate: string;
  time: string;
  /** Prazo antes do último pedido de alteração. */
  previousDue: string;
  done: boolean;
  doneAt?: string;
  late: boolean;
  rounds: number;
  changes: { text: string; by: string; at: string }[];
  notes: { _id: string; text: string; by: string; at: string }[];
  link: string;
}

export interface DiaryDay {
  date: string;
  startedAt?: string;
  endedAt?: string;
  auto?: boolean;
  note: string;
}

export interface DiaryGuide {
  _id: string;
  title: string;
  spaceId?: string;
  checklist: { _id?: string; text: string; done: boolean }[];
}

export interface DiaryGoal {
  key: "contacts" | "followups" | "meetings" | "proposals";
  label: string;
  value: number;
  target: number;
}

export interface DiaryActivity {
  _id: string;
  title: string;
  subtitle: string;
  type: string;
  dueDate: string;
  time: string;
  done: boolean;
  late: boolean;
  link: string;
}

interface DiaryBase {
  person: DiaryPerson;
  own: boolean;
  /** Pessoas que posso ver (só eu, para quem não é gestor). */
  people: DiaryPerson[];
  canManage: boolean;
  today: string;
  day: DiaryDay;
}

export interface ProductionDiary extends DiaryBase {
  area: "producao";
  demands: DiaryDemand[];
  guides: DiaryGuide[];
}

export interface CommercialDiary extends DiaryBase {
  area: "comercial";
  goals: DiaryGoal[];
  activities: DiaryActivity[];
  /** Próximos 7 dias. */
  week: { date: string; items: DiaryActivity[] }[];
  month: { value: number; goal: number; contracts: number; contractsGoal: number; proposals: number; proposalsGoal: number };
  guides: DiaryGuide[];
}

export type Diary = ProductionDiary | CommercialDiary;

export interface DiaryCard {
  date: string;
  area: DiaryArea;
  total: number;
  done: number;
  startedAt?: string;
  endedAt?: string;
}

export interface DiarySettings {
  area: DiaryArea;
  spaceId: string;
  onStart: boolean;
  onDone: boolean;
  onEnd: boolean;
  /** Etapas que avisam o espaço, por tipo de demanda (tipo ausente = todas avisam). */
  stages: { type: string; names: string[] }[];
  /** Tipos de demanda e as etapas que existem em Projetos. */
  options: { type: string; names: string[] }[];
  goals: Record<DiaryGoal["key"], number>;
  spaces: { _id: string; name: string }[];
  canEdit: boolean;
}

export interface HistoryDemand extends DiaryDemand {
  startDate: string;
  /** Horas registradas por dia. */
  hours: { date: string; sec: number }[];
  long: boolean;
}

export interface HistoryDay {
  date: string;
  startedAt?: string;
  endedAt?: string;
  auto?: boolean;
  note: string;
  goals: DiaryGoal[];
  done: DiaryActivity[];
  notDone: DiaryActivity[];
  /** Média das metas do dia (0 a 100). */
  pct: number;
}

export interface HistoryLead {
  _id: string;
  name: string;
  company: string;
  value: number;
  status: "open" | "won" | "lost";
  late: boolean;
  nextActionDate: string;
  stage: string;
  stageIndex: number;
  /** Proposta enviada ou em fase de fechamento; senão, prospecção. */
  group: "propostas" | "prospeccao";
  stages: { name: string; at?: string }[];
  events: { at: string; text: string; by: string }[];
}

interface HistoryBase {
  person: DiaryPerson;
  people: DiaryPerson[];
  today: string;
  from: string;
  to: string;
}
export interface ProductionHistory extends HistoryBase {
  area: "producao";
  demands: HistoryDemand[];
}
export interface CommercialHistory extends HistoryBase {
  area: "comercial";
  days: HistoryDay[];
  leads: HistoryLead[];
}

const get = async <T>(path: string, params?: Record<string, string>) => (await api.get<ApiItemResponse<T>>(path, { params })).data.data;

export const diaryApi = {
  get: (area: DiaryArea, userId = "") => get<Diary>("/diary", { area, ...(userId ? { userId } : {}) }),
  card: (area: DiaryArea) => get<DiaryCard>("/diary/card", { area }),
  start: async (area: DiaryArea) => (await api.post<ApiItemResponse<DiaryDay>>("/diary/start", { area })).data.data,
  end: async (area: DiaryArea, note: string) => (await api.post<ApiItemResponse<DiaryDay>>("/diary/end", { area, note })).data.data,
  settings: (area: DiaryArea) => get<DiarySettings>("/diary/settings", { area }),
  saveSettings: async (area: DiaryArea, payload: Partial<DiarySettings>) => (await api.put<ApiItemResponse<DiarySettings>>("/diary/settings", { ...payload, area })).data.data,
  setGoal: async (payload: { value: number; contracts: number; proposals: number }) => {
    await api.put("/diary/goal", payload);
  },
  history: (area: DiaryArea, from: string, to: string, userId = "") => get<ProductionHistory | CommercialHistory>("/diary/history", { area, from, to, ...(userId ? { userId } : {}) }),
};
