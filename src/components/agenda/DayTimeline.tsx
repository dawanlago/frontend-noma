import { useEffect, useMemo, useRef, useState } from "react";
import type { Task } from "@/types";

const START_HOUR = 6;
const END_HOUR = 23;
const HOUR_HEIGHT = 56;
const MIN_MINUTES = 40;
/** Horário que aparece no topo ao abrir o dia (o resto fica a um rolar de distância). */
const SCROLL_TO_HOUR = 7;

export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function shiftDate(value: string, days: number) {
  const [y, m, d] = value.split("-").map(Number);
  return localDate(new Date(y, m - 1, d + days));
}

function minutesOf(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + (m || 0);
}

function timeOf(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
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
  tasks: Task[];
  loading?: boolean;
  /** Tom do compromisso (o mesmo do status usado no mês). */
  toneOf?: (task: Task) => string;
  onSelect: (task: Task) => void;
  /** Clique num horário vazio: marca um compromisso naquele horário. */
  onCreateAt?: (time: string) => void;
}

/** Visão "Dia" da agenda: linha do tempo com os compromissos posicionados pelo horário. */
export default function DayTimeline({ date, tasks, loading, toneOf, onSelect, onCreateAt }: DayTimelineProps) {
  const today = localDate();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const showNow = date === today && nowMinutes >= START_HOUR * 60 && nowMinutes <= END_HOUR * 60;

  // Ao abrir o dia, rola até o primeiro compromisso (ou o começo do expediente; hoje, no máximo até agora).
  const firstTime = tasks.reduce((first, task) => (task.time && (!first || task.time < first) ? task.time : first), "");
  useEffect(() => {
    const base = date === today ? nowMinutes / 60 - 1 : SCROLL_TO_HOUR;
    const target = Math.max(firstTime ? Math.min(base, minutesOf(firstTime) / 60 - 0.5) : base, START_HOUR);
    scrollRef.current?.scrollTo({ top: (target - START_HOUR) * HOUR_HEIGHT });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, firstTime]);

  const timed = useMemo(
    () => place(tasks.filter((task) => task.time && minutesOf(task.time) < END_HOUR * 60).sort((a, b) => a.time.localeCompare(b.time))),
    [tasks],
  );
  const untimed = tasks.filter((task) => !task.time || minutesOf(task.time) >= END_HOUR * 60);
  const lanes = Math.max(1, ...timed.map((item) => item.lane + 1));
  const hours = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, index) => START_HOUR + index);

  function handleSlotClick(event: React.MouseEvent<HTMLDivElement>) {
    if (!onCreateAt || event.target !== event.currentTarget) return;
    const offset = event.clientY - event.currentTarget.getBoundingClientRect().top;
    // Arredonda para a meia hora mais próxima abaixo do clique.
    const minutes = START_HOUR * 60 + Math.floor(((offset / HOUR_HEIGHT) * 60) / 30) * 30;
    onCreateAt(timeOf(Math.min(Math.max(minutes, START_HOUR * 60), END_HOUR * 60 - 30)));
  }

  return (
    <div>
      {untimed.length ? (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-charcoal/45">Sem horário:</span>
          {untimed.map((task) => (
            <button
              key={task._id}
              type="button"
              onClick={() => onSelect(task)}
              className={`inline-flex max-w-full items-center gap-1.5 rounded-full border border-charcoal/[0.08] bg-surface px-2.5 py-1 text-[12px] font-medium transition hover:border-tan/40 ${task.done ? "text-charcoal/40 line-through" : "text-charcoal/75"}`}
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-tan" aria-hidden />
              <span className="truncate">{task.title}</span>
              {task.orgName ? <span className="shrink-0 text-[11px] text-charcoal/40">· {task.orgName}</span> : null}
            </button>
          ))}
        </div>
      ) : null}

      <div ref={scrollRef} className="noma-scroll relative max-h-[calc(100vh-280px)] min-h-[420px] overflow-y-auto pr-1 pt-2">
        <div className="relative" style={{ height: (END_HOUR - START_HOUR) * HOUR_HEIGHT + 8 }}>
          {hours.map((hour, index) => (
            // Linha de altura zero: o rótulo e o traço ficam centrados exatamente na marca da hora.
            <div key={hour} className="pointer-events-none absolute inset-x-0 flex h-0 items-center gap-3" style={{ top: index * HOUR_HEIGHT }}>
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

          <div
            className={`absolute bottom-0 left-[60px] right-0 top-0 ${onCreateAt ? "cursor-copy" : ""}`}
            onClick={handleSlotClick}
            title={onCreateAt ? "Clique num horário vazio para marcar um compromisso" : undefined}
          >
            {timed.map(({ task, top, height, lane }) => (
              <button
                key={task._id}
                type="button"
                onClick={() => onSelect(task)}
                className={`absolute cursor-pointer overflow-hidden rounded-xl border px-3 py-2 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-lift ${task.done ? "border-charcoal/[0.06] bg-beige/60 opacity-60" : "border-charcoal/[0.08] bg-surface"}`}
                style={{
                  top,
                  height: Math.max(height, 44),
                  left: `calc(${(lane * 100) / lanes}% + ${lane ? 4 : 0}px)`,
                  width: `calc(${100 / lanes}% - ${lanes > 1 ? 4 : 0}px)`,
                  maxWidth: lanes === 1 ? 420 : undefined,
                }}
              >
                <p className="flex items-center gap-1.5 truncate text-[11px] font-semibold text-tan">
                  {toneOf ? <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${toneOf(task)}`} aria-hidden /> : null}
                  <span className="truncate">
                    {task.orgName || task.leadName || "Compromisso"} <span className="font-medium text-charcoal/45">· {task.time}</span>
                  </span>
                </p>
                <p className={`truncate text-[13px] font-semibold text-charcoal ${task.done ? "line-through" : ""}`}>{task.title}</p>
                {height > 60 && task.ownerName && !task.orgName ? <p className="truncate text-[11px] text-charcoal/45">{task.ownerName}</p> : null}
              </button>
            ))}
          </div>

          {!loading && !tasks.length ? (
            <p className="pointer-events-none absolute inset-x-0 top-[140px] text-center text-[13px] text-charcoal/40">
              Nenhum compromisso neste dia.{onCreateAt ? " Clique num horário para marcar." : ""}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
