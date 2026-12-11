import { useEffect, useMemo, useRef, useState } from "react";
import {
  HiOutlineArrowDownTray,
  HiOutlineArrowUturnLeft,
  HiOutlineCheckCircle,
  HiOutlineDocumentArrowUp,
  HiOutlineExclamationTriangle,
} from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { confirmDialog } from "@/components/ui/DialogHost";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import {
  IMPORT_COLUMNS,
  IMPORT_MAX_ROWS,
  NO_CATEGORY,
  buildRawRows,
  decodeFile,
  detectMapping,
  importTemplateCsv,
  parseCsv,
  type ColumnMapping,
  type ImportBatch,
  type ImportField,
  type ImportRowResult,
  type ImportSummary,
} from "@/lib/finance/importSheet";
import { resources } from "@/lib/resources";
import {
  convertContaAzulSheet,
  looksLikeContaAzul,
  normalizeSpreadsheetCells,
  readHtmlTable,
  readXlsx,
  type ContaAzulSheetKind,
} from "@/lib/finance/contaAzul";
import { downloadFile } from "@/utils/document";
import { formatCurrencyBRL, formatDateOnly, formatDateTime } from "@/utils/format";

type Step = "upload" | "mapping" | "preview" | "done";
type ParsedRow = { cells: string[]; line: number };

const STEPS: { value: Step; label: string }[] = [
  { value: "upload", label: "Arquivo" },
  { value: "mapping", label: "Colunas" },
  { value: "preview", label: "Revisão" },
  { value: "done", label: "Pronto" },
];

const STATUS_LABELS: Record<ImportRowResult["row"]["status"], string> = {
  received: "Recebido",
  pending: "A receber",
  paid: "Pago",
  planned: "Previsto",
};

function apiError(err: unknown, fallback: string) {
  return (err as { response?: { data?: { error?: string } } }).response?.data?.error || fallback;
}

interface ImportModalProps {
  open: boolean;
  /** Caixa aberto na página: vale para as linhas sem a coluna "Caixa". */
  cashbox?: string;
  /** "contaazul": assistente da exportação da Conta Azul (contas a receber/pagar ou extrato). */
  source?: "generic" | "contaazul";
  onClose: () => void;
  /** Lançamentos criados ou removidos: a página recarrega. */
  onChanged: () => void;
}

/** Assistente de importação de planilha (CSV): modelo, arquivo, colunas, revisão e resultado (com desfazer). */
const CA_KIND_LABELS: Record<"receber" | "pagar" | "extrato", string> = {
  receber: "contas a receber",
  pagar: "contas a pagar",
  extrato: "extrato de movimentações",
};

