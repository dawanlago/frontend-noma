/*
 * Conta Azul no financeiro (lado do navegador):
 * - chamadas da integração (status, conectar, opções, sincronizar, desconectar);
 * - leitura de planilhas .xlsx (sem biblioteca: o .xlsx é um zip de XMLs);
 * - conversão da exportação da Conta Azul (contas a receber/pagar, extrato) para as colunas
 *   do importador do Noma (que faz a prévia e a validação de sempre).
 */
import { api } from "@/lib/api";
import { fold } from "./importSheet";

/* ---------- API ---------- */

export interface ContaAzulOptions {
  importReceivables: boolean;
  importPayables: boolean;
  autoSync: boolean;
  pushNew: boolean;
  accountId: string;
  cashbox: string;
}

export interface ContaAzulLastSync {
  at: string;
  ok: boolean;
  message: string;
  imported: number;
  updated: number;
  unchanged: number;
  pushed: number;
  categories: number;
  errors: string[];
}

export interface ContaAzulStatus {
  /** Variáveis de ambiente do app (client id/secret/redirect) preenchidas no servidor. */
  configured: boolean;
  connected: boolean;
  companyName: string;
  connectedAt: string;
  connectedBy: string;
  lastSync: ContaAzulLastSync | null;
  options: ContaAzulOptions;
  redirectUri: string;
}

export const contaAzulApi = {
  status: async () => (await api.get<{ data: ContaAzulStatus }>("/contaazul/status")).data.data,
  connectUrl: async () => (await api.get<{ data: { url: string } }>("/contaazul/connect")).data.data.url,
  saveOptions: async (options: Partial<ContaAzulOptions>) => (await api.put<{ data: ContaAzulOptions }>("/contaazul/options", options)).data.data,
  accounts: async () => (await api.get<{ data: { id: string; name: string; isDefault: boolean }[] }>("/contaazul/accounts")).data.data,
  sync: async () => (await api.post<{ data: ContaAzulLastSync }>("/contaazul/sync")).data.data,
  disconnect: async () => {
    await api.delete("/contaazul");
  },
};

/* ---------- Leitura de .xlsx ---------- */

type Table = { cells: string[]; line: number }[];

const u16 = (view: DataView, at: number) => view.getUint16(at, true);
const u32 = (view: DataView, at: number) => view.getUint32(at, true);

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Lê os arquivos de um zip (só os que `want` aceitar). */
async function unzip(buffer: ArrayBuffer, want: (name: string) => boolean): Promise<Map<string, string>> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let end = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 65_557); at -= 1) {
    if (u32(view, at) === 0x06054b50) {
      end = at;
      break;
    }
  }
  if (end < 0) throw new Error("zip inválido");
  const total = u16(view, end + 10);
  let at = u32(view, end + 16);
  const files = new Map<string, string>();
  const decoder = new TextDecoder("utf-8");
  for (let index = 0; index < total; index += 1) {
    if (u32(view, at) !== 0x02014b50) break;
    const method = u16(view, at + 10);
    const size = u32(view, at + 20);
    const nameLength = u16(view, at + 28);
    const extra = u16(view, at + 30);
    const comment = u16(view, at + 32);
    const local = u32(view, at + 42);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extra + comment;
    if (!want(name)) continue;
    const start = local + 30 + u16(view, local + 26) + u16(view, local + 28);
    const raw = bytes.subarray(start, start + size);
    const data = method === 0 ? raw : method === 8 ? await inflateRaw(raw) : null;
    if (data) files.set(name, decoder.decode(data));
  }
  return files;
}

function columnIndex(ref: string) {
  const letters = (ref.match(/^[A-Z]+/) || [""])[0];
  return letters.split("").reduce((sum, char) => sum * 26 + char.charCodeAt(0) - 64, 0) - 1;
}

