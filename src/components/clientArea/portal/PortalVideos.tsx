import { useEffect, useMemo, useState } from "react";
import Modal from "@/components/ui/Modal";
import { TURN_LABELS, turnTone, type AreaVideo } from "@/lib/clientArea";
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
    <div className="space-y-3">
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
        <ul className="grid gap-3 md:grid-cols-2">
          {list.map((video) => (
            <li key={video.id}>
              <button type="button" onClick={() => setOpen(video)} className="card block w-full p-4 text-left transition hover:border-charcoal/[0.14]">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-charcoal">{video.title}</p>
                    <p className="text-xs text-charcoal/60">
                      Etapa: {video.stepLabel} · {video.next}
                    </p>
                  </div>
                  <StatusBadge tone={turnTone(video.turn)}>{TURN_LABELS[video.turn]}</StatusBadge>
                </div>
                <StepBar stages={video.stages} step={video.step} done={video.done} compact />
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
