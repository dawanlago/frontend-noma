import type { CustomValues, Funnel, Lead, LeadProduct, LeadTemperature, Product } from "@/types";
import { maskCurrencyBRL, parseCurrencyBRL } from "@/utils/format";
import type { LeadPayload } from "@/lib/resources";

/** Estado do formulário de negociação (valor avulso mascarado "1.234,56", data "YYYY-MM-DD"). */
export interface LeadFormState {
  name: string;
  contactId: string;
  companyId: string;
  funnelId: string;
  stageId: string;
  service: string;
  source: string;
  products: LeadProduct[];
  customValue: string;
  temperature: LeadTemperature;
  labelIds: string[];
  nextActionDate: string;
  /** Data em que o valor foi lançado (YYYY-MM-DD); vazio = agora, ao salvar com valor. */
  valueSetAt: string;
  notes: string;
  custom: CustomValues;
}

export function emptyLeadForm(funnel?: Funnel): LeadFormState {
  return {
    name: "",
    contactId: "",
    companyId: "",
    funnelId: funnel?._id || "",
    stageId: funnel ? firstOpenStageId(funnel) : "",
    service: "",
    source: "",
    products: [],
    customValue: "",
    temperature: "warm",
    labelIds: [],
    nextActionDate: "",
    valueSetAt: "",
    notes: "",
    custom: {},
  };
}

export function firstOpenStageId(funnel: Funnel) {
  return (funnel.stages.find((stage) => stage.kind === "open") || funnel.stages[0])?._id || "";
}

export function leadToForm(lead: Lead): LeadFormState {
  return {
    name: lead.name || "",
    contactId: lead.contactId || "",
    companyId: lead.companyId || "",
    funnelId: lead.funnelId,
    stageId: lead.stageId,
    service: lead.service || "",
    source: lead.source || "",
    products: lead.products || [],
    customValue: lead.customValue ? maskCurrencyBRL(lead.customValue) : "",
    temperature: lead.temperature || "warm",
    labelIds: lead.labelIds || [],
    nextActionDate: leadDateOnly(lead),
    valueSetAt: lead.valueSetAt ? lead.valueSetAt.slice(0, 10) : "",
    notes: lead.notes || "",
    custom: lead.custom || {},
  };
}

/** Converte o formulário no corpo enviado à API. `nextActionDate` vazio limpa a data. */
export function formToPayload(form: LeadFormState): LeadPayload {
  return {
    name: form.name.trim(),
    contactId: form.contactId,
    companyId: form.companyId,
    funnelId: form.funnelId,
    stageId: form.stageId,
    service: form.service,
    source: form.source,
    products: form.products,
    customValue: parseCurrencyBRL(form.customValue),
    temperature: form.temperature,
    labelIds: form.labelIds,
    nextActionDate: form.nextActionDate || null,
    valueSetAt: form.valueSetAt || null,
    notes: form.notes,
    custom: form.custom,
  };
}

export function productPrice(product: Pick<Product, "operationalCost" | "profit">) {
  return (Number(product.operationalCost) || 0) + (Number(product.profit) || 0);
}

export function formTotal(form: Pick<LeadFormState, "products" | "customValue">) {
  return form.products.reduce((total, item) => total + (Number(item.price) || 0), 0) + parseCurrencyBRL(form.customValue);
}

/** Data da próxima ação como "YYYY-MM-DD" (evita o deslocamento de fuso ao exibir). */
export function leadDateOnly(lead: Pick<Lead, "nextActionDate">): string {
  return lead.nextActionDate ? lead.nextActionDate.slice(0, 10) : "";
}

/** Nome exibido: nome da negociação, contato ou empresa. */
/** Contatos da negociação, o principal primeiro (as antigas só têm `contactId`). */
export function leadContactIds(lead: Pick<Lead, "contactId" | "contactIds">) {
  const ids = (lead.contactIds || []).filter(Boolean);
  return lead.contactId && !ids.includes(lead.contactId) ? [lead.contactId, ...ids] : ids;
}

/** Nome do contato principal e "+N" quando há mais contatos (cartões e tabela). */
export function leadContactLabel(lead: Pick<Lead, "name" | "contactName" | "contactId" | "contactIds">, hideWhenSameAsName = false) {
  const extra = Math.max(0, leadContactIds(lead).length - 1);
  const name = lead.contactName && !(hideWhenSameAsName && lead.contactName === lead.name) ? lead.contactName : "";
  return [name, extra ? `+${extra}` : ""].filter(Boolean).join(" ");
}

export function leadSubtitle(lead: Pick<Lead, "name" | "contactName" | "company" | "contactId" | "contactIds">) {
  return [leadContactLabel(lead, true), lead.company].filter(Boolean).join(" · ");
}
