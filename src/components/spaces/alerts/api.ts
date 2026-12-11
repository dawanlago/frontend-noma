import { api } from "@/lib/api";

/*
 * Avisos por espaço (aba "Avisos"): tipos e chamadas à API. Ficam aqui, junto do painel,
 * para o recurso ser autocontido.
 */

export type AlertChannel = "system" | "email" | "whatsapp" | "space";
export type AlertFrequency = "instant" | "daily" | "weekly";
export type AlertLevel = "all" | "mentions" | "none";
export type SpaceEventKind = "pagesNew" | "pagesEdited" | "mural" | "chat" | "members";
export type AlertArea = "operacional" | "comercial";
export type AlertEventType =
  | "demand_finished"
  | "demand_created"
  | "demand_stage"
  | "demand_due_soon"
  | "demand_overdue"
  | "demand_change_request"
  | "lead_created"
  | "lead_stage"
  | "lead_hot"
  | "lead_followup_today"
  | "lead_stale";
export type RuleScope = "all" | "project" | "task" | "funnel";

export interface SpaceAlertPrefs {
  enabled: boolean;
  channels: AlertChannel[];
  frequency: AlertFrequency;
  events: Record<SpaceEventKind, AlertLevel>;
  phone: string;
}

export interface AlertRule {
  _id: string;
  area: AlertArea;
  event: AlertEventType;
  scope: RuleScope;
  projectId?: string;
  taskId?: string;
  funnelId?: string;
  stageId?: string;
  stageName?: string;
  days?: number;
  channels: AlertChannel[];
  enabled: boolean;
  sentence: string;
}

export interface SpaceAlerts {
  spaceId: string;
  spaceName: string;
  prefs: SpaceAlertPrefs;
  rules: AlertRule[];
  channels: { email: boolean; whatsapp: boolean };
}

export interface NamedStage {
  _id: string;
  name: string;
}

export interface AlertOptions {
  operational: boolean;
  commercial: boolean;
  projects: { _id: string; name: string; phases: NamedStage[] }[];
  phaseNames: string[];
  funnels: { _id: string; name: string; stages: NamedStage[] }[];
  stageNames: string[];
}

export interface DemandOption {
  _id: string;
  title: string;
  projectId: string;
  projectName: string;
  done: boolean;
}

export interface RuleDraft {
  area?: AlertArea;
  event?: AlertEventType;
  scope: RuleScope;
  projectId?: string;
  taskId?: string;
  funnelId?: string;
  stageId?: string;
  stageName?: string;
  days?: number;
  channels: AlertChannel[];
}

const base = (spaceId: string) => `/note-spaces/${spaceId}/alerts`;

export const alertsApi = {
  get: async (spaceId: string) => (await api.get<{ data: SpaceAlerts }>(base(spaceId))).data.data,
  savePrefs: async (spaceId: string, prefs: Partial<SpaceAlertPrefs>) => (await api.put<{ data: SpaceAlertPrefs }>(`${base(spaceId)}/prefs`, prefs)).data.data,
  preview: async (spaceId: string, draft: RuleDraft) => (await api.post<{ data: { sentence: string; missing: string } }>(`${base(spaceId)}/rules/preview`, draft)).data.data,
  createRule: async (spaceId: string, draft: RuleDraft) => (await api.post<{ data: AlertRule }>(`${base(spaceId)}/rules`, draft)).data.data,
  toggleRule: async (spaceId: string, ruleId: string, enabled: boolean) => (await api.patch<{ data: AlertRule }>(`${base(spaceId)}/rules/${ruleId}`, { enabled })).data.data,
  removeRule: async (spaceId: string, ruleId: string) => {
    await api.delete(`${base(spaceId)}/rules/${ruleId}`);
  },
  options: async () => (await api.get<{ data: AlertOptions }>("/alerts/options")).data.data,
  demands: async (params: { q?: string; projectId?: string }) => (await api.get<{ data: DemandOption[] }>("/alerts/demands", { params })).data.data,
};

export const CHANNEL_OPTIONS: { value: AlertChannel; label: string }[] = [
  { value: "system", label: "No sistema" },
  { value: "email", label: "E-mail" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "space", label: "Na conversa do espaço" },
];

export const FREQUENCY_OPTIONS: { value: AlertFrequency; label: string }[] = [
  { value: "instant", label: "Na hora" },
  { value: "daily", label: "Resumo diário às 08:00" },
  { value: "weekly", label: "Resumo semanal" },
];

export const EVENT_ROWS: { value: SpaceEventKind; label: string }[] = [
  { value: "pagesNew", label: "Novas páginas" },
  { value: "pagesEdited", label: "Páginas editadas" },
  { value: "mural", label: "Avisos no mural" },
  { value: "chat", label: "Mensagens na conversa" },
  { value: "members", label: "Entrada e saída de pessoas" },
];

export const LEVEL_OPTIONS: { value: AlertLevel; label: string }[] = [
  { value: "all", label: "Tudo" },
  { value: "mentions", label: "Só menções" },
  { value: "none", label: "Nada" },
];

export const AREA_EVENTS: Record<AlertArea, { value: AlertEventType; label: string }[]> = {
  operacional: [
    { value: "demand_finished", label: "Editor finalizou (check)" },
    { value: "demand_created", label: "Nova demanda" },
    { value: "demand_stage", label: "Entrou em uma etapa" },
    { value: "demand_due_soon", label: "Prazo chegando" },
    { value: "demand_overdue", label: "Atrasou" },
    { value: "demand_change_request", label: "Pedido de alteração" },
  ],
  comercial: [
    { value: "lead_created", label: "Nova negociação" },
    { value: "lead_stage", label: "Entrou em uma etapa" },
    { value: "lead_hot", label: "Ficou quente" },
    { value: "lead_followup_today", label: "Follow-up do dia" },
    { value: "lead_stale", label: "Parada há dias" },
  ],
};

export const isStageEvent = (event?: AlertEventType) => event === "demand_stage" || event === "lead_stage";
