import { useEffect, useState } from "react";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import {
  CHANGE_PARTS,
  SCRIPT_STATUS_LABELS,
  portalApi,
  scriptTone,
  shortDateTime,
  type AreaScript,
  type ChangePart,
  type PublicScriptContent,
} from "@/lib/clientArea";
import { EmptyState, Paragraphs, StatusBadge, usePortal } from "./PortalContext";

export default function PortalScripts() {
  const { data, focusId, clearFocus } = usePortal();
  const [openId, setOpenId] = useState("");

  useEffect(() => {
    if (!focusId) return;
    if (data.scripts.some((script) => script.id === focusId)) setOpenId(focusId);
    clearFocus();
  }, [focusId, data.scripts, clearFocus]);

  const open = data.scripts.find((script) => script.id === openId) || null;

  return (
    <div className="space-y-3">
      {data.scripts.length ? (
        <ul className="space-y-2">
          {data.scripts.map((script) => (
            <li key={script.id}>
              <button type="button" onClick={() => setOpenId(script.id)} className="card flex w-full items-center gap-3 p-4 text-left transition hover:border-charcoal/[0.14]">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-charcoal">
                    {script.code ? <span className="text-tan">{script.code} · </span> : null}
                    {script.title}
                  </p>
                  <p className="truncate text-xs text-charcoal/55">
                    {script.videoTitle || "Roteiro"}
                    {script.updatedAt ? ` · atualizado em ${shortDateTime(script.updatedAt)}` : ""}
                  </p>
                </div>
                <StatusBadge tone={scriptTone(script.status)}>{SCRIPT_STATUS_LABELS[script.status]}</StatusBadge>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState>Nenhum roteiro por aqui ainda.</EmptyState>
      )}
      <ScriptDialog script={open} onClose={() => setOpenId("")} />
    </div>
  );
}

function ScriptDialog({ script, onClose }: { script: AreaScript | null; onClose: () => void }) {
  const { token, run } = usePortal();
  const [content, setContent] = useState<PublicScriptContent | null>(null);
  const [loadError, setLoadError] = useState("");
  const [asking, setAsking] = useState(false);
  const [part, setPart] = useState<ChangePart>("geral");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const id = script?.id || "";

  useEffect(() => {
    setContent(null);
    setLoadError("");
    setAsking(false);
    setText("");
    if (!id) return;
    portalApi
      .script(token, id)
      .then(setContent)
      .catch((error: Error) => setLoadError(error.message));
  }, [id, token]);

  if (!script) return null;

  const approve = async () => {
    const ok = await confirmDialog({
      title: "Aprovar este roteiro?",
      message: "O roteiro fica fechado para alterações e a Noma é avisada para seguir com o vídeo.",
      confirmLabel: "Aprovar roteiro",
    });
    if (!ok) return;
    setBusy(true);
    if (await run(() => portalApi.approveScript(token, script.id), "Roteiro aprovado. Obrigado!")) onClose();
    setBusy(false);
  };

  const sendChange = async () => {
    if (!text.trim()) return;
    setBusy(true);
    if (await run(() => portalApi.requestScriptChange(token, script.id, part, text.trim()), "Pedido de alteração enviado.")) {
      setAsking(false);
      setText("");
    }
    setBusy(false);
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`${script.code ? `${script.code} · ` : ""}${script.title}`}
      description={SCRIPT_STATUS_LABELS[script.status]}
      footer={
        script.status === "elaboracao" ? (
          <p className="text-xs text-charcoal/60">Este roteiro ainda está em elaboração. Você poderá aprovar quando a Noma enviar.</p>
        ) : script.canApprove || script.canRequestChange ? (
          <div className="flex w-full flex-wrap justify-end gap-2">
            {script.canRequestChange && !asking ? (
              <button type="button" className="btn-secondary" onClick={() => setAsking(true)} disabled={busy}>
                Pedir alteração
              </button>
            ) : null}
            {script.canApprove ? (
              <button type="button" className="btn-primary" onClick={approve} disabled={busy}>
                Aprovar roteiro
              </button>
            ) : null}
          </div>
        ) : null
      }
    >
      <div className="space-y-4">
        {loadError ? <p className="text-sm text-burgundy">{loadError}</p> : null}
        {!content && !loadError ? <p className="text-sm text-charcoal/55">Carregando roteiro…</p> : null}
        {content?.sections.map((section) => (
          <div key={section.id} className="card-muted p-4">
            {section.title ? <p className="label-caps mb-1.5">{section.title}</p> : null}
            <Paragraphs text={section.text} />
          </div>
        ))}
        {content?.content ? (
          <div className="space-y-2">
            {content.content.format ? <p className="text-xs text-charcoal/55">Formato: {content.content.format}</p> : null}
            {content.content.scenes.map((scene, index) => (
              <div key={scene.id} className="card-muted p-4">
                <p className="label-caps mb-2">
                  Cena {index + 1}
                  {scene.duration ? ` · ${scene.duration}` : ""}
                </p>
                {scene.description ? <Paragraphs text={scene.description} /> : null}
                {scene.audio ? (
                  <div className="mt-2 border-l-2 border-tan/50 pl-3">
                    <Paragraphs text={scene.audio} className="italic" />
                  </div>
                ) : null}
                {scene.images?.length ? (
                  <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {scene.images.map((image) => (
                      <a key={image.id} href={image.url} target="_blank" rel="noopener noreferrer" title={image.caption || "Abrir referência"}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={image.url} alt={image.caption || `Referência da cena ${index + 1}`} loading="lazy" className="aspect-[16/10] w-full rounded-lg object-cover" />
                      </a>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
        {content && !content.sections.length && !content.content ? <p className="text-sm text-charcoal/55">A Noma ainda não colocou o texto deste roteiro aqui.</p> : null}

        {script.requests.length ? (
          <div>
            <p className="label-caps mb-2">Conversa do roteiro</p>
            <ul className="space-y-2">
              {script.requests.map((request) => (
                <li key={request.id} className={`rounded-xl px-3 py-2 text-sm ${request.from === "client" ? "bg-tan/10" : "bg-charcoal/[0.05]"}`}>
                  <p className="text-xs font-semibold text-charcoal/60">
                    {request.from === "client" ? "Você" : request.authorName || "Noma"} · {CHANGE_PARTS.find((item) => item.value === request.part)?.label} ·{" "}
                    {shortDateTime(request.at)}
                  </p>
                  <Paragraphs text={request.text} />
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {asking ? (
          <div className="card-muted space-y-3 p-4">
            <p className="text-sm font-semibold text-charcoal">O que precisa mudar?</p>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Parte do roteiro">
              {CHANGE_PARTS.map((item) => (
                <button key={item.value} type="button" role="radio" aria-checked={part === item.value} className="pill" onClick={() => setPart(item.value)}>
                  {item.label}
                </button>
              ))}
            </div>
            <textarea
              className="input-search min-h-[96px]"
              placeholder="Descreva a alteração (obrigatório)"
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={4000}
            />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setAsking(false)}>
                Cancelar
              </button>
              <button type="button" className="btn-primary" disabled={!text.trim() || busy} onClick={sendChange}>
                Enviar pedido
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
