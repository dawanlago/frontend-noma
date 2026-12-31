import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { HiOutlineCheck, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlineLockClosed } from "react-icons/hi2";
import HubCard from "@/components/hub/HubCard";
import { alertDialog } from "@/components/ui/DialogHost";
import { useAsyncData } from "@/hooks/useAsyncData";
import { apiError } from "@/lib/errors";
import { myDashboardApi, type AgendaTask } from "@/lib/myDashboard";
import { tasksApi } from "@/lib/tasks";
import { localDay } from "@/lib/time";

const WEEKDAYS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

const pad = (n: number) => String(n).padStart(2, "0");

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const date = new Date(y, m - 1 + delta, 1);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

/** Dias do mês numa grade começando na segunda (com vazios antes do dia 1). */
function monthGrid(month: string): (string | null)[] {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const total = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let day = 1; day <= total; day += 1) cells.push(`${month}-${pad(day)}`);
  return cells;
}

const taskHref = (task: AgendaTask) => (task.projectId ? `/projetos/${task.projectId}?demanda=${task._id}` : `/atividades?tarefa=${task._id}`);

/**
 * Agenda e tarefas: mini calendário do mês (ponto nos dias com atividades) e a lista do dia escolhido,
 * com o check para concluir (PATCH /tasks/:id, as mesmas regras de acesso da tela de Atividades).
 */
export default function AgendaCard({
  userId,
  onChanged,
  className = "",
}: {
  userId?: string;
  /** Avisa o painel para recarregar os indicadores depois de concluir/reabrir. */
  onChanged?: () => void;
  className?: string;
}) {
  const today = localDay();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const [saving, setSaving] = useState<string | null>(null);
  const { data, isLoading, setData } = useAsyncData(() => myDashboardApi.agenda({ userId, month }), [userId, month]);

  // Trocar de pessoa volta para hoje.
  useEffect(() => {
    setMonth(today.slice(0, 7));
    setSelected(today);
  }, [userId, today]);

  const cells = useMemo(() => monthGrid(month), [month]);
  const dayTasks = useMemo(() => (data?.tasks || []).filter((task) => task.dueDate === selected), [data, selected]);
  const monthLabel = new Date(`${month}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const selectedLabel = new Date(`${selected}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

  async function toggle(task: AgendaTask) {
    if (!data) return;
    const done = !task.done;
    const apply = (value: boolean) =>
      setData((current) => {
        if (!current) return current;
        const tasks = current.tasks.map((item) => (item._id === task._id ? { ...item, done: value } : item));
        const day = current.days[task.dueDate];
        const days = day ? { ...current.days, [task.dueDate]: { ...day, open: day.open + (value ? -1 : 1) } } : current.days;
        return { ...current, tasks, days };
      });
    apply(done);
    setSaving(task._id);
    try {
      await tasksApi.update(task._id, { done });
      onChanged?.();
    } catch (error) {
      apply(!done);
      await alertDialog({ title: "Não foi possível", message: apiError(error, "Não foi possível atualizar a atividade.") });
    } finally {
      setSaving(null);
    }
  }

  return (
    <HubCard title="Agenda e tarefas" className={className}>
      <div className="grid gap-5 md:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <button type="button" className="btn-ghost !h-8 !w-8 !p-0" aria-label="Mês anterior" onClick={() => setMonth(shiftMonth(month, -1))}>
              <HiOutlineChevronLeft className="h-4 w-4" />
            </button>
            <p className="text-[13px] font-semibold text-charcoal first-letter:uppercase">{monthLabel}</p>
            <button type="button" className="btn-ghost !h-8 !w-8 !p-0" aria-label="Próximo mês" onClick={() => setMonth(shiftMonth(month, 1))}>
              <HiOutlineChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {WEEKDAYS.map((day) => (
              <span key={day} className="pb-1 text-[10.5px] font-semibold uppercase text-charcoal/40">
                {day.slice(0, 1)}
              </span>
            ))}
            {cells.map((day, index) => {
              if (!day) return <span key={`empty-${index}`} />;
              const info = data?.days[day];
              const isToday = day === today;
              const isSelected = day === selected;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelected(day)}
                  aria-pressed={isSelected}
                  aria-label={`${day}${info ? `: ${info.total} atividades` : ""}`}
                  className={`relative flex aspect-square flex-col items-center justify-center rounded-full text-[12.5px] font-medium transition [font-variant-numeric:tabular-nums] ${
                    isSelected
                      ? "bg-pill text-pill-ink shadow-soft"
                      : isToday
                        ? "text-charcoal ring-1 ring-gold"
                        : "text-charcoal/70 hover:bg-charcoal/[0.06]"
                  }`}
                >
                  {Number(day.slice(8))}
                  {info ? (
                    <span className={`absolute bottom-1 h-1 w-1 rounded-full ${info.open ? "bg-gold" : "bg-charcoal/25"}`} aria-hidden />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="min-w-0">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <p className="truncate text-[13px] font-semibold text-charcoal first-letter:uppercase">{selected === today ? "Hoje" : selectedLabel}</p>
            <span className="shrink-0 text-[11.5px] text-charcoal/50">
              {dayTasks.filter((task) => task.done).length}/{dayTasks.length} concluídas
            </span>
          </div>
          {data?.closed?.includes(selected) ? (
            <p className="mb-2 flex items-center gap-2 rounded-2xl bg-charcoal/[0.06] px-3 py-2.5 text-[13px] font-medium text-charcoal/75">
              <HiOutlineLockClosed className="h-4 w-4 shrink-0" /> Agenda fechada
            </p>
          ) : null}
          {isLoading && !data ? (
            <p className="py-6 text-center text-[13px] text-charcoal/50">Carregando...</p>
          ) : dayTasks.length ? (
            <ul className="space-y-1.5">
              {dayTasks.map((task) => (
                <li key={task._id} className="flex items-center gap-3 rounded-2xl bg-charcoal/[0.04] px-3 py-2.5">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={task.done}
                    aria-label={task.done ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
                    disabled={saving === task._id}
                    onClick={() => void toggle(task)}
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition ${
                      task.done ? "border-transparent bg-gold text-on-accent" : "border-charcoal/25 text-transparent hover:border-gold"
                    }`}
                  >
                    <HiOutlineCheck className="h-3.5 w-3.5" />
                  </button>
                  <Link href={taskHref(task)} className="min-w-0 flex-1">
                    <p className={`truncate text-[13px] font-semibold ${task.done ? "text-charcoal/45 line-through" : "text-charcoal"}`}>{task.title}</p>
                    <p className="truncate text-[11.5px] text-charcoal/50">{[task.time, task.type, task.projectName].filter(Boolean).join(" · ") || "Sem horário"}</p>
                  </Link>
                </li>
              ))}
            </ul>
          ) : data?.closed?.includes(selected) ? null : (
            <p className="rounded-2xl bg-charcoal/[0.03] py-6 text-center text-[13px] text-charcoal/50">Nada marcado para este dia.</p>
          )}
        </div>
      </div>
    </HubCard>
  );
}
