import type { ReactNode } from "react";
import EntityAvatar from "@/components/base/Avatar";
import { ClosedTag } from "@/components/agenda/WeekViews";
import type { DayColumn } from "@/components/agenda/DayTimeline";
import { AvatarStack } from "@/components/tasks/TaskBits";
import { crewOf, durationLabel, freeLabel, freeRanges, headline, holidayOn, minutesByType, peopleLabel, totalMinutes, typeInk, type AgendaItem } from "@/lib/agenda";
import type { TaskPerson } from "@/types";

const parse = (date: string) => new Date(`${date}T12:00:00`);
const longDay = (date: string) => parse(date).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "short" }).replace(".", "");
const weekdayName = (date: string) => parse(date).toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "");
const plural = (count: number) => `${count} ${count === 1 ? "compromisso" : "compromissos"}`;
const timeLabel = (item: AgendaItem) => item.time || (item.google ? "Dia todo" : "—");

/** Lateral da Agenda: número grande no topo e a lista embaixo. */
export function AsidePanel({ big, title, subtitle, action, children }: { big: ReactNode; title: string; subtitle?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <aside className="flex min-w-0 flex-col rounded-[24px] border border-charcoal/[0.13] bg-charcoal/[0.05] p-4 lg:min-h-[max(440px,calc(100vh-215px))]">
      <div className="flex items-end gap-2.5 pb-3">
        <span className={`shrink-0 ${typeof big === "string" ? "text-[34px]" : "text-[46px]"} font-bold leading-[0.95] tracking-tight tabular-nums text-charcoal`}>{big}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-semibold leading-tight text-charcoal first-letter:uppercase">{title}</span>
          {subtitle ? <span className="block text-[12.5px] leading-tight text-charcoal/65">{subtitle}</span> : null}
        </span>
        {action}
      </div>
      {children}
    </aside>
  );
}
const Heading = ({ children }: { children: ReactNode }) => <h2 className="mb-2 mt-4 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-charcoal/60">{children}</h2>;
const Empty = ({ children }: { children: ReactNode }) => <p className="border-t border-charcoal/[0.13] py-3 text-[13px] text-charcoal/65">{children}</p>;

