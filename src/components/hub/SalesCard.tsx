import { useState } from "react";
import HideValuesToggle from "@/components/ui/HideValuesToggle";
import { useValuesHidden } from "@/lib/privacy";
import type { DashboardData } from "@/lib/resources";
import { formatCurrencyBRL } from "@/utils/format";
import HubCard, { Segmented } from "./HubCard";

type Range = "week" | "month" | "year";

const RANGES: { value: Range; label: string }[] = [
  { value: "week", label: "Semana" },
  { value: "month", label: "Mês" },
  { value: "year", label: "Ano" },
];

const PERIOD: Record<Range, string> = { week: "nesta semana", month: "neste mês", year: "neste ano" };

/** "Resultado de vendas": valor ganho por período, o período atual em dourado. */
export default function SalesCard({
  series,
  className = "",
  fill,
}: {
  series?: DashboardData["salesSeries"];
  className?: string;
  /** No computador o gráfico cresce até o fim da coluna (o cartão é o último dela). */
  fill?: boolean;
}) {
  const [range, setRange] = useState<Range>("week");
  const [hidden] = useValuesHidden();
  const buckets = series?.[range] || [];
  const max = Math.max(1, ...buckets.map((bucket) => bucket.value));
  const total = buckets.reduce((sum, bucket) => sum + bucket.value, 0);
  const count = buckets.reduce((sum, bucket) => sum + bucket.count, 0);

  return (
    <HubCard title="Resultado de vendas" action={
        <span className="flex items-center gap-1.5">
          <HideValuesToggle compact />
          <Segmented label="Período" value={range} options={RANGES} onChange={setRange} />
        </span>
      } className={className}>
      <div className="mb-4 flex flex-wrap items-baseline gap-x-2">
        <span data-money className="text-[24px] font-semibold tracking-tight tabular-nums text-charcoal">
          {formatCurrencyBRL(total)}
        </span>
        <span className="text-[12px] text-charcoal/45">
          {count} {count === 1 ? "venda" : "vendas"} {PERIOD[range]}
        </span>
      </div>
      <div className={`flex h-44 items-end gap-2 sm:gap-3 ${fill ? "xl:h-auto xl:min-h-[6rem] xl:flex-1" : ""}`} role="img" aria-label={`Valor ganho ${PERIOD[range]}`}>
        {buckets.map((bucket) => {
          const height = bucket.value ? Math.max((bucket.value / max) * 100, 14) : 14;
          return (
            <div key={bucket.key} className="flex h-full min-w-0 flex-1 items-end justify-center">
              <div
                title={hidden ? bucket.label : `${bucket.label}: ${formatCurrencyBRL(bucket.value)} (${bucket.count})`}
                className={`w-full max-w-[44px] rounded-full transition-all duration-700 ease-out-expo ${
                  bucket.current ? "bg-tan" : bucket.value ? "bg-charcoal/25" : "bg-charcoal/[0.1]"
                }`}
                style={{ height: `${height}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2 sm:gap-3">
        {buckets.map((bucket) => (
          <span key={bucket.key} className={`min-w-0 flex-1 truncate text-center text-[11px] ${bucket.current ? "font-semibold text-charcoal" : "text-charcoal/45"}`}>
            {bucket.label}
          </span>
        ))}
      </div>
    </HubCard>
  );
}
