import { api } from "./api";

/* Dashboard de entregas (/projetos/entregas): GET /projects/deliveries/report. */

export interface DeliveryTotals {
  delivered: number;
  withDue: number;
  onTime: number;
  late: number;
  lateRate: number | null;
  lateDays: number;
  avgLateDays: number;
  changes: number;
  avgChanges: number;
  firstTimeRate: number | null;
  avgLeadDays: number;
  openLate: number;
  openLateDays: number;
}

export interface DeliveryGroup {
  id: string;
  label: string;
  delivered: number;
  late: number;
  lateRate: number | null;
  lateDays: number;
  changes: number;
}

export interface DeliveryRow {
  id: string;
  title: string;
  projectId: string;
  project: string;
  client: string;
  owner: string;
  type: string;
  dueDate: string;
  doneDate: string;
  lateDays: number | null;
  changes: number;
  /** Prazos a mais dados por pedidos de alteração. */
  extraDeadlines: number;
}

export interface DeliveryReport {
  period: { from: string; to: string };
  totals: DeliveryTotals;
  months: { month: string; onTime: number; late: number; changes: number }[];
  byClient: DeliveryGroup[];
  byProject: DeliveryGroup[];
  byPerson: DeliveryGroup[];
  byType: DeliveryGroup[];
  rows: DeliveryRow[];
}

export interface DeliveryReportMeta {
  clients: string[];
  projects: { id: string; name: string; client: string; archived: boolean }[];
}

export const deliveryReportApi = {
  get: async (params: { from: string; to: string; client?: string; projectId?: string }) =>
    (await api.get<{ data: DeliveryReport; meta: DeliveryReportMeta }>("/projects/deliveries/report", { params })).data,
};
