import { useCallback, useEffect, useState, type RefObject } from "react";
import dynamic from "next/dynamic";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { HiOutlineArrowRight, HiOutlineInbox, HiOutlinePlus, HiOutlineXMark } from "react-icons/hi2";
import BoardPicker from "@/components/projects/BoardPicker";
import { boardCardClass, useBoardDrag } from "@/components/projects/BoardKit";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import { onTaskChange } from "@/lib/taskSync";
import { tasksApi } from "@/lib/tasks";
import type { Task } from "@/types";
import { formatDateOnly, todayISO } from "@/utils/format";

const TaskDetailModal = dynamic(() => import("@/components/tasks/TaskDetailModal"), { ssr: false });

const COLUMN = "caixa-de-entrada";

/**
 * Caixa de entrada: as atividades em aberto da pessoa que ainda não estão em nenhum quadro. Anota
 * rápido e depois arrasta para uma etapa (ou usa "Enviar para…").
 */
export default function InboxPanel({
  projectId = "",
  phases = [],
  height,
  wide,
  rootRef,
  onOver,
  onMoved,
  onClose,
}: {
  projectId?: string;
  phases?: { _id: string; name: string }[];
  height?: number;
  wide: boolean;
  /** Área com o painel e o quadro (para arrastar daqui até as colunas). */
  rootRef: RefObject<HTMLElement>;
  /** Coluna do quadro sob o cartão arrastado. */
  onOver?: (over: { col: string; index: number } | null) => void;
  /** Atividade enviada para este quadro. */
  onMoved?: () => void;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [menu, setMenu] = useState<{ task: Task; el: HTMLElement } | null>(null);
  const [picking, setPicking] = useState<Task | null>(null);
  const [opened, setOpened] = useState<Task | null>(null);
  const userId = user?._id || "";

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const list = await resources.tasks.list({ status: "pending" });
      setTasks(
        list
          .filter((task) => !task.projectId && !task.leadId && (task.ownerId === userId || task.assigneeIds?.includes(userId)))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      );
      setError("");
    } catch (err) {
      setTasks((current) => current || []);
      setError(apiError(err, "Não foi possível carregar a caixa de entrada."));
    }
  }, [userId]);

  useEffect(() => {
    void load();
    let timer = 0;
    const stop = onTaskChange(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void load(), 400);
    });
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [load]);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const created = await tasksApi.create({ title: title.trim(), dueDate: "" });
      setTasks((current) => [created, ...(current || []).filter((task) => task._id !== created._id)]);
      setTitle("");
      setError("");
    } catch (err) {
      setError(apiError(err, "Não foi possível criar."));
    } finally {
      setSaving(false);
    }
  }

  /** Some da caixa na hora; volta se o servidor recusar. */
  async function take(task: Task, action: () => Promise<unknown>, fallback: string) {
    setTasks((current) => (current || []).filter((item) => item._id !== task._id));
    try {
      await action();
      setError("");
      return true;
    } catch (err) {
      setError(apiError(err, fallback));
      void load();
      return false;
    }
  }

  async function send(task: Task, targetProject: string, phaseId?: string) {
    const moved = await take(task, () => tasksApi.update(task._id, { projectId: targetProject, ...(phaseId !== undefined ? { phaseId } : {}) }), "Não foi possível enviar para o quadro.");
    if (moved && targetProject === projectId) onMoved?.();
  }

  const { dragId, over, cardProps } = useBoardDrag({
    rootRef,
    disabled: !projectId,
    canDrop: (_id, _from, to) => to !== COLUMN,
    onDrop: ({ id, to }) => {
      const task = tasks?.find((item) => item._id === id);
      if (task) void send(task, projectId, phases.some((phase) => phase._id === to) ? to : "");
    },
  });

  useEffect(() => {
    onOver?.(over);
  }, [over, onOver]);

  const today = todayISO();

  return (
    <section
      aria-label="Caixa de entrada"
      data-drop-col={COLUMN}
      className={`flex min-h-0 flex-col rounded-2xl border border-charcoal/[0.08] bg-charcoal/[0.03] ${wide ? "min-w-0 flex-1" : "w-full shrink-0 lg:w-[272px]"}`}
      style={height ? { height } : undefined}
    >
      <header className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-2.5">
        <HiOutlineInbox className="h-4 w-4 text-charcoal/60" aria-hidden />
        <h2 className="min-w-0 flex-1 truncate text-[13px] font-semibold text-charcoal">Caixa de entrada</h2>
        <button type="button" className="btn-ghost !h-7 !w-7" aria-label="Fechar caixa de entrada" title="Fechar" onClick={onClose}>
          <HiOutlineXMark className="h-4 w-4" />
        </button>
      </header>
      <form onSubmit={add} className="flex shrink-0 gap-1.5 px-2 pb-2">
        <input className="input-search min-w-0 flex-1" placeholder="Adicionar um cartão" aria-label="Adicionar um cartão" value={title} onChange={(event) => setTitle(event.target.value)} />
        {title.trim() ? (
          <button type="submit" className="btn-primary !px-2.5" aria-label="Adicionar" disabled={saving}>
            <HiOutlinePlus className="h-4 w-4" />
          </button>
        ) : null}
      </form>
      {error ? <p className="px-3 pb-2 text-[12px] text-burgundy">{error}</p> : null}
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-2 pb-2 [scrollbar-width:thin]">
        {tasks === null ? (
          <>
            <div className="skeleton h-14 shrink-0" />
            <div className="skeleton h-14 shrink-0" />
          </>
        ) : !tasks.length ? (
          <p className="px-3 py-6 text-center text-[12px] leading-relaxed text-charcoal/50">Anote o que chegar. Aqui ficam as suas atividades que ainda não estão em um quadro.</p>
        ) : (
          tasks.map((task) => {
            const drag = cardProps(task._id, COLUMN);
            return (
              <article
                key={task._id}
                {...drag}
                tabIndex={0}
                aria-label={`Abrir ${task.title}`}
                className={boardCardClass({ dragging: dragId === task._id, extra: "!p-2.5" })}
                onClick={() => setOpened(task)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && event.target === event.currentTarget) setOpened(task);
                }}
              >
                <div className="flex items-start gap-2">
                  <button
                    type="button"
                    aria-label={`Concluir ${task.title}`}
                    className="mt-px h-[18px] w-[18px] shrink-0 rounded-md border border-charcoal/25 bg-surface transition hover:border-tan"
                    onClick={(event) => {
                      event.stopPropagation();
                      void take(task, () => tasksApi.update(task._id, { done: true }), "Não foi possível concluir.");
                    }}
                  />
                  <p className="min-w-0 flex-1 break-words text-[13px] font-medium leading-snug text-charcoal">{task.title}</p>
                  <button
                    type="button"
                    className="btn-ghost -mr-1 -mt-1 !h-7 !w-7 shrink-0"
                    aria-label={`Enviar ${task.title} para um quadro`}
                    title="Enviar para…"
                    onClick={(event) => {
                      event.stopPropagation();
                      if (projectId) setMenu({ task, el: event.currentTarget });
                      else setPicking(task);
                    }}
                  >
                    <HiOutlineArrowRight className="h-4 w-4" />
                  </button>
                </div>
                {task.dueDate ? <p className={`mt-1 pl-[26px] text-[11px] tabular-nums ${task.dueDate < today ? "font-semibold text-burgundy" : "text-charcoal/50"}`}>{formatDateOnly(task.dueDate)}</p> : null}
              </article>
            );
          })
        )}
      </div>

      <Menu anchorEl={menu?.el} open={Boolean(menu)} onClose={() => setMenu(null)}>
        <li className="px-4 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-charcoal/45" role="presentation">
          Enviar para este quadro
        </li>
        {(phases.length ? phases : [{ _id: "", name: "Demandas" }]).map((phase) => (
          <MenuItem
            key={phase._id || "sem-etapa"}
            onClick={() => {
              if (menu) void send(menu.task, projectId, phase._id);
              setMenu(null);
            }}
          >
            <span className="text-[13px]">{phase.name}</span>
          </MenuItem>
        ))}
        <MenuItem
          divider={false}
          onClick={() => {
            setPicking(menu?.task || null);
            setMenu(null);
          }}
        >
          <span className="text-[13px] font-semibold text-tan">Outro quadro…</span>
        </MenuItem>
      </Menu>
      <BoardPicker
        open={Boolean(picking)}
        title="Enviar para o quadro"
        currentId={projectId}
        onClose={() => setPicking(null)}
        onPick={(project) => {
          if (picking) void send(picking, project._id);
          setPicking(null);
        }}
      />
      {opened ? <TaskDetailModal taskId={opened._id} initial={opened} onClose={() => setOpened(null)} /> : null}
    </section>
  );
}
