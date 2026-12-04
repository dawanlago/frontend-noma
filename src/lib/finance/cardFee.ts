import type { CardFeeMemory, CardReceive } from "@/types";

/*
 * Taxa do cartão (MDR / antecipação) — mesmo cálculo do servidor (backend src/lib/cardFee.ts):
 * a taxa incide sobre o bruto (valor + juros do cliente) e é DESCONTADA: líquido = bruto − taxa.
 * Recebendo parcelado, a taxa total é dividida entre as parcelas; na antecipação vira uma entrada só.
 */

export type CardFeeMode = "percent" | "amount";

const cents = (value: number) => Math.round(value * 100) / 100;

/** É pagamento no cartão (crédito, débito, parcelado...). */
export function isCardPayment(payment: string): boolean {
  return /cart[aã]o|cr[eé]dito|d[eé]bito/i.test(String(payment || ""));
}

/** "4,99" / "4.99" → 4.99 */
export function parsePercent(value: string): number {
  return Math.max(0, Number(String(value || "").replace(",", ".")) || 0);
}

export function formatPercent(value: number): string {
  return value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

/** Taxa em R$ e % a partir do que foi digitado (nunca negativa nem maior que o bruto). */
export function computeCardFee(gross: number, mode: CardFeeMode, input: number): { amount: number; rate: number } {
  const base = Math.max(0, Number(gross) || 0);
  const value = Math.max(0, Number(input) || 0);
  if (!(base > 0) || !(value > 0)) return { amount: 0, rate: 0 };
  if (mode === "percent") {
    const rate = Math.min(100, value);
    return { amount: cents((base * rate) / 100), rate: Math.round(rate * 100) / 100 };
  }
  const amount = cents(Math.min(base, value));
  return { amount, rate: Math.round((amount / base) * 10000) / 100 };
}

export function cardFeeKey(payment: string, receive: CardReceive, installments: number): string {
  return `${String(payment || "").trim().toLowerCase()}|${receive}|${Math.min(60, Math.max(1, Math.floor(installments || 1)))}`;
}

/** Última taxa usada para esta forma de pagamento, recebimento e parcelas (ou null). */
export function rememberedRate(list: CardFeeMemory[], payment: string, receive: CardReceive, installments: number): number | null {
  const key = cardFeeKey(payment, receive, installments);
  return list.find((item) => item.key === key)?.rate ?? null;
}

export interface CardBreakdown {
  /** Valor bruto da venda (valor + juros do cliente). */
  gross: number;
  fee: number;
  rate: number;
  net: number;
  count: number;
  anticipation: boolean;
  /** Bruto e líquido de cada parcela (parcelado mês a mês). */
  perGross: number;
  perNet: number;
}

export function cardBreakdown(gross: number, fee: { amount: number; rate: number }, count: number, anticipation: boolean): CardBreakdown {
  const n = Math.max(1, Math.floor(count || 1));
  const net = cents(gross - fee.amount);
  return {
    gross: cents(gross),
    fee: fee.amount,
    rate: fee.rate,
    net,
    count: n,
    anticipation,
    perGross: cents(gross / n),
    perNet: cents(net / n),
  };
}

/** Divide um total em partes proporcionais aos pesos (centavos que sobram vão na 1ª). */
export function splitProportional(total: number, weights: number[]): number[] {
  const totalCents = Math.round(Math.max(0, total) * 100);
  const sum = weights.reduce((acc, weight) => acc + Math.max(0, weight), 0);
  if (!weights.length) return [];
  if (!(sum > 0)) return weights.map((_, index) => (index === 0 ? totalCents / 100 : 0));
  const parts = weights.map((weight) => Math.floor((totalCents * Math.max(0, weight)) / sum));
  parts[0] += totalCents - parts.reduce((acc, part) => acc + part, 0);
  return parts.map((part) => part / 100);
}
