import { useCallback, useState } from "react";
import { HiOutlineArrowDownTray } from "react-icons/hi2";
import BackofficeShell from "@/components/backoffice/BackofficeShell";
import { ChargeChip, Empty, Kpi, LoadError, Panel, RankBars, RevenueChart, chargeLabel, fieldClass, fieldLabel, useLoad } from "@/components/backoffice/parts";
import DateInput from "@/components/ui/DateInput";
import { METHOD_LABELS, backofficeApi, centsToCsv, formatCents, toCsv } from "@/lib/backoffice";
import { downloadFile } from "@/utils/document";
import { formatDateOnly, todayISO } from "@/utils/format";

/** Primeiro e último dia do mês, `offset` meses a partir do atual. */
function monthRange(firstOffset: number, lastOffset = firstOffset) {
  const [year, month] = todayISO().split("-").map(Number);
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  return { from: iso(new Date(Date.UTC(year, month - 1 + firstOffset, 1))), to: iso(new Date(Date.UTC(year, month + lastOffset, 0))) };
}

const year = () => todayISO().slice(0, 4);
const PRESETS = [
  { label: "Este mês", range: () => monthRange(0) },
  { label: "Mês passado", range: () => monthRange(-1) },
  { label: "Últimos 3 meses", range: () => monthRange(-2, 0) },
  { label: "Este ano", range: () => ({ from: `${year()}-01-01`, to: `${year()}-12-31` }) },
];

const plural = (count: number) => `${count} ${count === 1 ? "cobrança" : "cobranças"}`;

function Reports() {
  const [range, setRange] = useState(() => monthRange(0));
  const { data, error, reload } = useLoad(useCallback(() => backofficeApi.reports(range.from, range.to), [range]));

  function exportCsv() {
    if (!data) return;
    downloadFile(
      `cobrancas-noma-${range.from}-a-${range.to}.csv`,
      toCsv([
        ["Nº", "Cliente", "E-mail", "Descrição", "Vencimento", "Valor (R$)", "Situação", "Pago em", "Forma"],
        ...data.charges.map((charge) => [
          charge.number,
          charge.customerName,
          charge.customerEmail,
          charge.description,
          formatDateOnly(charge.dueDate),
          centsToCsv(charge.amountCents),
          chargeLabel(charge.state),
          formatDateOnly(charge.paidDate),
          METHOD_LABELS[charge.method] || "",
        ]),
      ]),
      "text/csv;charset=utf-8",
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((preset) => {
            const target = preset.range();
            return (
              <button key={preset.label} type="button" className="pill" aria-pressed={target.from === range.from && target.to === range.to} onClick={() => setRange(target)}>
                {preset.label}
              </button>
            );
          })}
        </div>
        <label className={fieldLabel}>
          De
          <DateInput className={fieldClass} value={range.from} onChange={(from) => from && setRange({ ...range, from })} />
        </label>
        <label className={fieldLabel}>
          Até
          <DateInput className={fieldClass} value={range.to} onChange={(to) => to && setRange({ ...range, to })} />
        </label>
        <button type="button" className="btn-secondary ml-auto" onClick={exportCsv} disabled={!data?.charges.length}>
          <HiOutlineArrowDownTray className="h-4 w-4" /> Baixar planilha
        </button>
      </div>

      {error ? (
        <LoadError message={error} onRetry={() => void reload()} />
      ) : !data ? (
        <div className="skeleton h-72 rounded-3xl" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Recebido no período" value={formatCents(data.received.cents)} hint={plural(data.received.count)} />
            <Kpi label="Previsto (vence no período)" value={formatCents(data.expected.cents)} hint={plural(data.expected.count)} />
            <Kpi label="Ainda em aberto" value={formatCents(data.open.cents)} hint={plural(data.open.count)} />
            <Kpi label="Vencido" value={formatCents(data.overdue.cents)} hint={plural(data.overdue.count)} />
          </div>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Panel title="Recebido e previsto por mês">
              <RevenueChart rows={data.revenue} />
            </Panel>
            <Panel title="Cadastros no período">
              <dl className="divide-y divide-charcoal/[0.07] text-[13px]">
                {[
                  ["Usuários novos", data.newUsers],
                  ["Contas novas", data.newAccounts],
                  ["Cortesias dadas", data.courtesies],
                  ["Cobranças canceladas", data.canceled.count],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between py-3">
                    <dt className="text-charcoal/70">{label}</dt>
                    <dd className="text-lg font-semibold tabular-nums text-charcoal">{value}</dd>
                  </div>
                ))}
              </dl>
            </Panel>
            <Panel title="Quem mais pagou">
              <RankBars rows={data.byCustomer.slice(0, 8)} empty="Nada recebido neste período." />
            </Panel>
            <Panel title="Forma de pagamento">
              <RankBars rows={data.byMethod.map((row) => ({ ...row, name: METHOD_LABELS[row.name] || row.name }))} empty="Nada recebido neste período." />
            </Panel>
          </div>
          <Panel title="Cobranças do período" hint="Que vencem ou foram pagas entre as datas escolhidas">
            {data.charges.length ? (
              <div className="-mx-5 -mb-5 max-h-[420px] overflow-auto">
                <table className="data-table min-w-[640px] text-left text-[13px]">
                  <thead className="sticky top-0">
                    <tr>
                      {["Nº", "Cliente", "Vencimento", "Pago em", "Situação", "Valor"].map((label) => (
                        <th key={label} className={`px-5 py-2.5 ${label === "Valor" ? "text-right" : ""}`}>
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.charges.map((charge) => (
                      <tr key={charge._id}>
                        <td className="px-5 py-2.5 tabular-nums text-charcoal/60">{charge.number}</td>
                        <td className="px-5 py-2.5 font-semibold text-charcoal">{charge.customerName}</td>
                        <td className="px-5 py-2.5 tabular-nums text-charcoal/75">{formatDateOnly(charge.dueDate)}</td>
                        <td className="px-5 py-2.5 tabular-nums text-charcoal/75">{formatDateOnly(charge.paidDate) || "—"}</td>
                        <td className="px-5 py-2.5">
                          <ChargeChip state={charge.state} />
                        </td>
                        <td className="px-5 py-2.5 text-right font-semibold tabular-nums text-charcoal">{formatCents(charge.amountCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>Nenhuma cobrança neste período.</Empty>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}

export default function BackofficeReports() {
  return (
    <BackofficeShell title="Relatórios" description="Escolha o período e baixe a planilha se precisar.">
      <Reports />
    </BackofficeShell>
  );
}
