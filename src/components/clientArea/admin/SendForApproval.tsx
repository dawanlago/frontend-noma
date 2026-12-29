import { useEffect, useRef, useState } from "react";
import { HiOutlineArrowUpTray, HiOutlineChevronDown, HiOutlineDocumentText, HiOutlineExclamationTriangle, HiOutlinePaperAirplane, HiOutlinePaperClip, HiOutlinePhoto, HiOutlineVideoCamera } from "react-icons/hi2";
import VideoPlayer from "@/components/clientArea/portal/VideoPlayer";
import EntityPicker from "@/components/base/EntityPicker";
import Modal from "@/components/ui/Modal";
import { showToast } from "@/components/ui/Toast";
import { areaAdminApi, videoSource, type AreaVideo, type SendKind } from "@/lib/clientArea";
import { apiError } from "@/lib/errors";
import { uploadToCloudinary } from "@/lib/upload";
import { NotifyFields, notifyClient, parseEmails, savedEmails } from "./NotifyClient";
import { Field, type SectionProps } from "./shared";

const KINDS: { value: SendKind; label: string; icon: typeof HiOutlinePhoto }[] = [
  { value: "video", label: "Vídeo", icon: HiOutlineVideoCamera },
  { value: "roteiro", label: "Roteiro", icon: HiOutlineDocumentText },
  { value: "imagem", label: "Imagem", icon: HiOutlinePhoto },
  { value: "material", label: "Arquivo", icon: HiOutlinePaperClip },
];
const isUrl = (value: string) => /^https?:\/\/\S+\.\S+$/i.test(value.trim());

/** Situação do link do Drive para quem não está logado. */
function useVideoAccess(url: string) {
  const [state, setState] = useState<{ url: string; access: string }>({ url: "", access: "" });
  useEffect(() => {
    if (!url || !/(drive|docs)\.google\.com|drive\.usercontent/.test(url)) return;
    let alive = true;
    areaAdminApi
      .checkVideo(url)
      .then(({ access }) => alive && setState({ url, access }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [url]);
  return state.url === url ? state.access : "";
}

/** Prévia do vídeo como o cliente vai ver, com o aviso de link fechado. */
export function VideoPreview({ url }: { url: string }) {
  // Espera a pessoa terminar de digitar ou colar antes de carregar o player.
  const [settled, setSettled] = useState(url.trim());
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(url.trim()), 400);
    return () => window.clearTimeout(timer);
  }, [url]);
  const access = useVideoAccess(isUrl(settled) ? settled : "");
  if (!isUrl(settled)) return null;
  const closed = access === "private" || access === "missing";
  return (
    <div className="space-y-2">
      {closed ? (
        <p className="flex items-start gap-2 rounded-xl border border-burgundy/25 bg-burgundy/[0.06] px-3 py-2.5 text-[13px] text-charcoal" role="alert">
          <HiOutlineExclamationTriangle className="mt-0.5 h-4 w-4 shrink-0 text-burgundy" aria-hidden />
          {access === "private" ? "Este arquivo do Drive está fechado e não vai tocar para o cliente. No Drive: Compartilhar → Acesso geral → “Qualquer pessoa com o link”." : "O Drive não encontrou este arquivo. Confira o link."}
        </p>
      ) : null}
      {videoSource(settled).kind === "link" ? (
        <p className="rounded-xl bg-charcoal/[0.05] px-3 py-2.5 text-[13px] text-charcoal/75">Este endereço não toca dentro do portal: o cliente abre em outra página. Para tocar aqui, use YouTube, Vimeo, Drive, Loom, Dropbox ou um arquivo .mp4.</p>
      ) : access === "missing" ? null : (
        <VideoPlayer key={settled} url={settled} />
      )}
    </div>
  );
}

