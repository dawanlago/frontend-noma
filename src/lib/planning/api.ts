import { api } from "@/lib/api";
import type { ActualKey, PlanInputs, PlanResults } from "./calc";

export interface PlanPayload {
  year: number;
  inputs: PlanInputs;
  results: PlanResults;
  updatedAt: string;
}

export interface PlanListItem {
  year: number;
  updatedAt: string;
  setupDone: boolean;
}

export interface FinanceSuggestion {
  fields: Partial<Record<ActualKey, number>>;
  unmapped: { category: string; total: number }[];
  incomeCount: number;
  expenseCount: number;
}

export const planningApi = {
  list: () => api.get<{ data: PlanListItem[] }>("/planning").then((res) => res.data.data),
  /** null = ainda não existe plano para o ano. */
  get: (year: number) =>
    api
      .get<{ data: PlanPayload }>(`/planning/${year}`)
      .then((res) => res.data.data)
      .catch((error) => {
        if (error?.response?.status === 404) return null;
        throw error;
      }),
  create: (year: number, from: "blank" | "previous") => api.post<{ data: PlanPayload }>(`/planning/${year}`, { from }).then((res) => res.data.data),
  save: (year: number, inputs: PlanInputs) => api.put<{ data: PlanPayload }>(`/planning/${year}`, { inputs }).then((res) => res.data.data),
  remove: (year: number) => api.delete(`/planning/${year}`),
  financeSuggestion: (year: number, month: number) =>
    api.get<{ data: FinanceSuggestion }>(`/planning/${year}/finance/${month}`).then((res) => res.data.data),
};

export function apiErrorMessage(error: unknown, fallback: string) {
  return (error as { response?: { data?: { error?: string } } })?.response?.data?.error || fallback;
}
