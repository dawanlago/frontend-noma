import { useState, type ReactNode } from "react";
import { SCENARIO_LABELS, type RowKey, type Status } from "@/lib/planning/calc";
import { fmtCompact, fmtMoney, fmtNumber, fmtPct, fmtProjects } from "@/lib/planning/format";
import { BarChart, HBarChart } from "./Charts";
import type { TabKey, TabProps } from "./types";
import { COLORS, Help, StatusChip } from "./ui";

function Card({
  label,
  value,
  sub,
  onClick,
  status,
  help,
  money = true,
}: {
  label: string;
  value: string;
  sub: ReactNode;
  onClick?: () => void;
  status?: Status;
  help?: string;
  money?: boolean;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick?.();
        }
      }}
      className="card flex min-w-0 cursor-pointer flex-col items-start p-3.5 text-left transition hover:border-tan/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40 sm:p-4"
    >
      <span className="flex w-full items-start justify-between gap-1">
        <span className="label-caps leading-4">{label}</span>
        {help ? <Help text={help} /> : null}
      </span>
      <span data-money={money || undefined} className="mt-2 break-words text-[19px] font-semibold leading-tight tracking-tight text-charcoal [font-variant-numeric:tabular-nums] sm:text-[22px]">
        {value}
      </span>
      <span className="mt-1 text-[12px] text-charcoal/55">{sub}</span>
      {status && status !== "none" ? (
        <span className="mt-2">
          <StatusChip status={status} compact />
        </span>
      ) : null}
    </div>
  );
}

