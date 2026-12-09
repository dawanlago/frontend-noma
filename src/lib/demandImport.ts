/*
 * Importar demandas de planilha para um projeto (CSV, Excel .xlsx ou link do Google Planilhas).
 * O servidor lê o arquivo/planilha, sugere as colunas e valida cada linha (prévia e importação).
 */
import { api } from "./api";

export type DemandImportField = "title" | "notes" | "dueDate" | "owner" | "phase" | "steps" | "briefingUrl" | "videosUrl" | "finalUrl" | "template";
export type DemandImportMapping = Record<DemandImportField, number>;

export const DEMAND_IMPORT_COLUMNS: { field: DemandImportField; label: string; hint: string; required?: boolean }[] = [
  { field: "title", label: "Título", hint: "Nome da demanda", required: true },
  { field: "notes", label: "Descrição", hint: "Texto livre" },
  { field: "dueDate", label: "Prazo", hint: "dd/mm/aaaa" },
  { field: "owner", label: "Responsável", hint: "Nome ou e-mail · vazio = você" },
  { field: "phase", label: "Etapa do projeto", hint: "Nome ou número da etapa" },
  { field: "steps", label: "Etapas da demanda", hint: "Separadas por ;" },
  { field: "briefingUrl", label: "Link do briefing", hint: "http(s)://…" },
  { field: "videosUrl", label: "Link dos vídeos", hint: "http(s)://…" },
  { field: "finalUrl", label: "Link da entrega final", hint: "http(s)://…" },
  { field: "template", label: "Modelo (por linha)", hint: "Nome do modelo · opcional" },
];

export interface SheetRow {
  line: number;
  cells: string[];
}

export interface SheetTable {
  headers: string[];
  rows: SheetRow[];
  mapping: DemandImportMapping;
  maxRows: number;
}

export interface DemandImportRow {
  line: number;
  title: string;
  notes: string;
  dueDate: string;
  ownerId: string;
  ownerName: string;
  phaseId: string;
  phaseName: string;
  steps: string[];
  briefingUrl: string;
  videosUrl: string;
  finalUrl: string;
  templateId: string;
  templateName: string;
  /** As etapas vieram do modelo (a linha não tinha "Etapas da demanda"). */
  stepsFromTemplate: boolean;
  selected: boolean;
  errors: string[];
}

export interface DemandImportResult {
  rows: DemandImportRow[];
  /** Linhas sem erro e marcadas (serão criadas). */
  valid: number;
  invalid: number;
  /** Linhas sem erro (marcadas ou não). */
  selectable: number;
  created: number;
}

/** Modelo que a importação pode aplicar (demanda salva como modelo ou demanda de um modelo de cartão). */
export interface ImportTemplateOption {
  id: string;
  name: string;
  source: "demand" | "card";
  stepsCount: number;
  steps: string[];
  type: string;
  deliveryType: string;
  format: string;
  customFields: string[];
}

/** Conteúdo do arquivo em base64 (para enviar no JSON). */
export async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function csvCell(value: string) {
  return /[";\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Planilha modelo com as colunas reconhecidas e as etapas do projeto como exemplo. */
export function demandTemplateCsv(phaseNames: string[]): string {
  const phase = (index: number) => phaseNames[index] || phaseNames[0] || "";
  const rows = [
    ["Título", "Descrição", "Prazo", "Responsável", "Etapa", "Etapas da demanda", "Link do briefing", "Link dos vídeos", "Link da entrega final", "Modelo"],
    [
      "Reels 1 · lançamento",
      "Gancho nos 3 primeiros segundos",
      "10/12/2026",
      "",
      phase(0),
      "Roteiro; Gravação; Edição",
      "https://docs.google.com/document/d/exemplo",
      "https://drive.google.com/drive/folders/exemplo",
      "https://drive.google.com/drive/folders/entrega-final",
      "",
    ],
    ["Carrossel de bastidores", "", "15/12/2026", "", phase(1), "", "", "", "", ""],
  ];
  return `﻿${rows.map((row) => row.map(csvCell).join(";")).join("\n")}`;
}

export const demandImportApi = {
  read: async (projectId: string, source: { fileName: string; content: string } | { sheetUrl: string }) =>
    (await api.post<{ data: SheetTable }>(`/projects/${projectId}/import/read`, source)).data.data,
  run: async (
    projectId: string,
    payload: { rows: SheetRow[]; mapping: DemandImportMapping; dryRun: boolean; templateId?: string; selectedLines?: number[] },
  ) => (await api.post<{ data: DemandImportResult }>(`/projects/${projectId}/import`, payload)).data.data,
  templates: async (projectId: string) => (await api.get<{ data: ImportTemplateOption[] }>(`/projects/${projectId}/import/templates`)).data.data,
};
