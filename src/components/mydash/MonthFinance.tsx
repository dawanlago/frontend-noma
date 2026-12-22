import Link from "next/link";
import HubCard from "@/components/hub/HubCard";
import type { FinanceMonth } from "@/lib/myDashboard";
import { formatCurrencyBRL, formatDateOnly } from "@/utils/format";

const LINK = "text-[12.5px] font-semibold text-tan hover:underline";

/** Recebido no mês, meta e próximos lançamentos (só para quem tem o Financeiro). */
export default function MonthFinance({ finance }: { finance: FinanceMonth }) {
  const { received, goal, pct, missing, upcoming } = finance;
  const month = new Date(`${finance.month}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "long" });
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)]">
      <HubCard title={`Recebido em ${month}`}>
        <p className="break-words text-[30px] font-semibold leading-none tracking-tight tabular-nums text-charcoal" data-money>
          {formatCurrencyBRL(received)}
        </p>
        <div className="mt-auto pt-4">
          <Link href="/financeiro" className={LINK}>Lançar recebimento</Link>
        </div>
      </HubCard>
      <HubCard title="Meta do mês">
        {pct === null ? (
          <>
            <p className="text-[13px] leading-relaxed text-charcoal/60">Defina a meta do mês no Financeiro para acompanhar aqui.</p>
            <div className="mt-auto pt-4">
              <Link href="/financeiro" className={LINK}>Definir meta</Link>
            </div>
          </>
        ) : (
          <>
            <p className="text-[30px] font-semibold leading-none tracking-tight tabular-nums text-charcoal">{pct}%</p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-charcoal/[0.1]" role="progressbar" aria-label="Meta do mês" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, pct)}>
              <div className="h-full rounded-full bg-tan" style={{ width: `${Math.min(100, pct)}%` }} />
            </div>
            <p className="mt-2.5 text-[12.5px] text-charcoal/60" data-money>
              {missing ? `Faltam ${formatCurrencyBRL(missing)} de ${formatCurrencyBRL(goal)}` : `Meta de ${formatCurrencyBRL(goal)} batida`}
            </p>
          </>
        )}
      </HubCard>
      <HubCard title="Próximos lançamentos" className="sm:col-span-2 xl:col-span-1" action={<Link href="/financeiro" className={LINK}>Ver no Financeiro</Link>}>
        {upcoming.length ? (
          <ul className="-my-1.5">
            {upcoming.slice(0, 4).map((entry) => (
              <li key={entry._id} className="flex items-baseline gap-3 border-b border-charcoal/[0.07] py-2 text-[13px] last:border-0">
                <span className={`w-12 shrink-0 text-[12px] tabular-nums ${entry.late ? "font-semibold text-burgundy" : "text-charcoal/55"}`} title={entry.late ? "Atrasado" : undefined}>
                  {formatDateOnly(entry.date).slice(0, 5)}
                </span>
                <span className="min-w-0 flex-1 truncate text-charcoal">{entry.title}</span>
                <span className={`shrink-0 font-semibold tabular-nums ${entry.type === "income" ? "text-sage" : "text-charcoal/80"}`} data-money>
                  {entry.type === "income" ? "+" : "−"} {formatCurrencyBRL(entry.value)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-charcoal/55">Nada em aberto deste mês em diante.</p>
        )}
      </HubCard>
    </div>
  );
}
