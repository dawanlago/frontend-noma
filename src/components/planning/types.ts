import type { PlanInputs, PlanResults } from "@/lib/planning/calc";

export const TABS = [
  { key: "projecao", label: "Projeção" },
  { key: "dashboard", label: "Dashboard" },
  { key: "projetado", label: "Projetado" },
  { key: "realizado", label: "Realizado" },
  { key: "comparacao", label: "Projetado × Realizado" },
  { key: "okrs", label: "OKRs" },
  { key: "colaboradores", label: "Colaboradores" },
] as const;
export type TabKey = (typeof TABS)[number]["key"];

export type Updater = (change: (current: PlanInputs) => PlanInputs) => void;

export interface TabProps {
  year: number;
  inputs: PlanInputs;
  results: PlanResults;
  update: Updater;
  refMonth: number;
  setRefMonth: (month: number) => void;
  /** Abre outra aba (e rola até uma seção, se informada). */
  goTo: (tab: TabKey, anchor?: string) => void;
}