/** Primeira planilha de um .xlsx como tabela de textos (números com ponto decimal). */
export async function readXlsx(buffer: ArrayBuffer): Promise<Table> {
  const files = await unzip(buffer, (name) => name === "xl/sharedStrings.xml" || name.startsWith("xl/worksheets/sheet") || name === "xl/workbook.xml" || name === "xl/_rels/workbook.xml.rels");
  const parser = new DOMParser();
  const xml = (text: string) => parser.parseFromString(text, "application/xml");
  const textOf = (node: Element) =>
    Array.from(node.getElementsByTagName("t"))
      .map((t) => t.textContent || "")
      .join("");
  const shared = files.has("xl/sharedStrings.xml") ? Array.from(xml(files.get("xl/sharedStrings.xml")!).getElementsByTagName("si")).map(textOf) : [];

  // Primeira aba do livro (pela ordem do workbook.xml), ou a sheet1.
  let sheetPath = "";
  const workbook = files.get("xl/workbook.xml");
  const rels = files.get("xl/_rels/workbook.xml.rels");
  if (workbook && rels) {
    const first = xml(workbook).getElementsByTagName("sheet")[0];
    const relId = first?.getAttribute("r:id") || first?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    const target = Array.from(xml(rels).getElementsByTagName("Relationship")).find((rel) => rel.getAttribute("Id") === relId)?.getAttribute("Target");
    if (target) sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
  }
  const sheet = files.get(sheetPath) || files.get("xl/worksheets/sheet1.xml") || [...files.entries()].find(([name]) => name.startsWith("xl/worksheets/sheet"))?.[1];
  if (!sheet) throw new Error("planilha vazia");

  const table: Table = [];
  for (const row of Array.from(xml(sheet).getElementsByTagName("row"))) {
    const cells: string[] = [];
    for (const cell of Array.from(row.getElementsByTagName("c"))) {
      const ref = cell.getAttribute("r") || "";
      const index = ref ? columnIndex(ref) : cells.length;
      const type = cell.getAttribute("t");
      const value = cell.getElementsByTagName("v")[0]?.textContent || "";
      let text = value;
      if (type === "s") text = shared[Number(value)] || "";
      else if (type === "inlineStr") text = textOf(cell);
      else if (type === "b") text = value === "1" ? "Sim" : "Não";
      while (cells.length < index) cells.push("");
      cells[index] = text.trim();
    }
    const line = Number(row.getAttribute("r")) || table.length + 1;
    if (cells.some(Boolean)) table.push({ cells, line });
  }
  return table;
}

/** "Excel" exportado como página HTML (comum em sistemas web): lê a primeira tabela. */
export function readHtmlTable(text: string): Table {
  const doc = new DOMParser().parseFromString(text, "text/html");
  const rows = Array.from(doc.querySelectorAll("table tr"));
  return rows
    .map((row, index) => ({ cells: Array.from(row.querySelectorAll("th,td")).map((cell) => (cell.textContent || "").replace(/\s+/g, " ").trim()), line: index + 1 }))
    .filter((row) => row.cells.some(Boolean));
}

/** Datas do Excel (número de série) e números com ponto decimal → formatos brasileiros. */
export function normalizeSpreadsheetCells(head: string[], body: Table): Table {
  const dateColumns = head.map((header) => /data|vencimento|competencia|pagamento em|pago em/.test(fold(header)) && !/valor/.test(fold(header)));
  return body.map((row) => ({
    ...row,
    cells: row.cells.map((cell, index) => {
      if (dateColumns[index] && /^\d{5}(\.\d+)?$/.test(cell)) {
        const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(cell)) * 86_400_000);
        return `${String(date.getUTCDate()).padStart(2, "0")}/${String(date.getUTCMonth() + 1).padStart(2, "0")}/${date.getUTCFullYear()}`;
      }
      if (/^-?\d+\.\d+$/.test(cell)) return (Math.round(Number(cell) * 100) / 100).toFixed(2).replace(".", ",");
      return cell;
    }),
  }));
}

/* ---------- Exportação da Conta Azul → colunas do Noma ---------- */

export type ContaAzulSheetKind = "auto" | "receber" | "pagar";

/** Cabeçalhos de saída: o importador do Noma reconhece todos pelo nome. */
export const CANONICAL_HEADERS = ["Data", "Descrição", "Tipo", "Valor", "Categoria", "Status", "Cliente/Fornecedor", "Pagamento", "Data de pagamento", "Conta", "Observações"];

const strip = (header: string) => fold(header).replace(/\s*\(r\$\)\s*/g, " ").replace(/\s+/g, " ").trim();

function findColumn(headers: string[], candidates: string[]): number {
  const folded = headers.map(strip);
  for (const candidate of candidates) {
    const exact = folded.indexOf(candidate);
    if (exact >= 0) return exact;
  }
  for (const candidate of candidates) {
    const partial = folded.findIndex((header) => header.startsWith(candidate));
    if (partial >= 0) return partial;
  }
  return -1;
}

/** Valor em texto (pt-BR "1.234,56" ou "1234.56") → número. */
function money(text: string): number {
  const value = String(text || "").replace(/[R$\s]/g, "");
  if (!value) return 0;
  const normalized = /,\d{1,2}$/.test(value) ? value.replace(/\./g, "").replace(",", ".") : value.replace(/,/g, "");
  return Number(normalized) || 0;
}