export default function ImportModal({ open, cashbox = "", source = "generic", onClose, onChanged }: ImportModalProps) {
  const { labelOf, reload } = useWorkspace();
  const fileInput = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>("upload");
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [results, setResults] = useState<ImportRowResult[]>([]);
  /** Linhas marcadas para importar (índice na planilha). */
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [unknownCategories, setUnknownCategories] = useState<"create" | "default">("default");
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [undone, setUndone] = useState(0);
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  /** Exportação da Conta Azul: de que relatório veio (auto = descobre pelas colunas). */
  const [caKind, setCaKind] = useState<ContaAzulSheetKind>("auto");
  /** A planilha foi reconhecida como exportação da Conta Azul (e de qual relatório). */
  const [caDetected, setCaDetected] = useState("");

  useEffect(() => {
    if (!open) return;
    setStep("upload");
    setFileName("");
    setRows([]);
    setHeaders([]);
    setMapping(null);
    setResults([]);
    setSummary(null);
    setUndone(0);
    setError("");
    setOnlyProblems(false);
    setCaDetected("");
    resources.finance
      .imports()
      .then(setBatches)
      .catch(() => setBatches([]));
  }, [open]);

  async function readFile(file: File) {
    setError("");
    setCaDetected("");
    if (/\.(ods|numbers)$/i.test(file.name)) {
      setError("Envie o arquivo em .xlsx ou CSV: no programa de planilhas, use Arquivo › Salvar como (ou Fazer download) › Excel (.xlsx) ou CSV.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Arquivo muito grande (máximo 5 MB).");
      return;
    }
    const buffer = await file.arrayBuffer();
    const signature = new Uint8Array(buffer.slice(0, 4));
    const isZip = signature[0] === 0x50 && signature[1] === 0x4b;
    const isOldExcel = signature[0] === 0xd0 && signature[1] === 0xcf;
    let table: ParsedRow[];
    let spreadsheet = false;
    try {
      if (isZip) {
        table = await readXlsx(buffer);
        spreadsheet = true;
      } else if (isOldExcel) {
        setError("Esse arquivo está no formato antigo do Excel (.xls). Abra no Excel ou no Google Planilhas e salve como .xlsx ou CSV.");
        return;
      } else {
        const text = decodeFile(buffer);
        table = /^\s*<(!doctype|html|table|\?xml)/i.test(text) && /<table/i.test(text) ? readHtmlTable(text) : parseCsv(text);
      }
    } catch {
      setError("Não conseguimos ler esse arquivo. Salve como .xlsx ou CSV e tente de novo.");
      return;
    }
    // Cabeçalho: a primeira das 10 primeiras linhas em que reconhecemos ao menos duas colunas.
    let headerIndex = table.slice(0, 10).findIndex(
      (row) => looksLikeContaAzul(row.cells) || Object.values(detectMapping(row.cells)).filter((index) => index >= 0).length >= 2,
    );
    if (headerIndex < 0) headerIndex = 0;
    let head = table[headerIndex]?.cells || [];
    let body = table.slice(headerIndex + 1);
    if (spreadsheet) body = normalizeSpreadsheetCells(head, body);
    // Exportação da Conta Azul: converte as colunas dela para as do Noma (situação pelo valor em aberto).
    if (source === "contaazul" || looksLikeContaAzul(head)) {
      const converted = convertContaAzulSheet(head, body, caKind);
      head = converted.head;
      body = converted.body;
      setCaDetected(CA_KIND_LABELS[converted.kind]);
    }
    if (!head.length || !body.length) {
      setError("Não encontramos linhas nesse arquivo. Confira se é um CSV com cabeçalho na primeira linha.");
      return;
    }
    if (body.length > IMPORT_MAX_ROWS) {
      setError(`O arquivo tem ${body.length} linhas; importe no máximo ${IMPORT_MAX_ROWS} por vez (divida em arquivos menores).`);
      return;
    }
    setFileName(file.name);
    setHeaders(head.map((header, index) => header || `Coluna ${index + 1}`));
    setRows(body);
    setMapping(detectMapping(head));
    setStep("mapping");
  }

  const missingRequired = mapping ? IMPORT_COLUMNS.filter((column) => column.required && mapping[column.field] < 0) : [];

  async function runPreview() {
    if (!mapping) return;
    setBusy(true);
    setError("");
    try {
      // A análise usa "create" para manter o nome original das categorias novas; a escolha vale na importação.
      const data = await resources.finance.importPreview({ rows: buildRawRows(rows, mapping), unknownCategories: "create", cashbox });
      setResults(data.results);
      setSelected(new Set(data.results.map((item, index) => (!item.errors.length && !item.duplicate ? index : -1)).filter((index) => index >= 0)));
      setOnlyProblems(false);
      setStep("preview");
    } catch (err) {
      setError(apiError(err, "Não foi possível analisar a planilha."));
    } finally {
      setBusy(false);
    }
  }

  async function runImport() {
    if (!mapping) return;
    setBusy(true);
    setError("");
    try {
      const raw = buildRawRows(rows, mapping);
      const chosen = raw.flatMap((row, index) => (selected.has(index) ? [{ ...row, force: Boolean(results[index]?.duplicate) }] : []));
      const data = await resources.finance.importEntries({ rows: chosen, unknownCategories, cashbox });
      setSummary(data);
      setStep("done");
      onChanged();
      if (unknownCategories === "create" && newCategories.length) void reload("options");
    } catch (err) {
      setError(apiError(err, "Não foi possível importar."));
    } finally {
      setBusy(false);
    }
  }

  async function undo(batchId: string, count: number) {
    const ok = await confirmDialog({
      title: "Desfazer importação?",
      message: `Os ${count} lançamento(s) criados por essa importação serão excluídos. As categorias criadas continuam na lista.`,
      confirmLabel: "Desfazer importação",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    setError("");
    try {
      const data = await resources.finance.undoImport(batchId);
      setBatches((current) => current.filter((item) => item.batchId !== batchId));
      if (summary?.batchId === batchId) setUndone(data.deleted);
      onChanged();
    } catch (err) {
      setError(apiError(err, "Não foi possível desfazer a importação."));
    } finally {
      setBusy(false);
    }
  }

  const counts = useMemo(() => {
    let ok = 0;
    let duplicates = 0;
    let errors = 0;
    results.forEach((item) => {
      if (item.errors.length) errors += 1;
      else if (item.duplicate) duplicates += 1;
      else ok += 1;
    });
    return { ok, duplicates, errors };
  }, [results]);

  const newCategories = useMemo(() => {
    const seen = new Map<string, string>();
    results.forEach((item, index) => {
      if (item.newCategory && selected.has(index)) seen.set(`${item.row.type}|${item.newCategory.toLowerCase()}`, `${item.newCategory} (${item.row.type === "income" ? "entrada" : "despesa"})`);
    });
    return [...seen.values()];
  }, [results, selected]);

  /** Resumo final: o que o servidor criou + o que ficou de fora na revisão. */
  const report = useMemo(() => {
    const errors = [
      ...results.filter((item) => item.errors.length).map((item) => ({ line: item.line, message: item.errors.map((error) => error.message).join(" ") })),
      ...(summary?.errors || []),
    ].sort((a, b) => a.line - b.line);
    return {
      errors,
      duplicates: results.filter((item, index) => !item.errors.length && item.duplicate && !selected.has(index)).length + (summary?.skipped || 0),
      unchecked: results.filter((item, index) => !item.errors.length && !item.duplicate && !selected.has(index)).length,
    };
  }, [results, selected, summary]);

  const selectedEntries = useMemo(
    () => results.reduce((total, item, index) => total + (selected.has(index) ? item.row.installments : 0), 0),
    [results, selected],
  );

  const visibleRows = results
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => !onlyProblems || item.errors.length || item.duplicate || item.warnings.length);

  function toggle(index: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function sampleOf(index: number) {
    if (index < 0) return "";
    const sample = rows.slice(0, 3).map((row) => row.cells[index]).filter(Boolean);
    return sample.join(" · ");
  }

  const stepIndex = STEPS.findIndex((item) => item.value === step);

  const footer =
    step === "upload" ? (
      <button type="button" className="btn-secondary" onClick={onClose}>
        Fechar
      </button>
    ) : step === "mapping" ? (
      <>
        <button type="button" className="btn-secondary" onClick={() => setStep("upload")} disabled={busy}>
          Voltar
        </button>
        <button type="button" className="btn-primary" onClick={runPreview} disabled={busy || missingRequired.length > 0}>
          {busy ? "Analisando..." : "Revisar lançamentos"}
        </button>
      </>
    ) : step === "preview" ? (
      <>
        <button type="button" className="btn-secondary" onClick={() => setStep("mapping")} disabled={busy}>
          Voltar
        </button>
        <button type="button" className="btn-primary" onClick={runImport} disabled={busy || selected.size === 0}>
          {busy ? "Importando..." : `Importar ${selected.size} ${selected.size === 1 ? "linha" : "linhas"}`}
        </button>
      </>
    ) : (
      <button type="button" className="btn-primary" onClick={onClose}>
        Concluir
      </button>
    );

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      size="xl"
      title={source === "contaazul" ? "Importar planilha da Conta Azul" : "Importar planilha"}
      description={
        source === "contaazul"
          ? "Traga contas a receber/pagar exportadas da Conta Azul (.xlsx ou CSV) para o financeiro."
          : "Traga lançamentos de uma planilha (CSV ou .xlsx) para o financeiro."
      }
      footer={footer}
    >
      <ol className="mb-5 flex flex-wrap items-center gap-2 text-[12px] font-semibold" aria-label="Etapas">
        {STEPS.map((item, index) => (
          <li key={item.value} className="flex items-center gap-2">
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                index < stepIndex ? "bg-tan/15 text-tan" : index === stepIndex ? "bg-tan text-on-accent" : "bg-beige text-charcoal/45"
              }`}
            >
              {index + 1}
            </span>
            <span className={index === stepIndex ? "text-charcoal" : "hidden text-charcoal/45 sm:inline"}>{item.label}</span>
            {index < STEPS.length - 1 ? <span className="mx-1 hidden h-px w-5 bg-charcoal/15 sm:block" /> : null}
          </li>
        ))}
      </ol>

      {error ? (
        <div className="mb-4 rounded-lg border border-burgundy/20 bg-burgundy/[0.06] px-4 py-3 text-sm font-medium text-burgundy">{error}</div>
      ) : null}

      {step === "upload" && source === "contaazul" ? (
        <div className="card-muted mb-4 grid gap-3 p-4 text-[13px] text-charcoal/70">
          <div>
            <p className="font-semibold text-charcoal">Como exportar da Conta Azul</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-5">
              <li>Na Conta Azul, abra Financeiro › Contas a receber (ou Contas a pagar).</li>
              <li>Filtre o período e clique em Exportar (Excel).</li>
              <li>Envie o arquivo aqui. Se ele não abrir, salve como .xlsx ou CSV antes.</li>
            </ol>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-charcoal">Relatório:</span>
            <div className="seg" role="radiogroup" aria-label="Relatório da Conta Azul">
              {(
                [
                  { value: "auto", label: "Detectar" },
                  { value: "receber", label: "A receber" },
                  { value: "pagar", label: "A pagar" },
                ] as { value: ContaAzulSheetKind; label: string }[]
              ).map((item) => (
                <button key={item.value} type="button" role="radio" aria-checked={caKind === item.value} className="seg-item px-3" onClick={() => setCaKind(item.value)}>
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {step === "upload" ? (
        <div className="grid gap-4">
          <div className={`card-muted flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${source === "contaazul" ? "hidden" : ""}`}>
            <div className="text-[13px] text-charcoal/70">
              <p className="font-semibold text-charcoal">Comece pelo modelo</p>
              <p className="mt-0.5">
                Mesmas colunas da exportação de lançamentos, com exemplos e instruções. Obrigatórios: data, descrição e valor.
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary shrink-0"
              onClick={() => downloadFile("modelo-importacao-financeiro.csv", importTemplateCsv(), "text/csv;charset=utf-8")}
            >
              <HiOutlineArrowDownTray className="h-4 w-4" /> Baixar modelo
            </button>
          </div>

          <label
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              const file = event.dataTransfer.files?.[0];
              if (file) void readFile(file);
            }}
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
              dragging ? "border-tan bg-tan/[0.06]" : "border-charcoal/15 hover:border-tan/60 hover:bg-beige/60"
            }`}
          >
            <HiOutlineDocumentArrowUp className="h-8 w-8 text-tan" />
            <span className="text-sm font-semibold text-charcoal">Escolha ou arraste o arquivo .xlsx ou .csv</span>
            <span className="text-[12.5px] text-charcoal/55">
              Excel (.xlsx) ou CSV separado por ponto e vírgula, vírgula ou tabulação · até {IMPORT_MAX_ROWS} linhas.
            </span>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,.txt,.tsv,text/csv,.xlsx,.xls"
              className="sr-only"
              data-testid="finance-import-file"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void readFile(file);
              }}
            />
          </label>

          {batches.length ? (
            <div>
              <p className="label-caps mb-2">Importações recentes</p>
              <ul className="divide-y divide-charcoal/[0.06] rounded-xl border border-charcoal/[0.08]">
                {batches.map((batch) => (
                  <li key={batch.batchId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[13px]">
                    <span className="text-charcoal/70">
                      <span className="font-semibold text-charcoal">{batch.count} lançamento(s)</span> · importados em {formatDateTime(batch.createdAt)} ·{" "}
                      {formatDateOnly(batch.firstDate)}
                      {batch.lastDate !== batch.firstDate ? ` a ${formatDateOnly(batch.lastDate)}` : ""}
                    </span>
                    <button type="button" className="text-xs font-semibold text-burgundy hover:underline" onClick={() => undo(batch.batchId, batch.count)} disabled={busy}>
                      Desfazer importação
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {step === "mapping" && mapping ? (
        <div className="grid gap-4">
          <p className="text-[13px] text-charcoal/65">
            <span className="font-semibold text-charcoal">{fileName}</span> · {rows.length} linha(s). Confira qual coluna da planilha corresponde a cada campo — já
            sugerimos pelos nomes do cabeçalho.
          </p>
          {caDetected ? (
            <p className="rounded-lg border border-tan/30 bg-tan/[0.06] px-4 py-2.5 text-[13px] text-charcoal/75" data-testid="contaazul-detected">
              Exportação da Conta Azul reconhecida (<strong className="text-charcoal">{caDetected}</strong>). Situação calculada pelo valor em aberto de cada parcela;
              lançamentos iguais já existentes (mesma data, descrição e valor) aparecem como duplicados.
            </p>
          ) : null}
          <div className="grid gap-x-5 gap-y-3 md:grid-cols-2">
            {IMPORT_COLUMNS.map((column) => (
              <div key={column.field} className="grid gap-1">
                <span className="text-[12.5px] font-semibold text-charcoal">
                  {column.label}
                  {column.required ? <span className="text-burgundy"> *</span> : null}
                  <span className="ml-1.5 font-normal text-charcoal/45">{column.hint}</span>
                </span>
                <Select
                  value={String(mapping[column.field])}
                  onChange={(value) => setMapping((current) => (current ? { ...current, [column.field]: Number(value) } : current))}
                  options={[
                    { value: "-1", label: "— Não importar —" },
                    ...headers.map((header, index) => ({ value: String(index), label: header })),
                  ]}
                />
                {mapping[column.field] >= 0 ? (
                  <span className="truncate text-[11.5px] text-charcoal/45">Ex.: {sampleOf(mapping[column.field]) || "(vazio)"}</span>
                ) : null}
              </div>
            ))}
          </div>
          {missingRequired.length ? (
            <p className="text-[13px] font-medium text-burgundy">Escolha a coluna de: {missingRequired.map((column) => column.label).join(", ")}.</p>
          ) : null}
          {mapping.type < 0 ? (
            <p className="text-[12.5px] text-charcoal/55">Sem a coluna de tipo, valores negativos viram despesa e positivos viram entrada.</p>
          ) : null}
          {mapping.installments < 0 ? (
            <p className="text-[12.5px] text-charcoal/55">Sem a coluna de parcelas, cada linha vira um único lançamento.</p>
          ) : null}
        </div>
      ) : null}

      {step === "preview" ? (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip bg-sage/10 text-sage">{counts.ok} prontas</span>
            <span className="chip bg-gold/15 text-charcoal/80">{counts.duplicates} já existentes/repetidas</span>
            <span className="chip bg-burgundy/10 text-burgundy">{counts.errors} com erro</span>
            <label className="ml-auto flex cursor-pointer items-center gap-2 text-[12.5px] text-charcoal/65">
              <input type="checkbox" className="h-4 w-4 accent-tan" checked={onlyProblems} onChange={(event) => setOnlyProblems(event.target.checked)} />
              Mostrar só linhas com aviso
            </label>
          </div>
          {counts.duplicates ? (
            <p className="text-[12.5px] text-charcoal/55">
              Duplicadas (mesma data, descrição e valor de um lançamento existente ou de outra linha) ficam de fora — marque a linha para importar mesmo assim.
            </p>
          ) : null}

          {newCategories.length ? (
            <div className="rounded-xl border border-gold/30 bg-gold/[0.07] p-4 text-[13px]">
              <p className="font-semibold text-charcoal">
                {newCategories.length} categoria(s) fora da sua lista: <span className="font-normal text-charcoal/70">{newCategories.join(", ")}</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-4">
                <label className="flex cursor-pointer items-center gap-2 text-charcoal/80">
                  <input type="radio" name="unknown-categories" className="h-4 w-4 accent-tan" checked={unknownCategories === "create"} onChange={() => setUnknownCategories("create")} />
                  Criar essas categorias
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-charcoal/80">
                  <input type="radio" name="unknown-categories" className="h-4 w-4 accent-tan" checked={unknownCategories === "default"} onChange={() => setUnknownCategories("default")} />
                  Lançar como &quot;{NO_CATEGORY}&quot;
                </label>
              </div>
            </div>
          ) : null}

          <div className="max-h-[52vh] overflow-auto rounded-xl border border-charcoal/[0.08] [scrollbar-width:thin]">
            <table className="data-table min-w-[860px] text-[12.5px]">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th className="w-10 px-3 py-2 text-left">
                    <span className="sr-only">Importar</span>
                  </th>
                  <th className="px-2 py-2 text-left">Linha</th>
                  <th className="px-2 py-2 text-left">Data</th>
                  <th className="px-2 py-2 text-left">Descrição</th>
                  <th className="px-2 py-2 text-left">Tipo</th>
                  <th className="px-2 py-2 text-left">Categoria</th>
                  <th className="px-2 py-2 text-left">Situação</th>
                  <th className="px-3 py-2 text-right">Valor</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-charcoal/50">
                      Nenhuma linha com aviso.
                    </td>
                  </tr>
                ) : (
                  visibleRows.map(({ item, index }) => {
                    const bad = new Set<ImportField | "row">(item.errors.map((error) => error.field));
                    const cell = (field: ImportField) => (bad.has(field) ? "bg-burgundy/[0.08] font-semibold text-burgundy" : "");
                    const raw = mapping ? buildRawRows([rows[index]], mapping)[0] : null;
                    const show = (field: ImportField, value: string) => (bad.has(field) ? raw?.[field] || "(vazio)" : value);
                    const isNew = Boolean(item.newCategory);
                    return (
                      <tr key={index} className={item.errors.length ? "bg-burgundy/[0.03]" : item.duplicate ? "bg-gold/[0.05]" : ""}>
                        <td className="px-3 py-2 align-top">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-tan"
                            aria-label={`Importar linha ${item.line}`}
                            disabled={item.errors.length > 0}
                            checked={selected.has(index)}
                            onChange={() => toggle(index)}
                          />
                        </td>
                        <td className="px-2 py-2 align-top tabular-nums text-charcoal/50">{item.line}</td>
                        <td className={`whitespace-nowrap px-2 py-2 align-top ${cell("date")}`}>{show("date", formatDateOnly(item.row.date))}</td>
                        <td className="px-2 py-2 align-top">
                          <span className={`font-medium text-charcoal ${cell("description")}`}>{show("description", item.row.description)}</span>
                          {item.row.installments > 1 ? <span className="ml-1.5 text-charcoal/50">· {item.row.installments} parcelas</span> : null}
                          {item.row.installment ? <span className="ml-1.5 text-charcoal/50">· parcela {item.row.installment.number}/{item.row.installment.total}</span> : null}
                          {item.errors.length ? (
                            <span className="mt-0.5 block text-[11.5px] text-burgundy">{item.errors.map((error) => error.message).join(" ")}</span>
                          ) : null}
                          {item.duplicate ? (
                            <span className="mt-0.5 block text-[11.5px] text-charcoal/60">
                              {item.duplicate === "existing" ? "Já existe um lançamento igual." : "Repete outra linha da planilha."}
                            </span>
                          ) : null}
                          {item.warnings.map((warning) => (
                            <span key={warning} className="mt-0.5 block text-[11.5px] text-charcoal/60">
                              {warning}
                            </span>
                          ))}
                        </td>
                        <td className={`px-2 py-2 align-top ${cell("type")}`}>{show("type", item.row.type === "income" ? "Entrada" : "Despesa")}</td>
                        <td className="px-2 py-2 align-top text-charcoal/75">
                          {isNew && unknownCategories === "default" ? (
                            <span title={`Na planilha: ${item.newCategory}`}>{NO_CATEGORY}</span>
                          ) : (
                            labelOf(item.row.type === "income" ? "incomeCategory" : "expenseCategory", item.row.category)
                          )}
                          {isNew && unknownCategories === "create" ? <span className="chip ml-1.5 bg-tan/10 !px-1.5 !py-0 text-tan">nova</span> : null}
                        </td>
                        <td className={`whitespace-nowrap px-2 py-2 align-top text-charcoal/75 ${cell("status")}`}>{show("status", STATUS_LABELS[item.row.status])}</td>
                        <td
                          className={`whitespace-nowrap px-3 py-2 text-right align-top font-semibold tabular-nums ${
                            bad.has("value") ? cell("value") : item.row.type === "expense" ? "text-burgundy" : "text-charcoal"
                          }`}
                        >
                          {bad.has("value") ? raw?.value || "(vazio)" : `${item.row.type === "expense" ? "- " : ""}${formatCurrencyBRL(item.row.value)}`}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <p className="text-[12.5px] text-charcoal/55">
            {selected.size} linha(s) marcada(s){selectedEntries !== selected.size ? `, ${selectedEntries} lançamentos contando as parcelas` : ""}. Datas já
            vencidas sem situação contam como pagas/recebidas no vencimento.
          </p>
        </div>
      ) : null}

      {step === "done" && summary ? (
        <div className="grid gap-4">
          {undone ? (
            <div className="flex items-start gap-3 rounded-xl border border-charcoal/10 bg-beige p-4 text-sm text-charcoal">
              <HiOutlineArrowUturnLeft className="mt-0.5 h-5 w-5 shrink-0 text-charcoal/60" />
              <p>Importação desfeita: {undone} lançamento(s) excluído(s).</p>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-xl border border-sage/25 bg-sage/[0.07] p-4 text-sm text-charcoal">
              <HiOutlineCheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-sage" />
              <div>
                <p className="font-semibold">
                  {summary.imported} linha(s) importada(s)
                  {summary.entries !== summary.imported ? ` · ${summary.entries} lançamentos com as parcelas` : ""}.
                </p>
                <p className="mt-0.5 text-charcoal/65">
                  {[
                    `${report.duplicates} duplicada(s) pulada(s)`,
                    `${report.errors.length} com erro`,
                    report.unchecked ? `${report.unchecked} desmarcada(s)` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  .
                </p>
              </div>
            </div>
          )}
          {report.errors.length ? (
            <div className="rounded-xl border border-burgundy/20 p-4 text-[13px]">
              <p className="mb-1.5 flex items-center gap-2 font-semibold text-burgundy">
                <HiOutlineExclamationTriangle className="h-4 w-4" /> Linhas não importadas
              </p>
              <ul className="max-h-40 space-y-0.5 overflow-auto text-charcoal/70">
                {report.errors.map((item) => (
                  <li key={`${item.line}-${item.message}`}>
                    Linha {item.line}: {item.message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {summary.batchId && !undone ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-charcoal/[0.08] p-4 text-[13px] text-charcoal/65">
              <span>Algo saiu errado? Você pode desfazer esta importação agora ou depois, em Importar planilha › Importações recentes.</span>
              <button type="button" className="btn-secondary !text-burgundy" onClick={() => undo(summary.batchId, summary.entries)} disabled={busy}>
                <HiOutlineArrowUturnLeft className="h-4 w-4" /> Desfazer importação
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
