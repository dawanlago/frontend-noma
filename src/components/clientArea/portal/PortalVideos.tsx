import { useEffect, useMemo, useState } from "react";
import Modal from "@/components/ui/Modal";
import MediaThumb from "@/components/clientArea/MediaThumb";
import { TURN_LABELS, shortDate, turnTone, videoThumb, type AreaVideo } from "@/lib/clientArea";
import { EmptyState, StatusBadge, StepBar, usePortal } from "./PortalContext";
import VideoPlayer from "./VideoPlayer";

type Filter = "andamento" | "todos" | "entregues";

export default function PortalVideos() {
  const { data, go, focusId, clearFocus } = usePortal();
  const [filter, setFilter] = useState<Filter>("andamento");
  const [open, setOpen] = useState<AreaVideo | null>(null);

  useEffect(() => {
    if (!focusId) return;
    const video = data.videos.find((item) => item.id === focusId);
    if (video) setOpen(video);
    clearFocus();
  }, [focusId, data.videos, clearFocus]);

  const list = useMemo(
    () => data.videos.filter((video) => (filter === "todos" ? true : filter === "entregues" ? video.done : !video.done)),
    [data.videos, filter],
  );

  return (
    <div className="space-y-4">
      <div className="seg" role="tablist">
        {(
          [
            ["andamento", "Em andamento"],
            ["todos", "Todos"],
            ["entregues", "Entregues"],
          ] as [Filter, string][]
        ).map(([value, label]) => (
          <button key={value} type="button" role="tab" aria-selected={filter === value} className="seg-item" onClick={() => setFilter(value)}>
            {label}
          </button>
        ))}
      </div>

      {list.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((video) => (
            <li key={video.id}>
              <button type="button" onClick={() => setOpen(video)} className="card group flex h-full w-full flex-col overflow-hidden text-left transition hover:border-charcoal/[0.18] focus:outline-none focus-visible:ring-2 focus-visible:ring-tan">
                <MediaThumb id={video.id} kind="video" src={video.videoUrl ? videoThumb(video.videoUrl) : ""} />
                <span className="flex w-full flex-1 flex-col p-4">
                  <span className="line-clamp-2 text-[14.5px] font-semibold leading-snug text-charcoal">{video.title}</span>
                  <span className="mt-1 text-[12.5px] text-charcoal/60">
                    {video.stepLabel} · {video.next}
                  </span>
                  <span className="mt-auto block pt-3.5">
                    <StepBar stages={video.stages} step={video.step} done={video.done} compact />
                    <span className="mt-3 flex items-center justify-between gap-2">
                      <StatusBadge tone={turnTone(video.turn)}>{TURN_LABELS[video.turn]}</StatusBadge>
                      {video.dueDate && !video.done ? <span className="text-[12px] text-charcoal/55">Até {shortDate(video.dueDate)}</span> : null}
                    </span>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState>{filter === "entregues" ? "Nenhum vídeo entregue ainda." : "Nenhum vídeo por aqui."}</EmptyState>
      )}

      <Modal open={Boolean(open)} onClose={() => setOpen(null)} title={open?.title || ""} description={open ? `${TURN_LABELS[open.turn]} · ${open.next}` : ""} size="lg">
        {open ? (
          <div className="space-y-4">
            <ol className="space-y-2">
              {open.stages.map(({ id, name: label }, index) => {
                const state = index < open.step || open.done ? "done" : index === open.step ? "current" : "todo";
                return (
                  <li key={id} className="flex items-center gap-3">
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                        state === "done" ? "bg-tan text-on-accent" : state === "current" ? "bg-tan/20 text-tan" : "bg-charcoal/[0.08] text-charcoal/50"
                      }`}
                    >
                      {index + 1}
                    </span>
                    <span className={`text-sm ${state === "todo" ? "text-charcoal/50" : "font-semibold text-charcoal"}`}>{label}</span>
                    {state === "current" ? <span className="text-xs text-charcoal/60">· {open.next}</span> : null}
                  </li>
                );
              })}
            </ol>
            {open.videoUrl ? <VideoPlayer url={open.videoUrl} /> : null}
            <div className="flex flex-wrap gap-2">
              {open.scriptId ? (
                <button type="button" className="btn-secondary" onClick={() => { setOpen(null); go("roteiros", open.scriptId!); }}>
                  Ver roteiro
                </button>
              ) : null}
              {open.recordingId ? (
                <button type="button" className="btn-secondary" onClick={() => { setOpen(null); go("gravacoes", open.recordingId!); }}>
                  Ver gravação
                </button>
              ) : null}
              {open.deliveryId ? (
                <button type="button" className="btn-primary" onClick={() => { setOpen(null); go("entregas", open.deliveryId!); }}>
                  {open.done ? "Vídeo pronto" : "Ver entrega"}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
