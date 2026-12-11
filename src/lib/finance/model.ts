import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, MONTH_NAMES, PAYMENT_METHODS } from "@/lib/constants";
import type { Lead } from "@/types";
import type { FinanceEntryPayload } from "@/lib/resources";
import type { CardReceive, FinanceEntry, FinanceStatus, TransactionType } from "@/types";
import { cardBreakdown, computeCardFee, isCardPayment, parsePercent, type CardBreakdown, type CardFeeMode } from "./cardFee";
import { currentMonthISO, maskCurrencyBRL, parseCurrencyBRL, todayISO } from "@/utils/format";

export interface EntryForm {
  type: TransactionType;
  description: string;
  client: string;
  category: string;
  value: string;
  date: string;
  status: FinanceStatus;
  payment: string;
  recurring: boolean;
  leadId: string;
  /** "contact:<id>" ou "company:<id>" (cliente da base). */
  clientRef: string;
  /** Caixa (ex.: Noma, Brava). */
  cashbox: string;
  /** Banco/conta de entrada ou saída. */
  bank: string;
  notes: string;
  /** Data em que foi recebida/paga (YYYY-MM-DD); vazio = hoje ao salvar. */
  paidAt: string;
  /** Recebida com atraso sem cobrar juros/multa. */
  lateChargeWaived: boolean;
  /** Número de parcelas (só na criação); "1" = à vista. */
  installments: string;
  /** Juros do parcelamento: valor total em R$ ou taxa ao mês. */
  interestMode: InterestMode;
  /** R$ (máscara) quando `interestMode` = "amount". */
  interest: string;
  /** % ao mês quando `interestMode` = "rate". */
  interestRate: string;
  /** Taxa do cartão (entradas no cartão): em % do bruto ou em R$. */
  cardFeeMode: CardFeeMode;
  /** "4,99" (percentual) ou R$ mascarado, conforme `cardFeeMode`. */
  cardFee: string;
  /** Venda parcelada no cartão: recebe mês a mês ou de uma vez (antecipação). */
  cardReceive: CardReceive;
  /**
   * Cronograma das parcelas editado à mão (datas e valores). null = automático
   * (parcelas mensais iguais a partir da data). Só na criação.
   */
  schedule: ScheduleRow[] | null;
}

/** Linha do cronograma: vencimento, valor bruto (R$ mascarado) e se o valor foi digitado. */
export interface ScheduleRow {
  date: string;
  value: string;
  /** Valor digitado à mão: não muda quando as outras parcelas são reajustadas. */
  locked: boolean;
}

export type InterestMode = "amount" | "rate";

export function clientRefOf(entry: Pick<FinanceEntry, "contactId" | "companyId">) {
  if (entry.companyId) return `company:${entry.companyId}`;
  if (entry.contactId) return `contact:${entry.contactId}`;
  return "";
}

/** Categoria padrão de cada tipo: a primeira da lista configurada (ou a padrão do sistema). */
export interface CategoryDefaults {
  income?: string;
  expense?: string;
  payment?: string;
  cashbox?: string;
}

/** Data padrão: hoje se o mês visto é o atual, senão o dia 1 do mês visto. */
export function defaultEntryDate(month: string): string {
  return month === currentMonthISO() ? todayISO() : `${month}-01`;
}

export function defaultCategory(type: TransactionType, defaults: CategoryDefaults = {}): string {
  return type === "income" ? defaults.income || INCOME_CATEGORIES[0] : defaults.expense || EXPENSE_CATEGORIES[0];
}

export function defaultStatus(type: TransactionType): FinanceStatus {
  return type === "income" ? "received" : "paid";
}

