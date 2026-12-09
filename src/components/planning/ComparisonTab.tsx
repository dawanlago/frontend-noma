import { useState } from "react";
import { MONTH_LABELS, MONTH_NAMES, STATUS_LABELS, type ComparisonLine, type Status } from "@/lib/planning/calc";
import { fmtDiff, fmtMoney, fmtNumber, fmtUnit } from "@/lib/planning/format";
import { LineChart } from "./Charts";
import type { TabProps } from "./types";
import { COLORS, StatusChip } from "./ui";

/** Frase de leitura no topo (gerada a partir da comparação). */
function sentence(lines: { month: ComparisonLine[]; ytd: ComparisonLine[]; forecast: ComparisonLine[] }, ref: number): string {
  const month = lines.month.find((line) => line.key === "gross");
  const ytd = lines.ytd.find((line) => line.key === "gross");
  const forecast = lines.forecast.find((line) => line.key === "gross");
  if (!month || month.variation === null) return `Sem receita lançada em ${MONTH_NAMES[ref - 1]}. Lance o Realizado do mês para ver a comparação.`;
  const how = (value: number) => (Math.abs(value) < 0.05 ? "igual ao projetado" : `${fmtNumber(Math.abs(value), 1)}% ${value < 0 ? "abaixo" : "acima"} do projetado`);
  const parts = [`Em ${MONTH_NAMES[ref - 1]} a receita ficou ${how(month.variation)}`];
  if (ytd && ytd.variation !== null) parts.push(`no ano, você está ${how(ytd.variation).replace("igual ao projetado", "no projetado")}`);
  if (forecast && forecast.actual !== null) parts.push(`e o fechamento previsto é ${fmtMoney(forecast.actual)}`);
  return `${parts.join("; ")}.`;
}

