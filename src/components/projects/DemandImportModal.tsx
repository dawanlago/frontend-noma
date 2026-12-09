import { useEffect, useMemo, useRef, useState } from "react";
import { HiOutlineArrowDownTray, HiOutlineDocumentArrowUp, HiOutlineDocumentDuplicate, HiOutlineLink } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { apiError } from "@/lib/errors";
import {
  DEMAND_IMPORT_COLUMNS,
  demandImportApi,
  demandTemplateCsv,
  fileToBase64,
  type DemandImportMapping,
  type DemandImportResult,
  type ImportTemplateOption,
  type SheetTable,
} from "@/lib/demandImport";
import { downloadFile } from "@/utils/document";
import { formatDateOnly } from "@/utils/format";

interface DemandImportModalProps {
  open: boolean;
  projectId: string;
  phaseNames: string[];
  onClose: () => void;
  /** Demandas criadas (recarregar o projeto). */
  onImported: (created: number) => void;
}

type Step = "source" | "mapping" | "done";

/** Importar demandas de planilha: arquivo (.csv/.xlsx) ou link do Google Planilhas → colunas e prévia → criar. */
export default function DemandImportModal({ open, projectId, phaseNames, onClose, onImported }: DemandImportModalProps) {
  const [step, setStep] = useState<Step>("source");
  const [sourceName, setSourceName] = useState("");
  const [sheetUrl, setSheetUrl] = useState("");
  const [table, setTable] = useState<SheetTable | null>(null);
  const [mapping, setMapping] = useState<DemandImportMapping | null>(null);
  const [preview, setPreview] = useState<DemandImportResult | null>(null);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(0);
  const [dragging, setDragging] = useState(false);
  // Modelo aplicado a todas as linhas ("" = sem modelo) e linhas marcadas para importar.
  const [templates, setTemplates] = useState<ImportTemplateOption[] | null>(null);
  const [templateId, setTemplateId] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setStep("source");
    setSheetUrl("");
    setTable(null);
    setMapping(null);
    setPreview(null);
    setError("");
    setCreated(0);
    setTemplateId("");
    setSelected(new Set());
    setTemplates(null);
    demandImportApi
      .templates(projectId)
      .then(setTemplates)
      .catch(() => setTemplates([]));
  }, [open, projectId]);

  const selectedLines = useMemo(() => [...selected].sort((a, b) => a - b), [selected]);

  // Prévia validada pelo servidor sempre que o mapeamento, o modelo ou a seleção mudam.
  useEffect(() => {
    if (step !== "mapping" || !table || !mapping) return;
    if (mapping.title < 0) {
      setPreview(null);
      return;
    }
    let alive = true;
    setPreviewing(true);
    const timer = window.setTimeout(() => {
      demandImportApi
        .run(projectId, { rows: table.rows, mapping, dryRun: true, templateId: templateId || undefined, selectedLines })
        .then((result) => alive && setPreview(result))
        .catch((err) => alive && setError(apiError(err, "Não foi possível montar a prévia.")))
        .finally(() => alive && setPreviewing(false));
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [step, table, mapping, projectId, templateId, selectedLines]);

  function loaded(result: SheetTable, name: string) {
    setTable(result);
    setMapping(result.mapping);
    // Todas as linhas começam marcadas; as com erro ficam de fora (e desabilitadas) na prévia.
    setSelected(new Set(result.rows.map((row) => row.line)));
    setSourceName(name);
    setStep("mapping");
  }

  async function readFile(file: File) {
    setError("");
    if (!/\.(csv|tsv|txt|xlsx)$/i.test(file.name)) {
      setError("Envie um arquivo .csv ou .xlsx (Excel). Planilhas .xls antigas: salve como .xlsx.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Arquivo muito grande (máximo 5 MB).");
      return;
    }
    setBusy(true);
    try {
      loaded(await demandImportApi.read(projectId, { fileName: file.name, content: await fileToBase64(file) }), file.name);
    } catch (err) {
      setError(apiError(err, "Não foi possível ler o arquivo."));
    } finally {
      setBusy(false);
    }
  }

  async function readSheet(event: React.FormEvent) {
    event.preventDefault();
    if (!sheetUrl.trim()) return;
    setError("");
    setBusy(true);
    try {
      loaded(await demandImportApi.read(projectId, { sheetUrl: sheetUrl.trim() }), "Planilha do Google");
    } catch (err) {
      setError(apiError(err, "Não foi possível ler a planilha do Google."));
    } finally {
      setBusy(false);
    }
  }

  async function runImport() {
    if (!table || !mapping) return;
    setBusy(true);
    setError("");
    try {
      const result = await demandImportApi.run(projectId, { rows: table.rows, mapping, dryRun: false, templateId: templateId || undefined, selectedLines });
      setCreated(result.created);
      setPreview(result);
      setStep("done");
      onImported(result.created);
    } catch (err) {
      setError(apiError(err, "Não foi possível importar as demandas."));
    } finally {
      setBusy(false);
    }
  }

  const sampleOf = (index: number) => table?.rows.find((row) => row.cells[index])?.cells[index] || "";
  const rows = preview ? (onlyErrors ? preview.rows.filter((row) => row.errors.length) : preview.rows) : [];
  const template = templates?.find((item) => item.id === templateId) || null;
  // Só linhas sem erro podem ser marcadas (repetida volta a valer se a primeira for desmarcada).
  const markable = (row: DemandImportResult["rows"][number]) => !row.errors.length;
  const markableLines = preview ? preview.rows.filter(markable).map((row) => row.line) : [];
  const allMarked = markableLines.length > 0 && markableLines.every((line) => selected.has(line));
  const noneMarked = markableLines.every((line) => !selected.has(line));

  function toggleLine(line: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(line)) next.delete(line);
      else next.add(line);
      return next;
    });
  }

  function markAll(on: boolean) {
    setSelected(on ? new Set((table?.rows || []).map((row) => row.line)) : new Set());
  }

  const footer =
    step === "mapping" ? (
      <>
        <button type="button" className="btn-secondary" onClick={() => setStep("source")} disabled={busy}>
          Voltar
        </button>
        <button type="button" className="btn-primary" onClick={() => void runImport()} disabled={busy || previewing || !preview?.valid}>
          {busy ? "Importando…" : `Importar ${preview?.valid || 0} demanda${preview?.valid === 1 ? "" : "s"}`}
        </button>
      </>
    ) : step === "done" ? (
      <button type="button" className="btn-primary" onClick={onClose}>
        Concluir
      </button>
    ) : (
      <button type="button" className="btn-secondary" onClick={onClose}>
        Cancelar
      </button>
    );

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title="Importar demandas"
      description="Crie várias demandas de uma vez a partir de uma planilha (.csv, .xlsx ou Google Planilhas)."
      footer={footer}
    >
      {step === "source" ? (
        <div className="grid gap-5">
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
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${
              dragging ? "border-tan bg-tan/[0.06]" : "border-charcoal/15 hover:border-tan/60 hover:bg-beige/60"
            }`}
          >
            <HiOutlineDocumentArrowUp className="h-8 w-8 text-tan" />
            <span className="text-sm font-semibold text-charcoal">{busy ? "Lendo…" : "Escolha ou arraste o arquivo .csv ou .xlsx"}</span>
            <span className="text-[12.5px] text-charcoal/55">Primeira linha com os nomes das colunas · até 500 demandas por vez · máximo 5 MB.</span>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,.tsv,.txt,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              data-testid="demand-import-file"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void readFile(file);
              }}
            />
          </label>

          <form onSubmit={readSheet} className="card-muted p-4">
            <p className="flex items-center gap-1.5 text-[13px] font-semibold text-charcoal">
              <HiOutlineLink className="h-4 w-4 text-tan" /> Link do Google Planilhas
            </p>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <input
                className="input-search min-w-0 flex-1"
                placeholder="https://docs.google.com/spreadsheets/d/…"
                value={sheetUrl}
                onChange={(event) => setSheetUrl(event.target.value)}
                aria-label="Link do Google Planilhas"
              />
              <button type="submit" className="btn-primary shrink-0" disabled={busy || !sheetUrl.trim()}>
                {busy ? "Lendo…" : "Ler planilha"}
              </button>
            </div>
            <p className="mt-2 text-[12px] text-charcoal/55">
              Só funciona com planilhas compartilhadas como <strong className="font-semibold text-charcoal/75">“Qualquer pessoa com o link”</strong> (leitor). Lemos a
              aba do link (o número depois de <code>gid=</code>).
            </p>
          </form>

          <div className="text-[12.5px] text-charcoal/60">
            <p>
              Colunas reconhecidas: <strong className="text-charcoal/80">Título</strong> (obrigatória), Descrição, Prazo (dd/mm/aaaa), Responsável (nome ou e-mail; vários com
              “e” ou vírgula, ex.: “Lai e Ícaro”), Etapa (nome ou número da etapa do projeto), Etapas da demanda (separadas por “;”), Link do briefing, Link
              dos vídeos e Link da entrega final (http:// ou https://) e Modelo (opcional: nome de um modelo de demanda). Colunas a mais são ignoradas.
            </p>
            <p className="mt-1.5">
              Pode importar a mesma planilha de novo: demandas com um título que já existe no projeto (ou repetido na planilha) não são criadas em dobro.
            </p>
            <button
              type="button"
              className="mt-2 inline-flex items-center gap-1.5 font-semibold text-tan hover:underline"
              onClick={() => downloadFile("modelo-demandas.csv", demandTemplateCsv(phaseNames), "text/csv;charset=utf-8")}
            >
              <HiOutlineArrowDownTray className="h-4 w-4" /> Baixar planilha modelo (.csv)
            </button>
          </div>
        </div>
      ) : null}

      {step === "mapping" && table && mapping ? (
        <div className="grid gap-4">
          <p className="text-[13px] text-charcoal/65">
            <span className="font-semibold text-charcoal">{sourceName}</span> · {table.rows.length} linha{table.rows.length === 1 ? "" : "s"}. Confira a coluna de cada campo (já
            sugerimos pelos nomes do cabeçalho).
          </p>
          <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {DEMAND_IMPORT_COLUMNS.map((column) => (
              <div key={column.field} className="grid min-w-0 gap-1">
                <span className="text-[12.5px] font-semibold text-charcoal">
                  {column.label}
                  {column.required ? <span className="text-burgundy"> *</span> : null}
                  <span className="ml-1.5 font-normal text-charcoal/45">{column.hint}</span>
                </span>
                <Select
                  value={String(mapping[column.field])}
                  onChange={(value) => setMapping((current) => (current ? { ...current, [column.field]: Number(value) } : current))}
                  options={[{ value: "-1", label: "— Não importar —" }, ...table.headers.map((header, index) => ({ value: String(index), label: header }))]}
                />
                {mapping[column.field] >= 0 ? <span className="truncate text-[11.5px] text-charcoal/45">Ex.: {sampleOf(mapping[column.field]) || "(vazio)"}</span> : null}
              </div>
            ))}
          </div>
          {mapping.title < 0 ? <p className="text-[13px] font-medium text-burgundy">Escolha a coluna do título da demanda.</p> : null}

          <div className="card-muted grid gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-start sm:gap-4">
            <div className="grid min-w-0 gap-1">
              <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-charcoal">
                <HiOutlineDocumentDuplicate className="h-4 w-4 text-tan" /> Modelo de demanda
                <span className="font-normal text-charcoal/45">aplicado a todas as linhas</span>
              </span>
              <Select
                value={templateId}
                placeholder={templates === null ? "Carregando modelos…" : "Sem modelo"}
                onChange={setTemplateId}
                options={[
                  { value: "", label: "Sem modelo (só o que está na planilha)" },
                  ...(templates || []).map((item) => ({
                    value: item.id,
                    label: `${item.name}${item.stepsCount ? ` · ${item.stepsCount} etapa${item.stepsCount === 1 ? "" : "s"}` : ""}${item.source === "card" ? " (modelo de cartão)" : ""}`,
                  })),
                ]}
              />
            </div>
            <p className="text-[12px] leading-relaxed text-charcoal/60">
              {template ? (
                <>
                  Cada demanda criada já vem com {template.stepsCount ? <strong className="text-charcoal/80">{template.stepsCount} etapas ({template.steps.slice(0, 4).join(", ")}{template.stepsCount > 4 ? "…" : ""})</strong> : "a configuração do modelo"}
                  {template.deliveryType ? `, tipo de entrega ${template.deliveryType}` : ""}
                  {template.customFields.length ? ` e os campos ${template.customFields.join(", ")}` : ""}. Título, prazo, responsável, etapa, descrição e links vêm da planilha. Se a linha
                  tiver “Etapas da demanda”, elas <strong className="text-charcoal/80">substituem</strong> as do modelo.
                </>
              ) : templates && !templates.length ? (
                <>Nenhum modelo ainda. Marque uma demanda como modelo (“Salvar como modelo” na página da demanda) ou crie um modelo de cartão.</>
              ) : (
                <>Escolha um modelo para criar as demandas já com as etapas pré-definidas. A coluna “Modelo” (opcional) escolhe um modelo diferente por linha.</>
              )}
            </p>
          </div>

          {preview ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="chip bg-sage/10 text-sage">
                  {preview.valid} de {preview.selectable ?? preview.valid} marcada{preview.valid === 1 ? "" : "s"} para importar
                </span>
                {preview.invalid ? <span className="chip bg-burgundy/10 text-burgundy">{preview.invalid} com erro (ficam de fora)</span> : null}
                {markableLines.length ? (
                  <span className="flex items-center gap-2 text-[12px]">
                    <button type="button" className="font-semibold text-tan hover:underline disabled:opacity-40" disabled={allMarked} onClick={() => markAll(true)}>
                      Marcar todas
                    </button>
                    <button type="button" className="font-semibold text-tan hover:underline disabled:opacity-40" disabled={noneMarked} onClick={() => markAll(false)}>
                      Desmarcar todas
                    </button>
                  </span>
                ) : null}
                {previewing ? <span className="text-[12px] text-charcoal/50">Atualizando…</span> : null}
                {preview.invalid ? (
                  <label className="ml-auto flex cursor-pointer items-center gap-2 text-[12.5px] text-charcoal/65">
                    <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--c-tan))]" checked={onlyErrors} onChange={(event) => setOnlyErrors(event.target.checked)} />
                    Só linhas com erro
                  </label>
                ) : null}
              </div>
              <div className="max-h-[46vh] overflow-auto rounded-xl border border-charcoal/[0.08] [scrollbar-width:thin]">
                <table className="w-full min-w-[900px] text-left text-[12.5px]">
                  <thead className="sticky top-0 z-[1] bg-surface text-[11px] uppercase tracking-wide text-charcoal/50">
                    <tr>
                      <th className="w-9 py-2 pl-3 pr-0">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-[hsl(var(--c-tan))]"
                          aria-label={allMarked ? "Desmarcar todas" : "Marcar todas"}
                          checked={allMarked}
                          ref={(node) => {
                            if (node) node.indeterminate = !allMarked && !noneMarked;
                          }}
                          disabled={!markableLines.length}
                          onChange={() => markAll(!allMarked)}
                        />
                      </th>
                      <th className="px-3 py-2 font-semibold">Linha</th>
                      <th className="px-3 py-2 font-semibold">Título</th>
                      <th className="px-3 py-2 font-semibold">Prazo</th>
                      <th className="px-3 py-2 font-semibold">Responsável</th>
                      <th className="px-3 py-2 font-semibold">Etapa</th>
                      <th className="px-3 py-2 font-semibold">Etapas da demanda</th>
                      <th className="px-3 py-2 font-semibold">Modelo</th>
                      <th className="px-3 py-2 font-semibold">Links</th>
                      <th className="px-3 py-2 font-semibold">Situação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const canMark = markable(row);
                      const checked = canMark && selected.has(row.line);
                      return (
                      <tr
                        key={row.line}
                        className={`border-t border-charcoal/[0.06] align-top ${row.errors.length ? "bg-burgundy/[0.04]" : ""} ${!checked && !row.errors.length ? "opacity-55" : ""}`}
                      >
                        <td className="py-2 pl-3 pr-0">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-[hsl(var(--c-tan))] disabled:opacity-40"
                            aria-label={`Importar a linha ${row.line}${row.title ? ` (${row.title})` : ""}`}
                            checked={checked}
                            disabled={!canMark}
                            onChange={() => toggleLine(row.line)}
                          />
                        </td>
                        <td className="px-3 py-2 tabular-nums text-charcoal/50">{row.line}</td>
                        <td className="max-w-[220px] px-3 py-2 font-medium text-charcoal">
                          <span className="line-clamp-2">{row.title || "—"}</span>
                          {row.notes ? <span className="line-clamp-1 text-[11.5px] font-normal text-charcoal/50">{row.notes}</span> : null}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-charcoal/75">{row.dueDate ? formatDateOnly(row.dueDate) : "—"}</td>
                        <td className="px-3 py-2 text-charcoal/75">{row.ownerName || <span className="text-charcoal/45">você</span>}</td>
                        <td className="px-3 py-2 text-charcoal/75">{row.phaseName || <span className="text-charcoal/45">sem etapa</span>}</td>
                        <td className="max-w-[200px] px-3 py-2 text-charcoal/75">
                          {row.steps.length ? <span className="line-clamp-2">{row.steps.join(" · ")}</span> : "—"}
                          {row.stepsFromTemplate ? <span className="text-[11px] text-charcoal/45">do modelo</span> : null}
                        </td>
                        <td className="max-w-[160px] px-3 py-2 text-charcoal/75">{row.templateName ? <span className="line-clamp-2">{row.templateName}</span> : <span className="text-charcoal/45">—</span>}</td>
                        <td className="max-w-[180px] px-3 py-2 text-charcoal/75">
                          {row.briefingUrl || row.videosUrl || row.finalUrl ? (
                            <span className="grid gap-0.5">
                              {row.briefingUrl ? (
                                <a href={row.briefingUrl} target="_blank" rel="noopener noreferrer" className="truncate font-semibold text-tan hover:underline" title={row.briefingUrl}>
                                  Briefing
                                </a>
                              ) : null}
                              {row.videosUrl ? (
                                <a href={row.videosUrl} target="_blank" rel="noopener noreferrer" className="truncate font-semibold text-tan hover:underline" title={row.videosUrl}>
                                  Vídeos
                                </a>
                              ) : null}
                              {row.finalUrl ? (
                                <a href={row.finalUrl} target="_blank" rel="noopener noreferrer" className="truncate font-semibold text-tan hover:underline" title={row.finalUrl}>
                                  Entrega final
                                </a>
                              ) : null}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {row.errors.length ? (
                            <ul className="space-y-0.5 text-burgundy">
                              {row.errors.map((message) => (
                                <li key={message}>{message}</li>
                              ))}
                            </ul>
                          ) : checked ? (
                            <span className="text-sage">Pronta</span>
                          ) : (
                            <span className="text-charcoal/50">Desmarcada</span>
                          )}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : mapping.title >= 0 ? (
            <div className="skeleton h-40" />
          ) : null}
        </div>
      ) : null}

      {step === "done" ? (
        <div className="py-6 text-center">
          <p className="text-lg font-semibold text-charcoal">
            {created} demanda{created === 1 ? "" : "s"} criada{created === 1 ? "" : "s"}
          </p>
          {preview?.invalid ? (
            <p className="mt-1 text-[13px] text-charcoal/60">
              {preview.invalid} linha{preview.invalid === 1 ? "" : "s"} com erro ficaram de fora: {preview.rows.filter((row) => row.errors.length).map((row) => row.line).join(", ")}.
            </p>
          ) : null}
        </div>
      ) : null}

      {error ? <p className="mt-4 text-sm text-burgundy">{error}</p> : null}
    </Modal>
  );
}
