import Link from "next/link";
import { useEffect, useState } from "react";
import Dialog from "@mui/material/Dialog";
import { HiXMark } from "react-icons/hi2";
import { useAsyncData } from "@/hooks/useAsyncData";
import { activityApi, timeAgo, type ActivityEvent } from "@/lib/activity";
import { getInitials } from "@/utils/format";
import HubCard from "./HubCard";

const RECENT_MS = 60 * 60_000;

function Initials({ event, size = 32 }: { event: ActivityEvent; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-charcoal/[0.08] text-[10.5px] font-semibold text-charcoal/70"
      style={{ width: size, height: size }}
    >
      {event.actorAvatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={event.actorAvatar} alt="" className="h-full w-full object-cover" />
      ) : (
        getInitials(event.actorName || event.module)
      )}
    </span>
  );
}

function EventTile({ event, now }: { event: ActivityEvent; now: number }) {
  const recent = now - new Date(event.at).getTime() < RECENT_MS;
  const body = (
    <>
      <span className="flex items-start justify-between gap-2">
        <Initials event={event} />
        <span className={`mt-1 h-2 w-2 rounded-full ${recent ? "bg-tan" : "bg-charcoal/20"}`} aria-label={recent ? "Recente" : undefined} />
      </span>
      <span className="mt-3 line-clamp-3 text-[13px] font-medium leading-snug text-charcoal" title={event.text}>
        {event.text}
      </span>
      <span className="mt-auto pt-2 text-[11px] text-charcoal/45">
        {event.module} · {timeAgo(event.at, now)}
      </span>
    </>
  );
  const className = "flex min-h-[148px] min-w-0 flex-col rounded-2xl bg-charcoal/[0.04] p-3.5 transition hover:bg-charcoal/[0.08]";
  return event.link ? (
    <Link href={event.link} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** "Atividade da equipe": os 4 eventos mais recentes; "Expandir" abre a lista completa. */
export default function TeamActivityCard({ filter }: { filter?: (event: ActivityEvent) => boolean }) {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const { data, isLoading } = useAsyncData(() => activityApi.feed(40).catch(() => [] as ActivityEvent[]), []);

  // Atualiza o "há 4 min" sem recarregar.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const all = data || [];
  const filtered = filter ? all.filter(filter) : all;
  // Sem eventos do recorte, mostra os da equipe toda em vez de um cartão vazio.
  const events = filtered.length ? filtered : all;

  return (
    <HubCard
      title="Atividade da equipe"
      action={
        events.length > 4 ? (
          <button type="button" onClick={() => setOpen(true)} className="pill px-3 py-1.5 text-[12px]">
            Expandir
          </button>
        ) : null
      }
    >
      {events.length ? (
        <div className="grid grid-cols-2 gap-3">
          {events.slice(0, 4).map((event) => (
            <EventTile key={event.id} event={event} now={now} />
          ))}
        </div>
      ) : (
        <p className="rounded-2xl bg-charcoal/[0.04] px-4 py-6 text-center text-[12.5px] text-charcoal/50">
          {isLoading ? "Carregando…" : "Nenhuma movimentação da equipe nos últimos dias."}
        </p>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm" scroll="paper">
        <div className="flex items-center justify-between gap-3 border-b border-charcoal/[0.08] px-5 py-4">
          <h2 className="text-[15px] font-semibold text-charcoal">Atividade da equipe</h2>
          <button type="button" className="btn-ghost" aria-label="Fechar" onClick={() => setOpen(false)}>
            <HiXMark className="h-5 w-5" />
          </button>
        </div>
        <ul className="max-h-[70vh] divide-y divide-charcoal/[0.06] overflow-y-auto px-2 py-2">
          {events.map((event) => {
            const row = (
              <span className="flex items-start gap-3 px-3 py-3">
                <Initials event={event} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] text-charcoal">{event.text}</span>
                  <span className="mt-0.5 block text-[11.5px] text-charcoal/45">
                    {[event.actorName, event.module, timeAgo(event.at, now)].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </span>
            );
            return (
              <li key={event.id}>
                {event.link ? (
                  <Link href={event.link} onClick={() => setOpen(false)} className="block rounded-xl transition hover:bg-charcoal/[0.04]">
                    {row}
                  </Link>
                ) : (
                  row
                )}
              </li>
            );
          })}
        </ul>
      </Dialog>
    </HubCard>
  );
}
