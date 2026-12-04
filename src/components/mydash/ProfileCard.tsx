import { HiOutlineCalendarDays, HiOutlineEnvelope } from "react-icons/hi2";
import type { MyDashboard } from "@/lib/myDashboard";
import { getInitials } from "@/utils/format";
import { hoursLabel } from "./bits";

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-2xl bg-charcoal/[0.04] px-3 py-2.5">
      <p className="text-[18px] font-semibold leading-tight tracking-tight text-charcoal [font-variant-numeric:tabular-nums]">{value}</p>
      <p className="mt-0.5 text-[11px] leading-tight text-charcoal/55">{label}</p>
    </div>
  );
}

/** Cartão de perfil (coluna da esquerda): foto, nome, função, e-mail, desde quando e números rápidos. */
export default function ProfileCard({ data }: { data: MyDashboard }) {
  const { profile, stats } = data;
  const since = profile.memberSince
    ? new Date(profile.memberSince).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })
    : "";
  return (
    <section className="panel-glass flex flex-col items-center p-5 text-center" aria-label="Perfil">
      <span className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-tan/10 text-[26px] font-semibold text-tan ring-4 ring-charcoal/[0.05]">
        {profile.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={profile.avatarUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          getInitials(profile.name)
        )}
      </span>
      <h2 className="mt-3 text-[18px] font-semibold tracking-tight text-charcoal">{profile.name}</h2>
      <p className="mt-0.5 text-[12.5px] font-medium text-tan">{profile.roleName}</p>

      <ul className="mt-4 w-full space-y-1.5 text-left text-[12.5px] text-charcoal/65">
        <li className="flex min-w-0 items-center gap-2">
          <HiOutlineEnvelope className="h-4 w-4 shrink-0 text-charcoal/40" aria-hidden />
          <span className="truncate" title={profile.email}>
            {profile.email}
          </span>
        </li>
        {since ? (
          <li className="flex items-center gap-2">
            <HiOutlineCalendarDays className="h-4 w-4 shrink-0 text-charcoal/40" aria-hidden />
            <span>Na equipe desde {since}</span>
          </li>
        ) : null}
      </ul>

      <div className="mt-4 grid w-full grid-cols-2 gap-2 text-left">
        <MiniStat label="Dias na empresa" value={String(profile.daysInCompany)} />
        <MiniStat label="Projetos em andamento" value={String(stats.projectsActive)} />
        <MiniStat label="Média por semana" value={hoursLabel(stats.avgWeekSec)} />
        <MiniStat label="Projetos concluídos" value={String(stats.projectsDone)} />
        <MiniStat label="Atividades abertas" value={String(stats.openTasks)} />
        <MiniStat label="Atividade na semana" value={`${stats.weeklyActivityPct}%`} />
      </div>
      {stats.overdueTasks ? (
        <p className="mt-3 w-full rounded-xl bg-burgundy/[0.08] px-3 py-2 text-left text-[12px] font-medium text-burgundy">
          {stats.overdueTasks} {stats.overdueTasks === 1 ? "atividade atrasada" : "atividades atrasadas"}
        </p>
      ) : null}
    </section>
  );
}
