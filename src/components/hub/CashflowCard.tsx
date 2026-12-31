import type { DashboardData } from "@/lib/resources";
import { useValuesHidden } from "@/lib/privacy";
import { formatCurrencyBRL } from "@/utils/format";
import HubCard from "./HubCard";

const monthName = (month: string) => new Date(`${month}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");

/** "Recebido e despesas" (Gestão): os últimos 6 meses lado a lado. */
export default function CashflowCard({ series, className = "" }: { series: NonNullable<NonNullable<DashboardData["finance"]>["series"]>; className?: string }) {
  const [hidden] = useValuesHidden();
  const max = Math.max(1, ...series.flatMap((item) => [item.received, item.expenses]));
  const bar = (value: number) => `${value > 0 ? Math.max((value / max) * 100, 3) : 1}%`;
  return (
    <HubCard
      title="Recebido e despesas"
      className={className}
      action={
        <span className="flex items-center gap-3 text-[11.5px] text-charcoal/55">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-tan" aria-hidden /> Recebido
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-charcoal/30" aria-hidden /> Despesas
          </span>
        </span>
      }
    >
      <div className="flex min-h-[9rem] flex-1 gap-2 sm:gap-4">
        {series.map((item) => (
          <div
            key={item.month}
            className="flex min-w-0 flex-1 flex-col"
            title={hidden ? monthName(item.month) : `${monthName(item.month)}: recebido ${formatCurrencyBRL(item.received)}, despesas ${formatCurrencyBRL(item.expenses)}`}
          >
            <div className="flex min-h-0 flex-1 items-end justify-center gap-1">
              <span className="w-full max-w-[18px] rounded-t bg-tan" style={{ height: bar(item.received) }} />
              <span className="w-full max-w-[18px] rounded-t bg-charcoal/30" style={{ height: bar(item.expenses) }} />
            </div>
            <span className="mt-2 text-center text-[11px] text-charcoal/50">{monthName(item.month)}</span>
          </div>
        ))}
      </div>
    </HubCard>
  );
}
