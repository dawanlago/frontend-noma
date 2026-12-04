/*
 * Importação de planilha no financeiro (lado do navegador): lê o CSV, descobre as colunas
 * pelos nomes do cabeçalho e monta as linhas que vão para o servidor. A normalização e a
 * validação (datas, valores em reais, tipo, situação, duplicidade) ficam no servidor, que
 * devolve a prévia linha a linha (`dryRun`) e valida de novo ao importar.
 */

export type ImportField =
  | "date"
  | "description"
  | "type"
  | "value"
  | "category"
  | "client"
  | "payment"
  | "status"
  | "paidAt"
  | "cashbox"
  | "bank"
  | "notes"
  | "installments";

export interface ImportColumn {
  field: ImportField;
  label: string;
  hint: string;
  required?: boolean;
  /** Nomes de cabeçalho reconhecidos (sem acento, minúsculas). */
  aliases: string[];
}

export const IMPORT_COLUMNS: ImportColumn[] = [
  { field: "date", label: "Data / vencimento", hint: "dd/mm/aaaa", required: true, aliases: ["data", "vencimento", "data de vencimento", "data vencimento", "dt", "date", "data do lancamento", "data lancamento", "competencia"] },
  { field: "description", label: "Descrição", hint: "Texto livre", required: true, aliases: ["descricao", "historico", "lancamento", "nome", "item", "description", "discriminacao"] },
  { field: "value", label: "Valor", hint: "R$ 1.234,56 · negativo = despesa", required: true, aliases: ["valor", "valor (r$)", "valor r$", "quantia", "montante", "total", "value", "amount"] },
  { field: "type", label: "Tipo", hint: "Entrada ou Despesa", aliases: ["tipo", "natureza", "entrada/saida", "entrada ou saida", "receita/despesa", "type"] },
  { field: "category", label: "Categoria", hint: "Da sua lista de categorias", aliases: ["categoria", "plano de contas", "category", "classificacao"] },
  { field: "status", label: "Situação", hint: "Pago/Recebido ou Pendente", aliases: ["status", "situacao", "pago", "quitado", "pago?"] },
  { field: "client", label: "Cliente / fornecedor", hint: "Nome", aliases: ["cliente/fornecedor", "cliente", "fornecedor", "contato", "favorecido", "pagador", "cliente / fornecedor"] },
  { field: "payment", label: "Forma de pagamento", hint: "Pix, Boleto...", aliases: ["pagamento", "forma de pagamento", "meio de pagamento", "forma pagamento"] },
  { field: "paidAt", label: "Pago/recebido em", hint: "dd/mm/aaaa", aliases: ["data de pagamento", "data pagamento", "data do pagamento", "pago em", "recebido em", "data de recebimento", "data recebimento"] },
  { field: "cashbox", label: "Caixa", hint: "Ex.: Noma", aliases: ["caixa"] },
  { field: "bank", label: "Conta / banco", hint: "Ex.: Itaú", aliases: ["conta", "banco", "conta bancaria", "conta/banco", "conta / banco"] },
  { field: "notes", label: "Observações", hint: "Texto livre", aliases: ["observacoes", "observacao", "obs", "notas", "comentario", "comentarios", "notes"] },
  { field: "installments", label: "Parcelas", hint: "3 = gera 3 parcelas · 2/3 = parcela 2 de 3", aliases: ["parcelas", "parcela", "n parcelas", "no parcelas", "qtd parcelas", "parcelamento"] },
];

export type ColumnMapping = Record<ImportField, number>;

export interface ImportRawRow extends Partial<Record<ImportField, string>> {
  /** Linha no arquivo (para o usuário achar na planilha). */
  line: number;
  /** Importar mesmo sendo duplicada. */
  force?: boolean;
}

export interface ImportPayload {
  rows: ImportRawRow[];
  unknownCategories: "create" | "default";
  cashbox?: string;
}

export interface ImportRowError {
  field: ImportField | "row";
  message: string;
}

export interface ImportRowResult {
  line: number;
  row: {
    date: string;
    description: string;
    type: "income" | "expense";
    value: number;
    category: string;
    client: string;
    payment: string;
    status: "received" | "pending" | "paid" | "planned";
    paidAt: string;
    cashbox: string;
    bank: string;
    notes: string;
    installments: number;
    installment?: { number: number; total: number };
  };
  errors: ImportRowError[];
  duplicate: "" | "existing" | "file";
  newCategory: string;
  warnings: string[];
}

export interface ImportSummary {
  batchId: string;
  imported: number;
  entries: number;
  skipped: number;
  errors: { line: number; message: string }[];
}

export interface ImportBatch {
  batchId: string;
  count: number;
  createdAt: string;
  firstDate: string;
  lastDate: string;
}

export const IMPORT_MAX_ROWS = 2000;
export const NO_CATEGORY = "Sem categoria";

export function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[º°]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Decodifica o arquivo: UTF-8, ou Windows-1252 (CSV salvo pelo Excel em português). */
export function decodeFile(buffer: ArrayBuffer): string {
  const utf8 = new TextDecoder("utf-8").decode(buffer);
  if (!utf8.includes("�")) return utf8.replace(/^﻿/, "");
  return new TextDecoder("windows-1252").decode(buffer);
}

