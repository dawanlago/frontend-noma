import { useMemo, useRef, useState } from "react";
import { HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlinePlus } from "react-icons/hi2";
import { DragAware, useBoardDrag } from "@/components/projects/BoardKit";
import { dayShort, dayTitle, monthGrid, monthTitle, shiftAnchor } from "@/lib/planner";
import type { Task } from "@/types";

const SHOWN = 3;

function tone(task: Task, today: string) {
  if (task.done) return "bg-charcoal/[0.05] text-charcoal/50 line-through";
  return task.dueDate && task.dueDate < today ? "bg-burgundy/10 text-burgundy" : "bg-tan/[0.12] text-charcoal";
}

/** Atividades no mês: clicar no dia cria, clicar na atividade abre e arrastar muda a data. */
export default function ActivityCalendar({
  tasks,
  today,
  onOpen,
  onCreate,
  onMove,
}: {
  tasks: Task[];
  today: string;
  onOpen: (task: Task) => void;
  onCreate: (dueDate: string) => void;
  onMove: (task: Task, dueDate: string) => void;
}) {
  const [anchor, setAnchor] = useState(today);
  const [selected, setSelected] = useState(today);
  const root = useRef<HTMLDivElement>(null);
  const days = useMemo(() => monthGrid(anchor), [anchor]);
  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of tasks) if (task.dueDate) map.set(task.dueDate, [...(map.get(task.dueDate) || []), task]);
    // Pendentes primeiro.
    map.forEach((list) => list.sort((a, b) => Number(a.done) - Number(b.done)));
    return map;
  }, [tasks]);
  const undated = tasks.filter((task) => !task.dueDate && !task.done).length;

  const { store, cardProps } = useBoardDrag({
    rootRef: root,
    canDrop: (_id, from, to) => from !== to,
    onDrop: ({ id, to }) => {
      const task = tasks.find((item) => item._id === id);
      if (task) onMove(task, to);
    },
  });

  function go(direction: 1 | -1) {
    const next = shiftAnchor(anchor, "mes", direction);
    setAnchor(next);
    setSelected(next.slice(0, 7) === today.slice(0, 7) ? today : next);
  }

  const chosen = byDay.get(selected) || [];
  const title = dayTitle(selected);

  return (
    <section className="card p-3 sm:p-5" aria-label="Calendário de atividades">
      <header className="mb-3 flex items-center gap-1.5">
        <h2 className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-tight text-charcoal">{monthTitle(anchor)}</h2>
        <button type="button" className="btn-ghost" aria-label="Mês anterior" onClick={() => go(-1)}>
          <HiOutlineChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          className="btn-secondary px-3 py-1.5 text-xs"
          onClick={() => {
            setAnchor(today);
            setSelected(today);
          }}
        >
          Hoje
        </button>
        <button type="button" className="btn-ghost" aria-label="Próximo mês" onClick={() => go(1)}>
          <HiOutlineChevronRight className="h-5 w-5" />
        </button>
      </header>

      <div ref={root} className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {days.slice(0, 7).map((day) => (
          <span key={day} className="pb-1 text-center text-[11px] font-semibold text-charcoal/50">
            {dayShort(day).weekday}
          </span>
        ))}
        {days.map((day) => {
          const list = byDay.get(day) || [];
          const outside = day.slice(0, 7) !== anchor.slice(0, 7);
          return (
            <DragAware key={day} store={store} col={day}>
              {({ isOver }) => (
                <div
                  data-drop-col={day}
                  onClick={(event) => {
                    setSelected(day);
                    // No celular o toque só escolhe o dia: a lista aparece embaixo.
                    if (window.innerWidth >= 768 && !(event.target as HTMLElement).closest("[data-drag-id], button")) onCreate(day);
                  }}
                  className={`group min-h-[52px] min-w-0 cursor-pointer rounded-xl border p-1 transition md:min-h-[118px] md:p-1.5 ${
                    isOver ? "border-gold/70 bg-gold/10" : selected === day ? "border-tan/50 md:border-charcoal/[0.07]" : "border-charcoal/[0.07] hover:border-charcoal/20"
                  } ${outside ? "opacity-45" : ""}`}
                >
                  <div className="flex items-center justify-center md:justify-between">
                    <button
                      type="button"
                      aria-label={`${dayTitle(day).text}: ${list.length} ${list.length === 1 ? "atividade" : "atividades"}`}
                      className={`flex h-6 min-w-6 items-center justify-center rounded-full text-[12px] tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-tan ${day === today ? "bg-tan font-semibold text-on-accent" : "text-charcoal"}`}
                      onClick={() => setSelected(day)}
                    >
                      {dayShort(day).day}
                    </button>
                    <button type="button" aria-label={`Nova atividade em ${dayTitle(day).text}`} className="hidden h-6 w-6 items-center justify-center rounded-full text-charcoal/60 opacity-0 transition hover:bg-charcoal/[0.08] focus:opacity-100 group-hover:opacity-100 md:flex" onClick={() => onCreate(day)}>
                      <HiOutlinePlus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {list.length ? (
                    <span className="mt-1 flex justify-center gap-0.5 md:hidden" aria-hidden>
                      {list.slice(0, 3).map((task) => (
                        <span key={task._id} className={`h-1.5 w-1.5 rounded-full ${task.done ? "bg-charcoal/25" : day < today ? "bg-burgundy" : "bg-tan"}`} />
                      ))}
                    </span>
                  ) : null}
                  <div className="mt-1 hidden space-y-1 md:block">
                    {list.slice(0, SHOWN).map((task) => (
                      <div
                        key={task._id}
                        role="button"
                        tabIndex={0}
                        title={task.title}
                        {...cardProps(task._id, day)}
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpen(task);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") onOpen(task);
                        }}
                        className={`cursor-pointer select-none truncate rounded-md px-1.5 py-1 text-[11.5px] font-medium leading-tight hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-tan ${tone(task, today)}`}
                      >
                        {task.title}
                      </div>
                    ))}
                    {list.length > SHOWN ? (
                      <button type="button" className="px-1.5 text-[11px] font-semibold text-tan hover:underline" onClick={() => setSelected(day)}>
                        +{list.length - SHOWN} no dia
                      </button>
                    ) : null}
                  </div>
                </div>
              )}
            </DragAware>
          );
        })}
      </div>

      <div className={`mt-4 border-t border-charcoal/[0.08] pt-4 ${chosen.length > SHOWN ? "" : "md:hidden"}`}>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-[14px] font-semibold text-charcoal">
            {title.prefix ? `${title.prefix} · ` : ""}
            {title.text}
          </h3>
          <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => onCreate(selected)}>
            <HiOutlinePlus className="h-4 w-4" /> Atividade
          </button>
        </div>
        {chosen.length ? (
          <ul className="space-y-1.5">
            {chosen.map((task) => (
              <li key={task._id}>
                <button type="button" className={`w-full rounded-xl px-3 py-2.5 text-left text-[13.5px] font-medium ${tone(task, today)}`} onClick={() => onOpen(task)}>
                  {task.title}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-charcoal/55">Nada marcado neste dia.</p>
        )}
      </div>
      {undated ? <p className="mt-3 text-[12.5px] text-charcoal/55">{undated === 1 ? "1 atividade pendente sem data não aparece" : `${undated} atividades pendentes sem data não aparecem`} no calendário.</p> : null}
    </section>
  );
}
