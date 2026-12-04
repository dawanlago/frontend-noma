import {
  HiArrowTrendingDown,
  HiArrowTrendingUp,
  HiOutlineChartBar,
} from "react-icons/hi2";
import { computeYearTotals } from "@/lib/finance/metrics";
import { monthName } from "@/lib/finance/model";
import type { FinanceMonthSummary } from "@/types";
import { currentMonthISO, formatCurrencyBRL } from "@/utils/format";
import StatCard from "./StatCard";

interface YearViewProps {
  year: string;
  months: FinanceMonthSummary[];
  isLoading: boolean;
  error: string;
  onOpenMonth: (month: string) => void;
}

export default function YearView({
  year,
  months,
  isLoading,
  error,
  onOpenMonth,
}: YearViewProps) {
  const totals = computeYearTotals(months);
  const current = currentMonthISO();

  return (
    <div className="grid gap-6">
      <section className="noma-stagger grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Faturamento recebido no ano"
          value={formatCurrencyBRL(totals.received)}
          tone="sage"
          icon={<HiArrowTrendingUp className="h-4 w-4" />}
          loading={isLoading}
          text={
            totals.pending > 0
              ? `${formatCurrencyBRL(totals.pending)} ainda a receber.`
              : undefined
          }
        />
        <StatCard
          label="Despesas pagas no ano"
          value={formatCurrencyBRL(totals.expenses)}
          tone="burgundy"
          icon={<HiArrowTrendingDown className="h-4 w-4" />}
          loading={isLoading}
        />
        <StatCard
          label="Resultado acumulado"
          value={formatCurrencyBRL(totals.result)}
          tone={totals.result < 0 ? "burgundy" : "default"}
          icon={<HiOutlineChartBar className="h-4 w-4" />}
          loading={isLoading}
        />
      </section>

      <section className="card overflow-hidden">
        <div className="border-b border-charcoal/[0.06] px-4 py-4 sm:p-5">
          <h2 className="text-base font-semibold text-charcoal">
            Resumo de {year}
          </h2>
          <p className="text-sm text-charcoal/55">
            Toque em um mês para ver as movimentações.
          </p>
        </div>
        {error ? (
          <p className="p-5 text-sm text-burgundy">{error}</p>
        ) : (
          <>
            {/* Celular: um mês por linha (resultado em destaque, recebido/despesas/a receber abaixo). */}
            <ul className="divide-y divide-charcoal/[0.06] sm:hidden">
              {isLoading
                ? Array.from({ length: 6 }).map((_, index) => (
                    <li key={index} className="px-4 py-3">
                      <div className="skeleton h-10" />
                    </li>
                  ))
                : months.map((row) => {
                    const empty =
                      !row.received && !row.expenses && !row.pending;
                    return (
                      <li key={row.month}>
                        <button
                          type="button"
                          onClick={() => onOpenMonth(row.month)}
                          className={`grid w-full gap-1 px-4 py-3 text-left transition hover:bg-beige/60 ${empty ? "opacity-50" : ""}`}
                        >
                          <span className="flex items-baseline justify-between gap-3">
                            <span className="text-sm font-semibold text-charcoal">
                              {monthName(row.month)}
                              {row.month === current ? (
                                <span className="chip ml-2 bg-tan/10 text-tan">
                                  Atual
                                </span>
                              ) : null}
                            </span>
                            <span
                              data-money
                              className={`text-sm font-semibold tabular-nums ${row.result < 0 ? "text-burgundy" : "text-charcoal"}`}
                            >
                              {formatCurrencyBRL(row.result)}
                            </span>
                          </span>
                          <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-charcoal/55 tabular-nums">
                            <span data-money>
                              ↑ {formatCurrencyBRL(row.received)}
                            </span>
                            <span data-money>
                              ↓ {formatCurrencyBRL(row.expenses)}
                            </span>
                            {row.pending > 0 ? (
                              <span data-money className="text-gold">
                                A receber {formatCurrencyBRL(row.pending)}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      </li>
                    );
                  })}
              {!isLoading && months.length ? (
                <li className="flex items-baseline justify-between gap-3 bg-beige px-4 py-3 text-sm font-semibold">
                  <span>Total</span>
                  <span
                    data-money
                    className={`tabular-nums ${totals.result < 0 ? "text-burgundy" : ""}`}
                  >
                    {formatCurrencyBRL(totals.result)}
                  </span>
                </li>
              ) : null}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="data-table min-w-[620px] text-sm">
                <thead>
                  <tr>
                    <th className="px-5 py-3 text-left">Mês</th>
                    <th className="px-5 py-3 text-right">Recebido</th>
                    <th className="px-5 py-3 text-right">Despesas</th>
                    <th className="px-5 py-3 text-right">Resultado</th>
                    <th className="px-5 py-3 text-right">A receber</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading
                    ? Array.from({ length: 6 }).map((_, index) => (
                        <tr key={index}>
                          <td colSpan={5} className="px-5 py-3">
                            <div className="skeleton h-5" />
                          </td>
                        </tr>
                      ))
                    : months.map((row) => {
                        const empty =
                          !row.received && !row.expenses && !row.pending;
                        return (
                          <tr
                            key={row.month}
                            className={`cursor-pointer ${empty ? "text-charcoal/40" : ""}`}
                            onClick={() => onOpenMonth(row.month)}
                          >
                            <td className="px-5 py-3 font-semibold text-charcoal">
                              {monthName(row.month)}
                              {row.month === current ? (
                                <span className="chip ml-2 bg-tan/10 text-tan">
                                  Atual
                                </span>
                              ) : null}
                            </td>
                            <td className="px-5 py-3 text-right tabular-nums">
                              {formatCurrencyBRL(row.received)}
                            </td>
                            <td className="px-5 py-3 text-right tabular-nums">
                              {formatCurrencyBRL(row.expenses)}
                            </td>
                            <td
                              className={`px-5 py-3 text-right font-semibold tabular-nums ${
                                row.result < 0
                                  ? "text-burgundy"
                                  : row.result > 0
                                    ? "text-charcoal"
                                    : ""
                              }`}
                            >
                              {formatCurrencyBRL(row.result)}
                            </td>
                            <td
                              className={`px-5 py-3 text-right tabular-nums ${row.pending > 0 ? "text-gold" : ""}`}
                            >
                              {formatCurrencyBRL(row.pending)}
                            </td>
                          </tr>
                        );
                      })}
                </tbody>
                {!isLoading && months.length ? (
                  <tfoot>
                    <tr className="bg-beige font-semibold">
                      <td className="px-5 py-3">Total</td>
                      <td className="px-5 py-3 text-right tabular-nums">
                        {formatCurrencyBRL(totals.received)}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums">
                        {formatCurrencyBRL(totals.expenses)}
                      </td>
                      <td
                        className={`px-5 py-3 text-right tabular-nums ${totals.result < 0 ? "text-burgundy" : ""}`}
                      >
                        {formatCurrencyBRL(totals.result)}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums">
                        {formatCurrencyBRL(totals.pending)}
                      </td>
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
