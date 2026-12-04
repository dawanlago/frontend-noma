import { HiOutlineArrowTrendingDown, HiOutlineArrowTrendingUp } from "react-icons/hi2";
import type { Trend } from "@/lib/myDashboard";

/** "12h 30min" sem os zeros à esquerda dos minutos quando dá para resumir ("12h"). */
export function hoursLabel(sec: number): string {
  const minutes = Math.round(Math.max(0, sec) / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m}min`;
  return m ? `${h}h ${String(m).padStart(2, "0")}min` : `${h}h`;
}

/** Seta de tendência (verde sobe, vinho cai) com o % em relação ao período anterior. */
export function TrendBadge({
  trend,
  caption,
  format = (delta) => String(delta),
  money,
}: {
  trend: Trend | null;
  caption: string;
  /** Formata a diferença absoluta (usada quando o período anterior é zero e não há %). */
  format?: (delta: number) => string;
  /** Valor em R$: desfoca com o "olho". */
  money?: boolean;
}) {
  if (!trend) return <p className="mt-1 text-[11.5px] text-charcoal/45">Sem base para comparar</p>;
  const { direction, pct, delta } = trend;
  const tone = direction === "up" ? "text-sage" : direction === "down" ? "text-burgundy" : "text-charcoal/50";
  const Icon = direction === "down" ? HiOutlineArrowTrendingDown : HiOutlineArrowTrendingUp;
  const value = pct !== null ? `${pct > 0 ? "+" : ""}${pct}%` : `${delta > 0 ? "+" : "−"}${format(Math.abs(delta))}`;
  return (
    <p className="mt-1 flex items-center gap-1.5 text-[11.5px] text-charcoal/50">
      {direction === "flat" ? (
        <span className="font-semibold text-charcoal/55">=</span>
      ) : (
        <span className={`inline-flex items-center gap-0.5 font-semibold ${tone}`} data-money={money && pct === null ? true : undefined}>
          <Icon className="h-3.5 w-3.5" aria-hidden />
          {value}
        </span>
      )}
      <span className="truncate">{caption}</span>
    </p>
  );
}

/** Esqueleto simples enquanto carrega. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-charcoal/[0.05] ${className}`} />;
}
