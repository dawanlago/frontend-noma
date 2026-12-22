import type { CSSProperties } from "react";
import { HiOutlineCalendarDays, HiOutlineClipboardDocumentCheck, HiOutlineDocumentText, HiOutlinePhoto, HiOutlinePlay } from "react-icons/hi2";
import { RECORDING_STATUS_LABELS, dayMonth, recordingTone, shortDate, shortDateTime, videoThumb, type AttentionKind } from "@/lib/clientArea";
import { EmptyState, MediaCard, SectionCard, StatusBadge, usePortal, type PortalTab } from "./PortalContext";

const ICONS: Record<AttentionKind, typeof HiOutlinePlay> = {
  script: HiOutlineDocumentText,
  recording: HiOutlineCalendarDays,
  delivery: HiOutlinePlay,
  meeting: HiOutlineClipboardDocumentCheck,
  approval: HiOutlinePhoto,
};
const TAB_OF: Record<AttentionKind, PortalTab> = { script: "roteiros", recording: "gravacoes", delivery: "entregas", meeting: "reunioes", approval: "entregas" };

export default function PortalHome() {
  const { data, go } = usePortal();
  const { attention, home, activities } = data;
  const next = home.nextRecording;
  const when = next ? dayMonth(next.date) : null;
  const dueOf = (taskId: string | null) => data.videos.find((video) => video.id === taskId)?.dueDate || "";
  // Vídeos e materiais para aprovar viram cartões com miniatura; roteiros, datas e atas ficam em lista.
  const cards = attention.flatMap((item) => {
    const onClick = () => go(TAB_OF[item.kind], item.id);
    const delivery = item.kind === "delivery" ? data.deliveries.find((entry) => entry.id === item.id) : undefined;
    const approval = item.kind === "approval" ? data.approvals.find((entry) => entry.id === item.id) : undefined;
    const source = delivery || approval;
    if (!source) return [];
    const due = dueOf(source.taskId);
    return [
      {
        id: source.id,
        kind: delivery ? ("video" as const) : approval!.kind,
        src: delivery ? videoThumb(delivery.videoUrl) : approval!.kind === "imagem" ? approval!.url : "",
        title: source.title,
        detail: delivery ? `Versão ${delivery.version}` : approval!.videoTitle || "Para aprovar",
        tone: "attention" as const,
        status: "Aguardando você",
        aside: due ? `Até ${shortDate(due)}` : "",
        onClick,
      },
    ];
  });
  const others = attention.filter((item) => !cards.some((card) => card.id === item.id));

  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-3 text-[17px] font-semibold tracking-tight text-charcoal">Para você ver agora</h2>
        {cards.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((card) => (
              <li key={card.id}>
                <MediaCard {...card} />
              </li>
            ))}
          </ul>
        ) : null}
        {others.length ? (
          <ul className={`divide-y divide-charcoal/[0.07] overflow-hidden rounded-2xl border border-charcoal/[0.08] bg-surface ${cards.length ? "mt-4" : ""}`}>
            {others.map((item) => {
              const Icon = ICONS[item.kind];
              return (
                <li key={`${item.kind}-${item.id}`}>
                  <button type="button" onClick={() => go(TAB_OF[item.kind], item.id)} className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition hover:bg-charcoal/[0.04]">
                    <Icon className="h-5 w-5 shrink-0 text-tan" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-charcoal">{item.title}</span>
                      {item.subtitle ? <span className="block truncate text-xs text-charcoal/60">{item.subtitle}</span> : null}
                    </span>
                    <span className="shrink-0 text-[13px] font-semibold text-tan">{item.action}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
        {!attention.length ? <EmptyState>Tudo em dia. Nada esperando por você agora.</EmptyState> : null}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <SectionCard title="Próxima gravação">
          {next && when ? (
            <div>
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-tan/15 text-tan">
                  <span className="text-lg font-bold leading-none">{when.day}</span>
                  <span className="text-[10px] font-semibold uppercase">{when.month}</span>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-charcoal">{next.title}</p>
                  <p className="text-xs text-charcoal/60">
                    {[when.weekday, next.time, next.location].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <StatusBadge tone={recordingTone(next.displayStatus)}>{RECORDING_STATUS_LABELS[next.displayStatus]}</StatusBadge>
                <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => go("gravacoes", next.id)}>
                  Ver gravações
                </button>
              </div>
            </div>
          ) : (
            <EmptyState>Nenhuma gravação marcada.</EmptyState>
          )}
        </SectionCard>

        <SectionCard title="Seu mês em vídeos">
          <p className="text-lg font-semibold text-charcoal">
            {home.month.delivered} de {home.month.total} {home.month.total === 1 ? "vídeo entregue" : "vídeos entregues"}
          </p>
          {home.month.videos.length ? (
            <div className="mt-2 flex gap-1">
              {home.month.videos.map((video) => (
                <span key={video.id} className={`h-1.5 flex-1 rounded-full ${video.done ? "bg-tan" : video.step > 0 ? "bg-tan/40" : "bg-charcoal/[0.1]"}`} />
              ))}
            </div>
          ) : null}
          <div
            className="mt-3 grid grid-cols-3 gap-1.5 sm:[grid-template-columns:repeat(var(--stage-cols),minmax(0,1fr))]"
            style={{ "--stage-cols": Math.min(home.month.byStage.length, 6) } as CSSProperties}
          >
            {home.month.byStage.map((stage) => (
              <button key={stage.id} type="button" onClick={() => go("videos")} className="card-muted px-2 py-2 text-left" title={stage.name}>
                <span className="block text-base font-semibold text-charcoal">{stage.count}</span>
                <span className="block truncate text-[10.5px] text-charcoal/55">{stage.name}</span>
              </button>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="Últimas atividades">
          {activities.length ? (
            <ul className="space-y-2.5">
              {activities.slice(0, 5).map((activity) => (
                <li key={activity.id} className="flex gap-3 text-sm">
                  <span className="w-12 shrink-0 text-xs text-charcoal/50">{shortDateTime(activity.at)}</span>
                  <span className="text-charcoal/85">{activity.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>As novidades aparecem aqui.</EmptyState>
          )}
        </SectionCard>

        <SectionCard title="Última ata">
          {home.lastMeeting ? (
            <div>
              <p className="text-sm font-semibold text-charcoal">{home.lastMeeting.title}</p>
              <p className="text-xs text-charcoal/60">
                {[home.lastMeeting.date ? shortDate(home.lastMeeting.date) : "", home.lastMeeting.pending ? `${home.lastMeeting.pending} ${home.lastMeeting.pending === 1 ? "ponto pendente" : "pontos pendentes"} para você` : "Nada pendente"]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <button type="button" className="btn-secondary mt-3 px-3 py-1.5 text-xs" onClick={() => go("reunioes", home.lastMeeting!.id)}>
                Ler ata
              </button>
            </div>
          ) : (
            <EmptyState>Nenhuma ata publicada ainda.</EmptyState>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
