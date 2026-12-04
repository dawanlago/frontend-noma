import { useMemo } from "react";
import { LEAD_TEMPERATURES } from "@/lib/constants";
import type { Funnel, Lead, LeadTemperature } from "@/types";
import { formatCurrencyBRL } from "@/utils/format";

/** Cor da barra de cada termômetro (mesmas famílias dos selos de Frio / Morno / Quente). */
const BAR_TONE: Record<LeadTemperature, string> = {
  hot: "bg-burgundy",
  warm: "bg-gold",
  cold: "bg-sky-400",
};

interface OnTableSummaryProps {
  /** Todas as negociações carregadas (todos os funis; só as do usuário filtrado, se houver). */
  leads: Lead[];
  funnels: Funnel[];
  currentFunnelId?: string;
  /** Nome do usuário filtrado (o total passa a ser só dele). */
  ownerName?: string;
  onPickFunnel: (funnelId: string) => void;
}

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

/**
 * "Na mesa": tudo o que está em aberto somando todos os funis, por termômetro e por funil.
 * Os cartões logo abaixo falam só do funil aberto (com os filtros).
 */
export default function OnTableSummary({
  leads,
  funnels,
  currentFunnelId,
  ownerName,
  onPickFunnel,
}: OnTableSummaryProps) {
  const summary = useMemo(() => {
    const open = leads.filter((lead) => lead.status === "open");
    const value = (list: Lead[]) =>
      list.reduce((total, lead) => total + (Number(lead.value) || 0), 0);
    const total = value(open);
    const temperatures = [...LEAD_TEMPERATURES].reverse().map((item) => {
      const list = open.filter(
        (lead) => (lead.temperature || "warm") === item.value,
      );
      return { ...item, count: list.length, amount: value(list) };
    });
    const byFunnel = funnels
      .map((funnel) => {
        const list = open.filter((lead) => lead.funnelId === funnel._id);
        return { funnel, count: list.length, value: value(list) };
      })
      .filter((item) => item.count > 0)
      .sort((a, b) => b.value - a.value || b.count - a.count);
    return { count: open.length, total, temperatures, byFunnel };
  }, [leads, funnels]);

  // Barra pelo valor; sem valores lançados, pela quantidade.
  const weight = (item: { amount: number; count: number }) =>
    summary.total > 0
      ? item.amount / summary.total
      : summary.count
        ? item.count / summary.count
        : 0;
  const shownFunnels = summary.byFunnel.slice(0, 4);
  const hiddenFunnels = summary.byFunnel.length - shownFunnels.length;
  // Com um funil só, a divisão por funil repetiria o total.
  const showFunnels = funnels.length > 1;

  return (
    <section
      aria-label="Na mesa: negociações em aberto em todos os funis"
      className={`card mb-4 grid gap-4 p-4 sm:p-5 lg:gap-6 ${
        showFunnels
          ? "lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_minmax(0,17rem)]"
          : "lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]"
      }`}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="label-caps !text-tan">Na mesa</p>
          <span className="rounded-md bg-beige px-1.5 py-0.5 text-[11px] font-semibold text-charcoal/55">
            todos os funis
          </span>
        </div>
        <p
          data-money
          className="mt-2 text-[26px] font-semibold leading-tight tracking-tight text-charcoal [font-variant-numeric:tabular-nums]"
        >
          {formatCurrencyBRL(summary.total)}
        </p>
        <p className="mt-1 text-xs text-charcoal/55">
          {plural(
            summary.count,
            "negociação em aberto",
            "negociações em aberto",
          )}
          {summary.byFunnel.length > 1
            ? ` em ${summary.byFunnel.length} funis`
            : ""}
          {ownerName ? ` · ${ownerName}` : ""}
        </p>
      </div>

      <div className="min-w-0 lg:border-l lg:border-charcoal/[0.06] lg:pl-6">
        <p className="label-caps">Por termômetro</p>
        <div
          className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-beige"
          aria-hidden
        >
          {summary.temperatures.map((item) =>
            item.count ? (
              <span
                key={item.value}
                className={`${BAR_TONE[item.value]} h-full`}
                style={{ width: `${Math.max(weight(item) * 100, 2)}%` }}
              />
            ) : null,
          )}
        </div>
        <ul className="mt-3 grid grid-cols-3 gap-2">
          {summary.temperatures.map((item) => (
            <li key={item.value} className="min-w-0">
              <span className="flex items-center gap-1.5 text-xs font-medium text-charcoal/60">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${BAR_TONE[item.value]}`}
                  aria-hidden
                />
                {item.label}
              </span>
              <span
                data-money
                className="mt-0.5 block truncate text-sm font-semibold tabular-nums text-charcoal"
              >
                {formatCurrencyBRL(item.amount)}
              </span>
              <span className="block text-[11px] text-charcoal/45">
                {plural(item.count, "negociação", "negociações")}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {showFunnels ? (
        <div className="min-w-0 lg:border-l lg:border-charcoal/[0.06] lg:pl-6">
          <p className="label-caps">Por funil</p>
          {shownFunnels.length ? (
            <ul className="mt-2 space-y-0.5">
              {shownFunnels.map(({ funnel, count, value }) => {
                const active = funnel._id === currentFunnelId;
                return (
                  <li key={funnel._id}>
                    <button
                      type="button"
                      onClick={() => onPickFunnel(funnel._id)}
                      aria-current={active || undefined}
                      title={
                        active ? "Funil aberto" : `Abrir o funil ${funnel.name}`
                      }
                      className={`-mx-2 flex w-[calc(100%+1rem)] items-center gap-2 rounded-md px-2 py-1 text-left text-sm transition hover:bg-beige ${
                        active ? "bg-beige" : ""
                      }`}
                    >
                      <span
                        className={`min-w-0 flex-1 truncate ${active ? "font-semibold text-charcoal" : "text-charcoal/70"}`}
                      >
                        {funnel.name}
                      </span>
                      <span className="shrink-0 text-[11px] text-charcoal/45">
                        {count}
                      </span>
                      <span
                        data-money
                        className="shrink-0 font-semibold tabular-nums text-charcoal"
                      >
                        {formatCurrencyBRL(value)}
                      </span>
                    </button>
                  </li>
                );
              })}
              {hiddenFunnels > 0 ? (
                <li className="px-0 pt-1 text-[11px] text-charcoal/45">
                  + {plural(hiddenFunnels, "funil", "funis")}
                </li>
              ) : null}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-charcoal/50">
              Nenhuma negociação em aberto.
            </p>
          )}
        </div>
      ) : null}
    </section>
  );
}
