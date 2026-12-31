/** Modelo de dados da Calculadora de Orçamento (documento salvo no servidor). */
import type { CustomValues } from "@/types";

export type ProjectType = string;

export const MARGIN_SHORTCUTS = [30, 50, 70, 100] as const;

/** Unidades dos itens; outras já salvas (foto, km...) continuam valendo. */
export const BUDGET_UNITS = ["diária", "hora", "vídeo", "unidade"] as const;

const UNIT_PLURALS: Record<string, string> = {
  unidade: "unidades",
  "diária": "diárias",
  hora: "horas",
  "vídeo": "vídeos",
  foto: "fotos",
  "mês": "meses",
  km: "km",
  verba: "verbas",
};

/** "1 diária", "2 diárias", "1,5 hora"... */
export function formatQuantity(quantity: number, unit: string) {
  const text = String(Math.round(quantity * 100) / 100).replace(".", ",");
  const label = quantity > 1 ? UNIT_PLURALS[unit] || unit : unit;
  return label ? `${text} ${label}` : text;
}

/** Linha do orçamento: quantidade × valor unitário. */
export interface BudgetItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  unitValue: number;
}

/** Etapa ("Pré-produção", "Pós-produção"...) com os itens na ordem em que aparecem. */
export interface BudgetStage {
  id: string;
  name: string;
  items: BudgetItem[];
}

/** O que um modelo de orçamento guarda. */
export interface BudgetTemplateData {
  stages: BudgetStage[];
  /** Percentuais inteiros. */
  operationalPercent: number;
  marginPercent: number;
  /** Imposto sobre o valor cobrado (nota fiscal). */
  taxPercent: number;
}

export interface BudgetData extends BudgetTemplateData {
  projectType: ProjectType;
  projectName: string;
  /** Acréscimo sobre o custo (valor mínimo) e sobre o sugerido (premium). */
  minimumPercent: number;
  premiumPercent: number;
  /** Campos personalizados (Configurações → Campos personalizados → Orçamentos). */
  custom: CustomValues;
}

