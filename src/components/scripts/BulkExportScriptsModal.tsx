import { useEffect, useMemo, useState } from "react";
import CopyButton from "@/components/tools/CopyButton";
import Field from "@/components/tools/Field";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useBrandLogo } from "@/hooks/useBrandLogo";
import { briefingsApi } from "@/lib/briefing/api";
import { apiError } from "@/lib/errors";
import { getScriptsForExport, type ScriptListItem } from "@/lib/scripts/api";
import {
  orderPrefix,
  safeFileName,
  scriptDocument,
  scriptsBundleDocument,
  scriptToText,
  wordDocument,
  type ScriptBundleItem,
} from "@/lib/scripts/format";
import { normalize, titleOf } from "@/lib/scripts/model";
import { printScriptHtml } from "@/lib/scripts/print";
import { downloadFile } from "@/utils/document";
import ExportOrderList from "./ExportOrderList";
import { ExportOptionsPanel, useExportPrefs } from "./ExportScriptModal";

interface BulkExportScriptsModalProps {
  open: boolean;
  /** Roteiros selecionados, na ordem da lista (ordem inicial da exportação). */
  items: ScriptListItem[];
  onClose: () => void;
}

type SortKey = "list" | "title" | "client" | "project" | "custom";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "list", label: "Ordem da lista" },
  { value: "title", label: "Título (A–Z)" },
  { value: "client", label: "Cliente (A–Z)" },
  { value: "project", label: "Projeto (A–Z)" },
  { value: "custom", label: "Personalizada" },
];

