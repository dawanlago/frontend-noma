import type { ReactNode } from "react";
import Field from "@/components/tools/Field";
import MoneyInput from "@/components/ui/MoneyInput";
import { formatPercent, type CardBreakdown, type CardFeeMode } from "@/lib/finance/cardFee";
import type { CardReceive } from "@/types";
import { formatCurrencyBRL, formatDateOnly, maskCurrencyBRL } from "@/utils/format";

const RECEIVE_OPTIONS: { value: CardReceive; title: string; text: string }[] = [
  { value: "installments", title: "Receber parcelado", text: "Mês a mês, uma entrada por parcela." },
  { value: "anticipation", title: "Receber de uma vez", text: "Antecipação: uma entrada, taxa única." },
];

/** Escolha "Receber parcelado (mês a mês)" x "Receber de uma vez (antecipação)". */
export function CardReceiveChoice({ value, onChange }: { value: CardReceive; onChange: (value: CardReceive) => void }) {
  return (
    <Field label="Como você recebe" group>
      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Como você recebe">
        {RECEIVE_OPTIONS.map((option) => {
          const selected = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.value)}
              className={`rounded-xl border px-3.5 py-2.5 text-left transition ${
                selected ? "border-tan bg-tan/[0.08] ring-2 ring-tan/20" : "border-charcoal/10 hover:border-charcoal/25"
              }`}
            >
              <span className="block text-[13px] font-semibold text-charcoal">{option.title}</span>
              <span className="mt-0.5 block text-xs text-charcoal/55">{option.text}</span>
            </button>
          );
        })}
      </div>
    </Field>
  );
}

interface CardFeeInputProps {
  label: string;
  hint?: string;
  mode: CardFeeMode;
  value: string;
  /** Cálculo atual (para converter o valor ao trocar entre % e R$). */
  breakdown: CardBreakdown | null;
  onChange: (next: { mode: CardFeeMode; value: string }) => void;
}

/** Taxa do cartão em % (do valor bruto) ou em R$. */
export function CardFeeInput({ label, hint, mode, value, breakdown, onChange }: CardFeeInputProps) {
  return (
    <Field group label={label} hint={hint}>
      <div className="flex gap-2">
        <div className="seg shrink-0" role="radiogroup" aria-label="Taxa em">
          {(["percent", "amount"] as const).map((item) => (
            <button
              key={item}
              type="button"
              role="radio"
              aria-checked={mode === item}
              className="seg-item !px-3"
              onClick={() => {
                if (mode === item) return;
                // Converte o que já foi digitado para o outro formato.
                const converted =
                  breakdown && breakdown.fee > 0 ? (item === "percent" ? formatPercent(breakdown.rate) : maskCurrencyBRL(breakdown.fee)) : "";
                onChange({ mode: item, value: converted });
              }}
            >
              {item === "percent" ? "%" : "R$"}
            </button>
          ))}
        </div>
        {mode === "percent" ? (
          <span className="relative flex-1">
            <input
              className="input-search pr-9 text-right"
              inputMode="decimal"
              placeholder="0"
              aria-label="Taxa do cartão em %"
              value={value}
              onChange={(event) => onChange({ mode, value: event.target.value.replace(/[^\d,.]/g, "").slice(0, 6) })}
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-charcoal/45">%</span>
          </span>
        ) : (
          <div className="flex-1">
            <MoneyInput ariaLabel="Taxa do cartão em R$" value={value} onChange={(next) => onChange({ mode, value: next })} />
          </div>
        )}
      </div>
    </Field>
  );
}

function Row({ label, value, muted }: { label: ReactNode; value: ReactNode; muted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className={muted ? "text-charcoal/55" : "text-charcoal/75"}>{label}</span>
      <span data-money className={`tabular-nums ${muted ? "text-charcoal/55" : "text-charcoal"}`}>
        {value}
      </span>
    </div>
  );
}

/** Resumo: valor da venda, taxa (R$ e %), líquido a receber em destaque e o líquido por parcela. */
export function CardBreakdownCard({ breakdown, firstDate, lastDate }: { breakdown: CardBreakdown; firstDate: string; lastDate?: string }) {
  const { gross, fee, rate, net, count, anticipation, perGross, perNet } = breakdown;
  return (
    <div className="card-muted grid gap-1.5 p-4 text-[13px]" role="group" aria-label="Resumo da venda no cartão">
      <span className="label-caps mb-1">Resumo da venda</span>
      <Row label="Valor da venda" value={formatCurrencyBRL(gross)} />
      <Row
        label={anticipation ? "Taxa da antecipação" : "Taxa/juros do cartão"}
        value={`− ${formatCurrencyBRL(fee)} (${formatPercent(rate)}%)`}
        muted={fee === 0}
      />
      <div className="mt-2 flex items-end justify-between gap-3 border-t border-charcoal/10 pt-3">
        <span className="text-[13px] font-semibold text-charcoal">Valor líquido a receber</span>
        <span data-money className="text-[22px] font-semibold leading-none tracking-tight text-sage tabular-nums">
          {formatCurrencyBRL(net)}
        </span>
      </div>
      {count > 1 && !anticipation ? (
        <p className="mt-1 text-xs text-charcoal/60">
          {count}x de <span data-money>{formatCurrencyBRL(perGross)}</span> → líquido{" "}
          <strong data-money className="text-charcoal">
            {formatCurrencyBRL(perNet)}
          </strong>{" "}
          por parcela{firstDate && lastDate ? ` · de ${formatDateOnly(firstDate)} a ${formatDateOnly(lastDate)}` : ""}
        </p>
      ) : null}
      {anticipation ? (
        <p className="mt-1 text-xs text-charcoal/60">
          Uma entrada{firstDate ? ` em ${formatDateOnly(firstDate)}` : ""} com o valor cheio; o cliente pagou em {count}x (fica registrado para
          referência).
        </p>
      ) : null}
    </div>
  );
}
