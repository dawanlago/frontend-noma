import { useEffect, useMemo, useRef, useState } from "react";
import { HiOutlineLockClosed } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import { AvatarStack } from "@/components/tasks/TaskBits";
import { clientOf, crewOf, DAY_MINUTES, durationLabel, freeRanges, HATCH, peopleLabel, timeRange, toMinutes, toTime, type AgendaItem } from "@/lib/agenda";
import type { TaskPerson } from "@/types";

/** Uma agenda só: hora alta, com todos os detalhes. Equipe: as 24 horas cabem na tela. */
const HOUR_OWN = 60;
const MIN_OWN = 40;
const TEAM_MIN_HOUR = 26;
const MAX_LANES = 6;
/** Horário que aparece no topo ao abrir o dia: as 24 horas estão lá, a um rolar de distância. */
const SCROLL_TO_HOUR = 7;
const HOURS = Array.from({ length: 25 }, (_, hour) => hour);

export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function shiftDate(value: string, days: number) {
  const [y, m, d] = value.split("-").map(Number);
  return localDate(new Date(y, m - 1, d + days));
}

interface Placed {
  item: AgendaItem;
  start: number;
  end: number;
  lane: number;
  lanes: number;
}

/** Quem se sobrepõe divide a largura (até MAX_LANES); quem está sozinho no horário ocupa tudo. */
function place(items: AgendaItem[], minMinutes: number): Placed[] {
  const placed: Placed[] = [];
  let group: Placed[] = [];
  let groupEnd = -1;
  const close = () => {
    const lanes = Math.max(1, ...group.map((entry) => entry.lane + 1));
    group.forEach((entry) => (entry.lanes = lanes));
    group = [];
  };
  for (const item of items.filter((entry) => entry.time).sort((a, b) => a.time.localeCompare(b.time))) {
    const length = Math.max(item.duration || 0, minMinutes);
    const start = Math.min(toMinutes(item.time), DAY_MINUTES - minMinutes);
    const end = Math.min(start + length, DAY_MINUTES);
    if (start >= groupEnd) close();
    const taken = new Set(group.filter((entry) => entry.end > start).map((entry) => entry.lane));
    let lane = 0;
    while (taken.has(lane) && lane < MAX_LANES - 1) lane += 1;
    const entry = { item, start, end, lane, lanes: 1 };
    group.push(entry);
    placed.push(entry);
    groupEnd = Math.max(groupEnd, end);
  }
  close();
  return placed;
}

export interface DayColumn {
  id: string;
  /** Agenda da equipe: a pessoa no topo da coluna. Sem isso, é uma agenda só. */
  person?: TaskPerson;
  title?: string;
  items: AgendaItem[];
  closed?: boolean;
}

interface DayTimelineProps {
  date: string;
  columns: DayColumn[];
  loading?: boolean;
  colorOf: (item: AgendaItem) => string;
  typeLabel: (type: string) => string;
  onSelect: (item: AgendaItem, anchor: HTMLElement) => void;
  /** Clique num horário vazio: marca um compromisso naquele horário (na coluna da pessoa). */
  onCreateAt?: (time: string, anchor: DOMRect, columnId: string) => void;
  onOpenPerson?: (id: string) => void;
}

