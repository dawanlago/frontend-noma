import type { ReactNode } from "react";
import AnimatedValue from "@/components/ui/AnimatedValue";

type Tone = "default" | "sage" | "burgundy" | "gold";

const valueTone: Record<Tone, string> = {
  default: "text-charcoal",
  sage: "text-sage",
  burgundy: "text-burgundy",
  gold: "text-gold",
};

const iconTone: Record<Tone, string> = {
  default: "bg-tan/10 text-tan",
  sage: "bg-sage/15 text-sage",
  burgundy: "bg-burgundy/10 text-burgundy",
  gold: "bg-gold/10 text-gold",
};

interface StatCardProps {
  label: string;
  value: string;
  text?: string;
  tone?: Tone;
  icon?: ReactNode;
  loading?: boolean;
}

export default function StatCard({ label, value, text, tone = "default", icon, loading }: StatCardProps) {
  return (
    <div className="card flex h-full flex-col p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="label-caps leading-4">{label}</p>
        {icon ? <span className={`-mr-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${iconTone[tone]}`}>{icon}</span> : null}
      </div>
      {loading ? (
        <div className="skeleton mt-2.5 h-7 w-32" />
      ) : (
        <p className={`mt-2.5 text-[22px] font-semibold leading-tight tabular-nums tracking-tight ${valueTone[tone]}`}>
          <AnimatedValue value={value} />
        </p>
      )}
      {text ? <p className="mt-1.5 text-[12px] leading-[1.125rem] text-charcoal/50">{text}</p> : null}
    </div>
  );
}