const WORD_MIME = "application/msword;charset=utf-8";
const clientOf = (item: ScriptListItem) => item.links?.client?.name || item.links?.clientText || "";
const projectOf = (item: ScriptListItem) => item.links?.project?.name || "";
const compare = (a: string, b: string) => {
  // Vazio vai para o fim.
  if (!a !== !b) return a ? -1 : 1;
  return a.localeCompare(b, "pt-BR", { sensitivity: "base", numeric: true });
};
const todayLabel = () => new Date().toLocaleDateString("pt-BR").replace(/\//g, "-");

/**
 * "Exportar selecionados": um PDF/Word só, com capa e sumário (cada roteiro numa página nova),
 * na ordem escolhida — ou um arquivo do Word por roteiro, numerados nessa ordem.
 */
export default function BulkExportScriptsModal({ open, items, onClose }: BulkExportScriptsModalProps) {
  const settings = useWorkspace().settings;
  const logo = useBrandLogo();
  const [prefs, update] = useExportPrefs();
  const [docs, setDocs] = useState<Map<string, ScriptBundleItem> | null>(null);
  const [failedIds, setFailedIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [order, setOrder] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<SortKey>("list");
  const [fileName, setFileName] = useState("");
  const [wordMode, setWordMode] = useState<"single" | "separate">("single");
  const [numberFiles, setNumberFiles] = useState(true);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const key = items.map((item) => item._id).join(",");
  const byId = useMemo(() => new Map(items.map((item) => [item._id, item])), [items]);

  // Ao abrir: ordem da lista e nome padrão.
  useEffect(() => {
    if (!open) return;
    setOrder(items.map((item) => item._id));
    setSortKey("list");
    setFileName(`Roteiros ${todayLabel()}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key]);

  useEffect(() => {
    if (!open || !items.length) return;
    let alive = true;
    setDocs(null);
    setFailedIds([]);
    setError("");
    const ids = items.map((item) => item._id);
    // A listagem não traz as cenas: busca cada roteiro completo (poucos por vez) e o nome dos briefings.
    Promise.all([getScriptsForExport(ids), briefingsApi.list().catch(() => [])])
      .then(([{ loaded, failed }, briefings]) => {
        if (!alive) return;
        const briefingTitle = new Map((briefings || []).map((doc) => [doc._id, doc.title || ""]));
        const map = new Map<string, ScriptBundleItem>();
        loaded.forEach((doc, id) => {
          const data = normalize(doc.data || {});
          // Roteiro sem título nos dados (ex.: criado vazio): usa o nome da lista.
          if (!data.title.trim()) data.title = doc.title || byId.get(id)?.title || "";
          map.set(id, { data, briefingTitle: briefingTitle.get(data.briefingId) || "", projectName: byId.get(id)?.links?.project?.name || "" });
        });
        setFailedIds(failed.map((item) => item.id));
        if (!map.size) setError(apiError(failed[0]?.error, "Não foi possível carregar os roteiros selecionados."));
        setDocs(map);
      })
      .catch((err) => alive && setError(apiError(err, "Não foi possível carregar os roteiros selecionados.")));
    return () => {
      alive = false;
    };
    // `key` resume os ids selecionados; `attempt` = "Tentar de novo".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key, attempt]);

  function sortBy(next: SortKey) {
    setSortKey(next);
    if (next === "custom") return;
    const listOrder = items.map((item) => item._id);
    if (next === "list") {
      setOrder(listOrder);
      return;
    }
    const value = (id: string) => {
      const item = byId.get(id);
      if (!item) return "";
      if (next === "client") return clientOf(item);
      if (next === "project") return projectOf(item);
      return docs?.get(id) ? titleOf(docs.get(id)!.data) : item.title || "";
    };
    setOrder(listOrder.slice().sort((a, b) => compare(value(a), value(b)) || listOrder.indexOf(a) - listOrder.indexOf(b)));
  }

  const ordered = useMemo(() => (docs ? order.map((id) => docs.get(id)).filter((item): item is ScriptBundleItem => Boolean(item)) : []), [docs, order]);
  const baseName = safeFileName(fileName, `Roteiros ${todayLabel()}`);
  const exportOptions = useMemo(
    () => ({
      layout: prefs.layout,
      includeNotes: prefs.includeNotes,
      includeApproval: prefs.includeApproval,
      includeImages: prefs.includeImages,
      brand: { name: settings?.companyName || "", logo, color: settings?.brand?.defaultColor },
    }),
    [prefs, settings, logo],
  );
  const html = useMemo(
    () => (ordered.length ? scriptsBundleDocument(ordered, { ...exportOptions, docTitle: baseName }) : ""),
    [ordered, exportOptions, baseName],
  );
  const imageCount = ordered.reduce((total, item) => total + item.data.scenes.reduce((sum, scene) => sum + scene.images.length, 0), 0);
  const text = (whatsapp: boolean) => ordered.map((item) => scriptToText(item.data, item.briefingTitle, whatsapp)).join("\n\n— — —\n\n");
  const ready = Boolean(docs && ordered.length);

  const orderItems = order
    .map((id) => {
      const item = byId.get(id);
      if (!item) return null;
      const loaded = docs?.get(id);
      return {
        id,
        title: loaded ? titleOf(loaded.data) : item.title || "Sem título",
        info: [clientOf(item), projectOf(item)].filter(Boolean).join(" · "),
        failed: failedIds.includes(id),
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  function separateName(item: ScriptBundleItem, index: number) {
    const title = safeFileName(titleOf(item.data));
    return numberFiles ? `${orderPrefix(index, ordered.length)} - ${title}` : title;
  }

  async function downloadWord() {
    setError("");
    if (wordMode === "single") {
      downloadFile(`${baseName}.doc`, wordDocument(html), WORD_MIME);
      return;
    }
    setBusy(true);
    try {
      // Um arquivo por roteiro, baixados na ordem escolhida (pausa curta para o navegador não descartar).
      for (const [index, item] of ordered.entries()) {
        const name = separateName(item, index);
        const doc = scriptDocument(item.data, { ...exportOptions, briefingTitle: item.briefingTitle, docTitle: name });
        downloadFile(`${name}.doc`, wordDocument(doc), WORD_MIME);
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
    } finally {
      setBusy(false);
    }
  }

  async function print() {
    setError("");
    try {
      await printScriptHtml(html);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível abrir a impressão.");
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={`Exportar ${items.length} ${items.length === 1 ? "roteiro" : "roteiros"}`}
      description="Escolha a ordem, o formato e o nome do arquivo. No PDF, cada roteiro começa numa página nova, depois da capa com sumário."
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <CopyButton text={() => text(true)} label="Copiar para WhatsApp" className="btn-secondary" />
          <CopyButton text={() => text(false)} label="Copiar texto" className="btn-secondary" />
          <button type="button" className="btn-secondary" disabled={!ready || busy} onClick={() => void downloadWord()}>
            {busy ? "Baixando…" : wordMode === "single" ? "Baixar Word (.doc)" : `Baixar ${ordered.length} arquivos Word`}
          </button>
          <button type="button" className="btn-primary" disabled={!ready} onClick={() => void print()}>
            Imprimir / salvar PDF
          </button>
        </div>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5 lg:max-h-[64vh] lg:overflow-y-auto lg:pr-1">
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="label-caps">Ordem dos roteiros</p>
              <div className="w-40">
                <Select value={sortKey} onChange={(value) => sortBy(value as SortKey)} options={SORT_OPTIONS} />
              </div>
            </div>
            <ExportOrderList
              items={orderItems}
              onChange={(ids) => {
                setOrder(ids);
                setSortKey("custom");
              }}
            />
            <p className="text-xs leading-5 text-charcoal/50">Arraste ou use as setas. É a ordem do sumário, das páginas e dos arquivos separados.</p>
          </section>

          <section className="space-y-2.5">
            <p className="label-caps">Arquivo</p>
            <Field label="Nome do arquivo">
              <input
                className="input-search"
                value={fileName}
                maxLength={120}
                placeholder={`Roteiros ${todayLabel()}`}
                onChange={(event) => setFileName(event.target.value)}
                aria-label="Nome do arquivo"
              />
            </Field>
            <div className="seg w-full" role="radiogroup" aria-label="Arquivos do Word">
              <button type="button" role="radio" aria-checked={wordMode === "single"} className="seg-item flex-1" onClick={() => setWordMode("single")}>
                Um arquivo só
              </button>
              <button type="button" role="radio" aria-checked={wordMode === "separate"} className="seg-item flex-1" onClick={() => setWordMode("separate")}>
                Um por roteiro
              </button>
            </div>
            {wordMode === "separate" ? (
              <>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-charcoal/75">
                  <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--c-tan))]" checked={numberFiles} onChange={(event) => setNumberFiles(event.target.checked)} />
                  Numerar os arquivos na ordem (01, 02…)
                </label>
                <p className="text-xs leading-5 text-charcoal/50">
                  Ex.: <span className="font-medium text-charcoal/70">{ordered[0] ? `${separateName(ordered[0], 0)}.doc` : "01 - Título.doc"}</span>. O navegador pode pedir permissão para baixar vários arquivos.
                </p>
              </>
            ) : (
              <p className="text-xs leading-5 text-charcoal/50">
                Word: <span className="font-medium text-charcoal/70">{baseName}.doc</span>. No PDF, o nome aparece como sugestão ao salvar.
              </p>
            )}
          </section>

          <section className="space-y-2.5">
            <p className="label-caps">Formato</p>
            <ExportOptionsPanel prefs={prefs} update={update} imageCount={imageCount} />
          </section>
        </div>

        <div className="min-w-0 space-y-2">
          {failedIds.length && ordered.length ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-burgundy/20 bg-burgundy/[0.06] px-3 py-2 text-xs text-burgundy">
              <span>
                {failedIds.length === 1 ? "1 roteiro não carregou e ficou de fora." : `${failedIds.length} roteiros não carregaram e ficaram de fora.`}
              </span>
              <button type="button" className="font-semibold underline" onClick={() => setAttempt((value) => value + 1)}>
                Tentar de novo
              </button>
            </div>
          ) : null}
          {error && ordered.length ? <p className="text-xs text-burgundy">{error}</p> : null}
          <div className="overflow-hidden rounded-xl border border-charcoal/10 bg-white">
            {error && !ordered.length ? (
              <div className="flex h-[60vh] min-h-[360px] flex-col items-center justify-center gap-3 p-6 text-center">
                <p className="text-sm text-burgundy">{error}</p>
                <button type="button" className="btn-secondary" onClick={() => setAttempt((value) => value + 1)}>
                  Tentar de novo
                </button>
              </div>
            ) : ready ? (
              <iframe title="Prévia dos roteiros" srcDoc={html} className="h-[60vh] min-h-[360px] w-full border-0" sandbox="" />
            ) : (
              <div className="flex h-[60vh] min-h-[360px] items-center justify-center text-sm text-charcoal/55">
                Carregando {items.length} {items.length === 1 ? "roteiro" : "roteiros"}…
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