function Block({
  title,
  lines,
  actualLabel,
  month,
  comments,
  onComment,
}: {
  title: string;
  lines: ComparisonLine[];
  actualLabel: string;
  month: number;
  comments: Record<string, string>;
  onComment: (key: string, text: string) => void;
}) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  return (
    <section className="card overflow-hidden">
      <h2 className="px-4 pt-4 text-[15px] font-semibold text-charcoal sm:px-5">{title}</h2>
      <div className="plan-scroll mt-2 overflow-x-auto">
        <table className="w-full min-w-[720px] border-separate border-spacing-0 text-[13px]">
          <thead>
            <tr className="text-[12px] text-charcoal/60">
              <th scope="col" className="sticky left-0 z-10 bg-surface px-4 py-2 text-left font-semibold sm:px-5">
                Indicador
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Projetado</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">{actualLabel}</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Diferença</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Variação</th>
              <th scope="col" className="px-3 py-2 text-left font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => {
              const commentKey = `${month}:${line.key}`;
              const comment = comments[commentKey] || "";
              const canComment = line.status === "bad" || !!comment;
              return [
                <tr
                  key={line.key}
                  className={canComment ? "cursor-pointer hover:bg-charcoal/[0.03]" : ""}
                  onClick={canComment ? () => setOpenKey(openKey === line.key ? null : line.key) : undefined}
                >
                  <th scope="row" className="sticky left-0 z-10 border-t border-charcoal/[0.06] bg-surface px-4 py-2 text-left font-medium text-charcoal sm:px-5">
                    {line.label}
                    {canComment ? <span className="ml-1 text-[11px] font-normal text-tan">{comment ? "· comentário" : "· comentar"}</span> : null}
                  </th>
                  <td data-money className="border-t border-charcoal/[0.06] px-3 py-2 text-right tabular-nums">{fmtUnit(line.projected, line.unit)}</td>
                  <td data-money className="border-t border-charcoal/[0.06] px-3 py-2 text-right font-semibold tabular-nums">{fmtUnit(line.actual, line.unit)}</td>
                  <td data-money className="border-t border-charcoal/[0.06] px-3 py-2 text-right tabular-nums">{fmtDiff(line.diff, line.unit)}</td>
                  <td className="border-t border-charcoal/[0.06] px-3 py-2 text-right tabular-nums">
                    {line.variation === null ? "—" : line.unit === "pct" ? fmtDiff(line.variation, "pct") : `${line.variation > 0 ? "+" : line.variation < 0 ? "−" : ""}${fmtNumber(Math.abs(line.variation), 1)}%`}
                  </td>
                  <td className="border-t border-charcoal/[0.06] px-3 py-2">
                    <StatusChip status={line.status} compact />
                  </td>
                </tr>,
                openKey === line.key ? (
                  <tr key={`${line.key}-c`}>
                    <td colSpan={6} className="bg-beige px-4 py-3 sm:px-5">
                      <label className="block text-[12px] font-semibold text-charcoal/70">
                        Por que aconteceu / o que vamos fazer
                        <textarea
                          className="input-search mt-1 min-h-[72px]"
                          value={comment}
                          onClick={(event) => event.stopPropagation()}
                          onChange={(event) => onComment(commentKey, event.target.value)}
                        />
                      </label>
                    </td>
                  </tr>
                ) : null,
              ];
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Projetado × Realizado: mês, acumulado e fechamento previsto, com semáforo. */
export default function ComparisonTab({ inputs, results, update, refMonth, setRefMonth }: TabProps) {
  const c = results.comparison;
  const onComment = (key: string, text: string) =>
    update((current) => {
      const comments = { ...current.comments };
      if (text.trim()) comments[key] = text;
      else delete comments[key];
      return { ...current, comments };
    });
  const counters: Status[] = ["ok", "warn", "bad", "none"];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-[13px] font-semibold text-charcoal" htmlFor="pxr-month">
          Mês de referência
        </label>
        <select id="pxr-month" className="input-search h-11 w-auto" value={refMonth} onChange={(event) => setRefMonth(Number(event.target.value))}>
          {MONTH_LABELS.map((label, index) => (
            <option key={label} value={index + 1}>
              {MONTH_NAMES[index]}
              {results.launched[index] ? "" : " (sem realizado)"}
            </option>
          ))}
        </select>
      </div>
      {!results.launched[refMonth - 1] ? (
        <p role="status" className="rounded-xl bg-gold/10 px-3 py-2 text-[13px] text-charcoal">
          {MONTH_NAMES[refMonth - 1][0].toUpperCase() + MONTH_NAMES[refMonth - 1].slice(1)} ainda não tem realizado lançado: as linhas ficam “Sem dado”.
        </p>
      ) : null}
      <p className="card p-4 text-[14px] font-medium leading-relaxed text-charcoal sm:p-5">{sentence(c, refMonth)}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Contagem do acumulado">
        {counters.map((status) => (
          <div key={status} className="card flex items-center justify-between gap-2 p-3">
            <StatusChip status={status} compact />
            <span className="text-[20px] font-semibold tabular-nums text-charcoal" aria-label={`${c.counts[status]} indicadores ${STATUS_LABELS[status]}`}>
              {c.counts[status]}
            </span>
          </div>
        ))}
      </div>
      <Block title={`No mês: ${MONTH_NAMES[refMonth - 1]}`} lines={c.month} actualLabel="Realizado" month={refMonth} comments={inputs.comments} onComment={onComment} />
      <Block title={`Acumulado do ano (jan a ${MONTH_LABELS[refMonth - 1].toLowerCase()})`} lines={c.ytd} actualLabel="Realizado" month={refMonth} comments={inputs.comments} onComment={onComment} />
      <Block title="Fechamento previsto do ano" lines={c.forecast} actualLabel="Previsão de fechamento" month={refMonth} comments={inputs.comments} onComment={onComment} />
      <p className="text-[12px] text-charcoal/50">
        Status: no alvo se igual ou melhor que o projetado; atenção até 10% pior (1 ponto percentual nos indicadores em %); fora do alvo acima disso. Em custos e despesas, menos é melhor.
        Acumulado com algum mês sem o valor fica “Sem dado”. Previsão = realizado até o mês + projetado dos meses seguintes. Toque numa linha “Fora do alvo” para comentar.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-4 sm:p-5">
          <h2 className="mb-2 text-[15px] font-semibold text-charcoal">Receita projetada × realizada</h2>
          <LineChart
            label="Receita projetada e realizada por mês"
            labels={MONTH_LABELS}
            series={[
              { label: "Projetada", color: COLORS.revenue, values: results.projection.months.map((row) => row.gross), dashed: true },
              { label: "Realizada", color: COLORS.revenue, values: results.actualRows.map((row) => row.gross) },
            ]}
          />
        </section>
        <section className="card p-4 sm:p-5">
          <h2 className="mb-2 text-[15px] font-semibold text-charcoal">Caixa projetado × realizado</h2>
          <LineChart
            label="Caixa projetado e realizado por mês"
            labels={MONTH_LABELS}
            series={[
              { label: "Projetado", color: COLORS.cash, values: results.projection.months.map((row) => row.cash), dashed: true },
              { label: "Realizado", color: COLORS.cash, values: results.actualRows.map((row) => row.cash) },
            ]}
          />
        </section>
      </div>
    </div>
  );
}