export function newCostId() {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function newItem(changes: Partial<BudgetItem> = {}): BudgetItem {
  return { id: newCostId(), name: "", quantity: 1, unit: "unidade", unitValue: 0, ...changes };
}

export function newStage(name: string, items: BudgetItem[] = []): BudgetStage {
  return { id: newCostId(), name, items };
}

export function defaultStages(): BudgetStage[] {
  return [
    newStage("Pré-produção", [
      newItem({ name: "Diária de gravação", unit: "diária", unitValue: 1000 }),
      newItem({ name: "Captação", quantity: 8, unit: "hora" }),
      newItem({ name: "Preparação e roteiro", quantity: 4, unit: "hora" }),
    ]),
    newStage("Pós-produção", [
      newItem({ name: "Edição", quantity: 12, unit: "hora", unitValue: 80 }),
      newItem({ name: "Reunião e revisão", quantity: 2, unit: "hora" }),
    ]),
    newStage("Profissionais e custos", [
      newItem({ name: "Deslocamento", unitValue: 120 }),
      newItem({ name: "Assistente", unit: "diária", unitValue: 250 }),
      newItem({ name: "Aluguel de equipamento", unit: "diária", unitValue: 200 }),
    ]),
  ];
}

export function defaultData(): BudgetData {
  return {
    projectType: "Conteúdo para redes sociais",
    projectName: "",
    stages: defaultStages(),
    operationalPercent: 10,
    marginPercent: 50,
    taxPercent: 0,
    minimumPercent: 15,
    premiumPercent: 15,
    custom: {},
  };
}

function num(value: unknown, fallback: number) {
  if (value === null || value === undefined || value === "") return fallback;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function readItem(item: Partial<BudgetItem> | undefined): BudgetItem {
  return {
    id: item?.id || newCostId(),
    name: typeof item?.name === "string" ? item.name : "",
    quantity: num(item?.quantity, 1),
    unit: typeof item?.unit === "string" && item.unit ? item.unit : "unidade",
    unitValue: num(item?.unitValue, 0),
  };
}

/** Formato antigo: campos fixos (diárias, horas, edição por vídeo) e uma lista de itens. */
interface OldBudget {
  days?: number;
  dailyRate?: number;
  shootingHours?: number;
  prepHours?: number;
  videos?: number;
  editHoursPerVideo?: number;
  editHourlyRate?: number;
  reviewHours?: number;
  hiddenFields?: string[];
  items?: Partial<BudgetItem>[];
  externalCosts?: { id?: string; name?: string; value?: number }[];
}

/** Converte um orçamento antigo em etapas, com o mesmo total (campo removido continua fora). */
function stagesFromOld(old: OldBudget): BudgetStage[] {
  const hidden = new Set(old.hiddenFields || []);
  const pre: BudgetItem[] = [];
  if (!hidden.has("production")) pre.push(newItem({ name: "Diária de gravação", quantity: num(old.days, 1), unit: "diária", unitValue: num(old.dailyRate, 1000) }));
  if (!hidden.has("shootingHours")) pre.push(newItem({ name: "Captação", quantity: num(old.shootingHours, 8), unit: "hora" }));
  if (!hidden.has("prepHours")) pre.push(newItem({ name: "Preparação e roteiro", quantity: num(old.prepHours, 4), unit: "hora" }));
  const post: BudgetItem[] = [];
  if (!hidden.has("postProduction")) {
    const videos = num(old.videos, 4);
    const hours = Math.round(videos * num(old.editHoursPerVideo, 3) * 100) / 100;
    post.push(newItem({ name: videos > 1 ? `Edição (${videos} vídeos)` : "Edição", quantity: hours, unit: "hora", unitValue: num(old.editHourlyRate, 80) }));
  }
  if (!hidden.has("reviewHours")) post.push(newItem({ name: "Reunião e revisão", quantity: num(old.reviewHours, 2), unit: "hora" }));
  const costs = Array.isArray(old.items)
    ? old.items.map(readItem)
    : (old.externalCosts || []).map((cost) => readItem({ id: cost?.id, name: cost?.name, unitValue: cost?.value }));
  return [newStage("Pré-produção", pre), newStage("Pós-produção", post), newStage("Profissionais e custos", costs)];
}

/** Mescla um documento salvo (possivelmente antigo/incompleto) com os padrões. */
export function normalize(partial: Partial<BudgetData>): BudgetData {
  const base = defaultData();
  const source = (partial || {}) as Partial<BudgetData> & OldBudget;
  const isOld = !Array.isArray(source.stages);
  const isEmpty = isOld && !["days", "dailyRate", "items", "externalCosts", "videos"].some((key) => key in source);
  return {
    projectType: typeof source.projectType === "string" && source.projectType.trim() ? source.projectType : base.projectType,
    projectName: typeof source.projectName === "string" ? source.projectName : "",
    stages: isEmpty
      ? base.stages
      : isOld
        ? stagesFromOld(source)
        : source.stages!.map((stage) => ({
            id: stage?.id || newCostId(),
            name: typeof stage?.name === "string" ? stage.name : "",
            items: Array.isArray(stage?.items) ? stage.items.map(readItem) : [],
          })),
    operationalPercent: num(source.operationalPercent, isOld && !isEmpty ? 5 : base.operationalPercent),
    marginPercent: num(source.marginPercent, isOld && !isEmpty ? 40 : base.marginPercent),
    taxPercent: Math.min(num(source.taxPercent, 0), 90),
    minimumPercent: num(source.minimumPercent, base.minimumPercent),
    premiumPercent: num(source.premiumPercent, base.premiumPercent),
    custom: source.custom && typeof source.custom === "object" && !Array.isArray(source.custom) ? (source.custom as CustomValues) : {},
  };
}

/** O que vai para o modelo (sem nome, tipo, campos personalizados, mínimo e premium). */
export function templateFrom(data: BudgetData): BudgetTemplateData {
  return { stages: data.stages, operationalPercent: data.operationalPercent, marginPercent: data.marginPercent, taxPercent: data.taxPercent };
}

/** Aplica o modelo por cima do orçamento: nome, tipo, mínimo e premium continuam os dele. */
export function applyTemplate(data: BudgetData, template: Partial<BudgetTemplateData>): BudgetData {
  const read = normalize({ ...template, stages: template.stages || [] });
  return {
    ...data,
    stages: read.stages.map((stage) => ({ ...stage, id: newCostId(), items: stage.items.map((item) => ({ ...item, id: newCostId() })) })),
    operationalPercent: read.operationalPercent,
    marginPercent: read.marginPercent,
    taxPercent: read.taxPercent,
  };
}

/** Tira um item de onde está e põe na etapa `stageId`, antes de `beforeId` (sem ele: no fim). */
export function moveItem(stages: BudgetStage[], itemId: string, stageId: string, beforeId?: string): BudgetStage[] {
  const item = stages.flatMap((stage) => stage.items).find((entry) => entry.id === itemId);
  if (!item || beforeId === itemId) return stages;
  return stages.map((stage) => {
    const items = stage.items.filter((entry) => entry.id !== itemId);
    if (stage.id !== stageId) return items.length === stage.items.length ? stage : { ...stage, items };
    const at = beforeId ? items.findIndex((entry) => entry.id === beforeId) : -1;
    items.splice(at < 0 ? items.length : at, 0, item);
    return { ...stage, items };
  });
}

export function moveStage(stages: BudgetStage[], stageId: string, beforeId?: string): BudgetStage[] {
  const stage = stages.find((entry) => entry.id === stageId);
  if (!stage || beforeId === stageId) return stages;
  const rest = stages.filter((entry) => entry.id !== stageId);
  const at = beforeId ? rest.findIndex((entry) => entry.id === beforeId) : -1;
  rest.splice(at < 0 ? rest.length : at, 0, stage);
  return rest;
}

export function titleOf(data: BudgetData) {
  return data.projectName.trim() || data.projectType;
}