/** Separador mais provável (; , ou tab): o que mais aparece fora de aspas numa das primeiras linhas. */
function detectDelimiter(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .filter((item) => item.trim() && !item.trim().startsWith("#"))
    .slice(0, 10);
  let best = ";";
  let bestCount = 0;
  for (const candidate of [";", ",", "\t"]) {
    for (const line of lines) {
      let count = 0;
      let quoted = false;
      for (const char of line) {
        if (char === '"') quoted = !quoted;
        else if (!quoted && char === candidate) count += 1;
      }
      if (count > bestCount) {
        best = candidate;
        bestCount = count;
      }
    }
  }
  return best;
}

/** Lê o CSV em linhas e células (aspas, aspas duplas escapadas, quebras de linha dentro de aspas). */
export function parseCsv(text: string): { cells: string[]; line: number }[] {
  const delimiter = detectDelimiter(text);
  const rows: { cells: string[]; line: number }[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let rowLine = 1;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else {
        if (char === "\n") line += 1;
        cell += char;
      }
      continue;
    }
    if (char === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (char === delimiter) {
      cells.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      cells.push(cell);
      rows.push({ cells, line: rowLine });
      cells = [];
      cell = "";
      line += 1;
      rowLine = line;
    } else cell += char;
  }
  if (cell || cells.length) {
    cells.push(cell);
    rows.push({ cells, line: rowLine });
  }
  return rows
    .map((row) => ({ ...row, cells: row.cells.map((item) => item.trim()) }))
    .filter((row) => row.cells.some(Boolean) && !row.cells[0].startsWith("#"));
}

/** Descobre a coluna de cada campo pelo nome do cabeçalho (primeiro nomes exatos, depois o mais parecido). */
export function detectMapping(headers: string[]): ColumnMapping {
  const mapping = Object.fromEntries(IMPORT_COLUMNS.map((column) => [column.field, -1])) as ColumnMapping;
  const folded = headers.map(fold);
  const used = new Set<number>();
  for (const column of IMPORT_COLUMNS) {
    const index = folded.findIndex((header, i) => !used.has(i) && column.aliases.includes(header));
    if (index >= 0) {
      mapping[column.field] = index;
      used.add(index);
    }
  }
  // Cabeçalhos com mais texto ("Valor total (R$)"): vence o apelido mais longo contido no nome.
  folded.forEach((header, index) => {
    if (used.has(index) || !header) return;
    let best: { field: ImportField; size: number } | null = null;
    for (const column of IMPORT_COLUMNS) {
      if (mapping[column.field] >= 0) continue;
      for (const alias of column.aliases) {
        if (alias.length > 2 && header.includes(alias) && (!best || alias.length > best.size)) best = { field: column.field, size: alias.length };
      }
    }
    if (best) {
      mapping[best.field] = index;
      used.add(index);
    }
  });
  return mapping;
}

/** Linhas para o servidor: só os campos mapeados, com o número da linha no arquivo. */
export function buildRawRows(rows: { cells: string[]; line: number }[], mapping: ColumnMapping): ImportRawRow[] {
  return rows.map((row) => {
    const raw: ImportRawRow = { line: row.line };
    for (const column of IMPORT_COLUMNS) {
      const index = mapping[column.field];
      if (index >= 0) raw[column.field] = row.cells[index] || "";
    }
    return raw;
  });
}

function csvCell(value: string) {
  return /[";\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Modelo: as colunas da exportação de lançamentos + caixa, conta, observações e parcelas. */
export function importTemplateCsv(): string {
  const header = ["Data", "Descrição", "Tipo", "Categoria", "Cliente/Fornecedor", "Pagamento", "Status", "Valor", "Caixa", "Conta", "Observações", "Parcelas"];
  const examples = [
    ["05/11/2026", "Produção de vídeo institucional", "Entrada", "Produção avulsa", "Empresa Exemplo", "Pix", "Recebido", "R$ 3.500,00", "", "", "Exemplo: apague esta linha", ""],
    ["10/11/2026", "Assinatura do software de edição", "Despesa", "Software", "Fornecedor Exemplo", "Cartão", "Pago", "-R$ 120,00", "", "", "Exemplo: apague esta linha", ""],
    ["15/12/2026", "Câmera nova (cartão em 3x)", "Despesa", "Equipamento", "Loja Exemplo", "Cartão", "Previsto", "-R$ 9.000,00", "", "", "Gera 3 parcelas mensais de R$ 3.000,00", "3"],
  ];
  const instructions = [
    "# Modelo de importação do financeiro Noma. Linhas que começam com # são ignoradas.",
    "# Obrigatórios: Data (dd/mm/aaaa), Descrição e Valor (ex.: R$ 1.234,56).",
    "# Tipo: Entrada ou Despesa. Sem tipo, valor negativo vira despesa e positivo vira entrada.",
    "# Status: Recebido/Pago ou Pendente/A receber/Previsto. Sem status, datas passadas contam como pagas.",
    "# Categoria: use as da sua lista; as que não existirem podem ser criadas ou ir para Sem categoria.",
    "# Parcelas (opcional): 3 divide o valor em 3 parcelas mensais; 2/3 registra só a parcela 2 de 3.",
    "# A planilha exportada em Financeiro > Planilha > Exportar lançamentos também pode ser importada.",
  ];
  return `﻿${[...instructions, header.map(csvCell).join(";"), ...examples.map((row) => row.map(csvCell).join(";"))].join("\n")}`;
}
