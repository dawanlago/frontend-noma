import Link from "next/link";
import type { ReactNode } from "react";
import BackofficeShell from "@/components/backoffice/BackofficeShell";
import { Empty, GrowthChart, Kpi, LoadError, Panel, RevenueChart, useLoad } from "@/components/backoffice/parts";
import { backofficeApi, formatCents, monthName } from "@/lib/backoffice";
import { formatDate, formatDateOnly, formatDateTime } from "@/utils/format";

const load = () => backofficeApi.dashboard();

const more = (href: string) => (
  <Link href={href} className="text-xs font-semibold text-tan hover:underline">
    Ver todas
  </Link>
);

function Row({ title, detail, value, tone = "" }: { title: string; detail: string; value?: ReactNode; tone?: string }) {
  return (
    <li className="flex items-center justify-between gap-3 border-b border-charcoal/[0.07] py-2.5 last:border-0 last:pb-0 first:pt-0">
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-semibold text-charcoal">{title}</span>
        <span className={`block truncate text-xs ${tone || "text-charcoal/55"}`}>{detail}</span>
      </span>
      {value ? <span className="shrink-0 text-[13px] font-semibold tabular-nums text-charcoal">{value}</span> : null}
    </li>
  );
}

function Dashboard() {
  const { data, error, reload } = useLoad(load);
  if (error) return <LoadError message={error} onRetry={() => void reload()} />;
  if (!data) {
    return (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" aria-busy>
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="skeleton h-[118px] rounded-3xl" />
        ))}
        <div className="skeleton h-[300px] rounded-3xl md:col-span-2 xl:col-span-4" />
      </div>
    );
  }
  const diff = data.receivedCents - data.receivedPreviousCents;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label={`Recebido em ${monthName(data.month)}`}
          value={formatCents(data.receivedCents)}
          hint={diff === 0 ? "Igual ao mês passado" : `${formatCents(Math.abs(diff))} a ${diff > 0 ? "mais" : "menos"} que no mês passado`}
        />
        <Kpi label="A receber" value={formatCents(data.open.cents)} hint={`${data.open.count} em aberto, no prazo`} />
        <Kpi
          label="Vencido"
          value={formatCents(data.overdue.cents)}
          hint={data.overdue.count ? <span className="font-semibold text-burgundy">{data.overdue.count} para cobrar</span> : "Nada atrasado"}
        />
        <Kpi label="Usuários" value={String(data.users.total)} hint={`${data.users.newThisMonth} novos no mês · ${data.users.activeWeek} ativos em 7 dias`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="Cobranças por mês" hint="Últimos 12 meses">
          <RevenueChart rows={data.revenue} />
        </Panel>
        <Panel title="Crescimento de usuários" hint="Últimos 12 meses">
          <GrowthChart rows={data.userGrowth} />
        </Panel>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Panel title="Cobranças vencidas" action={more("/backoffice/cobrancas?situacao=overdue")}>
          {data.overdueCharges.length ? (
            <ul>
              {data.overdueCharges.map((charge) => (
                <Row key={charge._id} title={charge.customerName} detail={`Nº ${charge.number} · venceu em ${formatDateOnly(charge.dueDate)}`} value={formatCents(charge.amountCents)} tone="text-burgundy" />
              ))}
            </ul>
          ) : (
            <Empty>Nenhuma cobrança vencida.</Empty>
          )}
        </Panel>
        <Panel title="Próximos vencimentos" action={more("/backoffice/cobrancas?situacao=open")}>
          {data.nextCharges.length ? (
            <ul>
              {data.nextCharges.map((charge) => (
                <Row key={charge._id} title={charge.customerName} detail={`Nº ${charge.number} · vence em ${formatDateOnly(charge.dueDate)}`} value={formatCents(charge.amountCents)} />
              ))}
            </ul>
          ) : (
            <Empty>Nenhuma cobrança em aberto.</Empty>
          )}
        </Panel>
        <Panel title="Cortesias" hint={`${data.courtesies.active} ativas (${data.courtesies.endless} sem validade) em ${data.accounts} contas`} action={more("/backoffice/cortesias")}>
          {data.expiringCourtesies.length ? (
            <ul>
              {data.expiringCourtesies.map((item) => (
                <Row key={item._id} title={item.accountName} detail={`Termina em ${formatDateOnly(item.endsAt)}`} />
              ))}
            </ul>
          ) : (
            <Empty>Nenhuma termina nos próximos 15 dias.</Empty>
          )}
        </Panel>
        <Panel title="Últimos cadastros" action={more("/backoffice/usuarios")}>
          <ul>
            {data.recentUsers.map((user) => (
              <Row key={user._id} title={user.name} detail={`${user.email} · ${formatDate(user.createdAt)}`} />
            ))}
          </ul>
        </Panel>
        <Panel title="Atividade do backoffice" className="xl:col-span-2">
          {data.logs.length ? (
            <ul>
              {data.logs.map((item) => (
                <Row key={item._id} title={item.text} detail={`${item.email} · ${formatDateTime(item.createdAt)}`} />
              ))}
            </ul>
          ) : (
            <Empty>O que for feito aqui aparece nesta lista.</Empty>
          )}
        </Panel>
      </div>
    </div>
  );
}

export default function BackofficeHome() {
  return (
    <BackofficeShell title="Painel" description="Como o Noma está hoje.">
      <Dashboard />
    </BackofficeShell>
  );
}
