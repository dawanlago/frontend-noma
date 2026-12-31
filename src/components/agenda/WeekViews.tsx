import { HiOutlineLockClosed, HiOutlinePlus } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import type { DayBirthday } from "@/components/agenda/AgendaGrid";
import { BUSY, clientOf, durationLabel, freeRanges, HATCH, holidayOn, peopleLabel, PERSONAL, timeRange, toMinutes, totalMinutes, typeInk, type AgendaItem } from "@/lib/agenda";
import type { TaskPerson } from "@/types";

const weekday = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
const dayNumber = (date: string) => Number(date.slice(8));
const isWeekend = (date: string) => [0, 6].includes(new Date(`${date}T12:00:00`).getDay());
const tooltip = (item: AgendaItem) => [item.title, timeRange(item) || (item.google ? "Dia inteiro" : ""), clientOf(item), peopleLabel(item)].filter(Boolean).join("\n");

export function ClosedTag({ className = "" }: { className?: string }) {
  return (
    <span className={`flex items-center gap-1.5 rounded-lg bg-charcoal/[0.08] px-2 py-1.5 text-[11.5px] font-semibold text-charcoal/70 ${className}`}>
      <HiOutlineLockClosed className="h-3.5 w-3.5 shrink-0" /> <span className="leading-tight">Agenda fechada</span>
    </span>
  );
}

/** "TER 29": o dia no topo das colunas. */
function DayTitle({ date, today, onOpen }: { date: string; today: string; onOpen: (date: string) => void }) {
  const isToday = date === today;
  return (
    <button type="button" title="Abrir o dia" aria-current={isToday ? "date" : undefined} onClick={() => onOpen(date)} className="flex items-baseline gap-1.5 rounded-lg text-left hover:opacity-80">
      <span className={`text-[11.5px] font-semibold uppercase tracking-[0.08em] ${isToday ? "text-tan" : "text-charcoal/60"}`}>{weekday(date)}</span>
      <span className={`text-[19px] font-semibold leading-tight tabular-nums ${isToday ? "text-tan" : "text-charcoal"}`}>{dayNumber(date)}</span>
    </button>
  );
}

interface CommonProps {
  days: string[];
  today: string;
  colorOf: (item: AgendaItem) => string;
  onOpen: (item: AgendaItem, anchor: HTMLElement) => void;
  onOpenDay: (date: string) => void;
}

