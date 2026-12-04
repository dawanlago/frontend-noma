import Link from "next/link";
import HubCard from "@/components/hub/HubCard";
import type { MyDashboard } from "@/lib/myDashboard";
import { formatCurrencyBRL } from "@/utils/format";
import { TrendBadge } from "./bits";

/** Comercial da pessoa: negociações em aberto e ganhas no período (valores respeitam o "olho"). */
export default function CrmCard({ crm, range, className = "" }: { crm: NonNullable<MyDashboard["crm"]>; range: MyDashboard["range"]; className?: string }) {
  return (
    <HubCard
      title="Comercial"
      className={className}
      action={
        <Link href="/crm" className="text-[12px] font-semibold text-charcoal/50 transition hover:text-charcoal">
          Abrir CRM
        </Link>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <p className="stat-label">Em aberto</p>
          <p className="text-[22px] font-semibold leading-tight text-charcoal [font-variant-numeric:tabular-nums]">{crm.openCount}</p>
          <p className="truncate text-[12px] text-charcoal/55" data-money>
            {formatCurrencyBRL(crm.openValue)}
          </p>
        </div>
        <div className="min-w-0">
          <p className="stat-label">Ganhas {range === "week" ? "na semana" : "no mês"}</p>
          <p className="text-[22px] font-semibold leading-tight text-charcoal [font-variant-numeric:tabular-nums]">{crm.wonCount}</p>
          <p className="truncate text-[12px] text-charcoal/55" data-money>
            {formatCurrencyBRL(crm.wonValue)}
          </p>
        </div>
      </div>
      <TrendBadge trend={crm.wonTrend} format={formatCurrencyBRL} money caption={`valor ganho ${range === "week" ? "vs. semana passada" : "vs. mês passado"}`} />
    </HubCard>
  );
}
