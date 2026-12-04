import type { ReactNode } from "react";
import { HiOutlineCheckCircle, HiOutlineClock, HiOutlineFire } from "react-icons/hi2";
import type { MyDashboard } from "@/lib/myDashboard";
import { TrendBadge, hoursLabel } from "./bits";

function Kpi({ icon, label, value, children }: { icon: ReactNode; label: string; value: string; children: ReactNode }) {
  return (
    <div className="panel-glass flex min-w-0 items-start gap-3 p-4 sm:p-5">
      <span className="icon-well shrink-0">{icon}</span>
      <div className="min-w-0">
        <p className="stat-label">{label}</p>
        <p className="stat-number truncate">{value}</p>
        {children}
      </div>
    </div>
  );
}

/** Indicadores do período (semana/mês) com a comparação ao período anterior equivalente. */
export default function KpiCards({ data }: { data: MyDashboard }) {
  const { kpis } = data;
  const prev = data.range === "week" ? "vs. semana passada" : "vs. mês passado";
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <Kpi icon={<HiOutlineCheckCircle className="h-5 w-5" />} label="Atividades concluídas" value={String(kpis.tasksDone)}>
        <TrendBadge trend={kpis.tasksTrend} caption={prev} />
      </Kpi>
      <Kpi icon={<HiOutlineFire className="h-5 w-5" />} label="Execução" value={kpis.executionPct === null ? "—" : `${kpis.executionPct}%`}>
        {kpis.executionPct === null ? (
          <p className="mt-1 text-[11.5px] text-charcoal/45">Nada com prazo no período</p>
        ) : (
          <p className="mt-1 truncate text-[11.5px] text-charcoal/50">
            {kpis.tasksDone} de {kpis.tasksDone + kpis.openDue} no prazo do período
          </p>
        )}
      </Kpi>
      <Kpi icon={<HiOutlineClock className="h-5 w-5" />} label="Horas registradas" value={hoursLabel(kpis.trackedSec)}>
        <TrendBadge trend={kpis.trackedTrend} caption={prev} format={hoursLabel} />
      </Kpi>
    </div>
  );
}
