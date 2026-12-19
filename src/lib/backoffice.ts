import axios from "axios";
import { formatCurrencyBRL } from "@/utils/format";

/*
 * API do backoffice (/backoffice). Cliente separado do `api` do sistema: sessão própria,
 * sem empresa ativa, sem cache e sem cópia offline (são dados de todas as contas).
 */

const TOKEN_KEY = "noma:backoffice";
/** Avisa a moldura que a sessão caiu. */
export const SESSION_EVENT = "noma:backoffice-session";

export const readToken = () => (typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY));
export function saveToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

const http = axios.create({ baseURL: process.env.NEXT_PUBLIC_API_URL || "http://localhost:3333/api" });

http.interceptors.request.use((config) => {
  const token = readToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(
  (response) => response,
  (error) => {
    // Só derruba a sessão se o token recusado ainda for o atual (e não numa tentativa de login).
    if (error.response?.status === 401 && readToken() && !String(error.config?.url).endsWith("/auth/login")) {
      saveToken(null);
      window.dispatchEvent(new Event(SESSION_EVENT));
    }
    return Promise.reject(error);
  },
);

async function get<T>(url: string, params?: Record<string, unknown>) {
  return (await http.get<{ data: T }>(url, { params })).data.data;
}
async function send<T>(method: "post" | "patch" | "put" | "delete", url: string, body?: unknown) {
  return (await http.request<{ data: T }>({ method, url, data: body ?? {} })).data.data;
}

export interface BoAccount {
  email: string;
  name: string;
  mustChangePassword: boolean;
}

export interface BoUser {
  _id: string;
  name: string;
  email: string;
  avatarUrl: string;
  isActive: boolean;
  isSuperAdmin: boolean;
  accounts: { _id: string; name: string; role: string }[];
  lastSeenAt: string | null;
  createdAt: string;
}

export type AccountState = "active" | "blocked" | "ended" | "inactive";

export interface BoOrg {
  _id: string;
  name: string;
  kind: "empresa" | "pessoal";
  isActive: boolean;
  isPrimary: boolean;
  external: boolean;
  contact: { name: string; email: string; phone: string };
  createdAt: string;
  users: number;
  state: AccountState;
  courtesy: { endsAt: string } | null;
  overdue: Total;
  open: Total;
}

export interface BoOrgDetail extends BoOrg {
  people: { _id: string; name: string; email: string; role: string; isActive: boolean; lastSeenAt: string | null; canInvite: boolean; canRemove: boolean }[];
  charges: BoCharge[];
  courtesies: BoCourtesy[];
  receivedCents: number;
}

export type ChargeState = "open" | "overdue" | "paid" | "canceled";

export interface BoCharge {
  _id: string;
  number: number;
  accountId: string;
  customerName: string;
  customerEmail: string;
  description: string;
  amountCents: number;
  dueDate: string;
  paidDate: string;
  method: string;
  notes: string;
  token: string;
  installment: number;
  installments: number;
  sentAt: string | null;
  createdBy: string;
  state: ChargeState;
}

export type CourtesyState = "active" | "expired" | "revoked";

export interface BoCourtesy {
  _id: string;
  accountId: string;
  accountName: string;
  contactName: string;
  contactEmail: string;
  reason: string;
  startsAt: string;
  endsAt: string;
  blockOnEnd: boolean;
  newAccount: boolean;
  state: CourtesyState;
}

export interface RevenueRow {
  month: string;
  expectedCents: number;
  receivedCents: number;
}

interface Total {
  count: number;
  cents: number;
}

interface ChargeBrief {
  _id: string;
  number: number;
  customerName: string;
  amountCents: number;
  dueDate: string;
}

export interface BoDashboard {
  month: string;
  receivedCents: number;
  receivedPreviousCents: number;
  open: Total;
  overdue: Total;
  users: { total: number; newThisMonth: number; activeWeek: number };
  accounts: number;
  courtesies: { active: number; endless: number };
  revenue: RevenueRow[];
  userGrowth: { month: string; total: number; added: number }[];
  overdueCharges: ChargeBrief[];
  nextCharges: ChargeBrief[];
  expiringCourtesies: { _id: string; accountName: string; endsAt: string }[];
  recentUsers: { _id: string; name: string; email: string; createdAt: string }[];
  logs: { _id: string; email: string; text: string; createdAt: string }[];
}

export interface BoReport {
  expected: Total;
  received: Total;
  open: Total;
  overdue: Total;
  canceled: Total;
  byMethod: { name: string; count: number; cents: number }[];
  byCustomer: { name: string; count: number; cents: number }[];
  revenue: RevenueRow[];
  newUsers: number;
  newAccounts: number;
  courtesies: number;
  charges: BoCharge[];
}

export interface BoSettings {
  pixKey: string;
  pixName: string;
  pixCity: string;
  instructions: string;
  emailReady: boolean;
}

export interface PublicCharge {
  number: number;
  customerName: string;
  description: string;
  amountCents: number;
  dueDate: string;
  paidDate: string;
  installment: number;
  installments: number;
  state: ChargeState;
  pix: string;
  pixName: string;
  instructions: string;
}

type Session = { token: string; account: BoAccount };

export const backofficeApi = {
  login: (email: string, password: string) => send<Session>("post", "/backoffice/auth/login", { email, password }),
  me: () => get<BoAccount>("/backoffice/auth/me"),
  changePassword: (currentPassword: string, newPassword: string) => send<Session>("post", "/backoffice/auth/change-password", { currentPassword, newPassword }),
  forgot: (email: string) => send("post", "/backoffice/auth/forgot-password", { email }),
  reset: (token: string, password: string) => send("post", "/backoffice/auth/reset-password", { token, password }),
  dashboard: () => get<BoDashboard>("/backoffice/dashboard"),
  users: async (params: { q?: string; accountId?: string; status?: string; page?: number; limit?: number }) =>
    (await http.get<{ data: BoUser[]; total: number; page: number; limit: number }>("/backoffice/users", { params })).data,
  accounts: () => get<BoOrg[]>("/backoffice/accounts"),
  account: (id: string) => get<BoOrgDetail>(`/backoffice/accounts/${id}`),
  createAccount: (body: Record<string, unknown>) => send<{ _id: string; invite: string; emailed: boolean }>("post", "/backoffice/accounts", body),
  updateAccount: (id: string, body: Record<string, unknown>) => send("patch", `/backoffice/accounts/${id}`, body),
  addPerson: (id: string, body: { name: string; email: string; role: string; sendInvite: boolean }) =>
    send<{ name: string; invite: string; emailed: boolean }>("post", `/backoffice/accounts/${id}/users`, body),
  removePerson: (id: string, userId: string) => send<{ ok: boolean }>("delete", `/backoffice/accounts/${id}/users/${userId}`),
  invitePerson: (accountId: string, userId: string) => send<{ invite: string }>("post", `/backoffice/accounts/${accountId}/users/${userId}/invite`),
  charges: () => get<BoCharge[]>("/backoffice/charges"),
  createCharges: (body: Record<string, unknown>) => send<BoCharge[]>("post", "/backoffice/charges", body),
  updateCharge: (id: string, body: Record<string, unknown>) => send<BoCharge>("patch", `/backoffice/charges/${id}`, body),
  sendCharge: (id: string) => send<BoCharge>("post", `/backoffice/charges/${id}/send`),
  courtesies: () => get<BoCourtesy[]>("/backoffice/courtesies"),
  createCourtesy: (body: Record<string, unknown>) => send<{ courtesy: BoCourtesy; invite: string; emailed: boolean }>("post", "/backoffice/courtesies", body),
  updateCourtesy: (id: string, body: Record<string, unknown>) => send<BoCourtesy>("patch", `/backoffice/courtesies/${id}`, body),
  invite: (id: string, sendMail: boolean) => send<{ invite: string; emailed: boolean }>("post", `/backoffice/courtesies/${id}/invite`, { send: sendMail }),
  reports: (from: string, to: string) => get<BoReport>("/backoffice/reports", { from, to }),
  settings: () => get<BoSettings>("/backoffice/settings"),
  saveSettings: (body: Omit<BoSettings, "emailReady">) => send<BoSettings>("put", "/backoffice/settings", body),
  publicCharge: (token: string) => get<PublicCharge>(`/public/charges/${encodeURIComponent(token)}`),
};

export const formatCents = (cents: number) => formatCurrencyBRL(cents / 100);

export const METHOD_LABELS: Record<string, string> = {
  pix: "Pix",
  boleto: "Boleto",
  cartao: "Cartão",
  transferencia: "Transferência",
  dinheiro: "Dinheiro",
  outro: "Outro",
};

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** "2026-12" → "dez" ou "dez/26". */
export function monthName(month: string, withYear = false) {
  const name = MONTHS[Number(month.slice(5, 7)) - 1] || month;
  return withYear ? `${name}/${month.slice(2, 4)}` : name;
}

/** CSV para o Excel em português (";" e BOM). Texto que começa com = + - @ não vira fórmula. */
export function toCsv(rows: (string | number)[][]) {
  const cell = (value: string | number) => {
    let text = String(value ?? "");
    if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return `\uFEFF${rows.map((row) => row.map(cell).join(";")).join("\r\n")}`;
}

export const centsToCsv = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
