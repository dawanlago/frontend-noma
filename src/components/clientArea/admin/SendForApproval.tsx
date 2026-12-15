import { useState } from "react";
import { HiOutlineArrowUpTray } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { SEND_KIND_LABELS, areaAdminApi, type AreaDetail, type AreaVideo, type SendKind } from "@/lib/clientArea";
import { uploadToCloudinary } from "@/lib/upload";
import { Field, attempt } from "./shared";

const KINDS: SendKind[] = ["roteiro", "video", "material", "imagem"];
const WHERE: Record<SendKind, string> = {
  roteiro: "Aparece em Roteiros, na área do cliente, para aprovar ou pedir alteração.",
  video: "Aparece em Entregas, com player e comentários por momento, para aprovar ou pedir ajustes.",
  material: "Aparece em Entregas (Materiais para aprovar), com o link para abrir.",
  imagem: "Aparece em Entregas (Materiais para aprovar), com a imagem em tela cheia.",
};

/** "Enviar para aprovação do cliente" a partir do cartão do vídeo. */
export default function SendForApproval({
  areaId,
  detail,
  video,
  onClose,
  reload,
}: {
  areaId: string;
  detail: AreaDetail;
  video: AreaVideo;
  onClose: () => void;
  reload: () => Promise<void>;
}) {
  const [kind, setKind] = useState<SendKind>(video.scriptStatus && video.scriptStatus !== "aprovado" ? "roteiro" : video.deliveryStatus ? "video" : "roteiro");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [scriptId, setScriptId] = useState("");
  const [url, setUrl] = useState("");
  const [downloadUrl, setDownloadUrl] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState("");

  const existingScript = detail.scripts.find((script) => script.taskId === video.id && script.status !== "aprovado");
  const canSend =
    kind === "roteiro" ? Boolean(scriptId || text.trim() || existingScript?.hasContent) : Boolean(/^https?:\/\/\S+$/i.test(url.trim()));

  const upload = async (file: File) => {
    setUploadError("");
    setUploading(0.01);
    try {
      const asset = await uploadToCloudinary(file, "arquivos", { fileName: file.name, onProgress: setUploading });
      setUrl(asset.url);
      if (!title) setTitle(file.name.replace(/\.[^.]+$/, ""));
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Não foi possível enviar o arquivo.");
    } finally {
      setUploading(0);
    }
  };

  const send = async () => {
    setBusy(true);
    const body: Record<string, unknown> = { kind, title: title.trim() || undefined };
    if (kind === "roteiro") Object.assign(body, { text: text.trim() || undefined, scriptId: scriptId || undefined });
    else Object.assign(body, { url: url.trim(), downloadUrl: downloadUrl.trim() || undefined, note: note.trim() || undefined });
    const ok = await attempt(() => areaAdminApi.sendForApproval(areaId, video.id, body), reload, "Enviado para o cliente aprovar");
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Enviar para aprovação do cliente"
      description={`${video.title} · etapa ${video.stepLabel}`}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <p className="mr-auto text-xs text-charcoal/55">Aprovado → o cartão vai para a próxima etapa. Ajustes → volta uma etapa, com o comentário.</p>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" disabled={!canSend || busy || uploading > 0} onClick={() => void send()}>
            Enviar para o cliente
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <p className="label-caps mb-1.5">O que enviar</p>
          <div className="seg flex-wrap" role="tablist">
            {KINDS.map((item) => (
              <button key={item} type="button" role="tab" aria-selected={kind === item} className="seg-item" onClick={() => setKind(item)}>
                {SEND_KIND_LABELS[item]}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-charcoal/55">{WHERE[kind]}</p>
        </div>

        <Field label="Título (opcional)">
          <input className="input-search" value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} placeholder={kind === "roteiro" && existingScript ? existingScript.title : video.title} />
        </Field>

        {kind === "roteiro" ? (
          <>
            {existingScript ? (
              <p className="card-muted px-3 py-2 text-xs text-charcoal/70">
                Este vídeo já tem o roteiro “{existingScript.code || existingScript.title}”. Ele será reenviado ao cliente
                {existingScript.hasContent ? " (escrever abaixo substitui o texto)." : "; escolha ou escreva o conteúdo."}
              </p>
            ) : null}
            <Field label="Roteiro da base (ferramenta Roteiros)">
              <select className="input-search" value={scriptId} onChange={(event) => setScriptId(event.target.value)}>
                <option value="">Nenhum</option>
                {detail.options.scripts.map((script) => (
                  <option key={script.id} value={script.id}>
                    {script.title}
                    {script.linked ? " · do cliente" : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Ou escreva o roteiro">
              <textarea className="input-search min-h-[140px]" value={text} onChange={(event) => setText(event.target.value)} placeholder="Gancho, desenvolvimento, chamada final…" />
            </Field>
          </>
        ) : (
          <>
            <Field label={kind === "video" ? "Link do vídeo (YouTube, Vimeo, Drive, Loom ou arquivo)" : kind === "imagem" ? "Imagem (envie ou cole o link)" : "Arquivo (envie ou cole o link)"}>
              <div className="flex flex-wrap gap-2">
                <input className="input-search min-w-0 flex-1" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://" inputMode="url" />
                {kind !== "video" ? (
                  <label className={`btn-secondary cursor-pointer ${uploading ? "pointer-events-none opacity-60" : ""}`}>
                    <HiOutlineArrowUpTray className="h-4 w-4" />
                    {uploading ? `${Math.round(uploading * 100)}%` : "Enviar arquivo"}
                    <input
                      type="file"
                      className="sr-only"
                      accept={kind === "imagem" ? "image/*" : undefined}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (file) void upload(file);
                      }}
                    />
                  </label>
                ) : null}
              </div>
              {uploadError ? <p className="mt-1 text-xs text-burgundy">{uploadError}</p> : null}
            </Field>
            {kind === "imagem" && /^https?:\/\/\S+$/i.test(url.trim()) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url.trim()} alt="" className="max-h-48 rounded-xl bg-charcoal/[0.04] object-contain" />
            ) : null}
            {kind === "video" ? (
              <Field label="Arquivo final para baixar (opcional, liberado depois de aprovado)">
                <input className="input-search" value={downloadUrl} onChange={(event) => setDownloadUrl(event.target.value)} placeholder="https://" inputMode="url" />
              </Field>
            ) : (
              <Field label="Mensagem para o cliente (opcional)">
                <textarea className="input-search min-h-[80px]" value={note} maxLength={2000} onChange={(event) => setNote(event.target.value)} />
              </Field>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
