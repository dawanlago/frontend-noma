import Link from "next/link";
import { useMemo, useState } from "react";
import { HiOutlineChevronLeft, HiOutlineChevronRight } from "react-icons/hi2";
import { useAsyncData } from "@/hooks/useAsyncData";
import { myDashboardApi, type AgendaTask, type MyDashboard } from "@/lib/myDashboard";
import { localDay } from "@/lib/time";
import { getInitials } from "@/utils/format";

const WEEKDAYS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

function shift(day: string, days: number) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function mondayOf(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return shift(day, -((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7));
}

const hrefOf = (task: AgendaTask) => (task.projectId ? `/projetos/${task.projectId}?demanda=${task._id}` : `/atividades?tarefa=${task._id}`);

/** Pessoa do painel com a semana: escolha o dia e veja os compromissos. */
export default function PersonWeekCard({ data }: { data: MyDashboard }) {
  const today = localDay();
  const { profile, stats } = data;
  const [start, setStart] = useState(() => mondayOf(today));
  const [selected, setSelected] = useState(today);
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => shift(start, index)), [start]);
  const months = [...new Set([days[0].slice(0, 7), days[6].slice(0, 7)])];
  const userId = data.self ? undefined : profile._id;
  const { data: agenda } = useAsyncData(
    async () => (await Promise.all(months.map((month) => myDashboardApi.agenda({ userId, month })))).flatMap((item) => item.tasks),
    // `data` muda quando algo é concluído em outro cartão.
    [months.join(), userId, data],
  );
  const open = (day: string) => (agenda || []).filter((task) => task.dueDate === day && !task.done);
  const list = open(selected);
  const move = (weeks: number) => {
    const next = shift(start, weeks * 7);
    setStart(next);
    setSelected(next <= today && today <= shift(next, 6) ? today : next);
  };

  return (
    <section className="panel-glass flex min-w-0 flex-col p-5" aria-label="Perfil e semana">
      <div className="flex items-center gap-3.5">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-tan/10 text-[18px] font-semibold text-tan">
          {profile.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.avatarUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            getInitials(profile.name)
          )}
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-[16px] font-semibold text-charcoal">{profile.name}</h2>
          <p className="truncate text-[12.5px] text-charcoal/60">{profile.roleName}</p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2 border-y border-charcoal/[0.08] py-3">
        {[
          ["Projetos", stats.projectsActive],
          ["Em aberto", stats.openTasks],
          ["Dias na equipe", profile.daysInCompany],
        ].map(([label, value]) => (
          <div key={label} className="flex min-w-0 flex-col-reverse">
            <dt className="truncate text-[11px] text-charcoal/55">{label}</dt>
            <dd className="text-[18px] font-semibold leading-tight tabular-nums text-charcoal">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex items-center justify-between">
        <p className="text-[13px] font-semibold text-charcoal first-letter:uppercase">{new Date(`${days[3]}T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</p>
        <div className="flex">
          <button type="button" className="btn-ghost !h-8 !w-8 !p-0" aria-label="Semana anterior" onClick={() => move(-1)}>
            <HiOutlineChevronLeft className="h-4 w-4" />
          </button>
          <button type="button" className="btn-ghost !h-8 !w-8 !p-0" aria-label="Próxima semana" onClick={() => move(1)}>
            <HiOutlineChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {days.map((day, index) => {
          const busy = open(day).length;
          return (
            <button
              key={day}
              type="button"
              aria-pressed={selected === day}
              aria-label={`${WEEKDAYS[index]} ${Number(day.slice(8))}${busy ? `, ${busy} em aberto` : ""}`}
              onClick={() => setSelected(day)}
              className={`flex flex-col items-center rounded-xl pb-1.5 pt-1.5 transition ${selected === day ? "bg-pill text-pill-ink shadow-soft" : day === today ? "text-tan ring-1 ring-inset ring-tan/50" : "text-charcoal/75 hover:bg-charcoal/[0.06]"}`}
            >
              <span className="text-[10.5px] opacity-70">{WEEKDAYS[index]}</span>
              <span className="text-[14px] font-semibold tabular-nums">{Number(day.slice(8))}</span>
              <span className={`mt-0.5 h-1 w-1 rounded-full ${busy ? "bg-tan" : "bg-transparent"}`} aria-hidden />
            </button>
          );
        })}
      </div>
      <ul className="mt-3 space-y-1.5">
        {list.slice(0, 3).map((task) => (
          <li key={task._id}>
            <Link href={hrefOf(task)} className="flex items-baseline gap-2.5 rounded-lg px-1 py-1 text-[12.5px] transition hover:bg-charcoal/[0.05]">
              <span className="w-10 shrink-0 font-semibold tabular-nums text-tan">{task.time || "dia"}</span>
              <span className="min-w-0 flex-1 truncate text-charcoal">{task.title}</span>
            </Link>
          </li>
        ))}
        {!list.length ? <li className="px-1 py-1 text-[12.5px] text-charcoal/50">{agenda ? "Nada em aberto neste dia." : "Carregando…"}</li> : null}
        {list.length > 3 ? <li className="px-1 text-[12px] text-charcoal/50">e mais {list.length - 3}</li> : null}
      </ul>
    </section>
  );
}