/** "Enviar para aprovação": escolhe o que é, cola o link (com prévia) e, se quiser, avisa o cliente por e-mail. */
export default function SendForApproval({ areaId, detail, video, reload, onClose, startKind, startTitle = "" }: SectionProps & { video: AreaVideo; onClose: () => void; startKind?: SendKind; startTitle?: string }) {
  const stageKind = detail.stages.find((stage) => stage.id === video.stageId)?.kind;
  const [kind, setKind] = useState<SendKind>(startKind || (stageKind === "roteiro" ? "roteiro" : "video"));
  const [title, setTitle] = useState(startTitle);
  const [url, setUrl] = useState("");
  const [downloadUrl, setDownloadUrl] = useState("");
  const [note, setNote] = useState("");
  const [text, setText] = useState("");
  const [scriptId, setScriptId] = useState("");
  const [more, setMore] = useState(false);
  const [mail, setMail] = useState(false);
  const [emails, setEmails] = useState(savedEmails(detail));
  const [message, setMessage] = useState("");
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const existing = detail.scripts.find((script) => script.taskId === video.id && script.status !== "aprovado");
  const version = Math.max(0, ...detail.deliveries.filter((item) => item.taskId === video.id).map((item) => item.version)) + 1;
  const ready = kind === "roteiro" ? Boolean(scriptId || text.trim() || existing?.hasContent) : isUrl(url);

  function choose(next: SendKind) {
    if (next === kind) return;
    setKind(next);
    setUrl("");
    setError("");
  }

  async function upload(picked?: File) {
    if (!picked) return;
    setError("");
    setUploading(0.01);
    try {
      const asset = await uploadToCloudinary(picked, "arquivos", { fileName: picked.name, onProgress: setUploading });
      setUrl(asset.url);
      if (!title) setTitle(picked.name.replace(/\.[^.]+$/, ""));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível enviar o arquivo.");
    } finally {
      setUploading(0);
      if (file.current) file.current.value = "";
    }
  }

  async function send() {
    const parsed = mail ? parseEmails(emails) : { emails: [], error: "" };
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await areaAdminApi.sendForApproval(areaId, video.id, {
        kind,
        title: title.trim() || undefined,
        ...(kind === "roteiro" ? { text: text.trim() || undefined, scriptId: scriptId || undefined } : { url: url.trim(), downloadUrl: downloadUrl.trim() || undefined, note: note.trim() || undefined }),
      });
    } catch (err) {
      setError(apiError(err, "Não foi possível enviar."));
      setBusy(false);
      return;
    }
    // Já está no portal: fecha na hora e atualiza a tela por trás.
    onClose();
    if (mail) {
      try {
        await notifyClient(areaId, { emails: parsed.emails, message: message.trim() || undefined });
      } catch (err) {
        showToast({ message: `Enviado para o portal, mas o e-mail não saiu: ${apiError(err, "tente em Avisar cliente.")}` });
      }
    } else showToast({ message: "Enviado para o cliente aprovar" });
    void reload();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Enviar para aprovação"
      description={`${video.title}${kind === "video" && version > 1 ? ` · versão ${version}` : ""}`}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" disabled={!ready || busy || uploading > 0} onClick={() => void send()}>
            <HiOutlinePaperAirplane className="h-4 w-4" /> {busy ? "Enviando…" : mail ? "Enviar e avisar" : "Enviar"}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="O que enviar">
          {KINDS.map((item) => (
            <button
              key={item.value}
              type="button"
              role="radio"
              aria-checked={kind === item.value}
              onClick={() => choose(item.value)}
              className={`flex flex-col items-center gap-1.5 rounded-xl border px-1 py-3 text-[12.5px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40 ${kind === item.value ? "border-tan bg-tan/10 text-charcoal" : "border-charcoal/[0.1] text-charcoal/65 hover:border-charcoal/25"}`}
            >
              <item.icon className="h-5 w-5" aria-hidden /> {item.label}
            </button>
          ))}
        </div>

        {kind === "roteiro" ? (
          <div className="space-y-3">
            {existing ? (
              <p className="text-[13px] text-charcoal/70">
                O roteiro “{existing.code || existing.title}” será reenviado.{existing.hasContent ? " Escolha ou escreva outro só se quiser trocar o texto." : " Escolha ou escreva o conteúdo."}
              </p>
            ) : null}
            <EntityPicker items={detail.options.scripts.map((script) => ({ id: script.id, label: script.title, sublabel: script.linked ? "do cliente" : "" }))} value={scriptId} onChange={setScriptId} placeholder="Buscar em Roteiros" square />
            <textarea className="input-search min-h-[140px]" value={text} onChange={(event) => setText(event.target.value)} placeholder="Ou escreva o roteiro aqui" aria-label="Texto do roteiro" />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input autoFocus key={kind} className="input-search min-w-0 flex-1" value={url} onChange={(event) => setUrl(event.target.value)} placeholder={kind === "video" ? "Cole o link do vídeo" : "Cole o link ou envie o arquivo"} aria-label="Link" inputMode="url" />
              {kind !== "video" ? (
                <button type="button" className="btn-secondary shrink-0" disabled={uploading > 0} onClick={() => file.current?.click()}>
                  <HiOutlineArrowUpTray className="h-4 w-4" /> {uploading ? `${Math.round(uploading * 100)}%` : "Enviar"}
                </button>
              ) : null}
              <input ref={file} type="file" className="hidden" accept={kind === "imagem" ? "image/*" : undefined} onChange={(event) => void upload(event.target.files?.[0])} />
            </div>
            {kind === "video" ? (
              <VideoPreview url={url} />
            ) : isUrl(url) && kind === "imagem" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url.trim()} alt="Prévia" className="max-h-64 w-full rounded-xl bg-charcoal/[0.04] object-contain" />
            ) : isUrl(url) && videoSource(url).kind !== "link" ? (
              <VideoPreview url={url} />
            ) : null}
            {kind !== "video" ? <textarea className="input-search min-h-[64px]" value={note} maxLength={2000} onChange={(event) => setNote(event.target.value)} placeholder="Observação para o cliente (opcional)" aria-label="Observação para o cliente" /> : null}
          </div>
        )}

        <div>
          <button type="button" className="inline-flex items-center gap-1 text-[13px] font-semibold text-charcoal/70 hover:text-charcoal" aria-expanded={more} onClick={() => setMore(!more)}>
            <HiOutlineChevronDown className={`h-4 w-4 transition ${more ? "rotate-180" : ""}`} /> {kind === "video" ? "Título e arquivo final" : "Título"}
          </button>
          {more ? (
            <div className="mt-3 space-y-3">
              <Field label="Título">
                <input className="input-search" value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} placeholder={kind === "roteiro" && existing ? existing.title : video.title} />
              </Field>
              {kind === "video" ? (
                <Field label="Arquivo final para baixar (liberado depois de aprovado)">
                  <input className="input-search" value={downloadUrl} onChange={(event) => setDownloadUrl(event.target.value)} placeholder="https://" inputMode="url" />
                </Field>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="border-t border-charcoal/[0.08] pt-4">
          <label className={`flex items-center gap-2.5 text-[13.5px] font-medium ${detail.settings.emailReady ? "cursor-pointer text-charcoal" : "text-charcoal/50"}`}>
            <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--c-tan))]" checked={mail} disabled={!detail.settings.emailReady} onChange={(event) => setMail(event.target.checked)} />
            Avisar o cliente por e-mail
          </label>
          {mail ? (
            <div className="mt-3">
              <NotifyFields emails={emails} message={message} onEmails={setEmails} onMessage={setMessage} />
              <p className="mt-1.5 text-xs text-charcoal/55">O e-mail lista tudo o que está esperando a aprovação dele, com o link da área.</p>
            </div>
          ) : !detail.settings.emailReady ? (
            <p className="mt-1 text-xs text-charcoal/55">O envio de e-mails não está configurado no servidor.</p>
          ) : null}
        </div>
        {error ? (
          <p className="text-[13px] text-burgundy" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
