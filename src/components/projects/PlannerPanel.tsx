import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/router";
import Popover from "@mui/material/Popover";
import { HiCheckCircle, HiOutlineChevronDown, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlineFunnel, HiOutlineXMark } from "react-icons/hi2";
import { AvatarStack, taskPeople } from "@/components/tasks/TaskBits";
import OptionSelect from "@/components/options/OptionSelect";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { apiError } from "@/lib/errors";
import { PLANNER_VIEWS, dayShort, dayTitle, monthGrid, monthTitle, plannerDays, shiftAnchor, type PlannerScope, type PlannerView } from "@/lib/planner";
import { resources } from "@/lib/resources";
import { labelHex, useTaskLabels } from "@/lib/taskLabels";
import { onTaskChange } from "@/lib/taskSync";
import type { Task } from "@/types";
import { todayISO } from "@/utils/format";

const TaskDetailModal = dynamic(() => import("@/components/tasks/TaskDetailModal"), { ssr: false });

const PREFS_KEY = "noma:planejador";
const ALL = "*";

interface Prefs {
  view: PlannerView;
  scope: PlannerScope;
  type: string;
  label: string;
  hideDone: boolean;
}

const DEFAULTS: Prefs = { view: "7", scope: "quadro", type: "", label: "", hideDone: false };

function readPrefs(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") as Partial<Prefs>;
    return {
      view: PLANNER_VIEWS.some((item) => item.value === saved.view) ? saved.view! : DEFAULTS.view,
      scope: saved.scope === "projetos" || saved.scope === "todas" ? saved.scope : "quadro",
      type: typeof saved.type === "string" ? saved.type : "",
      label: typeof saved.label === "string" ? saved.label : "",
      hideDone: Boolean(saved.hideDone),
    };
  } catch {
    return DEFAULTS;
  }
}

/**
 * Planejador: calendário de entregas ao lado do quadro (dia, 2 a 6 dias, semana ou mês), com filtro do
 * que mostrar: só este quadro, as demandas de todos os projetos ou todas as atividades (por tipo e etiqueta).
 */
