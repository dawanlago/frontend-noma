import { api } from "./api";

/** Demanda mencionada num registro de tempo. */
export interface TimeEntryTask {
  _id: string;
  title: string;
  projectId?: string;
  /** Só no front (escolha de demandas). */
  projectName?: string;
  done?: boolean;
}

/** Registro de tempo (timer ou lançamento manual). `endedAt` null = timer rodando. */
export interface TimeEntry {
  _id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  projectId?: string;
  /** Primeira demanda mencionada (compatibilidade: = taskIds[0]). */
  taskId?: string;
  /** Demandas em que se trabalhou (o tempo conta para cada uma). */
  taskIds?: string[];
  /** Demandas mencionadas, com título (as removidas não vêm). */
  tasks?: TimeEntryTask[];
  leadId?: string;
  /** Texto livre para tempo sem projeto (ex.: "Comercial"). */
  label: string;
  description: string;
  startedAt: string;
  endedAt: string | null;
  /** Segundos (rodando: o que já correu quando a lista foi carregada). */
  durationSec: number;
  source: "timer" | "manual";
  running?: boolean;
  projectName?: string;
  taskTitle?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type TimeRange = "today" | "week" | "month" | "all";

export interface TimeSummary {
  range?: TimeRange;
  from?: string;
  to?: string;
  totalSec: number;
  /** Tempo sem projeto vem agrupado pelo rótulo, com `projectId: null`. */
  byProject: { projectId: string | null; name: string; sec: number }[];
  byTask: { taskId: string; title: string; sec: number }[];
  byUser: {
    userId: string;
    name: string;
    avatar: string;
    sec: number;
    /** taskTitle: títulos das demandas mencionadas, separados por vírgula. */
    running: { projectName: string; taskTitle: string; tasks?: { _id: string; title: string }[]; startedAt: string } | null;
  }[];
  /** Segundos por dia (hoje: últimos 7 dias; semana: seg–dom; mês: dias do mês; all: últimos 30). */
  series: { date: string; sec: number }[];
}

export type TeamStatus = "ativo" | "livre" | "pausa";

export interface TeamMember {
  userId: string;
  name: string;
  role: string;
  roleName: string;
  avatar: string;
  status: TeamStatus;
  /** taskTitle: demandas mencionadas no timer ("Natal – ACN, Teaser") ou a descrição. */
  current: { projectName: string; taskTitle: string; tasks?: { _id: string; title: string }[]; startedAt?: string } | null;
  openTasks: number;
  overdueTasks: number;
  sec: number;
  /** 0–100: maior entre atividades abertas ÷ 8 e tempo ÷ 8h por dia útil do período. */
  loadPct: number;
}

export interface TimeLinks {
  projectId?: string;
  taskId?: string;
  /** Demandas mencionadas (substitui taskId; a primeira vira o taskId). */
  taskIds?: string[];
  leadId?: string;
  label?: string;
  description?: string;
}

export interface ManualEntryPayload extends TimeLinks {
  /** ISO. */
  startedAt: string;
  /** ISO (ou use durationSec). */
  endedAt?: string;
  durationSec?: number;
}

export interface EntriesQuery {
  /** YYYY-MM-DD (padrão: 30 dias antes de `to`). */
  from?: string;
  /** YYYY-MM-DD (padrão: hoje). */
  to?: string;
  projectId?: string;
  taskId?: string;
  userId?: string;
}

const clean = <T extends object>(params: T) =>
  Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== "")) as Partial<T>;

/** Ids das demandas mencionadas num registro (novos: taskIds; antigos: taskId). */
export function entryTaskIds(entry: Pick<TimeEntry, "taskId" | "taskIds"> | null | undefined): string[] {
  if (!entry) return [];
  return [...new Set([...(entry.taskId ? [entry.taskId] : []), ...(entry.taskIds || [])].filter(Boolean))];
}

/** "[P02.12] Natal – ACN, Teaser" (títulos das demandas mencionadas). */
export function entryTasksLabel(entry: Pick<TimeEntry, "tasks" | "taskTitle">): string {
  const titles = (entry.tasks || []).map((task) => task.title).filter(Boolean);
  return titles.length ? titles.join(", ") : entry.taskTitle || "";
}

export const timeApi = {
  active: async () => (await api.get<{ data: TimeEntry | null }>("/time/active")).data.data,
  start: async (payload: TimeLinks = {}) => (await api.post<{ data: TimeEntry }>("/time/start", clean(payload))).data.data,
  stop: async () => (await api.post<{ data: TimeEntry | null }>("/time/stop", {})).data.data,
  entries: async (query: EntriesQuery = {}) => (await api.get<{ data: TimeEntry[] }>("/time/entries", { params: clean(query) })).data.data,
  create: async (payload: ManualEntryPayload) => (await api.post<{ data: TimeEntry }>("/time/entries", payload)).data.data,
  update: async (id: string, payload: Partial<ManualEntryPayload>) =>
    (await api.patch<{ data: TimeEntry }>(`/time/entries/${id}`, payload)).data.data,
  remove: async (id: string) => {
    await api.delete(`/time/entries/${id}`);
  },
  summary: async (params: { range?: TimeRange; projectId?: string; taskId?: string; userId?: string } = {}) =>
    (await api.get<{ data: TimeSummary }>("/time/summary", { params: clean(params) })).data.data,
  team: async (range: "today" | "week" = "today") => (await api.get<{ data: TeamMember[] }>("/time/team", { params: { range } })).data.data,
};

const pad = (n: number) => String(n).padStart(2, "0");

/** "1h 30min", "0h 45min" (como nos modelos). */
export function formatDuration(sec: number): string {
  const minutes = Math.floor(Math.max(0, Number(sec) || 0) / 60);
  return `${Math.floor(minutes / 60)}h ${pad(minutes % 60)}min`;
}

/** "00:42:18". */
export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** Segundos de um registro agora (rodando: conta até `now`). */
export function entrySeconds(entry: Pick<TimeEntry, "startedAt" | "endedAt" | "durationSec">, now = Date.now()): number {
  if (entry.endedAt) return Math.max(0, Math.floor(entry.durationSec || 0));
  return Math.max(0, Math.floor((now - new Date(entry.startedAt).getTime()) / 1000));
}

/** Data local YYYY-MM-DD. */
export function localDay(value: Date | string | number = new Date()): string {
  const date = new Date(value);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function shiftDay(day: string, delta: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return localDay(new Date(y, m - 1, d + delta));
}

/** "Hoje", "Ontem" ou "seg., 30/11". */
export function dayLabel(day: string, today = localDay()): string {
  if (day === today) return "Hoje";
  if (day === shiftDay(today, -1)) return "Ontem";
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });
}

/** "09:10". */
export function clockTime(value: string | Date): string {
  return new Date(value).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

/** O que o registro/timer está medindo: demandas, projeto ou rótulo. */
export function entryContext(entry: Pick<TimeEntry, "taskTitle" | "tasks" | "projectName" | "label" | "description">): string {
  return entryTasksLabel(entry) || entry.projectName || entry.label || entry.description || "Sem projeto";
}
