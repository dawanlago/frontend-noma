import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type DragEvent } from "react";
import Link from "next/link";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { HiCheck, HiOutlineArrowsRightLeft, HiOutlineCalendarDays } from "react-icons/hi2";
import { AvatarStack, TaskIndicators, taskPeople } from "@/components/tasks/TaskBits";
import { TaskTypeBadge } from "@/components/tasks/TaskType";
import { BOARD_COLUMNS, boardColumnOf, boardMove, type BoardColumn } from "@/lib/activityBoard";
import { taskBoardHref } from "@/lib/tasks";
import type { Task } from "@/types";
import { formatDateOnly } from "@/utils/format";

interface ActivityBoardProps {
  tasks: Task[];
  today: string;
  onOpen: (task: Task) => void;
  /** Mover para outra coluna (conclui, reabre ou muda a data — ver boardMove). */
  onMove: (task: Task, target: BoardColumn) => void;
  /** Etiqueta "Alteração" (demandas nessa etiqueta vão para a coluna Alterações). */
  changeLabelId?: string;
}

export interface ActivityBoardHandle {
  /** Rola até a coluna (celular) e a destaca por um instante. */
  focusColumn: (column: BoardColumn) => void;
}

const DRAG_TYPE = "text/plain";
/** Concluídas: mostra as mais recentes, com "mostrar mais". */
const DONE_PAGE = 30;