export function emptyEntryForm(month: string, type: TransactionType = "income", defaults: CategoryDefaults = {}): EntryForm {
  return {
    type,
    description: "",
    client: "",
    category: defaultCategory(type, defaults),
    value: "",
    date: defaultEntryDate(month),
    status: defaultStatus(type),
    payment: defaults.payment || PAYMENT_METHODS[0],
    recurring: false,
    leadId: "",
    clientRef: "",
    cashbox: defaults.cashbox || "",
    bank: "",
    notes: "",
    paidAt: "",
    lateChargeWaived: false,
    installments: "1",
    interestMode: "amount",
    interest: "",
    interestRate: "",
    cardFeeMode: "percent",
    cardFee: "",
    cardReceive: "installments",
    schedule: null,
  };
}

/** Entrada pré-preenchida a partir de uma venda feita no CRM. */
export function entryFromLead(lead: Lead, month: string, defaults: CategoryDefaults = {}): EntryForm {
  return {
    ...emptyEntryForm(month, "income", defaults),
    description: lead.name,
    client: lead.company || lead.contactName || "",
    value: lead.value ? maskCurrencyBRL(lead.value) : "",
    status: "pending",
    leadId: lead._id,
    clientRef: lead.companyId ? `company:${lead.companyId}` : lead.contactId ? `contact:${lead.contactId}` : "",
  };
}

export function entryToForm(entry: FinanceEntry): EntryForm {
  return {
    type: entry.type,
    description: entry.description || "",
    client: entry.client || "",
    category: entry.category || defaultCategory(entry.type),
    value: entry.value ? maskCurrencyBRL(entry.value) : "",
    date: entry.date,
    status: entry.status,
    payment: entry.payment || PAYMENT_METHODS[0],
    recurring: Boolean(entry.recurringId),
    leadId: entry.leadId || "",
    clientRef: clientRefOf(entry),
    cashbox: entry.cashbox || "",
    bank: entry.bank || "",
    notes: entry.notes || "",
    paidAt: entry.paidAt || "",
    lateChargeWaived: Boolean(entry.lateChargeWaived),
    installments: "1",
    interestMode: "amount",
    interest: entry.interest ? maskCurrencyBRL(entry.interest) : "",
    interestRate: "",
    cardFeeMode: "amount",
    cardFee: entry.cardFee ? maskCurrencyBRL(entry.cardFee) : "",
    cardReceive: entry.cardPlan?.receive || "installments",
    schedule: null,
  };
}

/**
 * Duplicar lançamento: mesmo conteúdo, como um lançamento novo e em aberto (a receber/previsto),
 * na mesma data. Uma parcela duplicada vira um lançamento único com o valor dela.
 */
export function duplicateEntryForm(entry: FinanceEntry): EntryForm {
  const form = entryToForm(entry);
  return {
    ...form,
    status: entry.type === "income" ? "pending" : "planned",
    paidAt: "",
    lateChargeWaived: false,
    recurring: false,
    installments: "1",
    cardReceive: "installments",
    schedule: null,
  };
}

/** Troca o tipo mantendo o que faz sentido e reajustando categoria/status. */
export function switchEntryType(form: EntryForm, type: TransactionType, defaults: CategoryDefaults = {}): EntryForm {
  if (form.type === type) return form;
  return {
    ...form,
    type,
    category: defaultCategory(type, defaults),
    status: defaultStatus(type),
    recurring: type === "expense" ? form.recurring : false,
  };
}

export function formToEntryPayload(form: EntryForm): FinanceEntryPayload {
  const base: FinanceEntryPayload = {
    type: form.type,
    description: form.description.trim(),
    client: form.type === "income" ? form.client.trim() : "",
    category: form.category,
    value: parseCurrencyBRL(form.value),
    date: form.date,
    status: form.status,
    payment: form.payment,
    leadId: form.leadId,
    contactId: form.clientRef.startsWith("contact:") ? form.clientRef.slice(8) : "",
    companyId: form.clientRef.startsWith("company:") ? form.clientRef.slice(8) : "",
    cashbox: form.cashbox,
    bank: form.bank,
    notes: form.notes.trim(),
  };
  const count = installmentCount(form);
  base.interest = formInterest(form);
  const card = formCardSale(form);
  if (card) {
    base.cardFee = card.fee;
    base.cardFeeRate = card.rate;
    if (count > 1) base.cardPlan = { receive: form.cardReceive, installments: count };
  } else if (form.type === "income") {
    base.cardFee = 0;
    base.cardFeeRate = 0;
  }
  // Antecipação: uma entrada só, com o valor cheio e a taxa única (as parcelas do cliente vão em `cardPlan`).
  if (count > 1 && !card?.anticipation) {
    base.installments = count;
    if (form.schedule && form.schedule.length === count) {
      base.schedule = form.schedule.map((row) => ({ date: row.date, value: parseCurrencyBRL(row.value) }));
    }
  }
  else if (form.type === "expense") base.recurring = form.recurring;
  if (isSettledStatus(form.status) && form.paidAt) base.paidAt = form.paidAt;
  if (form.type === "income") base.lateChargeWaived = form.lateChargeWaived;
  return base;
}

