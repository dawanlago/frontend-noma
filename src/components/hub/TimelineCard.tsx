import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { useAsyncData } from "@/hooks/useAsyncData";
import { resources } from "@/lib/resources";
import type { Task } from "@/types";
import HubCard from "./HubCard";

const WEEKDAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Os 7 dias (segunda a domingo) da semana de `date`. */
export function weekDays(date = new Date()) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index));
}

/** Anel de progresso ("62% do dia"). */
function ProgressRing({ percent, size = 148 }: { percent: number; size?: number }) {
  const stroke = 11;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }} role="img" aria-label={`${percent}% do dia concluído`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-charcoal/[0.08]" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - percent / 100)}
          className="stroke-tan transition-[stroke-dashoffset] duration-700 ease-out-expo"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[34px] font-semibold leading-none tracking-tight tabular-nums text-charcoal">{percent}%</span>
        <span className="mt-1 text-[11px] text-charcoal/45">do dia</span>
      </div>
    </div>
  );
}

/** "Linha do tempo": semana, % do dia (atividades concluídas / do dia) e a agenda com horário. */
export default function TimelineCard({ ownerId, className = "", filter }: { ownerId?: string; className?: string; /** Filtro no cabeçalho (no lugar do mês). */ filter?: ReactNode }) {
  const days = useMemo(() => weekDays(), []);
  const today = localDate();
  const [selected, setSelected] = useState(today);
  const from = localDate(days[0]);
  const to = localDate(days[6]);
  const { data, isLoading } = useAsyncData(() => resources.tasks.list({ ownerId, from, to }), [ownerId, from, to]);

  const dayTasks = useMemo(() => (data || []).filter((task: Task) => task.dueDate === selected), [data, selected]);
  const done = dayTasks.filter((task) => task.done).length;
  const percent = dayTasks.length ? Math.round((done / dayTasks.length) * 100) : 0;
  const schedule = useMemo(() => dayTasks.filter((task) => task.time).sort((a, b) => a.time.localeCompare(b.time)), [dayTasks]);
  const now = new Date();
  const nowTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const next = schedule.find((task) => !task.done && (selected !== today || task.time >= nowTime)) || schedule.find((task) => !task.done);
  const busyDays = new Set((data || []).filter((task) => !task.done).map((task) => task.dueDate));
  const monthLabel = new Date(`${selected}T12:00:00`).toLocaleDateString("pt-BR", { month: "short", year: "numeric" }).replace(".", "").replace(" de ", " ");

  return (
    <HubCard className={className} title="Linha do tempo" action={filter || <span className="text-[12px] capitalize text-charcoal/45">{monthLabel}</span>}>
      <div className="grid grid-cols-7 gap-1" role="tablist" aria-label="Dias da semana">
        {days.map((day, index) => {
          const key = localDate(day);
          const active = key === selected;
          const isToday = key === today;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelected(key)}
              className={`relative flex flex-col items-center rounded-xl py-1.5 transition ${
                active ? "bg-charcoal/[0.09] text-charcoal" : "text-charcoal/45 hover:bg-charcoal/[0.04] hover:text-charcoal"
              }`}
            >
              <span className={`text-[10.5px] ${isToday ? "font-semibold text-tan" : ""}`}>{WEEKDAYS[index]}</span>
              <span className="text-[14px] font-semibold tabular-nums">{day.getDate()}</span>
              {busyDays.has(key) ? <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-tan/70" aria-hidden /> : null}
            </button>
          );
        })}
      </div>

      {/* Quando o cartão estica até o fim da coluna, o anel fica centralizado no espaço que sobra. */}
      <div className="my-6 flex flex-1 flex-col justify-center xl:my-3">
        <ProgressRing percent={percent} />
        <p className="mt-2 text-center text-[11.5px] text-charcoal/45">
          {isLoading && !data ? "Carregando…" : dayTasks.length ? `${done} de ${dayTasks.length} atividades concluídas` : "Nenhuma atividade neste dia"}
        </p>
      </div>

      {schedule.length ? (
        <ul className="space-y-1">
          {schedule.slice(0, 4).map((task) => (
            <li key={task._id}>
              <Link
                href={`/agenda?agenda=minha&view=dia&data=${selected}`}
                className="flex items-center gap-3 rounded-lg px-1.5 py-1.5 text-[13px] transition hover:bg-charcoal/[0.04]"
              >
                <span className="w-11 shrink-0 tabular-nums text-charcoal/45">{task.time}</span>
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${task === next ? "bg-tan" : task.done ? "bg-charcoal/25" : "bg-charcoal"}`}
                  aria-hidden
                />
                <span className={`min-w-0 truncate ${task.done ? "text-charcoal/40 line-through" : "font-medium text-charcoal"}`}>{task.title}</span>
              </Link>
            </li>
          ))}
          {schedule.length > 4 ? (
            <li>
              <Link href={`/agenda?agenda=minha&view=dia&data=${selected}`} className="block px-1.5 pt-1 text-[12px] font-semibold text-charcoal/50 hover:text-charcoal">
                +{schedule.length - 4} na agenda
              </Link>
            </li>
          ) : null}
        </ul>
      ) : (
        <Link href={`/agenda?agenda=minha&view=dia&data=${selected}`} className="block rounded-xl bg-charcoal/[0.04] px-3 py-2.5 text-center text-[12.5px] text-charcoal/50 hover:text-charcoal">
          Sem compromissos com horário. Abrir a agenda
        </Link>
      )}
    </HubCard>
  );
}