function BoardCard({
  task,
  today,
  dragging,
  onOpen,
  onToggle,
  onMenu,
  onDragStart,
  onDragEnd,
}: {
  task: Task;
  today: string;
  dragging: boolean;
  onOpen: () => void;
  onToggle: () => void;
  onMenu: (anchor: HTMLElement) => void;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
}) {
  const late = !task.done && task.dueDate && task.dueDate < today;
  const people = taskPeople(task);
  return (
    <article
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget) onOpen();
      }}
      aria-label={task.title}
      className={`card group cursor-pointer p-3 transition hover:border-tan/30 ${dragging ? "opacity-40" : ""}`}
    >
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          aria-label={task.done ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
          onClick={(event) => {
            event.stopPropagation();
            onToggle();
          }}
          className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border transition ${task.done ? "border-sage bg-sage text-white" : "border-charcoal/25 bg-surface hover:border-tan"}`}
        >
          {task.done ? <HiCheck className="h-3 w-3" /> : null}
        </button>
        <p className={`min-w-0 flex-1 break-words text-[13.5px] font-medium leading-snug ${task.done ? "text-charcoal/45 line-through" : "text-charcoal"}`}>{task.title}</p>
        <button
          type="button"
          className="btn-ghost -mr-1 -mt-1 h-7 w-7 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
          aria-label={`Mover ${task.title}`}
          aria-haspopup="menu"
          onClick={(event) => {
            event.stopPropagation();
            onMenu(event.currentTarget);
          }}
        >
          <HiOutlineArrowsRightLeft className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 pl-[28px] text-xs">
        {task.dueDate ? (
          <span
            className={`inline-flex items-center gap-1 ${task.done ? "text-charcoal/45" : late ? "font-semibold text-burgundy" : task.dueDate === today ? "font-semibold text-gold" : "text-charcoal/55"}`}
          >
            <HiOutlineCalendarDays className="h-3.5 w-3.5" />
            {formatDateOnly(task.dueDate)}
            {task.time ? ` · ${task.time}` : ""}
          </span>
        ) : task.time ? (
          <span className="text-charcoal/55">{task.time}</span>
        ) : null}
        <TaskTypeBadge type={task.type} />
        <TaskIndicators task={task} />
        {task.adjustmentRounds ? (
          <span className={`font-semibold tabular-nums ${task.changeRequestOpen && !task.done ? "text-burgundy" : "text-charcoal/55"}`} title="Rodadas de ajuste">
            {task.adjustmentRounds} {task.adjustmentRounds === 1 ? "rodada" : "rodadas"}
          </span>
        ) : null}
      </div>
      {task.projectId || task.leadId || people.length ? (
        <div className="mt-2 flex items-center justify-between gap-2 pl-[28px]">
          <span className="min-w-0 truncate text-xs">
            {task.projectId ? (
              <Link href={taskBoardHref(task)} onClick={(event) => event.stopPropagation()} className="font-medium text-tan hover:underline">
                {task.projectName || "Projeto"}
              </Link>
            ) : task.leadId ? (
              <Link href={`/crm/${task.leadId}`} onClick={(event) => event.stopPropagation()} className="font-medium text-tan hover:underline">
                {task.leadName || "Negociação"}
              </Link>
            ) : null}
          </span>
          <AvatarStack people={people} max={3} size={20} />
        </div>
      ) : null}
    </article>
  );
}

/**
 * Quadro de Atividades: Atrasadas, Pendentes, Para hoje e Concluídas.
 * Arrastar entre colunas conclui/reabre ou muda a data; no celular as colunas deslizam (85vw) e cada cartão tem "Mover".
 */
const ActivityBoard = forwardRef<ActivityBoardHandle, ActivityBoardProps>(function ActivityBoard({ tasks, today, onOpen, onMove, changeLabelId }, ref) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [over, setOver] = useState<BoardColumn | null>(null);
  const [flash, setFlash] = useState<BoardColumn | null>(null);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; task: Task } | null>(null);
  const [doneLimit, setDoneLimit] = useState(DONE_PAGE);
  const [activeIndex, setActiveIndex] = useState(0);
  const areaRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  const columns = useMemo(() => {
    const map: Record<BoardColumn, Task[]> = { overdue: [], pending: [], today: [], changes: [], done: [] };
    for (const task of tasks) map[boardColumnOf(task, today, changeLabelId)].push(task);
    const byDate = (a: Task, b: Task) => `${a.dueDate || "9999"} ${a.time || "99:99"}`.localeCompare(`${b.dueDate || "9999"} ${b.time || "99:99"}`);
    map.overdue.sort(byDate);
    map.pending.sort(byDate);
    map.today.sort(byDate);
    map.changes.sort(byDate);
    map.done.sort((a, b) => String(b.doneAt || b.updatedAt).localeCompare(String(a.doneAt || a.updatedAt)));
    return map;
  }, [tasks, today, changeLabelId]);

  // Celular: a aba ativa acompanha a coluna visível.
  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const onScroll = () => {
      const children = Array.from(boardRef.current?.children || []) as HTMLElement[];
      const left = area.getBoundingClientRect().left;
      let best = 0;
      let bestDistance = Infinity;
      children.forEach((child, index) => {
        const distance = Math.abs(child.getBoundingClientRect().left - left);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = index;
        }
      });
      setActiveIndex(best);
    };
    area.addEventListener("scroll", onScroll, { passive: true });
    return () => area.removeEventListener("scroll", onScroll);
  }, []);

  function jumpTo(index: number) {
    const column = boardRef.current?.children[index] as HTMLElement | undefined;
    const area = areaRef.current;
    if (!column || !area) return;
    setActiveIndex(index);
    area.scrollTo({ left: column.offsetLeft - (boardRef.current?.offsetLeft || 0), behavior: "smooth" });
  }

  useImperativeHandle(ref, () => ({
    focusColumn: (column) => {
      jumpTo(BOARD_COLUMNS.findIndex((item) => item.key === column));
      setFlash(column);
      window.setTimeout(() => setFlash((current) => (current === column ? null : current)), 900);
    },
  }));

  function reset() {
    setDraggingId(null);
    setOver(null);
  }

  function drop(event: DragEvent<HTMLElement>, target: BoardColumn) {
    event.preventDefault();
    const id = event.dataTransfer.getData(DRAG_TYPE) || draggingId;
    const task = tasks.find((item) => item._id === id);
    reset();
    if (task && boardColumnOf(task, today, changeLabelId) !== target) onMove(task, target);
  }

  const dragged = draggingId ? tasks.find((item) => item._id === draggingId) : null;

  return (
    <>
      <div role="tablist" aria-label="Colunas" className="mb-2 flex gap-1.5 overflow-x-auto [scrollbar-width:none] sm:hidden [&::-webkit-scrollbar]:hidden">
        {BOARD_COLUMNS.map((column, index) => (
          <button key={column.key} type="button" role="tab" aria-selected={index === activeIndex} className="pill !px-3 !py-1 !text-[12.5px]" onClick={() => jumpTo(index)}>
            {column.label}
            <span className="tabular-nums opacity-60">{columns[column.key].length}</span>
          </button>
        ))}
      </div>
      <div ref={areaRef} className="-mx-3 snap-x snap-mandatory overflow-x-auto scroll-px-3 px-3 pb-3 [scrollbar-width:none] sm:mx-0 sm:snap-none sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
        <div ref={boardRef} className="flex gap-2 sm:grid sm:grid-cols-2 sm:gap-3 xl:grid-cols-5">
          {BOARD_COLUMNS.map((column) => {
            const list = columns[column.key];
            const shown = column.key === "done" ? list.slice(0, doneLimit) : list;
            // Atrasadas só recebe concluídas com data passada (reabrir).
            const accepts = !dragged || boardMove(dragged, column.key, today, changeLabelId) !== null || boardColumnOf(dragged, today, changeLabelId) === column.key;
            const isOver = over === column.key && draggingId !== null && accepts;
            return (
              <section
                key={column.key}
                aria-label={column.label}
                onDragOver={(event) => {
                  if (!accepts) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  if (over !== column.key) setOver(column.key);
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null);
                }}
                onDrop={(event) => drop(event, column.key)}
                className={`flex w-[85vw] min-w-[85vw] shrink-0 snap-start flex-col rounded-3xl border p-1.5 transition duration-150 sm:w-auto sm:min-w-0 ${
                  isOver || flash === column.key ? "border-tan/60 bg-tan/[0.06] ring-2 ring-tan/15" : "border-transparent bg-charcoal/[0.025]"
                } ${draggingId && !accepts ? "opacity-50" : ""}`}
              >
                <header className="mb-2 flex items-center justify-between gap-2 px-1.5 pt-1">
                  <h2 className={`truncate text-sm font-semibold ${column.tone}`}>{column.label}</h2>
                  <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-charcoal/[0.1] px-1.5 text-[11px] font-semibold tabular-nums text-charcoal/75">
                    {list.length}
                  </span>
                </header>
                <div className="flex min-h-[140px] flex-1 flex-col gap-2">
                  {shown.map((task) => (
                    <BoardCard
                      key={task._id}
                      task={task}
                      today={today}
                      dragging={draggingId === task._id}
                      onOpen={() => onOpen(task)}
                      onToggle={() => onMove(task, task.done ? (task.dueDate && task.dueDate < today ? "overdue" : task.dueDate === today ? "today" : "pending") : "done")}
                      onMenu={(anchor) => setMenu({ anchor, task })}
                      onDragStart={(event) => {
                        event.dataTransfer.setData(DRAG_TYPE, task._id);
                        event.dataTransfer.effectAllowed = "move";
                        setDraggingId(task._id);
                      }}
                      onDragEnd={reset}
                    />
                  ))}
                  {list.length > shown.length ? (
                    <button type="button" className="btn-ghost w-full text-xs" onClick={() => setDoneLimit((value) => value + DONE_PAGE)}>
                      Mostrar mais ({list.length - shown.length})
                    </button>
                  ) : null}
                  {list.length === 0 ? (
                    <div
                      className={`flex flex-1 items-center justify-center rounded-2xl border border-dashed px-3 py-6 text-center text-xs ${
                        isOver ? "border-tan/50 text-tan" : "border-charcoal/15 text-charcoal/50"
                      }`}
                    >
                      {column.key === "overdue" ? "Nada atrasado" : column.key === "changes" ? "Nenhuma demanda em alteração" : column.key === "done" ? "Arraste aqui para concluir" : "Arraste uma atividade para cá"}
                    </div>
                  ) : null}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      <Menu anchorEl={menu?.anchor} open={Boolean(menu)} onClose={() => setMenu(null)} slotProps={{ paper: { sx: { minWidth: 180 } } }}>
        <li className="px-4 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-charcoal/45">Mover para</li>
        {BOARD_COLUMNS.filter((column) => menu && boardMove(menu.task, column.key, today, changeLabelId) !== null).map((column) => (
          <MenuItem
            key={column.key}
            sx={{ fontSize: 13 }}
            onClick={() => {
              if (menu) onMove(menu.task, column.key);
              setMenu(null);
            }}
          >
            {column.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
});

export default ActivityBoard;
