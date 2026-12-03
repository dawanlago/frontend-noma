import type { ReactNode } from "react";
import AnimatedValue from "./AnimatedValue";

interface MetricCardProps {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "gold" | "burgundy" | "sage";
  icon?: ReactNode;
  /** Valor em R$: some com o "olho" de esconder valores. */
  money?: boolean;
}

const toneClass = {
  default: { hint: "bg-tan/[0.08] text-tan", icon: "text-tan" },
  gold: { hint: "bg-gold/10 text-gold", icon: "text-gold" },
  burgundy: { hint: "bg-burgundy/[0.08] text-burgundy", icon: "text-burgundy" },
  sage: { hint: "bg-sage/[0.12] text-sage", icon: "text-sage" },
} as const;

/** Número de destaque: rótulo pequeno em caixa alta, valor e uma dica opcional em pílula. */
export default function MetricCard({ label, value, hint, tone = "default", icon, money }: MetricCardProps) {
  const colors = toneClass[tone];
  return (
    <div className="card flex h-full min-w-0 flex-col p-3 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="label-caps leading-4">{label}</p>
        {icon ? (
          <span className={`-mr-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-beige ${colors.icon}`}>{icon}</span>
        ) : null}
      </div>
      <p
        data-money={money || undefined}
        className="mt-2 break-words text-lg font-semibold leading-tight tracking-tight text-charcoal [font-variant-numeric:tabular-nums] sm:mt-2.5 sm:text-[22px]"
      >
        <AnimatedValue value={value} />
      </p>
      {hint ? (
        <span
          data-money={money && hint.includes("R$") ? true : undefined}
          className={`mt-2 inline-flex max-w-full self-start truncate rounded-full px-2 py-0.5 text-[11px] font-semibold ${colors.hint}`}
        >
          {hint}
        </span>
      ) : null}
    </div>
  );
}
