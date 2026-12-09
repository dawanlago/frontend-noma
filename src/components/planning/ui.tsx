import { useEffect, useId, useState, type ReactNode } from "react";
import Dialog from "@mui/material/Dialog";
import Drawer from "@mui/material/Drawer";
import Tooltip from "@mui/material/Tooltip";
import useMediaQuery from "@mui/material/useMediaQuery";
import { HiOutlineQuestionMarkCircle, HiOutlineXMark } from "react-icons/hi2";
import { STATUS_LABELS, type Num, type Status } from "@/lib/planning/calc";
import { editText, parseBR } from "@/lib/planning/format";

/* ------------------------------------------------------------------ Cores dos gráficos e do semáforo */

/** Mesmas cores em todas as abas: receita, lucro/EBITDA e caixa (paleta validada para daltonismo, claro e escuro). */
export const PLAN_STYLE = `
.plan-root{--pl-rev:#9b6208;--pl-profit:#2e6fb8;--pl-cash:#a3428a;--pl-grid:hsl(var(--c-ink)/.08)}
[data-theme="dark"] .plan-root{--pl-rev:#c8901f;--pl-profit:#5f97dc;--pl-cash:#c870b0}
.plan-scroll{scrollbar-width:none}.plan-scroll::-webkit-scrollbar{display:none}
`;
export const COLORS = { revenue: "var(--pl-rev)", profit: "var(--pl-profit)", cash: "var(--pl-cash)" } as const;

const STATUS_CLASS: Record<Status, string> = {
  ok: "bg-sage/15 text-sage",
  warn: "bg-gold/15 text-gold",
  bad: "bg-burgundy/15 text-burgundy",
  none: "bg-charcoal/[0.07] text-charcoal/60",
};
const STATUS_DOT: Record<Status, string> = { ok: "bg-sage", warn: "bg-gold", bad: "bg-burgundy", none: "bg-charcoal/30" };

/** Etiqueta de status: sempre com a palavra escrita (nunca só a cor). */
export function StatusChip({ status, compact }: { status: Status; compact?: boolean }) {
  return (
    <span className={`chip whitespace-nowrap ${STATUS_CLASS[status]} ${compact ? "px-2 py-0.5 text-[10.5px]" : ""}`}>
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} />
      {STATUS_LABELS[status]}
    </span>
  );
}

/** Ícone de ajuda com a explicação curta de um termo técnico. */
export function Help({ text }: { text: string }) {
  return (
    <Tooltip title={text} arrow enterTouchDelay={0} leaveTouchDelay={5000}>
      <button type="button" onClick={(event) => event.stopPropagation()} aria-label={`Ajuda: ${text}`} className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-charcoal/45 hover:text-tan">
        <HiOutlineQuestionMarkCircle className="h-4 w-4" />
      </button>
    </Tooltip>
  );
}

/* ------------------------------------------------------------------ Campo numérico brasileiro */

export type NumberKind = "currency" | "percent" | "int" | "number";

interface NumberFieldProps {
  value: Num;
  onChange: (value: Num) => void;
  kind?: NumberKind;
  label?: string;
  ariaLabel?: string;
  placeholder?: string;
  /** Percentual pode ser negativo? (padrão: não, entre 0 e 100). */
  allowNegative?: boolean;
  /** Percentual acima de 100 permitido (ex.: reajuste). */
  allowOver100?: boolean;
  className?: string;
  compact?: boolean;
  hint?: ReactNode;
  disabled?: boolean;
}

function validate(value: Num, kind: NumberKind, allowNegative?: boolean, allowOver100?: boolean): string {
  if (value === null) return "";
  if (kind === "percent" && !allowNegative && value < 0) return "Percentual não pode ser negativo.";
  if (kind === "percent" && !allowOver100 && value > 100) return "Percentual acima de 100%.";
  if (kind === "int" && !Number.isInteger(value)) return "Use um número inteiro.";
  if (kind !== "percent" && !allowNegative && value < 0) return "Valor não pode ser negativo.";
  return "";
}

/**
 * Campo editável (amarelo = "isto você pode mudar"): aceita vírgula decimal e ponto de milhar,
 * "R$" e "%". Vazio fica vazio (null), não vira zero. Recalcula a cada tecla.
 */