/** É uma exportação da Conta Azul? (colunas típicas de contas a receber/pagar ou do extrato) */
export function looksLikeContaAzul(headers: string[]): boolean {
  const folded = headers.map(strip);
  return (
    folded.some((header) => header.startsWith("valor original da parcela") || header.startsWith("valor da parcela em aberto") || header.startsWith("valor total da parcela em aberto")) ||
    (folded.includes("data movimento") && folded.some((header) => header.startsWith("saldo conta")))
  );
}

/** Contas a receber ou a pagar, pelo nome das colunas (null = não dá para saber). */
export function detectContaAzulKind(headers: string[]): "receber" | "pagar" | null {
  const text = headers.map(strip).join("|");
  if (/recebid|recebimento|nome do cliente/.test(text) && !/nome do fornecedor|valor pago/.test(text)) return "receber";
  if (/valor pago|pagamento|nome do fornecedor/.test(text) && !/recebid|recebimento/.test(text)) return "pagar";
  return null;
}

/**
 * Converte a exportação da Conta Azul em linhas com os cabeçalhos do Noma.
 * Situação: parcela sem valor em aberto (e com algo pago) = paga/recebida; parcial fica em aberto com nota.
 */
export function convertContaAzulSheet(head: string[], body: Table, kind: ContaAzulSheetKind): { head: string[]; body: Table; kind: "receber" | "pagar" | "extrato" } {
  const extrato = head.map(strip).includes("data movimento");
  const resolved = kind === "auto" ? detectContaAzulKind(head) || "receber" : kind;
  const col = {
    date: findColumn(head, ["data de vencimento", "data vencimento", "vencimento", "data movimento", "data original de vencimento", "data de competencia"]),
    description: findColumn(head, ["descricao", "historico"]),
    value: findColumn(head, ["valor original da parcela", "valor da parcela", "valor", "valor original"]),
    paid: findColumn(head, ["valor recebido da parcela", "valor pago da parcela", "valor total recebido", "valor total pago"]),
    open: findColumn(head, ["valor total da parcela em aberto", "valor da parcela em aberto"]),
    paidAt: findColumn(head, ["data do ultimo recebimento", "data do ultimo pagamento", "data de pagamento", "data do pagamento"]),
    client: findColumn(head, ["nome do cliente", "nome do fornecedor", "nome do fornecedor/cliente", "nome do cliente/fornecedor", "cliente", "fornecedor"]),
    category: findColumn(head, ["categoria 1", "categoria"]),
    payment: findColumn(head, ["forma de recebimento", "forma de pagamento", "forma de pagamento/recebimento", "forma de recebimento/pagamento"]),
    bank: findColumn(head, ["conta bancaria", "conta"]),
    notes: findColumn(head, ["observacoes", "observacao"]),
    status: findColumn(head, ["situacao"]),
    type: findColumn(head, ["tipo da operacao", "tipo do lancamento", "tipo"]),
  };
  const get = (row: string[], index: number) => (index >= 0 ? row[index] || "" : "");
  const rows = body.map((row) => {
    const cells = row.cells;
    const value = money(get(cells, col.value));
    const paid = money(get(cells, col.paid));
    const open = col.open >= 0 ? money(get(cells, col.open)) : value - paid;
    let type = resolved === "receber" ? "Entrada" : "Despesa";
    if (extrato || kind === "auto") {
      const raw = fold(get(cells, col.type));
      if (/receita|entrada|recebimento|credito/.test(raw)) type = "Entrada";
      else if (/despesa|saida|pagamento|debito/.test(raw)) type = "Despesa";
      else if (extrato) type = value < 0 ? "Despesa" : "Entrada";
    }
    const income = type === "Entrada";
    let status: string;
    let note = "";
    if (col.status >= 0) {
      const raw = fold(get(cells, col.status));
      status = /conciliad|quitad|pag|recebid|realizad/.test(raw) ? (income ? "Recebido" : "Pago") : "Pendente";
    } else if (paid > 0 && open <= 0.005) status = income ? "Recebido" : "Pago";
    else {
      status = "Pendente";
      if (paid > 0) note = `${income ? "Recebido" : "Pago"} parcialmente: ${paid.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}.`;
    }
    const notes = [get(cells, col.notes), note, "Importado da Conta Azul (planilha)."].filter(Boolean).join(" ");
    const settled = status !== "Pendente";
    return {
      line: row.line,
      cells: [
        get(cells, col.date),
        get(cells, col.description),
        type,
        String(Math.abs(value).toFixed(2)).replace(".", ","),
        get(cells, col.category),
        status,
        get(cells, col.client),
        get(cells, col.payment),
        settled ? get(cells, col.paidAt) : "",
        get(cells, col.bank),
        notes,
      ],
    };
  });
  return { head: CANONICAL_HEADERS, body: rows.filter((row) => row.cells[0] || row.cells[1]), kind: extrato ? "extrato" : resolved };
}