/** "Minha agenda": a semana em colunas, com os intervalos livres e o total de horas de cada dia. */
export function WeekColumns({
  days,
  today,
  itemsOn,
  hoursOf,
  closedOn,
  birthdaysOn,
  typeLabel,
  colorOf,
  onOpen,
  onOpenDay,
  onCreate,
}: CommonProps & {
  itemsOn: (date: string) => AgendaItem[];
  /** Compromissos que contam nas horas (os da empresa sem participação ficam de fora). */
  hoursOf: (items: AgendaItem[]) => AgendaItem[];
  closedOn: (date: string) => boolean;
  birthdaysOn: (date: string) => DayBirthday[];
  typeLabel: (type: string) => string;
  onCreate?: (date: string, anchor: HTMLElement) => void;
}) {
  return (
    <div className="noma-scroll md:overflow-x-auto">
      <div className="grid gap-2 md:grid-flow-col md:[grid-auto-columns:minmax(104px,1fr)]">
        {days.map((date) => {
          const items = itemsOn(date);
          const minutes = totalMinutes(hoursOf(items));
          const isToday = date === today;
          const closed = closedOn(date);
          const holiday = holidayOn(date);
          const timed = items.filter((item) => item.time);
          const last = Math.max(0, ...timed.map((item) => toMinutes(item.time) + (item.duration || 60)));
          const gaps = timed.length ? freeRanges(timed, toMinutes(timed[0].time), last, 30) : [];
          return (
            <section
              key={date}
              data-day={date}
              className={`group flex min-w-0 flex-col rounded-[20px] border p-2 md:min-h-[max(440px,calc(100vh-215px))] ${isToday ? "border-tan bg-tan/[0.1]" : "border-charcoal/[0.13]"}`}
            >
              <div className="mb-2 flex items-center justify-between gap-1 px-1 pt-1">
                <DayTitle date={date} today={today} onOpen={onOpenDay} />
                {onCreate && !closed ? (
                  <button
                    type="button"
                    aria-label={`Novo compromisso no dia ${dayNumber(date)}`}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-charcoal/60 transition hover:bg-charcoal/[0.1] focus:opacity-100 md:opacity-0 md:group-hover:opacity-100"
                    onClick={(event) => onCreate(date, event.currentTarget.closest<HTMLElement>("[data-day]") || event.currentTarget)}
                  >
                    <HiOutlinePlus className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
              <div className="grid gap-2">
                {closed ? <ClosedTag /> : null}
                {holiday ? (
                  <p title={holiday} className={`flex items-center justify-center rounded-xl border border-dashed border-charcoal/[0.2] text-[12px] text-charcoal/65 ${items.length ? "py-1.5" : "py-2 md:py-8"}`}>
                    Feriado
                  </p>
                ) : null}
                {birthdaysOn(date).map((person) => (
                  <p key={person._id} className="truncate px-1 text-[11.5px] text-charcoal/80">
                    🎂 {person.name}
                  </p>
                ))}
                {items.map((item) => {
                  // Intervalo que termina quando este compromisso começa.
                  const gap = item.time ? gaps.find((range) => range.end === toMinutes(item.time)) : undefined;
                  const firstOfTime = gap && timed.find((entry) => entry.time === item.time) === item;
                  return (
                    <div key={item._id} className="grid min-w-0 gap-2">
                      {gap && firstOfTime ? <p className="rounded-xl border border-dashed border-charcoal/[0.2] py-1.5 text-center text-[12px] text-charcoal/65">Livre · {durationLabel(gap.end - gap.start)}</p> : null}
                      <button
                        type="button"
                        title={tooltip(item)}
                        disabled={item.google === "busy"}
                        onClick={(event) => onOpen(item, event.currentTarget)}
                        className={`w-full min-w-0 rounded-xl border border-l-[3px] border-charcoal/[0.09] bg-charcoal/[0.05] px-2.5 py-2 text-left transition enabled:hover:bg-charcoal/[0.1] ${item.done ? "opacity-60" : ""}`}
                        style={{ borderLeftColor: colorOf(item), backgroundImage: item.google === "busy" ? HATCH : undefined }}
                      >
                        {item.type && item.type !== BUSY ? (
                          <span className="block text-[11.5px] font-semibold leading-tight" style={{ color: typeInk(colorOf(item)) }}>
                            {typeLabel(item.type)}
                            {item.type === PERSONAL ? " · Google" : ""}
                          </span>
                        ) : null}
                        <span className={`line-clamp-3 hyphens-auto break-words text-[13.5px] font-semibold leading-tight text-charcoal ${item.done ? "line-through" : ""}`}>{item.title}</span>
                        {clientOf(item) || item.orgName ? <span className="block truncate text-[11.5px] text-charcoal/70">{[clientOf(item), item.orgName].filter(Boolean).join(" · ")}</span> : null}
                        <span className="mt-0.5 block truncate text-[11.5px] tabular-nums text-charcoal/65">{timeRange(item) || (item.google ? "Dia inteiro" : "Sem horário")}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
              <p className="mt-auto px-1 pt-2 max-md:hidden">
                <span className="block border-t border-charcoal/[0.13] pt-2 text-[12px] text-charcoal/70" title="Total de horas do dia">
                  {minutes ? (minutes % 60 || minutes < 60 ? durationLabel(minutes) : `${minutes / 60} ${minutes === 60 ? "hora" : "horas"}`) : "—"}
                </span>
              </p>
              {minutes ? <p className="px-1 pt-1.5 text-[11.5px] text-charcoal/60 md:hidden">Total: {durationLabel(minutes)}</p> : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}

export interface TeamRow {
  id: string;
  person?: TaskPerson;
  /** Nome na linha ("Você", "Empresa"). */
  title: string;
  itemsOn: (date: string) => AgendaItem[];
  closedOn: (date: string) => boolean;
}

/** Semana da equipe: uma linha por pessoa, uma coluna por dia. */
export function TeamWeek({ days, today, rows, colorOf, onOpen, onOpenDay, onOpenPerson, onCreate }: CommonProps & { rows: TeamRow[]; onOpenPerson: (id: string) => void; onCreate: (date: string, personId: string, anchor: HTMLElement) => void }) {
  const columns = `var(--agenda-name) repeat(${days.length}, minmax(0, 1fr))`;
  return (
    <div className="noma-scroll overflow-x-auto [--agenda-name:112px] sm:[--agenda-name:156px]">
      <div className="grid" style={{ gridTemplateColumns: columns, minWidth: 156 + days.length * 128 }}>
        <span className="agenda-sticky sticky left-0 z-10 border-b border-charcoal/[0.13]" />
        {days.map((date) => (
          <div key={date} className="border-b border-charcoal/[0.13] px-2 pb-2">
            <DayTitle date={date} today={today} onOpen={onOpenDay} />
          </div>
        ))}
        {rows.map((row) => {
          const count = days.reduce((sum, date) => sum + row.itemsOn(date).length, 0);
          const about = (
            <span className="min-w-0">
              <span className="block truncate text-[13.5px] font-semibold leading-tight text-charcoal">{row.title}</span>
              <span className="block truncate text-[11.5px] text-charcoal/65">{count} na semana</span>
            </span>
          );
          return (
            <div key={row.id} className="contents">
              <div className="agenda-sticky sticky left-0 z-10 border-b border-charcoal/[0.13] py-2 pr-2">
                {row.person ? (
                  <button type="button" title={`Abrir a agenda de ${row.person.name}`} onClick={() => onOpenPerson(row.id)} className="flex w-full min-w-0 items-center gap-2.5 rounded-xl text-left transition hover:opacity-80">
                    <EntityAvatar name={row.person.name} image={row.person.avatarUrl} size={36} />
                    {about}
                  </button>
                ) : (
                  about
                )}
              </div>
              {days.map((date) => {
                const items = row.itemsOn(date);
                const closed = row.closedOn(date);
                const holiday = holidayOn(date);
                return (
                  <div
                    key={date}
                    data-cell
                    onClick={(event) => {
                      if (!closed && !(event.target as HTMLElement).closest("button")) onCreate(date, row.id, event.currentTarget);
                    }}
                    className={`min-h-[104px] min-w-0 border-b border-charcoal/[0.13] px-1.5 py-2 2xl:min-h-[140px] ${closed ? "" : "cursor-copy"} ${date === today ? "bg-tan/[0.1]" : closed ? "" : "hover:bg-charcoal/[0.03]"}`}
                  >
                    <div className="grid gap-1">
                      {closed ? <ClosedTag /> : null}
                      {holiday ? (
                        <span title={holiday} className="px-0.5 text-[11.5px] text-charcoal/60">
                          Feriado
                        </span>
                      ) : !items.length && !closed && row.person && !isWeekend(date) ? (
                        <span className="px-0.5 text-[11.5px] font-semibold text-tan">Livre</span>
                      ) : null}
                      {items.map((item) => (
                        <button
                          key={item._id}
                          type="button"
                          title={tooltip(item)}
                          disabled={item.google === "busy"}
                          onClick={(event) => onOpen(item, event.currentTarget)}
                          className={`flex w-full min-w-0 items-center gap-2 rounded-lg border-l-[3px] bg-charcoal/[0.08] px-2 py-1.5 text-left leading-tight transition enabled:hover:bg-charcoal/[0.14] ${item.done ? "opacity-60" : ""}`}
                          style={{ borderLeftColor: colorOf(item) }}
                        >
                          {item.time ? <span className="shrink-0 text-[11.5px] tabular-nums text-charcoal/75">{item.time}</span> : null}
                          <span className={`truncate text-[12.5px] ${item.google === "busy" ? "font-medium text-charcoal/65" : "font-semibold text-charcoal"} ${item.done ? "line-through" : ""}`}>{item.title}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
