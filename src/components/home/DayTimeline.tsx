import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { HiOutlineCalendarDays, HiOutlineChevronLeft, HiOutlineChevronRight } from "react-icons/hi2";
import type { Task } from "@/types";

const START_HOUR = 7;
const END_HOUR = 20;
const HOUR_HEIGHT = 56;
const MIN_MINUTES = 40;

export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function shiftDate(value: string, days: number) {
  const [y, m, d] = value.split("-").map(Number);
  return localDate(new Date(y, m - 1, d + days));
}

function minutesOf(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + (m || 0);
}

function dayLabel(value: string) {
  const [y, m, d] = value.split("-").map(Number);
  const text = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" }).format(new Date(y, m - 1, d));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function taskHref(task: Task) {
  return task.leadId && !task.orgName ? `/crm/${task.leadId}` : "/agenda";
}

interface Placed {
  task: Task;
  top: number;
  height: number;
  lane: number;
}

/** Compromissos com hora em faixas: quem se sobrepõe vai para a faixa ao lado (até 3). */
function place(tasks: Task[]): Placed[] {
  const lanesEnd: number[] = [];
  return tasks.map((task) => {
    const start = Math.max(minutesOf(task.time), START_HOUR * 60);
    const end = start + Math.max(task.duration || 0, MIN_MINUTES);
    let lane = lanesEnd.findIndex((laneEnd) => laneEnd <= start);
    if (lane === -1) lane = Math.min(lanesEnd.length, 2);
    lanesEnd[lane] = end;
    return {
      task,
      top: ((start - START_HOUR * 60) / 60) * HOUR_HEIGHT,
      height: ((end - start) / 60) * HOUR_HEIGHT - 6,
      lane,
    };
  });
}

interface DayTimelineProps {
  date: string;
  onDateChange: (date: string) => void;
  tasks: Task[];
  loading?: boolean;
}

/** "Prioridades do dia": o dia em linha do tempo, com os compromissos posicionados pelo horário. */
export default function DayTimeline({ date, onDateChange, tasks, loading }: DayTimelineProps) {
  const today = localDate();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const timed = useMemo(
    () => place(tasks.filter((task) => task.time && minutesOf(task.time) < END_HOUR * 60).sort((a, b) => a.time.localeCompare(b.time))),
    [tasks],
  );
  const untimed = tasks.filter((task) => !task.time || minutesOf(task.time) >= END_HOUR * 60);
  const lanes = Math.max(1, ...timed.map((item) => item.lane + 1));
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const showNow = date === today && nowMinutes >= START_HOUR * 60 && nowMinutes <= END_HOUR * 60;
  const hours = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, index) => START_HOUR + index);

  return (
    <section aria-label="Prioridades do dia">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-semibold tracking-tight text-charcoal">Prioridades do dia</h2>
          <p className="text-[12.5px] text-charcoal/50">{dayLabel(date)}</p>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" className="btn-ghost h-8 w-8" aria-label="Dia anterior" onClick={() => onDateChange(shiftDate(date, -1))}>
            <HiOutlineChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            className={`rounded-lg px-2.5 py-1 text-[12.5px] font-semibold transition ${date === today ? "bg-beige text-charcoal" : "text-charcoal/60 hover:bg-beige"}`}
            onClick={() => onDateChange(today)}
          >
            Hoje
          </button>
          <button type="button" className="btn-ghost h-8 w-8" aria-label="Próximo dia" onClick={() => onDateChange(shiftDate(date, 1))}>
            <HiOutlineChevronRight className="h-4 w-4" />
          </button>
          <Link href="/agenda" className="btn-ghost h-8 w-8" aria-label="Abrir a agenda" title="Abrir a agenda">
            <HiOutlineCalendarDays className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {untimed.length ? (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {untimed.map((task) => (
            <Link
              key={task._id}
              href={taskHref(task)}
              className={`inline-flex max-w-full items-center gap-1.5 rounded-full border border-charcoal/[0.08] bg-surface px-2.5 py-1 text-[12px] font-medium transition hover:border-tan/40 ${task.done ? "text-charcoal/40 line-through" : "text-charcoal/75"}`}
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-tan" aria-hidden />
              <span className="truncate">{task.title}</span>
            </Link>
          ))}
        </div>
      ) : null}

      <div className="relative" style={{ height: (END_HOUR - START_HOUR) * HOUR_HEIGHT + 8 }}>
        {hours.map((hour, index) => (
          // Linha de altura zero: o rótulo e o traço ficam centrados exatamente na marca da hora.
          <div key={hour} className="absolute inset-x-0 flex h-0 items-center gap-3" style={{ top: index * HOUR_HEIGHT }}>
            <span className="w-10 shrink-0 text-right text-[11px] leading-none tabular-nums text-charcoal/35">{String(hour).padStart(2, "0")}:00</span>
            <span className="h-px flex-1 bg-charcoal/[0.06]" />
          </div>
        ))}

        {showNow ? (
          <div
            className="pointer-events-none absolute left-[52px] right-0 z-10 flex items-center"
            style={{ top: ((nowMinutes - START_HOUR * 60) / 60) * HOUR_HEIGHT }}
            aria-hidden
          >
            <span className="-ml-1 h-2 w-2 rounded-full bg-tan" />
            <span className="h-px flex-1 bg-tan/60" />
          </div>
        ) : null}

        <div className="absolute bottom-0 left-[60px] right-0 top-0">
          {timed.map(({ task, top, height, lane }) => (
            <Link
              key={task._id}
              href={taskHref(task)}
              className={`absolute overflow-hidden rounded-xl border px-3 py-2 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lift ${task.done ? "border-charcoal/[0.06] bg-beige/60 opacity-60" : "border-charcoal/[0.08] bg-surface"}`}
              style={{
                top,
                height: Math.max(height, 44),
                left: `calc(${(lane * 100) / lanes}% + ${lane ? 4 : 0}px)`,
                width: `calc(${100 / lanes}% - ${lanes > 1 ? 4 : 0}px)`,
                maxWidth: lanes === 1 ? 360 : undefined,
              }}
            >
              <p className="truncate text-[11px] font-semibold text-tan">
                {task.leadName || task.orgName || "Compromisso"} <span className="font-medium text-charcoal/45">· {task.time}</span>
              </p>
              <p className={`truncate text-[13px] font-semibold text-charcoal ${task.done ? "line-through" : ""}`}>{task.title}</p>
              {height > 60 && task.ownerName ? <p className="truncate text-[11px] text-charcoal/45">{task.ownerName}</p> : null}
            </Link>
          ))}
        </div>

        {!loading && !tasks.length ? (
          <p className="absolute inset-x-0 top-1/3 text-center text-[13px] text-charcoal/40">Nenhum compromisso neste dia.</p>
        ) : null}
      </div>
    </section>
  );
}
