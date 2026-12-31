import { useEffect, useMemo, useRef, useState } from "react";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { HiCheck, HiOutlineArchiveBox, HiOutlineEllipsisHorizontal, HiOutlinePlus } from "react-icons/hi2";
import { BoardColumn as Column, BoardScroller, DropList, EmptyColumn, boardCardClass, columnMax, useBoardDrag, useFillHeight } from "@/components/projects/BoardKit";
import { AvatarStack, TaskMeta, taskPeople } from "@/components/tasks/TaskBits";
import { BOARD_COLUMNS, boardColumnOf, boardMove, type BoardColumn } from "@/lib/activityBoard";
import type { Task } from "@/types";

interface ActivityBoardProps {
  tasks: Task[];
  today: string;
  onOpen: (task: Task) => void;
  /** Mover para outra coluna (conclui, reabre ou muda a data — ver boardMove). */
  onMove: (task: Task, target: BoardColumn) => void;
  /** Arquiva atividades concluídas. */
  onArchive: (tasks: Task[]) => void;
  /** "Adicionar atividade" no pé da coluna. */
  onCreate: (dueDate: string) => void;
  /** Etiqueta "Alteração" (demandas nessa etiqueta vão para a coluna Alterações). */
  changeLabelId?: string;
}

/** Concluídas: mostra as mais recentes, com "mostrar mais". */
const DONE_PAGE = 30;

const EMPTY: Record<BoardColumn, string> = {
  overdue: "Nada atrasado",
  pending: "Arraste uma atividade para cá",
  today: "Arraste uma atividade para cá",
  changes: "Nenhuma demanda em alteração",
  done: "Arraste aqui para concluir",
};

/** Para onde volta uma concluída reaberta pelo quadradinho. */
function reopenColumn(task: Task, today: string): BoardColumn {
  if (task.dueDate && task.dueDate < today) return "overdue";
  return task.dueDate === today ? "today" : "pending";
}

/**
 * Quadro de Atividades no formato dos outros quadros (Trello): cinco colunas fixas que ocupam a tela até
 * embaixo e rolam por dentro. Arrastar (mouse, toque longo ou Alt + setas) conclui, reabre ou muda a data.
 */