/** Entrada no cartão (taxa aplicável)? */
export function formHasCardFee(form: Pick<EntryForm, "type" | "payment">): boolean {
  return form.type === "income" && isCardPayment(form.payment);
}

/**
 * Venda no cartão: valor bruto (valor + juros do cliente), taxa (R$ e %), líquido e parcelas.
 * null quando não é uma entrada no cartão.
 */
export function formCardSale(form: EntryForm): CardBreakdown | null {
  if (!formHasCardFee(form)) return null;
  const gross = parseCurrencyBRL(form.value) + formInterest(form);
  const input = form.cardFeeMode === "percent" ? parsePercent(form.cardFee) : parseCurrencyBRL(form.cardFee);
  const count = installmentCount(form);
  return cardBreakdown(gross, computeCardFee(gross, form.cardFeeMode, input), count, count > 1 && form.cardReceive === "anticipation");
}

/** Parcelas pedidas no formulário (1 a 60). */
export function installmentCount(form: Pick<EntryForm, "installments">): number {
  return Math.min(60, Math.max(1, Math.floor(Number(form.installments) || 1)));
}

/** Juros totais do lançamento, em R$ (informados direto ou calculados pela taxa ao mês). */
export function formInterest(form: Pick<EntryForm, "interestMode" | "interest" | "interestRate" | "value" | "installments">): number {
  if (form.interestMode === "rate") {
    const rate = Number(form.interestRate.replace(",", ".")) || 0;
    return priceInterest(parseCurrencyBRL(form.value), rate, installmentCount(form));
  }
  return Math.max(0, parseCurrencyBRL(form.interest));
}

/** Juros totais de um parcelamento com taxa mensal (tabela Price: parcelas iguais). */
export function priceInterest(value: number, monthlyRate: number, count: number): number {
  const i = monthlyRate / 100;
  if (!(value > 0) || !(i > 0) || count < 1) return 0;
  const payment = (value * i) / (1 - Math.pow(1 + i, -count));
  return Math.round((payment * count - value) * 100) / 100;
}

export function validateEntryForm(form: EntryForm): string {
  if (!form.description.trim()) return "Informe a descrição.";
  if (parseCurrencyBRL(form.value) <= 0) return "Informe um valor maior que zero.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) return "Informe a data.";
  const count = Number(form.installments) || 1;
  if (count < 1 || count > 60) return "Use de 1 a 60 parcelas.";
  if (count > 1 && form.schedule) {
    const issue = scheduleIssue(form.schedule, parseCurrencyBRL(form.value) + formInterest(form));
    if (issue) return issue;
  }
  return "";
}

/* ---------- Cronograma editável das parcelas ---------- */

const cents = (value: number) => Math.round(value * 100);

/** Cronograma automático: parcelas mensais iguais (centavos na 1ª) a partir da data. */
export function autoSchedule(gross: number, count: number, firstDate: string): ScheduleRow[] {
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(firstDate);
  return splitInstallments(gross, count, valid ? firstDate : todayISO()).map((part) => ({
    date: part.date,
    value: maskCurrencyBRL(part.value),
    locked: false,
  }));
}

