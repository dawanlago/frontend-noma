import { useEffect, useMemo, useState } from "react";
import CopyButton from "@/components/tools/CopyButton";
import Modal from "@/components/ui/Modal";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useBrandLogo } from "@/hooks/useBrandLogo";
import { briefingsApi } from "@/lib/briefing/api";
import { apiError } from "@/lib/errors";
import { scriptsApi, type ScriptListItem } from "@/lib/scripts/api";
import { scriptsBundleDocument, scriptToText, type ScriptBundleItem } from "@/lib/scripts/format";
import { normalize } from "@/lib/scripts/model";
import { downloadFile, printHtml } from "@/utils/document";
import { ExportOptionsPanel, useExportPrefs } from "./ExportScriptModal";

interface BulkExportScriptsModalProps {
  open: boolean;
  /** Roteiros selecionados, na ordem da lista. */
  items: ScriptListItem[];
  onClose: () => void;
}

/** "Exportar selecionados": um PDF/Word só, com capa e sumário, cada roteiro começando numa página nova. */
export default function BulkExportScriptsModal({ open, items, onClose }: BulkExportScriptsModalProps) {
  const settings = useWorkspace().settings;
  const logo = useBrandLogo();
  const [prefs, update] = useExportPrefs();
  const [bundle, setBundle] = useState<ScriptBundleItem[] | null>(null);
  const [error, setError] = useState("");
  const key = items.map((item) => item._id).join(",");

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setBundle(null);
    setError("");
    // A listagem não traz as cenas: busca cada roteiro completo (e o nome do briefing, para o cabeçalho).
    Promise.all([Promise.all(items.map((item) => scriptsApi.get(item._id))), briefingsApi.list().catch(() => [])])
      .then(([docs, briefings]) => {
        if (!alive) return;
        const briefingTitle = new Map(briefings.map((doc) => [doc._id, doc.title || ""]));
        setBundle(
          docs.map((doc, index) => {
            const data = normalize(doc.data);
            // Roteiro sem título nos dados (ex.: criado vazio): usa o nome da lista.
            if (!data.title.trim()) data.title = doc.title || "";
            return { data, briefingTitle: briefingTitle.get(data.briefingId) || "", projectName: items[index].links?.project?.name || "" };
          }),
        );
      })
      .catch((err) => alive && setError(apiError(err, "Não foi possível carregar os roteiros selecionados.")));
    return () => {
      alive = false;
    };
    // `key` resume os ids selecionados.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key]);

  const html = useMemo(
    () =>
      bundle
        ? scriptsBundleDocument(bundle, {
            layout: prefs.layout,
            includeNotes: prefs.includeNotes,
            includeApproval: prefs.includeApproval,
            includeImages: prefs.includeImages,
            brand: { name: settings?.companyName || "", logo, color: settings?.brand?.defaultColor },
          })
        : "",
    [bundle, prefs, settings, logo],
  );
  const imageCount = (bundle || []).reduce((total, item) => total + item.data.scenes.reduce((sum, scene) => sum + scene.images.length, 0), 0);
  const text = (whatsapp: boolean) => (bundle || []).map((item) => scriptToText(item.data, item.briefingTitle, whatsapp)).join("\n\n— — —\n\n");
  const fileBase = `roteiros-${new Date().toISOString().slice(0, 10)}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={`Exportar ${items.length} ${items.length === 1 ? "roteiro" : "roteiros"}`}
      description="Um documento só, com capa e sumário; cada roteiro começa numa página nova."
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <CopyButton text={() => text(false)} label="Copiar texto" className="btn-secondary" />
          <button
            type="button"
            className="btn-secondary"
            disabled={!bundle}
            onClick={() => downloadFile(`${fileBase}.doc`, html, "application/msword;charset=utf-8")}
          >
            Baixar Word (.doc)
          </button>
          <button type="button" className="btn-primary" disabled={!bundle} onClick={() => printHtml(html)}>
            Imprimir / salvar PDF
          </button>
        </div>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        <ExportOptionsPanel prefs={prefs} update={update} imageCount={imageCount} />
        <div className="overflow-hidden rounded-xl border border-charcoal/10 bg-white">
          {error ? (
            <p className="p-6 text-sm text-burgundy">{error}</p>
          ) : bundle ? (
            <iframe title="Prévia dos roteiros" srcDoc={html} className="h-[60vh] min-h-[360px] w-full border-0" sandbox="" />
          ) : (
            <div className="flex h-[60vh] min-h-[360px] items-center justify-center text-sm text-charcoal/55">Carregando {items.length} roteiros…</div>
          )}
        </div>
      </div>
    </Modal>
  );
}