export default function ActivityBoard({ tasks, today, onOpen, onMove, onArchive, onCreate, changeLabelId }: ActivityBoardProps) {
  const [menu, setMenu] = useState<{ anchor: HTMLElement; task: Task } | null>(null);
  const [doneLimit, setDoneLimit] = useState(DONE_PAGE);
  const [activeIndex, setActiveIndex] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // 62 = margens do layout embaixo do quadro: a página não rola, só as colunas.
  const height = useFillHeight(wrapRef, [], { bottom: 62 });

  const columns = useMemo(() => {
    const map: Record<BoardColumn, Task[]> = { overdue: [], pending: [], today: [], changes: [], done: [] };
    for (const task of tasks) map[boardColumnOf(task, today, changeLabelId)].push(task);
    const byDate = (a: Task, b: Task) => `${a.dueDate || "9999"} ${a.time || "99:99"}`.localeCompare(`${b.dueDate || "9999"} ${b.time || "99:99"}`);
    for (const key of ["overdue", "pending", "today", "changes"] as const) map[key].sort(byDate);
    map.done.sort((a, b) => String(b.doneAt || b.updatedAt).localeCompare(String(a.doneAt || a.updatedAt)));
    return map;
  }, [tasks, today, changeLabelId]);

  const find = (id: string) => tasks.find((task) => task._id === id);
  const { store, cardProps } = useBoardDrag({
    rootRef,
    canDrop: (id, from, to) => {
      const task = find(id);
      return from !== to && Boolean(task && boardMove(task, to as BoardColumn, today, changeLabelId));
    },
    onDrop: ({ id, from, to }) => {
      const task = find(id);
      if (task && from !== to) onMove(task, to as BoardColumn);
    },
  });

  // Celular: a aba ativa acompanha a coluna visível.
  useEffect(() => {
    const area = rootRef.current;
    if (!area) return;
    const onScroll = () => {
      const left = area.getBoundingClientRect().left;
      const distances = ([...area.children] as HTMLElement[]).map((child) => Math.abs(child.getBoundingClientRect().left - left));
      setActiveIndex(distances.indexOf(Math.min(...distances)));
    };
    area.addEventListener("scroll", onScroll, { passive: true });
    return () => area.removeEventListener("scroll", onScroll);
  }, []);

  function jumpTo(index: number) {
    setActiveIndex(index);
    rootRef.current?.children[index]?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
  }

  function renderCard(task: Task, column: BoardColumn) {
    const drag = cardProps(task._id, column);
    return (
      <article
        key={task._id}
        {...drag}
        tabIndex={0}
        aria-label={task.title}
        onClick={() => onOpen(task)}
        onKeyDown={(event) => {
          drag.onKeyDown(event);
          if (!event.defaultPrevented && event.key === "Enter" && event.target === event.currentTarget) onOpen(task);
        }}
        className={boardCardClass({ extra: "group" })}
      >
        <div className="flex items-start gap-2">
          <button
            type="button"
            aria-label={task.done ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
            onClick={(event) => {
              event.stopPropagation();
              onMove(task, task.done ? reopenColumn(task, today) : "done");
            }}
            className={`mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border transition ${task.done ? "border-sage bg-sage text-white" : "border-charcoal/25 hover:border-tan"}`}
          >
            {task.done ? <HiCheck className="h-3 w-3" /> : null}
          </button>
          <p className={`min-w-0 flex-1 break-words text-[13px] font-medium leading-snug ${task.done ? "text-charcoal/45 line-through" : "text-charcoal"}`}>{task.title}</p>
          <button
            type="button"
            className="btn-ghost -mr-1.5 -mt-1 !h-7 !w-7 shrink-0 text-charcoal/55 sm:opacity-0 sm:focus:opacity-100 sm:group-hover:opacity-100 [@media(hover:none)]:opacity-100"
            aria-label={`Mais ações: ${task.title}`}
            aria-haspopup="menu"
            onClick={(event) => {
              event.stopPropagation();
              setMenu({ anchor: event.currentTarget, task });
            }}
          >
            <HiOutlineEllipsisHorizontal className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-2 flex items-end justify-between gap-2 pl-[26px]">
          <TaskMeta task={task} today={today} />
          <AvatarStack people={taskPeople(task)} max={2} size={20} />
        </div>
      </article>
    );
  }

  return (
    <>
      <div role="tablist" aria-label="Colunas" className="mb-2 flex gap-1.5 overflow-x-auto [scrollbar-width:none] sm:hidden [&::-webkit-scrollbar]:hidden">
        {BOARD_COLUMNS.map((column, index) => (
          <button key={column.key} type="button" role="tab" aria-selected={index === activeIndex} className="pill shrink-0 !px-3 !py-1 !text-[12.5px]" onClick={() => jumpTo(index)}>
            {column.label}
            <span className="tabular-nums opacity-60">{columns[column.key].length}</span>
          </button>
        ))}
      </div>
      <div ref={wrapRef}>
        <BoardScroller ref={rootRef} store={store} height={height}>
          {BOARD_COLUMNS.map((column) => {
            const list = columns[column.key];
            const shown = column.key === "done" ? list.slice(0, doneLimit) : list;
            return (
              <Column
                key={column.key}
                id={column.key}
                label={column.label}
                title={
                  <span className="flex items-center gap-2">
                    <span className={`h-2 w-2 shrink-0 rounded-full bg-current ${column.tone}`} aria-hidden />
                    <span className="truncate">{column.label}</span>
                  </span>
                }
                count={list.length}
                store={store}
                maxHeight={columnMax(height)}
                fill
                headerExtra={
                  column.key === "done" && list.length ? (
                    <button type="button" className="btn-ghost !h-7 !w-7" aria-label="Arquivar todas as concluídas" title="Arquivar todas as concluídas" onClick={() => onArchive(list)}>
                      <HiOutlineArchiveBox className="h-4 w-4" />
                    </button>
                  ) : null
                }
                footer={
                  column.key === "pending" || column.key === "today" ? (
                    <button
                      type="button"
                      className="flex w-full items-center gap-1.5 rounded-xl px-2 py-2 text-[12.5px] font-medium text-charcoal/60 transition hover:bg-charcoal/[0.05] hover:text-charcoal"
                      onClick={() => onCreate(column.key === "today" ? today : "")}
                    >
                      <HiOutlinePlus className="h-4 w-4" /> Adicionar atividade
                    </button>
                  ) : null
                }
              >
                <DropList items={shown} colId={column.key} store={store} getId={(task) => task._id} render={(task) => renderCard(task, column.key)} empty={<EmptyColumn>{EMPTY[column.key]}</EmptyColumn>} />
                {list.length > shown.length ? (
                  <button type="button" className="shrink-0 py-1.5 text-xs font-semibold text-tan hover:underline" onClick={() => setDoneLimit((value) => value + DONE_PAGE)}>
                    Mostrar mais ({list.length - shown.length})
                  </button>
                ) : null}
              </Column>
            );
          })}
        </BoardScroller>
      </div>
      <Menu anchorEl={menu?.anchor} open={Boolean(menu)} onClose={() => setMenu(null)} slotProps={{ paper: { sx: { minWidth: 180 } } }}>
        {menu?.task.done ? (
          <MenuItem
            sx={{ fontSize: 13 }}
            onClick={() => {
              onArchive([menu.task]);
              setMenu(null);
            }}
          >
            <HiOutlineArchiveBox className="mr-2 h-4 w-4" /> Arquivar
          </MenuItem>
        ) : null}
        <li className="px-4 pb-1 pt-1.5 text-[11px] font-semibold text-charcoal/45" role="presentation">
          Mover para
        </li>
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
}
