import HubCard from "@/components/hub/HubCard";
import type { MyDashboard } from "@/lib/myDashboard";
import { hoursLabel } from "./bits";

const WEEKDAYS = ["S", "T", "Q", "Q", "S", "S", "D"];

/**
 * Medidor da semana: horas registradas ÷ capacidade semanal (40h = 8h × 5 dias úteis,
 * a mesma base da carga da visão da equipe). Passar de 100% mostra hora extra.
 */
export default function ProductivityGauge({ data, className = "" }: { data: MyDashboard; className?: string }) {
  const { pct, weekSec, capacitySec, series } = data.productivity;
  const shown = Math.min(100, pct);
  // Semicírculo: comprimento do arco = π·r.
  const r = 80;
  const arc = Math.PI * r;
  const max = Math.max(...series.map((point) => point.sec), 1);
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  return (
    <HubCard title="Produtividade na semana" className={className}>
      <div className="relative mx-auto w-full max-w-[240px]">
        <svg viewBox="0 0 200 110" className="block w-full" role="img" aria-label={`${pct}% da capacidade semanal`}>
          <path d={`M 20 100 A ${r} ${r} 0 0 1 180 100`} fill="none" stroke="currentColor" strokeWidth="14" strokeLinecap="round" className="text-charcoal/[0.08]" />
          <path
            d={`M 20 100 A ${r} ${r} 0 0 1 180 100`}
            fill="none"
            stroke="currentColor"
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={`${(shown / 100) * arc} ${arc}`}
            className={pct > 100 ? "text-burgundy" : "text-gold"}
            style={{ transition: "stroke-dasharray 600ms ease" }}
          />
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-center">
          <p className="text-[32px] font-semibold leading-none tracking-tight text-charcoal [font-variant-numeric:tabular-nums]">{pct}%</p>
          <p className="mt-1 text-[11.5px] text-charcoal/55">
            {hoursLabel(weekSec)} de {hoursLabel(capacitySec)}
          </p>
        </div>
      </div>

      <div className="mt-5 flex items-end justify-between gap-1.5" aria-label="Horas por dia da semana">
        {series.map((point, index) => (
          <div key={point.date} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={`${point.date}: ${hoursLabel(point.sec)}`}>
            <div className="flex h-12 w-full items-end justify-center">
              <div
                className={`w-full max-w-[18px] rounded-full ${point.date === todayKey ? "bg-gold" : "bg-charcoal/[0.14]"}`}
                style={{ height: `${Math.max(6, (point.sec / max) * 100)}%` }}
              />
            </div>
            <span className={`text-[10.5px] font-semibold ${point.date === todayKey ? "text-charcoal" : "text-charcoal/45"}`}>{WEEKDAYS[index]}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] text-charcoal/45">Base: 40h por semana (8h × 5 dias úteis).</p>
    </HubCard>
  );
}
