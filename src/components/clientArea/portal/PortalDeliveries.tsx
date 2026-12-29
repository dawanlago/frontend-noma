import { useEffect, useRef, useState } from "react";
import { HiOutlineArrowTopRightOnSquare, HiOutlineTrash } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { APPROVAL_STATE_LABELS, DELIVERY_STATUS_LABELS, approvalTone, deliveryTone, formatTimecode, latestVersions, parseTimecode, portalApi, shortDateTime, videoSource, videoThumb, type AreaApproval, type AreaDelivery } from "@/lib/clientArea";
import { EmptyState, MediaCard, usePortal } from "./PortalContext";
import VideoPlayer, { type PlayerHandle } from "./VideoPlayer";

export default function PortalDeliveries() {
  const { data, focusId, clearFocus } = usePortal();
  const [openId, setOpenId] = useState("");
  const [itemId, setItemId] = useState("");

  useEffect(() => {
    if (!focusId) return;
    if (data.deliveries.some((delivery) => delivery.id === focusId)) setOpenId(focusId);
    else if (data.approvals.some((item) => item.id === focusId)) setItemId(focusId);
    clearFocus();
  }, [focusId, data.deliveries, data.approvals, clearFocus]);

  const itemOrder = { aguardando: 0, ajustes: 1, aprovado: 2 } as const;
  const items = [...data.approvals].sort((a, b) => itemOrder[a.status] - itemOrder[b.status]);
  const openItem = data.approvals.find((item) => item.id === itemId) || null;

  const order = { revisar: 0, ajuste: 1, aprovado: 2 } as const;
  const versions = latestVersions(data.deliveries).sort((a, b) => order[a.current.status] - order[b.current.status]);
  const open = data.deliveries.find((delivery) => delivery.id === openId) || null;

  return (
    <div className="space-y-7">
      {versions.length ? (
        <section>
          <h2 className="mb-3 text-[17px] font-semibold tracking-tight text-charcoal">Vídeos</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {versions.map(({ current, older }) => (
              <li key={current.id} className="flex flex-col">
                <MediaCard
                  id={current.id}
                  kind="video"
                  src={videoThumb(current.videoUrl)}
                  title={current.title}
                  detail={[`Versão ${current.version}`, current.createdAt ? `enviada em ${shortDateTime(current.createdAt)}` : "", current.comments.length ? `${current.comments.length} ${current.comments.length === 1 ? "comentário" : "comentários"}` : ""].filter(Boolean).join(" · ")}
                  tone={deliveryTone(current.status)}
                  status={current.status === "revisar" ? "Aguardando você" : DELIVERY_STATUS_LABELS[current.status]}
                  aside={current.status === "aprovado" && current.downloadUrl ? "Baixar" : ""}
                  onClick={() => setOpenId(current.id)}
                />
                {older.length ? (
                  <p className="mt-1.5 px-1 text-[12px] text-charcoal/55">
                    Anteriores:{" "}
                    {older.map((item) => (
                      <button key={item.id} type="button" className="mr-2 font-semibold text-tan hover:underline" onClick={() => setOpenId(item.id)}>
                        versão {item.version}
                      </button>
                    ))}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {items.length ? (
        <section>
          <h2 className="mb-3 text-[17px] font-semibold tracking-tight text-charcoal">Materiais e imagens</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <li key={item.id}>
                <MediaCard
                  id={item.id}
                  kind={item.kind}
                  src={item.kind === "imagem" ? item.url : videoThumb(item.url)}
                  title={item.title}
                  detail={[item.videoTitle, item.createdAt ? `enviado em ${shortDateTime(item.createdAt)}` : ""].filter(Boolean).join(" · ")}
                  tone={approvalTone(item.status)}
                  status={item.status === "aguardando" ? "Aguardando você" : APPROVAL_STATE_LABELS[item.status]}
                  onClick={() => setItemId(item.id)}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {!versions.length && !items.length ? <EmptyState>Quando houver um vídeo ou material para revisar, ele aparece aqui.</EmptyState> : null}
      {open ? <DeliveryDialog key={open.id} delivery={open} onClose={() => setOpenId("")} /> : null}
      {openItem ? <ApprovalDialog key={openItem.id} item={openItem} onClose={() => setItemId("")} /> : null}
    </div>
  );
}

function DeliveryDialog({ delivery, onClose }: { delivery: AreaDelivery; onClose: () => void }) {
  const { token, run } = usePortal();
  const player = useRef<PlayerHandle>(null);
  const [text, setText] = useState("");
  const [at, setAt] = useState("0:00");
  const [busy, setBusy] = useState(false);
  // Arquivo, YouTube e Vimeo dizem em que momento estão; no Drive e no Loom o cliente digita.
  const [now, setNow] = useState<number | null>(null);
  const canReadTime = videoSource(delivery.videoUrl).kind === "file" || now !== null;

  const addComment = async () => {
    const seconds = canReadTime ? player.current?.currentTime() ?? 0 : parseTimecode(at);
    if (seconds === null || !text.trim()) return;
    setBusy(true);
    if (await run(() => portalApi.addComment(token, delivery.id, seconds, text.trim()))) setText("");
    setBusy(false);
  };

  const sendChanges = async () => {
    const ok = await confirmDialog({
      title: "Enviar ajustes para a Noma?",
      message: `${delivery.comments.length} comentário(s) serão enviados. O vídeo volta para a etapa anterior e depois disso não dá para comentar nesta versão.`,
      confirmLabel: "Enviar ajustes",
    });
    if (!ok) return;
    setBusy(true);
    await run(() => portalApi.requestChanges(token, delivery.id), "Ajustes enviados. A Noma vai mandar a próxima versão.");
    setBusy(false);
  };

  const approve = async () => {
    const ok = await confirmDialog({ title: "Aprovar este vídeo?", message: "O vídeo segue para a próxima etapa e o arquivo final fica disponível para baixar.", confirmLabel: "Aprovar vídeo" });
    if (!ok) return;
    setBusy(true);
    await run(() => portalApi.approveDelivery(token, delivery.id), "Vídeo aprovado!");
    setBusy(false);
  };

  const invalidTime = !canReadTime && parseTimecode(at) === null;

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={delivery.title}
      description={`Versão ${delivery.version} · ${delivery.superseded && delivery.status !== "aprovado" ? "Versão anterior" : DELIVERY_STATUS_LABELS[delivery.status]}`}
      footer={
        delivery.superseded && delivery.status !== "aprovado" ? (
          <p className="text-xs text-charcoal/60">Esta é uma versão anterior. Aprove ou comente na mais nova.</p>
        ) : delivery.status === "revisar" ? (
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            {!delivery.canRequestChanges ? <p className="mr-auto text-xs text-charcoal/55">Para enviar ajustes, comente pelo menos um momento do vídeo.</p> : null}
            <button type="button" className="btn-secondary" disabled={!delivery.canRequestChanges || busy} onClick={sendChanges}>
              Enviar ajustes
            </button>
            <button type="button" className="btn-primary" disabled={busy} onClick={approve}>
              Aprovar vídeo
            </button>
          </div>
        ) : delivery.status === "aprovado" ? (
          <div className="flex w-full justify-end">
            {delivery.downloadUrl ? (
              <a href={delivery.downloadUrl} target="_blank" rel="noopener noreferrer" className="btn-primary">
                Baixar arquivo final
              </a>
            ) : (
              <p className="text-xs text-charcoal/55">A Noma vai disponibilizar o arquivo final aqui.</p>
            )}
          </div>
        ) : (
          <p className="text-xs text-charcoal/55">Ajustes enviados. A Noma vai mandar a próxima versão por aqui.</p>
        )
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          {delivery.videoUrl ? <VideoPlayer ref={player} url={delivery.videoUrl} markers={delivery.comments} onTime={setNow} /> : <p className="text-sm text-charcoal/55">Sem link do vídeo.</p>}
        </div>
        <div className="space-y-3">
          <p className="label-caps">Comentários por momento</p>
          {delivery.canComment ? (
            <div className="card-muted space-y-2 p-3">
              {canReadTime ? (
                <p className="text-xs text-charcoal/60">Pause o vídeo no momento certo e escreva o comentário.</p>
              ) : (
                <label className="flex items-center gap-2 text-xs text-charcoal/60">
                  Momento
                  <input
                    className="input-search w-20 py-1.5"
                    value={at}
                    onChange={(event) => setAt(event.target.value)}
                    placeholder="0:00"
                    inputMode="numeric"
                    aria-invalid={invalidTime}
                  />
                  <span>(min:seg, como aparece no vídeo)</span>
                </label>
              )}
              <textarea
                className="input-search min-h-[72px]"
                placeholder="O que ajustar neste momento?"
                value={text}
                onChange={(event) => setText(event.target.value)}
                maxLength={2000}
              />
              <button type="button" className="btn-primary w-full" disabled={!text.trim() || invalidTime || busy} onClick={addComment}>
                Comentar {canReadTime ? `em ${formatTimecode(now ?? 0)}` : `em ${at || "0:00"}`}
              </button>
            </div>
          ) : null}
          {delivery.comments.length ? (
            <ul className="space-y-2">
              {delivery.comments.map((comment) => (
                <li key={comment.id} className="flex items-start gap-2 rounded-xl bg-charcoal/[0.04] px-3 py-2">
                  <button type="button" className="chip bg-tan/15 text-tan" onClick={() => player.current?.seek(comment.seconds)}>
                    {formatTimecode(comment.seconds)}
                  </button>
                  <p className="min-w-0 flex-1 whitespace-pre-line break-words text-sm text-charcoal">{comment.text}</p>
                  {delivery.canComment ? (
                    <button
                      type="button"
                      className="btn-ghost h-7 w-7"
                      aria-label="Apagar comentário"
                      onClick={() => void run(() => portalApi.deleteComment(token, delivery.id, comment.id))}
                    >
                      <HiOutlineTrash className="h-4 w-4" />
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-charcoal/50">Nenhum comentário.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}

/** Material/arquivo ou imagem enviado pela Noma: ver, aprovar ou pedir ajustes (com comentário). */
function ApprovalDialog({ item, onClose }: { item: AreaApproval; onClose: () => void }) {
  const { token, run } = usePortal();
  const [text, setText] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const what = item.kind === "imagem" ? "a imagem" : "o material";

  const approve = async () => {
    if (!(await confirmDialog({ title: `Aprovar ${what}?`, message: "A Noma segue para a próxima etapa.", confirmLabel: "Aprovar" }))) return;
    setBusy(true);
    if (await run(() => portalApi.approveItem(token, item.id), "Aprovado!")) onClose();
    setBusy(false);
  };
  const sendChanges = async () => {
    if (!text.trim()) return;
    setBusy(true);
    if (await run(() => portalApi.requestItemChanges(token, item.id, text.trim()), "Ajustes enviados para a Noma.")) onClose();
    setBusy(false);
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={item.title}
      description={`${item.kind === "imagem" ? "Imagem" : "Material"}${item.videoTitle ? ` · ${item.videoTitle}` : ""} · ${APPROVAL_STATE_LABELS[item.status]}`}
      footer={
        item.canDecide ? (
          asking ? (
            <div className="flex w-full flex-wrap justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setAsking(false)} disabled={busy}>
                Voltar
              </button>
              <button type="button" className="btn-primary" disabled={!text.trim() || busy} onClick={sendChanges}>
                Enviar ajustes
              </button>
            </div>
          ) : (
            <div className="flex w-full flex-wrap justify-end gap-2">
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => setAsking(true)}>
                Pedir ajustes
              </button>
              <button type="button" className="btn-primary" disabled={busy} onClick={approve}>
                Aprovar
              </button>
            </div>
          )
        ) : (
          <p className="text-xs text-charcoal/55">{item.status === "aprovado" ? "Você aprovou este item." : "Ajustes enviados. A Noma vai mandar uma nova versão."}</p>
        )
      }
    >
      <div className="space-y-3">
        {item.kind === "imagem" ? (
          <a href={item.url} target="_blank" rel="noopener noreferrer" className="block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.url} alt={item.title} className="max-h-[60vh] w-full rounded-xl bg-charcoal/[0.04] object-contain" />
          </a>
        ) : videoSource(item.url).kind !== "link" ? (
          <VideoPlayer url={item.url} />
        ) : (
          <a href={item.url} target="_blank" rel="noopener noreferrer" className="btn-secondary">
            <HiOutlineArrowTopRightOnSquare className="h-4 w-4" /> Abrir {what}
          </a>
        )}
        {item.note ? <p className="whitespace-pre-line break-words text-sm text-charcoal/85">{item.note}</p> : null}
        {item.clientComment ? (
          <p className="rounded-xl bg-charcoal/[0.04] px-3 py-2 text-sm text-charcoal">
            <span className="label-caps mr-1">Seus ajustes:</span>
            {item.clientComment}
          </p>
        ) : null}
        {item.canDecide && asking ? (
          <textarea className="input-search min-h-[100px]" placeholder="O que precisa mudar?" value={text} onChange={(event) => setText(event.target.value)} maxLength={4000} autoFocus />
        ) : null}
      </div>
    </Modal>
  );
}
