import type { BudgetData, BudgetStage } from "./model";

export type BudgetInput = Pick<BudgetData, "operationalPercent" | "marginPercent" | "taxPercent" | "minimumPercent" | "premiumPercent"> & {
  stages: ReadonlyArray<Pick<BudgetStage, "id" | "items">>;
};

export interface BudgetResult {
  /** Total de cada etapa, na ordem do orçamento. */
  stageTotals: { id: string; total: number }[];
  /** Soma das etapas. */
  baseCost: number;
  operationalCost: number;
  /** base + operacional */
  estimatedCost: number;
  minimumPrice: number;
  suggestedPrice: number;
  premiumPrice: number;
  /** Imposto dentro do valor sugerido. */
  tax: number;
  /** O que sobra do valor sugerido depois do imposto e do custo. */
  profit: number;
  /** Soma dos itens em horas. */
  totalHours: number;
  /** sugerido ÷ horas totais (0 quando não há horas) */
  hourlyValue: number;
}

const safe = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/** Total de uma linha: quantidade × valor unitário. */
export function itemTotal(item: { quantity: number; unitValue: number }) {
  return safe(item.quantity) * safe(item.unitValue);
}

/**
 * Cálculo puro do orçamento. O imposto incide sobre o valor cobrado: o preço sobe o suficiente para,
 * depois de pagar o imposto, sobrar o custo com a margem inteira.
 */
export function calculateBudget(input: BudgetInput): BudgetResult {
  const stageTotals = input.stages.map((stage) => ({ id: stage.id, total: stage.items.reduce((sum, item) => sum + itemTotal(item), 0) }));
  const baseCost = stageTotals.reduce((sum, stage) => sum + stage.total, 0);
  const operationalCost = baseCost * (safe(input.operationalPercent) / 100);
  const estimatedCost = baseCost + operationalCost;
  const taxRate = Math.min(safe(input.taxPercent), 90) / 100;

  const suggestedPrice = (estimatedCost * (1 + safe(input.marginPercent) / 100)) / (1 - taxRate);
  const minimumPrice = (estimatedCost * (1 + safe(input.minimumPercent) / 100)) / (1 - taxRate);
  const premiumPrice = suggestedPrice * (1 + safe(input.premiumPercent) / 100);
  const tax = suggestedPrice * taxRate;

  const totalHours = input.stages.reduce((sum, stage) => sum + stage.items.reduce((hours, item) => hours + (item.unit === "hora" ? safe(item.quantity) : 0), 0), 0);
  return {
    stageTotals,
    baseCost,
    operationalCost,
    estimatedCost,
    minimumPrice,
    suggestedPrice,
    premiumPrice,
    tax,
    profit: suggestedPrice - tax - estimatedCost,
    totalHours,
    hourlyValue: totalHours > 0 ? suggestedPrice / totalHours : 0,
  };
}
