import type { KrUnit, Num, RowUnit } from "./calc";

/*
 * Números no padrão brasileiro: R$ com separador de milhar, percentuais com 1 casa,
 * valores grandes do painel em "mil". Vazio (null) aparece como traço, nunca como erro.
 */

const isNum = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
export const DASH = "—";

/** Lê o que a pessoa digitou ("1.234,56", "1234,5", "10,56%", "R$ 3.500", "-16.000"). Vazio = null. */
export function parseBR(raw: string): Num {
  let text = raw.replace(/[R$\s%]/g, "").replace(/[−–]/g, "-");
  if (!text || text === "-" || text === "," || text === "-,") return null;
  if (text.includes(",")) text = text.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, "");
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

export function fmtNumber(value: Num | undefined, digits = 0): string {
  if (!isNum(value)) return DASH;
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

/** R$ 600.000 (cartões, sem centavos) ou R$ 600.000,00 (tabelas). */
export function fmtMoney(value: Num | undefined, cents = false): string {
  if (!isNum(value)) return DASH;
  const body = fmtNumber(Math.abs(value), cents ? 2 : 0);
  return `${value < -0.004 ? "−" : ""}R$ ${body}`;
}

/** "R$ 600 mil", "R$ 90,6 mil", "R$ 1,2 mi". */
export function fmtCompact(value: Num | undefined, currency = true): string {
  if (!isNum(value)) return DASH;
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  const prefix = currency ? "R$ " : "";
  if (abs >= 1e6) return `${sign}${prefix}${fmtNumber(abs / 1e6, abs >= 1e7 ? 0 : 1)} mi`;
  if (abs >= 1e3) return `${sign}${prefix}${fmtNumber(abs / 1e3, abs >= 1e5 || Number.isInteger(Math.round(abs / 100) / 10) ? 0 : 1)} mil`;
  return `${sign}${prefix}${fmtNumber(abs, 0)}`;
}

export function fmtPct(value: Num | undefined, digits = 1): string {
  return isNum(value) ? `${fmtNumber(value, digits)}%` : DASH;
}

export function fmtProjects(value: Num | undefined): string {
  if (!isNum(value)) return DASH;
  return fmtNumber(value, Number.isInteger(Math.round(value * 10) / 10) ? 0 : 1);
}

export function fmtUnit(value: Num | undefined, unit: RowUnit | KrUnit, cents = false): string {
  if (unit === "currency") return fmtMoney(value, cents);
  if (unit === "pct" || unit === "percent") return fmtPct(value);
  if (unit === "score") return fmtNumber(value, 1);
  if (unit === "int") return fmtProjects(value);
  return isNum(value) ? fmtNumber(value, Number.isInteger(value) ? 0 : 1) : DASH;
}

/** Diferença com sinal (+/−). */
export function fmtDiff(value: Num | undefined, unit: RowUnit | KrUnit): string {
  if (!isNum(value)) return DASH;
  if (Math.abs(value) < 0.005) return unit === "pct" ? "0,0 p.p." : "0";
  const sign = value > 0 ? "+" : "−";
  if (unit === "pct" || unit === "percent") return `${sign}${fmtNumber(Math.abs(value), 1)} p.p.`;
  if (unit === "currency") return `${sign}R$ ${fmtNumber(Math.abs(value), 0)}`;
  return `${sign}${fmtProjects(Math.abs(value))}`;
}

/** Texto de edição de um número (sem "R$"). */
export function editText(value: Num | undefined, digits = 2): string {
  if (!isNum(value)) return "";
  const rounded = Math.round(value * 10 ** digits) / 10 ** digits;
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: digits }).format(rounded);
}