/** Dashboard: somente leitura, o planejado do cenário ativo. */
export default function DashboardTab({ inputs, results, update, goTo, year }: TabProps) {
  const s = results.summary;
  const q = results.projection.quarters;
  const [how, setHow] = useState(false);
  const ytd = Object.fromEntries(results.comparison.ytd.map((line) => [line.key, line.status])) as Partial<Record<RowKey, Status>>;
  const launched = results.launched.some(Boolean);
  const badge = (key: RowKey) => (launched ? ytd[key] : undefined);
  const go = (anchor: string, tab: TabKey = "projecao") => () => goTo(tab, anchor);
  const quarterRows: { label: string; key: RowKey | "share"; bold?: boolean }[] = [
    { label: "Receita bruta", key: "gross" },
    { label: "Margem de contribuição", key: "cm", bold: true },
    { label: "Despesas fixas", key: "fixedTotal" },
    { label: "EBITDA", key: "ebitda", bold: true },
    { label: "Dívidas", key: "debts" },
    { label: "Lucro líquido", key: "netProfit", bold: true },
    { label: "Caixa no fim do período", key: "cash" },
    { label: "% da receita do ano", key: "share" },
  ];
  const year_ = results.projection.year;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[13px] text-charcoal/60">Orçamento {year}</p>
        <p className="text-[15px] font-semibold text-charcoal">
          Cenário {SCENARIO_LABELS[s.scenario]} · {fmtProjects(s.projects)} projetos · ticket médio <span data-money>{fmtMoney(s.ticket)}</span>
        </p>
      </div>

      <section aria-label="Resultado do ano" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card label="Receita bruta" value={fmtCompact(s.gross)} sub={`${fmtProjects(s.projects)} projetos`} onClick={go("secao-a")} status={badge("gross")} />
        <Card
          label="Margem de contribuição"
          value={fmtCompact(s.cm)}
          sub={`${fmtPct(s.cmPctNet)} da receita líquida`}
          onClick={go("secao-c")}
          status={badge("cm")}
          help="O que os projetos deixam para pagar a estrutura da produtora."
        />
        <Card label="EBITDA" value={fmtCompact(s.ebitda)} sub={`${fmtPct(s.ebitdaPctGross)} da receita bruta`} onClick={go("secao-d")} status={badge("ebitda")} help="Resultado da operação, antes das dívidas." />
        <Card label="Lucro líquido" value={fmtCompact(s.netProfit)} sub={`${fmtPct(s.netPctGross)} da receita bruta`} onClick={go("secao-e")} status={badge("netProfit")} help="O que sobra no fim, depois de pagar tudo." />
        <Card label="Caixa no fim do ano" value={fmtCompact(s.finalCash)} sub={<span data-money>começa em {fmtMoney(s.initialCash)}</span>} onClick={go("secao-g")} status={badge("cash")} />
        <Card label="Ticket médio" value={fmtMoney(s.ticket)} sub={`${fmtNumber(s.projectsPerMonth, 1)} projetos por mês`} onClick={go("secao-a")} status={badge("ticket")} />
        <Card label="Despesa fixa por mês" value={fmtMoney(s.fixedPerMonth)} sub={`${fmtPct(s.fixedPctNet)} da receita líquida`} onClick={go("secao-d")} status={badge("fixedTotal")} />
        <Card
          label="Ponto de equilíbrio"
          value={s.breakevenProjects === null ? "—" : `${s.breakevenProjects} projetos`}
          sub={s.breakevenPerMonth === null ? "—" : `${fmtNumber(s.breakevenPerMonth, 1)} projetos por mês`}
          money={false}
          onClick={() => setHow(true)}
          help="Projetos no ano para a margem pagar as despesas fixas (veja “Como calculamos”)."
        />
        <Card
          label="Folga até o equilíbrio"
          value={s.slackProjects === null ? "—" : `${fmtProjects(s.slackProjects)} projetos`}
          sub={`${fmtPct(s.slackPct)} de folga`}
          money={false}
          onClick={() => setHow(true)}
        />
        <Card label="Pior trimestre de resultado" value={fmtMoney(s.worstQuarter.netProfit)} sub={`${s.worstQuarter.index + 1}º trimestre (lucro líquido)`} onClick={() => goTo("projetado")} />
      </section>

      <section className="card overflow-hidden">
        <h2 className="px-4 pt-4 text-[15px] font-semibold text-charcoal sm:px-5">Resultado por trimestre</h2>
        <div className="plan-scroll mt-2 overflow-x-auto">
          <table className="w-full min-w-[640px] border-separate border-spacing-0 text-[13px]">
            <thead>
              <tr className="text-left text-[12px] text-charcoal/60">
                <th className="sticky left-0 z-10 bg-surface px-4 py-2 font-semibold sm:px-5">&nbsp;</th>
                {["1º tri", "2º tri", "3º tri", "4º tri", "Ano"].map((label) => (
                  <th key={label} className="px-3 py-2 text-right font-semibold">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {quarterRows.map((row) => (
                <tr key={row.key} className={row.bold ? "font-semibold" : ""}>
                  <td className="sticky left-0 z-10 border-t border-charcoal/[0.06] bg-surface px-4 py-2 text-charcoal sm:px-5">{row.label}</td>
                  {[...q, year_].map((col, index) => (
                    <td key={index} data-money={row.key !== "share" || undefined} className="border-t border-charcoal/[0.06] px-3 py-2 text-right tabular-nums text-charcoal">
                      {row.key === "share"
                        ? fmtPct(index < 4 ? (s.gross ? ((col.gross as number) / s.gross) * 100 : null) : s.gross ? 100 : null)
                        : fmtMoney(col[row.key], false)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-4 sm:p-5">
          <h2 className="mb-2 text-[15px] font-semibold text-charcoal">Receita bruta e EBITDA por trimestre</h2>
          <BarChart
            label="Receita bruta e EBITDA por trimestre"
            categories={["1º tri", "2º tri", "3º tri", "4º tri"]}
            series={[
              { label: "Receita bruta", color: COLORS.revenue, values: q.map((row) => row.gross) },
              { label: "EBITDA", color: COLORS.profit, values: q.map((row) => row.ebitda) },
            ]}
          />
        </section>
        <section className="card p-4 sm:p-5">
          <h2 className="mb-2 text-[15px] font-semibold text-charcoal">Caixa no fim de cada trimestre</h2>
          <BarChart label="Caixa no fim de cada trimestre" categories={["1º tri", "2º tri", "3º tri", "4º tri"]} series={[{ label: "Caixa", color: COLORS.cash, values: q.map((row) => row.cash) }]} />
        </section>
      </div>
      <section className="card p-4 sm:p-5">
        <h2 className="mb-3 text-[15px] font-semibold text-charcoal">Para onde vai a receita</h2>
        <HBarChart
          label="Para onde vai a receita"
          total={s.gross}
          items={s.whereRevenueGoes.map((item) => ({ label: item.label, value: item.value, highlight: item.key === "netProfit" }))}
        />
      </section>

      <section className="card overflow-hidden">
        <button type="button" aria-expanded={how} onClick={() => setHow(!how)} className="flex min-h-[52px] w-full items-center justify-between px-4 text-left sm:px-5">
          <span className="text-[15px] font-semibold text-charcoal">Como calculamos</span>
          <span aria-hidden className="text-lg text-charcoal/60">{how ? "−" : "+"}</span>
        </button>
        {how ? (
          <div className="space-y-2 border-t border-charcoal/[0.06] px-4 py-4 text-[13px] text-charcoal/75 sm:px-5">
            <p>
              Margem que cada projeto deixa para pagar o fixo = margem de contribuição do ano ÷ projetos do ano ={" "}
              <b data-money>{fmtMoney(s.cmPerProject, true)}</b>.
            </p>
            <p>
              Despesa fixa do ano (sem dívidas) = <b data-money>{fmtMoney(s.fixedTotal, true)}</b>. Dívidas do ano = <b data-money>{fmtMoney(s.debts, true)}</b>.
            </p>
            <p>
              Projetos para empatar o caixa no ano = {s.breakevenWithDebt ? "(despesa fixa + dívidas)" : "despesa fixa"} ÷ margem por projeto ={" "}
              <b>{fmtNumber(s.breakevenExact, 2)}</b> → <b>{s.breakevenProjects ?? "—"} projetos</b> (arredondado para cima).
            </p>
            <p>
              Folga = projetos do cenário − projetos para empatar = <b>{fmtProjects(s.slackProjects)}</b>.
            </p>
            <div className="rounded-xl bg-beige p-3">
              <p className="font-semibold text-charcoal">Ponto de equilíbrio com ou sem dívidas? (decisão em aberto)</p>
              <p className="mt-1">
                Especificação: sem dívidas ({fmtNumber(s.breakevenWithDebt ? s.breakevenAltExact : s.breakevenExact, 1)}). Protótipo: somando as dívidas (
                {fmtNumber(s.breakevenWithDebt ? s.breakevenExact : s.breakevenAltExact, 1)}).
              </p>
              <label className="mt-2 inline-flex min-h-[44px] items-center gap-2 font-medium text-charcoal">
                <input
                  type="checkbox"
                  checked={inputs.breakevenWithDebt}
                  onChange={(event) => update((current) => ({ ...current, breakevenWithDebt: event.target.checked }))}
                />
                Somar as dívidas às despesas fixas no ponto de equilíbrio
              </label>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