/** Linha do tempo de 24 horas: uma coluna (Meu dia) ou uma por pessoa (equipe). */
export default function DayTimeline({ date, columns, loading, colorOf, typeLabel, onSelect, onCreateAt, onOpenPerson }: DayTimelineProps) {
  const team = columns.length > 1 || Boolean(columns[0]?.person || columns[0]?.title);
  const [teamHour, setTeamHour] = useState(TEAM_MIN_HOUR);
  useEffect(() => {
    const fit = () => setTeamHour(Math.max(TEAM_MIN_HOUR, Math.floor((window.innerHeight - 290) / 24)));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const hourHeight = team ? teamHour : HOUR_OWN;
  const minMinutes = team ? 45 : MIN_OWN;
  const px = (minutes: number) => (minutes / 60) * hourHeight;
  const today = localDate();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const all = columns.flatMap((column) => column.items);
  // Ao abrir o dia, rola até o primeiro compromisso (ou o começo do expediente; hoje, no máximo até agora).
  const firstTime = all.reduce((first, item) => (item.time && (!first || item.time < first) ? item.time : first), "");
  useEffect(() => {
    const base = date === today ? nowMinutes - 60 : SCROLL_TO_HOUR * 60;
    scrollRef.current?.scrollTo({ top: px(Math.max(firstTime ? Math.min(base, toMinutes(firstTime) - 30) : base, 0)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, firstTime]);

  const placed = useMemo(() => columns.map((column) => place(column.items, minMinutes)), [columns, minMinutes]);
  const untimed = [...new Map(all.filter((item) => !item.time).map((item) => [item._id, item])).values()];

  function handleSlotClick(event: React.MouseEvent<HTMLDivElement>, columnId: string) {
    if (!onCreateAt || event.target !== event.currentTarget) return;
    const offset = event.clientY - event.currentTarget.getBoundingClientRect().top;
    const minutes = Math.floor(((offset / hourHeight) * 60) / 30) * 30;
    onCreateAt(toTime(Math.min(Math.max(minutes, 0), DAY_MINUTES - 30)), new DOMRect(event.clientX, event.clientY - 20, 1, 40), columnId);
  }

  return (
    <div className="min-w-0">
      {untimed.length ? (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11.5px] font-medium text-charcoal/65">{untimed.every((item) => item.google) ? "Dia inteiro:" : "Sem horário:"}</span>
          {untimed.map((item) => (
            <button
              key={item._id}
              type="button"
              disabled={item.google === "busy"}
              onClick={(event) => onSelect(item, event.currentTarget)}
              className={`inline-flex max-w-full items-center gap-1.5 rounded-full border border-charcoal/[0.08] bg-surface px-2.5 py-1 text-[12px] font-medium transition hover:border-tan/40 ${item.done ? "text-charcoal/40 line-through" : "text-charcoal/75"}`}
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: colorOf(item) }} aria-hidden />
              <span className="truncate">{item.title}</span>
              {team && item.ownerName ? <span className="shrink-0 text-[11px] text-charcoal/50">· {item.ownerName.split(" ")[0]}</span> : null}
              {item.orgName ? <span className="shrink-0 text-[11px] text-charcoal/50">· {item.orgName}</span> : null}
            </button>
          ))}
        </div>
      ) : null}

      <div ref={scrollRef} className={`noma-scroll relative ${team ? "overflow-x-auto" : "max-h-[max(440px,calc(100vh-215px))] overflow-auto"}`}>
        <div className="relative" style={{ minWidth: team ? 52 + columns.length * 148 : undefined }}>
          {team ? (
            <div className="flex pb-2">
              <span className="agenda-sticky sticky left-0 z-10 w-[52px] shrink-0" />
              {columns.map((column) => (
                <div key={column.id} className="min-w-0 flex-1 px-1 pt-1">
                  {column.person ? (
                    <button
                      type="button"
                      title={`Abrir a agenda de ${column.person.name}`}
                      onClick={() => onOpenPerson?.(column.id)}
                      className="flex w-full min-w-0 items-center gap-2.5 text-left transition hover:opacity-80"
                    >
                      <EntityAvatar name={column.person.name} image={column.person.avatarUrl} size={36} />
                      <span className="min-w-0">
                        <span className="block truncate text-[13.5px] font-semibold leading-tight text-charcoal">{column.title || column.person.name.split(" ")[0]}</span>
                        <span className="block truncate text-[11.5px] text-charcoal/65">{column.closed ? "Agenda fechada" : `${column.items.length} ${column.items.length === 1 ? "compromisso" : "compromissos"}`}</span>
                      </span>
                    </button>
                  ) : (
                    <span className="flex h-9 items-center px-1 text-[13px] font-semibold text-charcoal">{column.title}</span>
                  )}
                </div>
              ))}
            </div>
          ) : null}

          <div className="relative mt-2 flex" style={{ height: px(DAY_MINUTES) + 14 }}>
            <div className={`w-[52px] shrink-0 ${team ? "agenda-sticky sticky left-0 z-20" : "relative"}`}>
              {HOURS.map((hour) => (
                <span key={hour} className={`absolute left-0 text-[11.5px] leading-none tabular-nums text-charcoal/65 ${team ? "" : "-translate-y-1/2"}`} style={{ top: hour * hourHeight + (team ? hourHeight / 2 - 6 : 0) }}>
                  {team && hour === 24 ? "" : `${String(hour).padStart(2, "0")}h`}
                </span>
              ))}
            </div>
            <div className="relative flex min-w-0 flex-1">
              {HOURS.map((hour) => (
                <span key={hour} className="pointer-events-none absolute inset-x-0 h-px bg-charcoal/[0.12]" style={{ top: hour * hourHeight }} />
              ))}
              {date === today ? (
                <div className="pointer-events-none absolute inset-x-0 z-10 flex h-0 items-center" style={{ top: px(nowMinutes) }} aria-hidden>
                  <span className="-ml-1 h-2 w-2 rounded-full bg-tan" />
                  <span className="h-px flex-1 bg-tan/70" />
                </div>
              ) : null}

              {columns.map((column, index) => {
                const timed = placed[index];
                const first = timed.length ? Math.min(...timed.map((entry) => entry.start)) : 0;
                const last = timed.length ? Math.max(...timed.map((entry) => entry.end)) : 0;
                const gaps = team ? [] : freeRanges(column.items, first, last, 30);
                return (
                  <div key={column.id} className={`relative min-w-0 flex-1 `} style={{ height: px(DAY_MINUTES) }}>
                    {column.closed ? (
                      <div
                        className="pointer-events-none absolute inset-0 flex justify-center rounded-lg text-charcoal/65"
                        style={{ backgroundImage: HATCH }}
                      >
                        <span className="sticky top-24 flex h-8 items-center gap-1.5 self-start rounded-full bg-surface px-3 text-[12px] font-semibold shadow-sm">
                          <HiOutlineLockClosed className="h-3.5 w-3.5" /> Agenda fechada
                        </span>
                      </div>
                    ) : null}
                    <div
                      className={`absolute inset-0 ${onCreateAt && !column.closed ? "cursor-copy" : ""}`}
                      onClick={(event) => (column.closed ? undefined : handleSlotClick(event, column.id))}
                      title={onCreateAt && !column.closed ? "Clique num horário vazio para marcar" : undefined}
                    >
                      {gaps.map((gap) => (
                        <button
                          key={gap.start}
                          type="button"
                          disabled={!onCreateAt || column.closed}
                          onClick={(event) => onCreateAt?.(toTime(gap.start), event.currentTarget.getBoundingClientRect(), column.id)}
                          className="absolute inset-x-1 flex items-center justify-center rounded-xl border border-dashed border-charcoal/[0.16] text-[12px] text-charcoal/60 transition enabled:hover:border-tan enabled:hover:bg-tan/[0.08] enabled:hover:text-charcoal"
                          style={{ top: px(gap.start) + 2, height: px(gap.end - gap.start) - 6 }}
                        >
                          <span className="agenda-sticky rounded px-2">Livre · {durationLabel(gap.end - gap.start)}</span>
                        </button>
                      ))}
                      {timed.map(({ item, start, end, lane, lanes }) => {
                        const height = px(end - start) - 4;
                        const crew = item.google ? [] : crewOf(item);
                        const client = clientOf(item);
                        const hours = [timeRange(item), item.duration ? durationLabel(item.duration) : ""].filter(Boolean).join(" · ");
                        const about = [item.type ? typeLabel(item.type) : "", client, item.companyWide ? "Empresa" : "", item.orgName].filter(Boolean).join(" · ");
                        const who = peopleLabel(item);
                        const busy = item.google === "busy";
                        const roomy = height >= (team ? 38 : 74);
                        return (
                          <button
                            key={item._id}
                            type="button"
                            disabled={busy}
                            title={[item.title, hours, about, who].filter(Boolean).join("\n")}
                            onClick={(event) => onSelect(item, event.currentTarget)}
                            className={`absolute flex flex-col overflow-hidden rounded-lg border-l-[3px] pl-2.5 pr-2 text-left transition enabled:hover:z-10 enabled:hover:brightness-110 ${roomy ? (team ? "py-1.5" : "py-2") : "justify-center"} ${item.done ? "opacity-60" : ""}`}
                            style={{
                              top: px(start),
                              height: team ? height + 2 : height,
                              left: `calc(${(lane * 100) / lanes}% + 4px)`,
                              width: `calc(${100 / lanes}% - 8px)`,
                              borderLeftColor: colorOf(item),
                              backgroundColor: "color-mix(in srgb, hsl(var(--c-ink)) 10%, hsl(var(--c-surface)))",
                              backgroundImage: busy ? HATCH : undefined,
                            }}
                          >
                            <span className={`w-full truncate text-[13px] leading-tight ${busy ? "font-medium text-charcoal/65" : "font-semibold text-charcoal"} ${item.done ? "line-through" : ""}`}>{item.title}</span>
                            {team ? (
                              roomy ? <span className="w-full truncate text-[11.5px] leading-snug text-charcoal/70">{[item.time, client || (busy ? "" : about)].filter(Boolean).join(" · ")}</span> : null
                            ) : (
                              <span className="w-full truncate text-[11.5px] leading-snug text-charcoal/70">{roomy ? hours : [hours, about, who].filter(Boolean).join(" · ")}</span>
                            )}
                            {!team && roomy && about ? <span className="w-full truncate text-[11.5px] leading-snug text-charcoal/70">{about}</span> : null}
                            {!team && height >= 96 && who ? (
                              <span className="mt-auto flex w-full min-w-0 items-center gap-1.5 text-[11.5px] text-charcoal/70">
                                {crew.length ? <AvatarStack people={crew} max={4} size={18} /> : null}
                                <span className="truncate">{who}</span>
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      {!loading && !all.length && !columns.some((column) => column.closed) ? (
        <p className="pt-3 text-center text-[13px] text-charcoal/55">Nenhum compromisso neste dia.{onCreateAt ? " Clique num horário para marcar." : ""}</p>
      ) : null}
    </div>
  );
}
