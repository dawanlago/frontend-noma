import { useState } from "react";
import { HiOutlinePlus } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { DELIVERY_STATUS_LABELS, TONE_CLASS, areaAdminApi, deliveryTone, formatTimecode, shortDateTime, videoSource, type AreaDelivery } from "@/lib/clientArea";
import { Field, attempt, type SectionProps } from "./shared";

type Draft = { delivery: AreaDelivery | null; taskId: string; title: string };

export default function DeliveriesSection({ areaId, detail, reload }: SectionProps) {
  const [editing, setEditing] = useState<Draft | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-charcoal/60">Cada envio é uma versão para o cliente revisar (link do YouTube, Vimeo, Drive ou arquivo). O arquivo final só aparece depois da aprovação.</p>
        <button type="button" className="btn-primary shrink-0" onClick={() => setEditing({ delivery: null, taskId: "", title: "" })}>
          <HiOutlinePlus className="h-4 w-4" /> Enviar vídeo
        </button>
      </div>
      {detail.deliveries.length ? (
        <ul className="space-y-2">
          {detail.deliveries.map((delivery) => (
            <li key={delivery.id} className="card p-3">
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEditing({ delivery, taskId: delivery.taskId || "", title: delivery.title })}>
                  <p className="truncate text-sm font-semibold text-charcoal">
                    {delivery.title} · v{delivery.version}
                  </p>
                  <p className="truncate text-xs text-charcoal/55">
                    {delivery.createdAt ? `Enviado em ${shortDateTime(delivery.createdAt)}` : ""} · {delivery.comments.length} comentário(s)
                    {delivery.hasDownload ? " · com arquivo final" : " · sem arquivo final"}
                  </p>
                </button>
                <span className={`chip ${TONE_CLASS[deliveryTone(delivery.status)]}`}>{DELIVERY_STATUS_LABELS[delivery.status]}</span>
                {delivery.status === "ajuste" ? (
                  <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => setEditing({ delivery: null, taskId: delivery.taskId || "", title: delivery.title })}>
                    Nova versão
                  </button>
                ) : null}
              </div>
              {delivery.comments.length ? (
                <ul className="mt-2 space-y-1 border-t border-charcoal/[0.06] pt-2">
                  {delivery.comments.map((comment) => (
                    <li key={comment.id} className="text-xs text-charcoal/75">
                      <span className="font-semibold text-tan">{formatTimecode(comment.seconds)}</span> {comment.text}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="card-muted px-4 py-6 text-center text-sm text-charcoal/60">Nenhum vídeo enviado para revisão.</p>
      )}
      {editing ? <DeliveryEditor key={editing.delivery?.id || `new-${editing.taskId}`} areaId={areaId} detail={detail} reload={reload} draft={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function DeliveryEditor({ areaId, detail, reload, draft, onClose }: SectionProps & { draft: Draft; onClose: () => void }) {
  const delivery = draft.delivery;
  const [taskId, setTaskId] = useState(draft.taskId);
  const [title, setTitle] = useState(draft.title);
  const [videoUrl, setVideoUrl] = useState(delivery?.videoUrl || "");
  const [downloadUrl, setDownloadUrl] = useState(delivery?.downloadUrl || "");
  const [busy, setBusy] = useState(false);
  const source = videoUrl.trim() ? videoSource(videoUrl) : null;

  const save = async () => {
    setBusy(true);
    const body = delivery ? { title, videoUrl, downloadUrl } : { taskId: taskId || undefined, title, videoUrl, downloadUrl };
    if (await attempt(() => areaAdminApi.save(areaId, "deliveries", delivery?.id || null, body), reload, delivery ? "Entrega salva" : "Vídeo enviado ao cliente")) onClose();
    setBusy(false);
  };

  return (
    <Modal
      open
      onClose={onClose}
      variant="drawer"
      title={delivery ? `Editar entrega · v${delivery.version}` : "Enviar vídeo para revisão"}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          {delivery ? (
            <button
              type="button"
              className="text-xs font-semibold text-burgundy"
              onClick={async () => {
                if (await confirmDialog({ title: "Excluir esta entrega?", message: "Os comentários do cliente nesta versão também somem.", confirmLabel: "Excluir", danger: true }))
                  if (await attempt(() => areaAdminApi.removeItem(areaId, "deliveries", delivery.id), reload, "Entrega excluída")) onClose();
              }}
            >
              Excluir
            </button>
          ) : (
            <span />
          )}
          <button type="button" className="btn-primary" disabled={busy || !/^https?:\/\//i.test(videoUrl.trim()) || (!title.trim() && !taskId)} onClick={save}>
            {delivery ? "Salvar" : "Enviar"}
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        {!delivery ? (
          <Field label="Vídeo (demanda)">
            <select
              className="input-search"
              value={taskId}
              onChange={(event) => {
                setTaskId(event.target.value);
                const task = detail.options.tasks.find((item) => item.id === event.target.value);
                if (task && !title) setTitle(task.title);
              }}
            >
              <option value="">Sem demanda</option>
              {detail.options.tasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title} · {task.projectName}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <Field label="Título">
          <input className="input-search" value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Link do vídeo (para assistir)">
          <input className="input-search" placeholder="https://youtu.be/… · vimeo · drive · .mp4" value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} />
        </Field>
        {source ? (
          <p className="text-xs text-charcoal/55">
            {source.kind === "file"
              ? "Arquivo de vídeo: o cliente comenta no momento exato em que pausou."
              : source.kind === "embed"
                ? `${source.provider}: o player aparece na área; o cliente informa o momento (min:seg) do comentário.`
                : "Link sem player: o cliente abre em outra página e informa o momento."}
          </p>
        ) : null}
        <Field label="Arquivo final para baixar (liberado após aprovação)">
          <input className="input-search" placeholder="https://…" value={downloadUrl} onChange={(event) => setDownloadUrl(event.target.value)} />
        </Field>
        {!delivery && taskId && detail.deliveries.some((item) => item.taskId === taskId) ? (
          <p className="text-xs text-charcoal/55">Este vídeo já tem versões: esta será a próxima versão.</p>
        ) : null}
      </div>
    </Modal>
  );
}
