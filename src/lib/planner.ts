import { todayISO } from "@/utils/format";

/** Planejador: período mostrado e contas de datas (sempre AAAA-MM-DD, sem fuso). */

export type PlannerView = "1" | "2" | "3" | "4" | "5" | "6" | "7" | "mes";
/** Este quadro · demandas de todos os projetos · todas as atividades. */
export type PlannerScope = "quadro" | "projetos" | "todas";

export const PLANNER_VIEWS: { value: PlannerView; label: string }[] = [
  { value: "1", label: "Dia" },
  { value: "2", label: "2 dias" },
  { value: "3", label: "3 dias" },
  { value: "4", label: "4 dias" },
  { value: "5", label: "5 dias" },
  { value: "6", label: "6 dias" },
  { value: "7", label: "Semana" },
  { value: "mes", label: "Mês" },
];

function toDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function toISO(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number) {
  const date = toDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return toISO(date);
}

/** Segunda-feira da semana. */
export function weekStart(iso: string) {
  return addDays(iso, -((toDate(iso).getUTCDay() + 6) % 7));
}

/** Dias do período que contém `anchor`. Semana começa na segunda; mês, no dia 1. */
export function plannerDays(anchor: string, view: PlannerView): string[] {
  if (view === "mes") {
    const [year, month] = anchor.split("-").map(Number);
    const total = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return Array.from({ length: total }, (_, index) => addDays(`${anchor.slice(0, 7)}-01`, index));
  }
  const start = view === "7" ? weekStart(anchor) : anchor;
  return Array.from({ length: Number(view) }, (_, index) => addDays(start, index));
}

/** Próximo período (1) ou anterior (-1). */
export function shiftAnchor(anchor: string, view: PlannerView, direction: 1 | -1) {
  if (view !== "mes") return addDays(anchor, direction * Number(view));
  const [year, month] = anchor.split("-").map(Number);
  return toISO(new Date(Date.UTC(year, month - 1 + direction, 1)));
}

/** Quadradinhos do mês, de segunda a domingo (inclui os dias vizinhos). */
export function monthGrid(anchor: string): string[] {
  const days = plannerDays(anchor, "mes");
  const first = weekStart(days[0]);
  const last = addDays(weekStart(days[days.length - 1]), 6);
  const out: string[] = [];
  for (let day = first; day <= last; day = addDays(day, 1)) out.push(day);
  return out;
}

function format(iso: string, options: Intl.DateTimeFormatOptions) {
  return toDate(iso).toLocaleDateString("pt-BR", { ...options, timeZone: "UTC" });
}

export function monthTitle(iso: string) {
  const text = format(iso, { month: "long", year: "numeric" });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Hoje · sex., 18 de dezembro". */
export function dayTitle(iso: string) {
  const today = todayISO();
  const prefix = iso === today ? "Hoje" : iso === addDays(today, 1) ? "Amanhã" : iso === addDays(today, -1) ? "Ontem" : "";
  const text = format(iso, { weekday: "short", day: "numeric", month: "long" });
  return { prefix, text };
}

export function dayShort(iso: string) {
  return { weekday: format(iso, { weekday: "short" }).replace(".", ""), day: String(Number(iso.slice(8))) };
}
