import HubCard from "@/components/hub/HubCard";
import type { MyDashboard } from "@/lib/myDashboard";
import { hoursLabel } from "./bits";

/** Cores da divisão, só com tokens do tema (a primeira fatia é a maior). */
const TONES = ["bg-gold", "bg-tan", "bg-sage", "bg-burgundy", "bg-charcoal/30"];

/** "Modelo de trabalho": como o tempo do período se divide entre projetos (e tempo sem projeto). */
export default function WorkSplitCard({ data, className = "" }: { data: MyDashboard; className?: string }) {
  const { parts, totalSec } = data.time.split;
  return (
    <HubCard title="Divisão do tempo" className={className}>
      {parts.length ? (
        <>
          <p className="stat-label">{data.range === "week" ? "Nesta semana" : "Neste mês"}</p>
          <p className="stat-number">{hoursLabel(totalSec)}</p>
          <div className="mt-4 flex h-3 w-full gap-1 overflow-hidden rounded-full" role="img" aria-label="Divisão do tempo por projeto">
            {parts.map((part, index) => (
              <div key={part.key} className={`${TONES[index % TONES.length]} h-full rounded-full`} style={{ width: `${Math.max(part.pct, 2)}%` }} />
            ))}
          </div>
          <ul className="mt-4 space-y-2">
            {parts.map((part, index) => (
              <li key={part.key} className="flex items-center gap-2 text-[12.5px]">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${TONES[index % TONES.length]}`} aria-hidden />
                <span className="min-w-0 flex-1 truncate text-charcoal/75">{part.name}</span>
                <span className="shrink-0 text-charcoal/50 [font-variant-numeric:tabular-nums]">{hoursLabel(part.sec)}</span>
                <span className="w-10 shrink-0 text-right font-semibold text-charcoal [font-variant-numeric:tabular-nums]">{part.pct}%</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="py-6 text-center text-[13px] text-charcoal/50">Sem tempo registrado no período.</p>
      )}
    </HubCard>
  );
}