/** Mês: os compromissos do dia escolhido. */
export function DayPanel({ date, items, closed, team, birthdays, colorOf, onOpen, onOpenDay }: { date: string; items: AgendaItem[]; closed: string; team: boolean; birthdays: ReactNode; colorOf: (item: AgendaItem) => string; onOpen: (item: AgendaItem, anchor: HTMLElement) => void; onOpenDay: (date: string) => void }) {
  return (
    <AsidePanel
      big={Number(date.slice(8))}
      title={weekdayName(date)}
      subtitle={plural(items.length)}
      action={
        <button type="button" onClick={() => onOpenDay(date)} className="shrink-0 whitespace-nowrap text-[12.5px] font-semibold text-charcoal underline underline-offset-2 hover:opacity-75">
          Ver o dia
        </button>
      }
    >
      {closed ? <p className="border-t border-charcoal/[0.13] py-2.5 text-[12.5px] font-medium text-charcoal/75">{closed}</p> : null}
      {holidayOn(date) ? <p className="border-t border-charcoal/[0.13] py-2.5 text-[12.5px] text-charcoal/75">Feriado: {holidayOn(date)}</p> : null}
      {birthdays}
      {items.length ? (
        <ul>
          {items.map((item) => (
            <li key={item._id} className="border-t border-charcoal/[0.13]">
              <button type="button" disabled={item.google === "busy"} onClick={(event) => onOpen(item, event.currentTarget)} className="flex w-full items-center gap-3 py-2.5 text-left transition enabled:hover:opacity-75">
                <span className="w-[42px] shrink-0 text-[12px] font-medium leading-tight tabular-nums text-charcoal/75">{timeLabel(item)}</span>
                <span className="h-6 w-[3px] shrink-0 rounded-full" style={{ background: colorOf(item) }} aria-hidden />
                <span className={`min-w-0 flex-1 truncate text-[13px] ${item.google === "busy" ? "text-charcoal/65" : "font-semibold text-charcoal"} ${item.done ? "line-through opacity-60" : ""}`}>{headline(item)}</span>
                {team ? <AvatarStack people={crewOf(item)} max={2} size={24} /> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Nenhum compromisso neste dia.</Empty>
      )}
    </AsidePanel>
  );
}

/** "Meu dia": o que vem nos próximos dias. */
export function NextDays({ date, count, days, itemsOn, closedOn, colorOf, onOpenDay }: { date: string; count: number; days: string[]; itemsOn: (date: string) => AgendaItem[]; closedOn: (date: string) => boolean; colorOf: (item: AgendaItem) => string; onOpenDay: (date: string) => void }) {
  return (
    <AsidePanel big={Number(date.slice(8))} title={weekdayName(date)} subtitle={plural(count)}>
      <Heading>Próximos dias</Heading>
      <ul>
        {days.map((day) => {
          const items = itemsOn(day);
          return (
            <li key={day} className="border-t border-charcoal/[0.13]">
              <button type="button" onClick={() => onOpenDay(day)} className="w-full py-2.5 text-left transition hover:opacity-75">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[13px] font-semibold text-charcoal first-letter:uppercase">{longDay(day)}</span>
                  <span className="shrink-0 text-[12px] text-charcoal/65">{closedOn(day) ? "Fechada" : items.length || (holidayOn(day) ? "Feriado" : "Livre")}</span>
                </span>
                {items.slice(0, 3).map((item) => (
                  <span key={item._id} className="mt-0.5 flex items-center gap-1.5 text-[12px] text-charcoal/70">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: colorOf(item) }} aria-hidden />
                    {item.time ? <span className="shrink-0 tabular-nums">{item.time}</span> : null}
                    <span className="truncate">{item.title}</span>
                  </span>
                ))}
                {items.length > 3 ? <span className="mt-0.5 block text-[12px] text-charcoal/65">mais {items.length - 3}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </AsidePanel>
  );
}

/** "Minha agenda": horas marcadas, o próximo compromisso e as horas da semana por tipo. */
export function WeekSummary({ next, today, weekItems, colorOf, colorOfType, typeLabel, onOpen }: { next?: AgendaItem; today: string; weekItems: AgendaItem[]; colorOf: (item: AgendaItem) => string; colorOfType: (type: string) => string; typeLabel: (type: string) => string; onOpen: (item: AgendaItem, anchor: HTMLElement) => void }) {
  const types = minutesByType(weekItems);
  const total = totalMinutes(weekItems);
  const whole = total % 60 === 0;
  return (
    <AsidePanel big={whole ? total / 60 : durationLabel(total)} title={whole ? (total === 60 ? "hora marcada" : "horas marcadas") : "marcadas"} subtitle={`${plural(weekItems.length)} na semana`}>
      <Heading>Próximo</Heading>
      {next ? (
        <button type="button" onClick={(event) => onOpen(next, event.currentTarget)} className="w-full rounded-2xl border border-tan px-3.5 py-2.5 text-left transition hover:bg-tan/[0.08]">
          <span className="block text-[12px] font-semibold first-letter:uppercase" style={{ color: typeInk(colorOf(next)) }}>
            {next.dueDate === today ? "Hoje" : longDay(next.dueDate)} · {next.time}
          </span>
          <span className="block text-[15px] font-semibold leading-snug text-charcoal">{headline(next)}</span>
          <span className="block text-[12.5px] text-charcoal/70">{[next.type ? typeLabel(next.type) : "", peopleLabel(next)].filter(Boolean).join(" · ")}</span>
        </button>
      ) : (
        <p className="text-[13px] text-charcoal/65">Nenhum compromisso futuro.</p>
      )}
      <Heading>Na semana</Heading>
      {types.length ? (
        <ul>
          {types.map(({ type, minutes }) => (
            <li key={type || "sem"} className="flex items-center gap-2.5 border-t border-charcoal/[0.13] py-2.5 text-[13.5px] text-charcoal">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: colorOfType(type) }} aria-hidden />
              <span className="min-w-0 flex-1 truncate font-medium">{type ? typeLabel(type) : "Sem tipo"}</span>
              <span className="font-semibold tabular-nums">{durationLabel(minutes)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Nenhuma hora marcada.</Empty>
      )}
    </AsidePanel>
  );
}

/** Dia da equipe: horários livres de todos juntos e de cada pessoa. O clique já abre o compromisso no primeiro horário livre. */
export function FreeTimes({ date, columns, nameOf, onPick }: { date: string; columns: DayColumn[]; nameOf: (person: TaskPerson) => string; onPick: (minutes: number, personId: string, anchor: HTMLElement) => void }) {
  const people = columns.filter((column) => column.person);
  const open = people.filter((column) => !column.closed);
  const line = (title: string, items: AgendaItem[], id: string, person?: TaskPerson) => {
    const ranges = freeRanges(items, 0, undefined, 30);
    // Sugere o primeiro horário livre a partir das 8h (antes disso, só se não houver outro).
    const best = ranges.find((range) => range.end - Math.max(range.start, 480) >= 30);
    const start = best ? Math.max(best.start, 480) : ranges[0]?.start;
    return (
      <button key={id || "todos"} type="button" disabled={start === undefined} title={start === undefined ? undefined : "Marcar em um horário livre"} onClick={(event) => onPick(start!, id, event.currentTarget)} className="flex w-full items-center gap-2.5 border-t border-charcoal/[0.13] py-2.5 text-left transition enabled:hover:opacity-75">
        {person ? <EntityAvatar name={person.name} image={person.avatarUrl} size={32} /> : null}
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold leading-tight text-charcoal">{title}</span>
          <span className="block text-[12.5px] leading-snug tabular-nums text-charcoal/70">{freeLabel(ranges)}</span>
        </span>
      </button>
    );
  };
  return (
    <AsidePanel big={Number(date.slice(8))} title={weekdayName(date)} subtitle="Horários livres">
      {open.length > 1 ? line(open.length === people.length ? "Todos juntos" : "Todos com a agenda aberta", open.flatMap((column) => column.items), "") : null}
      {people.map((column) =>
        column.closed ? (
          <div key={column.id} className="flex items-center gap-2.5 border-t border-charcoal/[0.13] py-2.5">
            <EntityAvatar name={column.person!.name} image={column.person!.avatarUrl} size={32} />
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold leading-tight text-charcoal">{nameOf(column.person!)}</span>
              <ClosedTag className="!bg-transparent !p-0 !font-normal" />
            </span>
          </div>
        ) : (
          line(nameOf(column.person!), column.items, column.id, column.person)
        ),
      )}
    </AsidePanel>
  );
}
