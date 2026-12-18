import { useCallback, useEffect, useState, type ReactNode } from "react";
import { HiOutlineCheckCircle, HiOutlineClock, HiOutlineExclamationTriangle, HiOutlineGift, HiOutlineNoSymbol } from "react-icons/hi2";
import { formatCents, monthName, type AccountState, type ChargeState, type CourtesyState, type RevenueRow } from "@/lib/backoffice";
import { apiError } from "@/lib/errors";

/** Carrega dados da tela, com erro e recarga. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    setError("");
    try {
      setData(await load());
    } catch (err) {
      setError(apiError(err, "Não foi possível carregar os dados."));
    }
  }, [load]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, setData, error, reload };
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="card flex flex-wrap items-center justify-between gap-3 p-5 text-sm text-charcoal">
      {message}
      <button type="button" className="btn-secondary" onClick={onRetry}>
        Tentar de novo
      </button>
    </div>
  );
}

export function Panel({ title, hint, action, className = "", children }: { title: string; hint?: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`panel-glass min-w-0 p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-charcoal">{title}</h2>
          {hint ? <p className="mt-0.5 text-xs text-charcoal/55">{hint}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Kpi({ label, value, hint, className = "" }: { label: string; value: string; hint?: ReactNode; className?: string }) {
  return (
    <div className={`panel-glass min-w-0 p-5 ${className}`}>
      <p className="stat-label">{label}</p>
      <p className="stat-number mt-1 !text-[24px] sm:!text-[26px]">{value}</p>
      {hint ? <p className="mt-1 text-xs text-charcoal/60">{hint}</p> : null}
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="py-6 text-center text-[13px] text-charcoal/55">{children}</p>;

const CHIP = {
  ok: "bg-sage/15 text-sage",
  wait: "bg-charcoal/[0.08] text-charcoal/75",
  bad: "bg-burgundy/15 text-burgundy",
  off: "bg-charcoal/[0.05] text-charcoal/55",
};

const CHARGE = {
  open: { label: "Em aberto", tone: CHIP.wait, icon: HiOutlineClock },
  overdue: { label: "Vencida", tone: CHIP.bad, icon: HiOutlineExclamationTriangle },
  paid: { label: "Paga", tone: CHIP.ok, icon: HiOutlineCheckCircle },
  canceled: { label: "Cancelada", tone: CHIP.off, icon: HiOutlineNoSymbol },
} as const;

const COURTESY = {
  active: { label: "Ativa", tone: CHIP.ok, icon: HiOutlineGift },
  expired: { label: "Venceu", tone: CHIP.bad, icon: HiOutlineExclamationTriangle },
  revoked: { label: "Encerrada", tone: CHIP.off, icon: HiOutlineNoSymbol },
} as const;

const ACCOUNT = {
  active: { label: "Liberada", tone: CHIP.ok, icon: HiOutlineCheckCircle },
  ended: { label: "Cortesia terminou", tone: CHIP.bad, icon: HiOutlineExclamationTriangle },
  blocked: { label: "Bloqueada", tone: CHIP.bad, icon: HiOutlineNoSymbol },
  inactive: { label: "Desativada", tone: CHIP.off, icon: HiOutlineNoSymbol },
} as const;

/** Situação com ícone + texto (nunca só a cor). */
function Chip({ label, tone, icon: Icon }: { label: string; tone: string; icon: typeof HiOutlineClock }) {
  return (
    <span className={`chip whitespace-nowrap ${tone}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
    </span>
  );
}
export const ChargeChip = ({ state }: { state: ChargeState }) => <Chip {...CHARGE[state]} />;
export const CourtesyChip = ({ state }: { state: CourtesyState }) => <Chip {...COURTESY[state]} />;
export const AccountChip = ({ state }: { state: AccountState }) => <Chip {...ACCOUNT[state]} />;
export const chargeLabel = (state: ChargeState) => CHARGE[state].label;

/** Teto "redondo" do eixo: 1, 2, 2,5 ou 5 × 10ⁿ. */
function niceMax(value: number) {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 5, 10].map((step) => step * power).find((step) => step >= value)!;
}

const shortMoney = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 }).format(cents / 100);

function Axis({ max, format }: { max: number; format: (value: number) => string }) {
  return (
    <>
      {[1, 0.5, 0].map((step) => (
        <div key={step} className="pointer-events-none absolute inset-x-0 flex items-center gap-2" style={{ top: `${(1 - step) * 100}%` }}>
          <span className="w-14 shrink-0 -translate-y-px text-right text-[10.5px] tabular-nums text-charcoal/50">{format(max * step)}</span>
          <span className="h-px flex-1 bg-charcoal/[0.08]" />
        </div>
      ))}
    </>
  );
}

/** Previsto (neutro, atrás) × recebido (cor de destaque), por mês. */
export function RevenueChart({ rows }: { rows: RevenueRow[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const peak = Math.max(...rows.map((row) => Math.max(row.expectedCents, row.receivedCents)), 0);
  const max = niceMax(peak);
  const active = hover === null ? null : rows[hover];
  const everyOther = rows.length > 14;
  if (!peak) return <Empty>Ainda não há cobranças neste período.</Empty>;
  return (
    <figure>
      <figcaption className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-charcoal/65">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-tan" aria-hidden /> Recebido
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-charcoal/25" aria-hidden /> Previsto (vencimento no mês)
        </span>
        <span className="ml-auto min-h-[18px] font-semibold tabular-nums text-charcoal" aria-live="polite">
          {active ? `${monthName(active.month, true)} · recebido ${formatCents(active.receivedCents)} · previsto ${formatCents(active.expectedCents)}` : ""}
        </span>
      </figcaption>
      <div className="relative h-[200px]">
        <Axis max={max} format={shortMoney} />
        <div className="absolute inset-y-0 left-16 right-0 flex">
          {rows.map((row, index) => (
            <button
              key={row.month}
              type="button"
              className={`flex h-full min-w-0 flex-1 cursor-default items-end justify-center gap-[2px] rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40 ${hover === index ? "bg-charcoal/[0.05]" : ""}`}
              aria-label={`${monthName(row.month, true)}: recebido ${formatCents(row.receivedCents)}, previsto ${formatCents(row.expectedCents)}`}
              onMouseEnter={() => setHover(index)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(index)}
              onBlur={() => setHover(null)}
            >
              <span className="w-[36%] max-w-[16px] rounded-t-[4px] bg-tan" style={{ height: `${(row.receivedCents / max) * 100}%` }} />
              <span className="w-[36%] max-w-[16px] rounded-t-[4px] bg-charcoal/25" style={{ height: `${(row.expectedCents / max) * 100}%` }} />
            </button>
          ))}
        </div>
      </div>
      <div className="ml-16 mt-2 flex">
        {rows.map((row, index) => (
          <span key={row.month} className="min-w-0 flex-1 text-center text-[10.5px] text-charcoal/55">
            {everyOther && index % 3 ? "" : monthName(row.month, rows.length > 12)}
          </span>
        ))}
      </div>
    </figure>
  );
}

/** Total de usuários no fim de cada mês (linha com área). */
export function GrowthChart({ rows }: { rows: { month: string; total: number; added: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...rows.map((row) => row.total)));
  const x = (index: number) => ((index + 0.5) / rows.length) * 100;
  const y = (value: number) => 100 - (value / max) * 100;
  const line = rows.map((row, index) => `${index ? "L" : "M"}${x(index)} ${y(row.total)}`).join(" ");
  const focus = hover ?? rows.length - 1;
  const active = rows[focus];
  return (
    <figure>
      <figcaption className="mb-4 flex items-baseline justify-between text-xs text-charcoal/65">
        <span>{monthName(active.month, true)}</span>
        <span className="font-semibold tabular-nums text-charcoal">
          {active.total} no total{active.added ? ` · ${active.added} novos` : ""}
        </span>
      </figcaption>
      <div className="relative h-[200px]">
        <Axis max={max} format={(value) => (Number.isInteger(value) ? String(value) : "")} />
        <div className="absolute inset-y-0 left-16 right-0">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full text-tan" aria-hidden>
            <path d={`${line} L${x(rows.length - 1)} 100 L${x(0)} 100 Z`} fill="currentColor" opacity={0.12} />
            <path d={line} fill="none" stroke="currentColor" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          <span
            className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-tan ring-2 ring-surface"
            style={{ left: `${x(focus)}%`, top: `${y(active.total)}%` }}
          />
          <div className="absolute inset-0 flex">
            {rows.map((row, index) => (
              <button
                key={row.month}
                type="button"
                className="h-full flex-1 cursor-default rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40"
                aria-label={`${monthName(row.month, true)}: ${row.total} usuários, ${row.added} novos`}
                onMouseEnter={() => setHover(index)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(index)}
                onBlur={() => setHover(null)}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="ml-16 mt-2 flex">
        {rows.map((row) => (
          <span key={row.month} className="min-w-0 flex-1 text-center text-[10.5px] text-charcoal/55">
            {monthName(row.month)}
          </span>
        ))}
      </div>
    </figure>
  );
}

/** Ranking em barras horizontais com o valor escrito. */
export function RankBars({ rows, empty }: { rows: { name: string; count: number; cents: number }[]; empty: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  const max = rows[0].cents;
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.name}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="min-w-0 truncate text-charcoal">{row.name}</span>
            <span className="shrink-0 font-semibold tabular-nums text-charcoal">
              {formatCents(row.cents)} <span className="font-normal text-charcoal/50">({row.count})</span>
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-charcoal/[0.07]">
            <div className="h-full rounded-full bg-tan" style={{ width: `${Math.max(2, (row.cents / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Escolha entre poucas opções, em pílulas. */
export function Segment({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  return (
    <div className="seg w-full" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" role="radio" aria-checked={value === option.value} className="seg-item flex-1" onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Check({ checked, disabled, onChange, label, hint }: { checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex items-start gap-2.5 text-[13px] text-charcoal">
      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--c-tan))]" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <span>
        {label}
        {hint ? <span className="block text-xs text-charcoal/55">{hint}</span> : null}
      </span>
    </label>
  );
}

export const fieldLabel = "grid gap-1.5 text-[13px] font-semibold text-charcoal";
export const fieldClass = "input-search font-normal";

export function FormError({ children }: { children: string }) {
  return children ? (
    <p role="alert" className="rounded-xl border border-burgundy/25 bg-burgundy/10 px-3.5 py-2.5 text-[13px] text-burgundy">
      {children}
    </p>
  ) : null;
}