export function NumberField({
  value,
  onChange,
  kind = "currency",
  label,
  ariaLabel,
  placeholder,
  allowNegative,
  allowOver100,
  className = "",
  compact,
  hint,
  disabled,
}: NumberFieldProps) {
  const id = useId();
  const digits = kind === "int" ? 0 : kind === "percent" ? 2 : 2;
  const [text, setText] = useState(() => editText(value, digits));
  const [focused, setFocused] = useState(false);
  const [invalid, setInvalid] = useState(false);

  // Valor mudou por fora (ex.: outro campo, "copiar do ano anterior"): atualiza o texto se não estiver digitando.
  useEffect(() => {
    if (!focused) setText(editText(value, digits));
  }, [value, focused, digits]);

  const message = invalid ? "Número inválido." : validate(value, kind, allowNegative, allowOver100);
  return (
    <div className={`min-w-0 ${className}`}>
      {label ? (
        <label htmlFor={id} className="mb-1 block text-[12px] font-medium text-charcoal/60">
          {label}
        </label>
      ) : null}
      <div
        className={`flex items-center gap-1 rounded-xl border bg-canvas px-2.5 transition focus-within:ring-[3px] focus-within:ring-tan/30 ${
          message ? "border-burgundy/60" : "border-tan/55"
        } ${compact ? "h-9" : "h-11"} ${disabled ? "opacity-50" : ""}`}
      >
        {kind === "currency" ? <span className="text-[12px] text-charcoal/45">R$</span> : null}
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          disabled={disabled}
          aria-label={ariaLabel || label}
          aria-invalid={!!message || undefined}
          placeholder={placeholder ?? ""}
          value={text}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setInvalid(false);
            setText(editText(value, digits));
          }}
          onChange={(event) => {
            const raw = event.target.value;
            setText(raw);
            const parsed = parseBR(raw);
            const bad = raw.trim() !== "" && raw.trim() !== "-" && parsed === null;
            setInvalid(bad);
            if (!bad) onChange(parsed);
          }}
          className="min-w-0 flex-1 bg-transparent text-right text-[14px] font-semibold text-tan outline-none placeholder:font-normal placeholder:text-charcoal/30 [font-variant-numeric:tabular-nums]"
        />
        {kind === "percent" ? <span className="text-[12px] text-charcoal/45">%</span> : null}
      </div>
      {message ? <p className="mt-1 text-[11.5px] text-burgundy">{message}</p> : hint ? <p className="mt-1 text-[11.5px] text-charcoal/50">{hint}</p> : null}
    </div>
  );
}

/** Campo de texto discreto (nome de item, título): sem borda até passar o mouse ou focar. */
export function InlineText({
  value,
  onChange,
  placeholder,
  ariaLabel,
  className = "",
  multiline,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  multiline?: boolean;
}) {
  const base = `w-full min-w-0 rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-charcoal outline-none transition hover:border-charcoal/15 focus:border-tan/60 focus:bg-canvas placeholder:text-charcoal/35 ${className}`;
  if (multiline)
    return (
      <textarea
        value={value}
        rows={Math.max(1, Math.ceil((value.length || 1) / 48))}
        aria-label={ariaLabel || placeholder}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={`${base} resize-none`}
      />
    );
  return <input value={value} aria-label={ariaLabel || placeholder} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className={base} />;
}

/* ------------------------------------------------------------------ Janela / folha inferior */

/** Janela centrada no computador; folha ancorada embaixo no celular (≤ 600 px). */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const mobile = useMediaQuery("(max-width:600px)");
  const body = (
    <div role="dialog" aria-label={typeof title === "string" ? title : undefined} className="flex max-h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-charcoal/[0.08] px-5 py-4">
        <div className="min-w-0 text-lg font-semibold text-charcoal">{title}</div>
        <button type="button" onClick={onClose} aria-label="Fechar" className="btn-ghost -mr-2 -mt-1 h-10 w-10">
          <HiOutlineXMark className="h-5 w-5" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
      {footer ? <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-charcoal/[0.08] px-5 py-3">{footer}</footer> : null}
    </div>
  );
  if (mobile)
    return (
      <Drawer
        anchor="bottom"
        open={open}
        onClose={onClose}
        slotProps={{ paper: { sx: { maxHeight: "94vh", borderTopLeftRadius: 24, borderTopRightRadius: 24, display: "flex" } } }}
      >
        <div aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-charcoal/20" />
        {body}
      </Drawer>
    );
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth={wide ? "md" : "sm"} slotProps={{ paper: { sx: { borderRadius: "24px", maxHeight: "90vh" } } }}>
      {body}
    </Dialog>
  );
}

/* ------------------------------------------------------------------ Seção recolhível */

export function Accordion({
  title,
  summary,
  open,
  onToggle,
  children,
  footer,
  id,
}: {
  title: string;
  summary?: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  footer?: string;
  id?: string;
}) {
  return (
    <section id={id} className="card scroll-mt-24 overflow-hidden">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-[56px] w-full items-center gap-3 px-4 py-3 text-left sm:px-5">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-charcoal">{title}</span>
          {summary ? <span className="mt-0.5 block truncate text-[12.5px] text-charcoal/55">{summary}</span> : null}
        </span>
        <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-charcoal/[0.06] text-lg font-semibold text-charcoal/70">
          {open ? "−" : "+"}
        </span>
      </button>
      {open ? (
        <div className="border-t border-charcoal/[0.06] px-4 py-4 sm:px-5">
          {children}
          {footer ? <p className="mt-4 text-[12px] italic text-charcoal/50">{footer}</p> : null}
        </div>
      ) : null}
    </section>
  );
}

/** Pílulas de escolha única (cenário, situação...). */
export function Pills<T extends string>({
  value,
  options,
  onChange,
  label,
  size = "md",
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
  size?: "sm" | "md";
}) {
  return (
    <div role="group" aria-label={label} className="seg plan-scroll">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`seg-item ${size === "sm" ? "px-3 py-1 text-[12px]" : "min-h-[36px]"} ${option.value === value ? "bg-pill text-pill-ink shadow-soft hover:text-pill-ink" : ""}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Valor calculado com o "de onde vem" (fórmula em português) ao tocar. */
export function Calc({ value, formula, className = "" }: { value: ReactNode; formula: string; className?: string }) {
  return (
    <Tooltip title={formula} arrow enterTouchDelay={0} leaveTouchDelay={6000}>
      <span tabIndex={0} className={`cursor-help underline decoration-charcoal/20 decoration-dotted underline-offset-4 ${className}`}>
        {value}
      </span>
    </Tooltip>
  );
}
