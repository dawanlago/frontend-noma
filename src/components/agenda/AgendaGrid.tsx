import { HiOutlineLockClosed, HiOutlinePlus } from "react-icons/hi2";
import { BUSY, countByType, holidayOn, type AgendaItem } from "@/lib/agenda";

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const SHOWN = 5;

export interface DayBirthday {
  _id: string;
  name: string;
}

interface AgendaGridProps {
  days: string[];
  /** Mês em foco (AAAA-MM): os dias de fora ficam apagados. */
  month: string;
  today: string;
  selected: string;
  itemsOn: (date: string) => AgendaItem[];
  birthdaysOn: (date: string) => DayBirthday[];
  colorOf: (item: AgendaItem) => string;
  /** Agenda da equipe: em vez dos compromissos, um resumo por tipo em cada data. */
  summary?: { typeLabel: (type: string) => string; colorOfType: (type: string) => string; order: string[] };
  /** Quem está com a agenda fechada no dia ("" = sem aviso). */
  closedLabel: (date: string) => string;
  /** Escolhe o dia: os compromissos dele aparecem na lateral (no celular, embaixo). */
  onPickDay: (date: string) => void;
  onOpenDay: (date: string) => void;
  onOpen: (item: AgendaItem, anchor: HTMLElement) => void;
  onCreate: (date: string, anchor: HTMLElement) => void;
}

/** Mês em blocos: só os dias com alguma coisa ganham moldura. */
export default function AgendaGrid({ days, month, today, selected, itemsOn, birthdaysOn, colorOf, summary, closedLabel, onPickDay, onOpenDay, onOpen, onCreate }: AgendaGridProps) {
  const position = (type: string) => (type === BUSY ? 999 : summary && summary.order.includes(type) ? summary.order.indexOf(type) : 998);
  return (
    <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
      {WEEKDAYS.map((day) => (
        <span key={day} className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-charcoal/60 max-sm:text-center sm:px-2.5">
          {day}
        </span>
      ))}
      {days.map((date) => {
        const items = itemsOn(date);
        const birthdays = birthdaysOn(date);
        const isToday = date === today;
        const isSelected = date === selected;
        const outside = date.slice(0, 7) !== month;
        const closed = closedLabel(date);
        const holiday = holidayOn(date);
        const total = items.length + birthdays.length;
        const filled = Boolean(total || closed || holiday);
        const types = summary ? countByType(items).sort((a, b) => position(a.type) - position(b.type)) : [];
        const limit = SHOWN - (birthdays.length ? 1 : 0) - (closed ? 1 : 0) - (holiday ? 1 : 0);
        const rows = summary ? types.length : items.length;
        const shown = rows > limit ? limit - 1 : limit;
        return (
          <div
            key={date}
            data-day={date}
            onClick={(event) => {
              if (!(event.target as HTMLElement).closest("button")) onPickDay(date);
            }}
            className={`group relative flex min-h-[54px] min-w-0 cursor-pointer flex-col rounded-xl border p-1 transition sm:min-h-[122px] sm:rounded-2xl sm:p-2 ${
              isSelected ? "border-tan bg-tan/[0.12]" : filled ? "border-charcoal/[0.13] bg-charcoal/[0.05] hover:border-charcoal/30" : "border-transparent hover:border-charcoal/[0.13]"
            } ${outside ? "opacity-45" : ""}`}
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                aria-label={`${Number(date.slice(8))}: ${total} ${total === 1 ? "compromisso" : "compromissos"}`}
                aria-current={isToday ? "date" : undefined}
                aria-pressed={isSelected}
                onClick={() => onPickDay(date)}
                onDoubleClick={() => onOpenDay(date)}
                className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[13.5px] font-semibold leading-none tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-tan max-sm:mx-auto ${
                  isToday ? "bg-tan text-on-accent" : filled ? "text-charcoal" : "text-charcoal/55"
                }`}
              >
                {Number(date.slice(8))}
              </button>
              <button
                type="button"
                aria-label={`Novo compromisso no dia ${Number(date.slice(8))}`}
                className="hidden h-6 w-6 items-center justify-center rounded-full text-charcoal/60 opacity-0 transition hover:bg-charcoal/[0.1] focus:opacity-100 group-hover:opacity-100 sm:flex"
                onClick={(event) => onCreate(date, event.currentTarget.closest<HTMLElement>("[data-day]") || event.currentTarget)}
              >
                <HiOutlinePlus className="h-3.5 w-3.5" />
              </button>
            </div>

            {total || closed ? (
              <span className="mt-auto flex justify-center gap-0.5 pb-0.5 sm:hidden" aria-hidden>
                {closed ? <HiOutlineLockClosed className="h-2.5 w-2.5 text-charcoal/70" /> : null}
                {birthdays.length ? <span className="h-1.5 w-1.5 rounded-full bg-burgundy" /> : null}
                {items.slice(0, 3).map((item) => (
                  <span key={item._id} className="h-1.5 w-1.5 rounded-full" style={{ background: colorOf(item) }} />
                ))}
              </span>
            ) : null}

            <div className="mt-1 hidden min-w-0 flex-col gap-[3px] text-[11.5px] leading-tight sm:flex">
              {holiday ? (
                <p className="truncate text-charcoal/65" title={holiday}>
                  Feriado
                </p>
              ) : null}
              {birthdays.length ? (
                <p className="truncate text-charcoal/80" title={birthdays.map((item) => item.name).join(", ")}>
                  🎂 {birthdays[0].name.split(" ")[0]}
                  {birthdays.length > 1 ? ` +${birthdays.length - 1}` : ""}
                </p>
              ) : null}
              {closed ? (
                <p className="flex items-center gap-1 text-charcoal/75" title={closed}>
                  <HiOutlineLockClosed className="h-3 w-3 shrink-0" /> <span className="truncate">{closed}</span>
                </p>
              ) : null}
              {summary
                ? types.slice(0, shown).map(({ type, count }) => (
                    <span key={type || "sem"} className="flex min-w-0 items-center gap-1.5 text-charcoal">
                      <span className="h-3 w-[3px] shrink-0 rounded-full" style={{ background: summary.colorOfType(type) }} aria-hidden />
                      <span className="min-w-0 flex-1 truncate font-medium">{type ? summary.typeLabel(type) : "Sem tipo"}</span>
                      <span className="tabular-nums text-charcoal/65">{count}</span>
                    </span>
                  ))
                : items.slice(0, shown).map((item) => (
                    <button
                      key={item._id}
                      type="button"
                      title={[item.time, item.title, item.orgName].filter(Boolean).join(" · ")}
                      onClick={(event) => onOpen(item, event.currentTarget)}
                      className={`flex w-full min-w-0 items-center gap-1.5 rounded text-left font-medium text-charcoal transition hover:opacity-75 ${item.done ? "opacity-55" : ""}`}
                    >
                      <span className="h-3 w-[3px] shrink-0 rounded-full" style={{ background: colorOf(item) }} aria-hidden />
                      <span className={`min-w-0 flex-1 truncate ${item.done ? "line-through" : ""}`}>{item.title}</span>
                    </button>
                  ))}
              {rows > shown ? <span className="text-charcoal/65">mais {rows - shown}</span> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
