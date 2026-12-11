import { useEffect, useRef, useState } from "react";
import { HiOutlineTrash } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { DELIVERY_STATUS_LABELS, deliveryTone, formatTimecode, parseTimecode, portalApi, shortDateTime, videoSource, type AreaDelivery } from "@/lib/clientArea";
import { EmptyState, StatusBadge, usePortal } from "./PortalContext";
import VideoPlayer, { type PlayerHandle } from "./VideoPlayer";

export default function PortalDeliveries() {
  const { data, focusId, clearFocus } = usePortal();
  const [openId, setOpenId] = useState("");

  useEffect(() => {
    if (!focusId) return;
    if (data.deliveries.some((delivery) => delivery.id === focusId)) setOpenId(focusId);
    clearFocus();
  }, [focusId, data.deliveries, clearFocus]);

  const order = { revisar: 0, ajuste: 1, aprovado: 2 } as const;
  const list = [...data.deliveries].sort((a, b) => order[a.status] - order[b.status]);
  const open = data.deliveries.find((delivery) => delivery.id === openId) || null;

  return (
    <div className="space-y-3">
      {list.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.map((delivery) => (
            <li key={delivery.id}>
              <button type="button" onClick={() => setOpenId(delivery.id)} className="card flex w-full items-center gap-3 p-4 text-left transition hover:border-charcoal/[0.14]">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-charcoal">{delivery.title}</p>
                  <p className="text-xs text-charcoal/55">
                    Versão {delivery.version}
                    {delivery.createdAt ? ` · enviada em ${shortDateTime(delivery.createdAt)}` : ""}
                    {delivery.comments.length ? ` · ${delivery.comments.length} comentário(s)` : ""}
                  </p>
                </div>
                <StatusBadge tone={deliveryTone(delivery.status)}>{DELIVERY_STATUS_LABELS[delivery.status]}</StatusBadge>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState>Nenhum vídeo entregue para revisão ainda.</EmptyState>
      )}
      {open ? <DeliveryDialog key={open.id} delivery={open} onClose={() => setOpenId("")} /> : null}
    </div>
  );
}

function DeliveryDialog({ delivery, onClose }: { delivery: AreaDelivery; onClose: () => void }) {
  const { token, run } = usePortal();
  const player = useRef<PlayerHandle>(null);
  const [text, setText] = useState("");
  const [at, setAt] = useState("0:00");
  const [busy, setBusy] = useState(false);
  const canReadTime = videoSource(delivery.videoUrl).kind === "file";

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
      message: `${delivery.comments.length} comentário(s) serão enviados. O vídeo volta para Edição e depois disso não dá para comentar nesta versão.`,
      confirmLabel: "Enviar ajustes",
    });
    if (!ok) return;
    setBusy(true);
    await run(() => portalApi.requestChanges(token, delivery.id), "Ajustes enviados. A Noma vai mandar a próxima versão.");
    setBusy(false);
  };

  const approve = async () => {
    const ok = await confirmDialog({ title: "Aprovar este vídeo?", message: "O vídeo vai para Entregue e o arquivo final fica disponível para baixar.", confirmLabel: "Aprovar vídeo" });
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
      description={`Versão ${delivery.version} · ${DELIVERY_STATUS_LABELS[delivery.status]}`}
      footer={
        delivery.status === "revisar" ? (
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
          {delivery.videoUrl ? <VideoPlayer ref={player} url={delivery.videoUrl} markers={delivery.comments} /> : <p className="text-sm text-charcoal/55">Sem link do vídeo.</p>}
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
                  <span>(min:seg)</span>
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
                Comentar {canReadTime ? "neste momento" : `em ${at || "0:00"}`}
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
