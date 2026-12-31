import { api } from "./api";
import type { ProjectStatus } from "./projects";

/** Meu painel (dashboard individual por usuário): GET /me/dashboard e /me/agenda. */
export type DashRange = "week" | "month";

export interface Trend {
  delta: number;
  /** null quando o período anterior é zero. */
  pct: number | null;
  direction: "up" | "down" | "flat";
}

export interface DashEntry {
  _id: string;
  projectId?: string;
  taskId?: string;
  /** Demandas mencionadas no registro (quando houver). */
  taskIds?: string[];
  label: string;
  description: string;
  startedAt: string;
  endedAt: string | null;
  durationSec: number;
  running: boolean;
  projectName: string;
  taskTitle: string;
}

export interface MyDashboard {
  range: DashRange;
  period: { from: string; to: string; prevFrom: string; prevTo: string };
  /** O painel é de quem está logado. */
  self: boolean;
  canViewOthers: boolean;
  /** Pessoas da empresa (só para quem pode ver o painel dos outros). */
  members: { _id: string; name: string; avatarUrl: string }[] | null;
  profile: {
    _id: string;
    name: string;
    email: string;
    avatarUrl: string;
    roleName: string;
    memberSince: string;
    daysInCompany: number;
  };
  stats: {
    projectsActive: number;
    projectsDone: number;
    avgWeekSec: number;
    weeklyActivityPct: number;
    openTasks: number;
    overdueTasks: number;
  };
  kpis: {
    tasksDone: number;
    tasksDonePrev: number;
    tasksTrend: Trend;
    openDue: number;
    executionPct: number | null;
    executionPrev: number | null;
    executionTrend: Trend | null;
    trackedSec: number;
    trackedPrev: number;
    trackedTrend: Trend;
  };
  productivity: { weekSec: number; capacitySec: number; pct: number; series: { date: string; sec: number }[] };
  time: {
    recent: DashEntry[];
    split: { totalSec: number; parts: { key: string; name: string; sec: number; pct: number }[] };
  };
  projects: {
    active: { _id: string; name: string; clientName: string; status: ProjectStatus; dueDate: string; openTasks: number }[];
    activeCount: number;
    doneCount: number;
  };
  crm: {
    openCount: number;
    openValue: number;
    wonCount: number;
    wonValue: number;
    wonCountPrev: number;
    wonValuePrev: number;
    wonTrend: Trend;
  } | null;
  /** Demandas de projeto por situação (mesmas regras de /projetos/visao-geral). */
  projectsOverview?: {
    /** Pode abrir /projetos/visao-geral (admins e quem vê todos os projetos). */
    canOpenOverview: boolean;
    /** Da pessoa do painel (responsável ou membro). */
    mine: ProjectOverviewCounts;
    /** Da empresa toda: só para quem vê todos os projetos, no próprio painel. */
    team: ProjectOverviewCounts | null;
    weekEnd: string;
  };
  /** Só no próprio painel e para quem tem o Financeiro. */
  finance?: FinanceMonth | null;
  upcoming?: { late: number; items: UpcomingTask[] };
  /** null: a pessoa ainda não escolheu os atalhos. */
  shortcuts?: Shortcut[] | null;
}

export interface Shortcut {
  label: string;
  /** Página do sistema ("/crm") ou link https. */
  href: string;
}

export interface FinanceMonth {
  month: string;
  received: number;
  goal: number;
  /** null: sem meta definida para o mês. */
  pct: number | null;
  missing: number;
  upcoming: { _id: string; type: "income" | "expense"; title: string; date: string; value: number; late: boolean }[];
}

export interface UpcomingTask {
  _id: string;
  title: string;
  type: string;
  dueDate: string;
  time: string;
  late: boolean;
  projectId?: string;
  leadId?: string;
}

export interface ProjectOverviewCounts {
  late: number;
  thisWeek: number;
  inProgress: number;
  inChange: number;
  delivered: number;
}

export interface AgendaTask {
  _id: string;
  title: string;
  type: string;
  dueDate: string;
  time: string;
  done: boolean;
  projectId?: string;
  projectName: string;
  leadId?: string;
}

export interface MyAgenda {
  month: string;
  days: Record<string, { total: number; open: number }>;
  tasks: AgendaTask[];
  /** Dias do mês com a agenda fechada. */
  closed?: string[];
}

const params = (values: Record<string, string | undefined>) =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value)) as Record<string, string>;

export const myDashboardApi = {
  get: async (query: { userId?: string; range: DashRange }) =>
    (await api.get<{ data: MyDashboard }>("/me/dashboard", { params: params(query) })).data.data,
  saveShortcuts: async (items: Shortcut[]) => (await api.put<{ data: Shortcut[] }>("/me/shortcuts", { items })).data.data,
  agenda: async (query: { userId?: string; month: string }) =>
    (await api.get<{ data: MyAgenda }>("/me/agenda", { params: params(query) })).data.data,
};
