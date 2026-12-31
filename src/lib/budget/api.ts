import { api } from "@/lib/api";
import { resources } from "@/lib/resources";
import type { ToolDocument } from "@/types";
import type { BudgetData, BudgetTemplateData } from "./model";

type BudgetDocument = ToolDocument<BudgetData>;
export type BudgetTemplate = ToolDocument<BudgetTemplateData>;

const raw = resources.tools.budgets;
const PATH = "/tools/budget/documents";

/**
 * `resources.tools.budgets` é tipado com `data: unknown`; este adaptador só
 * refina os tipos para `BudgetData` (mesmas chamadas à API).
 */
export const budgetsApi = {
  list: raw.list,
  get: (id: string) => raw.get(id) as Promise<BudgetDocument>,
  create: (payload: { title: string; data: BudgetData }) => raw.create(payload) as Promise<BudgetDocument>,
  update: (id: string, payload: { title?: string; data?: BudgetData }) => raw.update(id, payload) as Promise<BudgetDocument>,
  duplicate: (id: string) => raw.duplicate(id) as Promise<BudgetDocument>,
  remove: raw.remove,
  /** Modelos de orçamento da equipe. */
  templates: {
    list: async () => (await api.get<{ data: BudgetTemplate[] }>(PATH, { params: { templates: "1" } })).data.data,
    create: async (title: string, data: BudgetTemplateData) =>
      (await api.post<{ data: BudgetTemplate }>(PATH, { title, data, isTemplate: true })).data.data,
  },
};
