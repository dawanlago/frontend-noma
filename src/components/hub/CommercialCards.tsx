import Link from "next/link";
import type { ReactNode } from "react";
import { HiOutlinePlus } from "react-icons/hi2";
import HideValuesToggle from "@/components/ui/HideValuesToggle";
import type { DashboardData } from "@/lib/resources";
import { formatCurrencyBRL } from "@/utils/format";
import HubCard from "./HubCard";

function Stat({ label, value, money, tone = "text-charcoal", hint, small }: { /** Três valores lado a lado: letra que cabe na coluna. */ small?: boolean; label: string; value: ReactNode; money?: boolean; tone?: string; hint?: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-[11.5px] text-charcoal/50">{label}</dt>
      <dd data-money={money ? "" : undefined} className={`mt-0.5 truncate font-semibold leading-tight tabular-nums tracking-tight ${small ? "text-[clamp(14px,1.25vw,20px)] max-xl:text-[clamp(14px,4vw,20px)]" : "text-[22px]"} ${tone}`}>
        {value}
      </dd>
      {hint ? <div className="mt-0.5 truncate text-[11px] text-charcoal/45">{hint}</div> : null}
    </div>
  );
}

const headerLink = (href: string, label: string) => (
  <Link href={href} className="pill px-3 py-1.5 text-[12px]">
    {label}
  </Link>
);

/** Pipeline do CRM (aba Comercial). */
export function PipelineCard({ crm, openPipeline }: { crm?: DashboardData["crm"]; openPipeline: number }) {
  return (
    <HubCard title="Pipeline" action={headerLink("/crm", "Abrir CRM")}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5 xl:gap-y-3">
        <Stat label="Potencial em aberto" money value={formatCurrencyBRL(crm?.openValue ?? openPipeline)} hint={`${crm?.openCount ?? 0} negociações abertas`} />
        <Stat
          label="Ganhas no mês"
          money
          value={formatCurrencyBRL(crm?.wonMonthValue || 0)}
          hint={`${crm?.wonMonthCount || 0} ${crm?.wonMonthCount === 1 ? "venda" : "vendas"}`}
        />
        <Stat
          label="Conversão no mês"
          value={crm?.conversion == null ? "—" : `${crm.conversion}%`}
          hint={crm?.conversion == null ? "nenhuma fechada no mês" : `${crm.wonMonthCount} ganhas · ${crm.lostMonthCount} perdidas`}
        />
        <Stat
          label="Próxima ação atrasada"
          tone={crm?.overdueActions ? "text-burgundy" : "text-charcoal"}
          value={crm?.overdueActions || 0}
          hint={crm?.overdueActions ? "negociações para retomar" : "tudo em dia"}
        />
      </dl>
      <div className="mt-5 xl:hidden">
        <Link href="/crm?novo=1" className="btn-secondary !rounded-full !px-3.5 !py-1.5 text-[12.5px]">
          <HiOutlinePlus className="h-4 w-4" /> Nova negociação
        </Link>
      </div>
    </HubCard>
  );
}

/** Financeiro do mês (aba Comercial, só para quem vê o financeiro). */
export function FinanceCard({ finance }: { finance: NonNullable<DashboardData["finance"]> }) {
  const expected = finance.monthReceived + finance.monthPending;
  const percent = expected ? Math.round((finance.monthReceived / expected) * 100) : 0;
  return (
    <HubCard title="Financeiro do mês" action={
        <span className="flex items-center gap-1.5">
          <HideValuesToggle compact />
          {headerLink("/financeiro", "Financeiro")}
        </span>
      }>
      <dl className="grid grid-cols-3 gap-3">
        <Stat small label="Recebido" money value={formatCurrencyBRL(finance.monthReceived)} />
        <Stat small label="Despesas" money value={formatCurrencyBRL(finance.monthExpenses)} />
        <Stat small label="Lucro" money tone={finance.monthResult < 0 ? "text-burgundy" : "text-charcoal"} value={formatCurrencyBRL(finance.monthResult)} />
      </dl>
      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-2 text-[12px] text-charcoal/50">
          <span>
            Recebido do previsto (<span data-money>{formatCurrencyBRL(expected)}</span>)
          </span>
          <span className="font-semibold text-charcoal">{percent}%</span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-charcoal/[0.08]">
          <div className="h-full rounded-full bg-tan transition-all duration-700" style={{ width: `${Math.min(percent, 100)}%` }} />
        </div>
      </div>
    </HubCard>
  );
}