/**
 * Reajusta as parcelas não travadas para que a soma feche o total (centavos na 1ª livre).
 * Se todas estiverem travadas, não mexe (o aviso de diferença aparece).
 */
export function rebalanceSchedule(rows: ScheduleRow[], gross: number): ScheduleRow[] {
  const free = rows.map((row, index) => (row.locked ? -1 : index)).filter((index) => index >= 0);
  if (!free.length) return rows;
  const lockedCents = rows.reduce((sum, row) => sum + (row.locked ? cents(parseCurrencyBRL(row.value)) : 0), 0);
  const rest = Math.max(0, cents(gross) - lockedCents);
  const base = Math.floor(rest / free.length);
  const extra = rest - base * free.length;
  return rows.map((row, index) => {
    if (row.locked) return row;
    const value = base + (index === free[0] ? extra : 0);
    return { ...row, value: maskCurrencyBRL(value / 100) };
  });
}

/** Diferença (R$) entre a soma das parcelas e o total. */
export function scheduleDifference(rows: ScheduleRow[], gross: number): number {
  return (rows.reduce((sum, row) => sum + cents(parseCurrencyBRL(row.value)), 0) - cents(gross)) / 100;
}

/** Problema do cronograma (texto) ou "". */
export function scheduleIssue(rows: ScheduleRow[], gross: number): string {
  if (rows.some((row) => !/^\d{4}-\d{2}-\d{2}$/.test(row.date))) return "Informe a data de cada parcela.";
  if (rows.some((row) => !(parseCurrencyBRL(row.value) > 0))) return "Cada parcela precisa ter valor maior que zero.";
  const diff = scheduleDifference(rows, gross);
  if (Math.abs(diff) > 0.009) {
    const abs = Math.abs(diff).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    return diff > 0 ? `As parcelas somam ${abs} a mais que o total.` : `Faltam ${abs} nas parcelas para fechar o total.`;
  }
  return "";
}

/* ---------- Meses ---------- */

export function shiftMonth(month: string, delta: number): string {
  const [year, m] = month.split("-").map(Number);
  const date = new Date(year, m - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** "2026-09" → "setembro 2026" */
export function monthLabel(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return `${MONTH_NAMES[m - 1] || ""} ${year}`;
}

export function monthName(month: string): string {
  const name = MONTH_NAMES[Number(month.slice(5, 7)) - 1] || "";
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/* ---------- Status ---------- */

export type EntryStatusKind = "received" | "pending" | "overdue" | "paid" | "planned";

export function entryStatusKind(entry: FinanceEntry, today: string): EntryStatusKind {
  if (entry.type === "income") {
    if (entry.status === "received") return "received";
    return entry.date < today ? "overdue" : "pending";
  }
  return entry.status === "paid" ? "paid" : "planned";
}

export const ENTRY_STATUS_LABELS: Record<EntryStatusKind, string> = {
  received: "Recebido",
  pending: "A receber",
  overdue: "Vencido",
  paid: "Pago",
  planned: "Previsto",
};

/** Recebida (entrada) ou paga (despesa). */
export function isSettledStatus(status: FinanceStatus): boolean {
  return status === "received" || status === "paid";
}

export function isEntryOpen(entry: FinanceEntry): boolean {
  return (entry.type === "income" && entry.status === "pending") || (entry.type === "expense" && entry.status === "planned");
}

/* ---------- Parcelas ---------- */

/** Soma `months` meses a uma data YYYY-MM-DD, mantendo o dia (ou o último dia do mês, se ele não existir). */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const target = new Date(year, month - 1 + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}-${String(target.getDate()).padStart(2, "0")}`;
}

/** Divide o total em parcelas mensais; os centavos que sobram vão para a primeira. */
export function splitInstallments(total: number, count: number, firstDate: string): { value: number; date: string }[] {
  const n = Math.max(1, Math.floor(count));
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / n);
  return Array.from({ length: n }, (_, index) => ({
    value: (base + (index === 0 ? cents - base * n : 0)) / 100,
    date: addMonths(firstDate, index),
  }));
}