export default function PlannerPanel({
  projectId = "",
  boardTasks,
  height,
  wide,
  onOpenTask,
  onClose,
}: {
  /** Quadro aberto (sem ele, não há "Só este quadro"). */
  projectId?: string;
  /** Demandas do quadro aberto, já carregadas. */
  boardTasks?: Task[];
  height?: number;
  /** Ocupa a tela toda (quadro fechado): dias lado a lado e mês em grade. */
  wide: boolean;
  /** Abre uma demanda do quadro aberto por cima dele. */
  onOpenTask?: (taskId: string) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const { can } = useAuth();
  const { labelOf } = useWorkspace();
  const labels = useTaskLabels();
  const today = todayISO();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [anchor, setAnchor] = useState(today);
  const [remote, setRemote] = useState<Task[] | null>(null);
  const [error, setError] = useState("");
  const [closed, setClosed] = useState<string[]>([]);
  const [filters, setFilters] = useState<HTMLElement | null>(null);
  const [opened, setOpened] = useState<Task | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setPrefs(readPrefs());
    setReady(true);
  }, []);

  function change(patch: Partial<Prefs>) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      /* sem armazenamento local */
    }
  }

  const seesActivities = can("atividades");
  const hasBoard = Boolean(projectId && boardTasks);
  // No CRM não há "este quadro"; sem acesso às Atividades, só ele.
  const scope: PlannerScope = hasBoard ? (seesActivities ? prefs.scope : "quadro") : prefs.scope === "quadro" ? "projetos" : prefs.scope;
  const { view } = prefs;
  const days = useMemo(() => plannerDays(anchor, view), [anchor, view]);
  const from = days[0];
  const to = days[days.length - 1];

  const load = useCallback(() => {
    if (!ready || scope === "quadro") return undefined;
    let alive = true;
    resources.tasks
      .list({ from, to })
      .then((list) => {
        if (!alive) return;
        setRemote(list);
        setError("");
      })
      .catch((err) => alive && setError(apiError(err, "Não foi possível carregar o planejador.")));
    return () => {
      alive = false;
    };
  }, [ready, scope, from, to]);

  useEffect(() => {
    setRemote(null);
    return load();
  }, [load]);

  useEffect(() => {
    if (scope === "quadro") return;
    let timer = 0;
    const stop = onTaskChange(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => load(), 400);
    });
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [load, scope]);

  const source = scope === "quadro" ? boardTasks || null : remote;
  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of source || []) {
      if (!task.dueDate || task.dueDate < from || task.dueDate > to) continue;
      if (scope === "projetos" && (!task.projectId || task.hiddenFromProjectBoard)) continue;
      if (prefs.hideDone && task.done) continue;
      if (prefs.type && task.type !== prefs.type) continue;
      if (prefs.label && !task.labelIds?.includes(prefs.label)) continue;
      map.set(task.dueDate, [...(map.get(task.dueDate) || []), task]);
    }
    for (const list of map.values()) list.sort((a, b) => Number(a.done) - Number(b.done) || (a.time || "99").localeCompare(b.time || "99") || a.title.localeCompare(b.title, "pt-BR"));
    return map;
  }, [source, from, to, scope, prefs]);

  function open(task: Task) {
    if (task.projectId && !task.hiddenFromProjectBoard) {
      if (task.projectId === projectId && onOpenTask) onOpenTask(task._id);
      else void router.push(`/projetos/${task.projectId}?demanda=${task._id}`);
    } else setOpened(task);
  }

  const context = (task: Task) =>
    [task.time, scope === "quadro" ? task.clientName : task.projectName || task.leadName, task.type ? labelOf("taskType", task.type) : ""].filter(Boolean).join(" · ");

  const item = (task: Task) => {
    const label = labels.find((entry) => task.labelIds?.includes(entry._id));
    const late = !task.done && task.dueDate < today;
    return (
      <li key={task._id}>
        <button
          type="button"
          className="flex w-full items-start gap-2 rounded-xl border border-charcoal/[0.07] bg-surface px-2.5 py-2 text-left transition hover:border-tan/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40"
          onClick={() => open(task)}
        >
          {task.done ? (
            <HiCheckCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sage" aria-label="Concluída" />
          ) : (
            <span className={`mt-[5px] h-2 w-2 shrink-0 rounded-full ${label ? "" : late ? "bg-burgundy" : "bg-tan"}`} style={label ? { backgroundColor: labelHex(label.color) } : undefined} aria-hidden />
          )}
          <span className="min-w-0 flex-1">
            <span className={`block break-words text-[12.5px] font-medium leading-snug ${task.done ? "text-charcoal/50 line-through" : "text-charcoal"}`}>{task.title}</span>
            <span className={`block truncate text-[11px] ${late ? "font-semibold text-burgundy" : "text-charcoal/50"}`}>{[late ? "Atrasada" : "", context(task)].filter(Boolean).join(" · ")}</span>
          </span>
          <AvatarStack people={taskPeople(task)} max={2} size={20} />
        </button>
      </li>
    );
  };

  const dayGroup = (day: string) => {
    const list = byDay.get(day) || [];
    const { prefix, text } = dayTitle(day);
    const isClosed = closed.includes(day);
    return (
      <section key={day} aria-label={`${prefix} ${text}`.trim()}>
        <button
          type="button"
          className="flex w-full items-center gap-1.5 py-1 text-left text-[12px]"
          aria-expanded={!isClosed}
          onClick={() => setClosed((current) => (isClosed ? current.filter((entry) => entry !== day) : [...current, day]))}
        >
          <HiOutlineChevronDown className={`h-3.5 w-3.5 shrink-0 text-charcoal/50 transition ${isClosed ? "-rotate-90" : ""}`} aria-hidden />
          <span className="min-w-0 flex-1 truncate">
            {prefix ? <b className={`font-semibold ${day === today ? "text-tan" : "text-charcoal"}`}>{prefix} </b> : null}
            <span className={prefix ? "text-charcoal/60" : "font-semibold text-charcoal"}>{text}</span>
          </span>
          {list.length ? <span className="shrink-0 text-[11px] tabular-nums text-charcoal/50">{list.length}</span> : null}
        </button>
        {isClosed ? null : list.length ? <ul className="space-y-1.5 pb-2 pt-0.5">{list.map(item)}</ul> : <p className="pb-2 pl-5 text-[11.5px] text-charcoal/45">Nada planejado</p>}
      </section>
    );
  };

  const total = [...byDay.values()].reduce((sum, list) => sum + list.length, 0);
  const activeFilters = Number(Boolean(prefs.type)) + Number(Boolean(prefs.label)) + Number(prefs.hideDone);
  const scopes: { value: PlannerScope; label: string }[] = [
    ...(hasBoard ? [{ value: "quadro" as const, label: "Só este quadro" }] : []),
    ...(seesActivities
      ? [
          { value: "projetos" as const, label: "Todos os quadros" },
          { value: "todas" as const, label: "Todas as atividades" },
        ]
      : []),
  ];

  return (
    <section
      aria-label="Planejador"
      className={`flex min-h-0 flex-col rounded-2xl border border-charcoal/[0.08] bg-charcoal/[0.03] ${wide ? "min-w-0 flex-1" : "w-full shrink-0 lg:w-[320px]"}`}
      style={height ? { height } : undefined}
    >
      <header className="shrink-0 space-y-2 px-3 pb-2 pt-2.5">
        <div className="flex items-center gap-1">
          <h2 className="min-w-0 flex-1 truncate text-[13px] font-semibold text-charcoal">{monthTitle(view === "7" ? days[3] : from)}</h2>
          <button type="button" className="btn-ghost !h-7 !w-7" aria-label="Período anterior" onClick={() => setAnchor(shiftAnchor(anchor, view, -1))}>
            <HiOutlineChevronLeft className="h-4 w-4" />
          </button>
          <button type="button" className="rounded-lg px-2 py-1 text-[12px] font-semibold text-charcoal/75 hover:bg-charcoal/[0.06]" onClick={() => setAnchor(today)}>
            Hoje
          </button>
          <button type="button" className="btn-ghost !h-7 !w-7" aria-label="Próximo período" onClick={() => setAnchor(shiftAnchor(anchor, view, 1))}>
            <HiOutlineChevronRight className="h-4 w-4" />
          </button>
          <button type="button" className="btn-ghost !h-7 !w-7" aria-label="Fechar planejador" title="Fechar" onClick={onClose}>
            <HiOutlineXMark className="h-4 w-4" />
          </button>
        </div>
        <div className={`flex items-center gap-2 ${wide ? "max-w-[520px]" : ""}`}>
          <div className="w-[104px] shrink-0" aria-label="Período">
            <Select value={view} onChange={(value) => change({ view: value as PlannerView })} options={PLANNER_VIEWS} />
          </div>
          {scopes.length > 1 ? (
            <div className="min-w-0 flex-1" aria-label="O que mostrar">
              <Select value={scope} onChange={(value) => change({ scope: value as PlannerScope })} options={scopes} />
            </div>
          ) : (
            <span className="min-w-0 flex-1" />
          )}
          <button
            type="button"
            className={`btn-ghost relative !h-9 !w-9 shrink-0 ${activeFilters ? "!text-tan" : ""}`}
            aria-label={`Filtros do planejador${activeFilters ? ` (${activeFilters})` : ""}`}
            title="Filtrar por tipo e etiqueta"
            aria-haspopup="dialog"
            onClick={(event) => setFilters(event.currentTarget)}
          >
            <HiOutlineFunnel className="h-4 w-4" />
            {activeFilters ? <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-tan" /> : null}
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3 [scrollbar-width:thin]">
        {error ? (
          <p className="text-[12.5px] text-burgundy">{error}</p>
        ) : source === null ? (
          <div className="space-y-2">
            <div className="skeleton h-12" />
            <div className="skeleton h-12" />
            <div className="skeleton h-12" />
          </div>
        ) : view === "mes" ? (
          <>
            <div className="grid grid-cols-7 gap-1" role="grid" aria-label={monthTitle(anchor)}>
              {monthGrid(anchor)
                .slice(0, 7)
                .map((day) => (
                  <span key={day} className="pb-1 text-center text-[10.5px] font-semibold uppercase text-charcoal/45">
                    {dayShort(day).weekday.slice(0, wide ? 3 : 1)}
                  </span>
                ))}
              {monthGrid(anchor).map((day) => {
                const outside = day.slice(0, 7) !== anchor.slice(0, 7);
                const list = outside ? [] : byDay.get(day) || [];
                const number = (
                  <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11.5px] tabular-nums ${day === today ? "bg-tan font-semibold text-on-accent" : outside ? "text-charcoal/25" : "text-charcoal"}`}>{dayShort(day).day}</span>
                );
                if (wide)
                  return (
                    <div key={day} className={`min-h-[104px] min-w-0 rounded-xl border border-charcoal/[0.06] p-1.5 ${outside ? "opacity-50" : "bg-surface/60"}`}>
                      {number}
                      <ul className="mt-1 space-y-1">
                        {list.slice(0, 3).map((task) => (
                          <li key={task._id}>
                            <button
                              type="button"
                              title={task.title}
                              className={`block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[11px] hover:bg-tan/20 ${task.done ? "bg-charcoal/[0.05] text-charcoal/50 line-through" : day < today ? "bg-burgundy/10 text-burgundy" : "bg-tan/10 text-charcoal"}`}
                              onClick={() => open(task)}
                            >
                              {task.title}
                            </button>
                          </li>
                        ))}
                      </ul>
                      {list.length > 3 ? (
                        <button
                          type="button"
                          className="mt-0.5 px-1.5 text-[10.5px] font-semibold text-tan hover:underline"
                          onClick={() => {
                            setAnchor(day);
                            change({ view: "1" });
                          }}
                        >
                          +{list.length - 3} ver dia
                        </button>
                      ) : null}
                    </div>
                  );
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={outside}
                    aria-label={`${dayTitle(day).text}: ${list.length} ${list.length === 1 ? "item" : "itens"}`}
                    className="flex flex-col items-center rounded-lg py-0.5 enabled:hover:bg-charcoal/[0.06]"
                    onClick={() => document.getElementById(`planejador-${day}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" })}
                  >
                    {number}
                    <span className={`h-1 w-1 rounded-full ${list.length ? (list.some((task) => !task.done) ? "bg-tan" : "bg-sage") : "bg-transparent"}`} />
                  </button>
                );
              })}
            </div>
            {wide ? null : (
              <div className="mt-3 space-y-1">
                {days
                  .filter((day) => byDay.has(day))
                  .map((day) => (
                    <div key={day} id={`planejador-${day}`}>
                      {dayGroup(day)}
                    </div>
                  ))}
                {!total ? <p className="text-center text-[12px] text-charcoal/50">Nada planejado neste mês.</p> : null}
              </div>
            )}
          </>
        ) : wide ? (
          <div className="grid h-full gap-2 max-lg:!grid-cols-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
            {days.map((day) => {
              const list = byDay.get(day) || [];
              const short = dayShort(day);
              return (
                <section key={day} aria-label={dayTitle(day).text} className={`min-w-0 rounded-xl p-2 ${day === today ? "bg-tan/[0.08]" : "bg-charcoal/[0.025]"}`}>
                  <p className="mb-2 flex items-baseline gap-1.5 text-[12px] text-charcoal/60">
                    <b className={`text-[17px] font-semibold tabular-nums ${day === today ? "text-tan" : "text-charcoal"}`}>{short.day}</b> {short.weekday}
                  </p>
                  {list.length ? <ul className="space-y-1.5">{list.map(item)}</ul> : <p className="text-[11.5px] text-charcoal/40">Nada planejado</p>}
                </section>
              );
            })}
          </div>
        ) : (
          <div className="space-y-1">{days.map(dayGroup)}</div>
        )}
      </div>

      <Popover
        open={Boolean(filters)}
        anchorEl={filters}
        onClose={() => setFilters(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { className: "!rounded-2xl", style: { width: 270, maxWidth: "calc(100vw - 24px)" } } }}
      >
        <div className="space-y-2.5 p-3">
          <div>
            <p className="label-caps mb-1">Tipo de atividade</p>
            <OptionSelect list="taskType" value={prefs.type} onChange={(type) => change({ type })} emptyLabel="Todos os tipos" noAdd />
          </div>
          {labels.length ? (
            <div>
              <p className="label-caps mb-1">Etiqueta</p>
              <Select
                value={prefs.label || ALL}
                onChange={(label) => change({ label: label === ALL ? "" : label })}
                options={[{ value: ALL, label: "Todas as etiquetas" }, ...labels.map((entry) => ({ value: entry._id, label: entry.name }))]}
              />
            </div>
          ) : null}
          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-charcoal/75">
            <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--c-tan))]" checked={prefs.hideDone} onChange={(event) => change({ hideDone: event.target.checked })} />
            Esconder concluídas
          </label>
        </div>
      </Popover>
      {opened ? <TaskDetailModal taskId={opened._id} initial={opened} onClose={() => setOpened(null)} /> : null}
    </section>
  );
}
