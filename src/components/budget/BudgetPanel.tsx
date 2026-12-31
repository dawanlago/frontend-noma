import { useState, type ReactNode } from "react";
import { HiChevronDown } from "react-icons/hi2";
import CustomFieldsInputs from "@/components/options/CustomFieldsInputs";
import OptionSelect from "@/components/options/OptionSelect";
import type { BudgetResult } from "@/lib/budget/calc";
import { MARGIN_SHORTCUTS, type BudgetData } from "@/lib/budget/model";
import { formatHours } from "@/lib/budget/summary";
import { formatCurrencyBRL } from "@/utils/format";
import { PlainNumber } from "./NumberInput";

function Percent({ value, label, onChange }: { value: number; label: string; onChange: (value: number) => void }) {
  return (
    <span className="flex h-8 w-[60px] shrink-0 items-center gap-0.5 rounded-lg bg-charcoal/[0.07] px-2 text-[12px] text-charcoal/50 focus-within:ring-2 focus-within:ring-tan/40">
      <PlainNumber className="w-full min-w-0 bg-transparent text-right text-[13px] font-semibold tabular-nums text-charcoal focus:outline-none" value={value} label={label} onChange={onChange} />%
    </span>
  );
}

function Row({ label, value, children }: { label: string; value: number; children?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 text-[13px]">
      <span className="min-w-0 truncate text-charcoal/60">{label}</span>
      <span className="flex shrink-0 items-center gap-2">
        {children}
        <span data-money className="min-w-[86px] text-right font-semibold tabular-nums text-charcoal">
          {formatCurrencyBRL(value)}
        </span>
      </span>
    </div>
  );
}

/** Painel de resultado: valor sugerido, margem, imposto, custo e lucro sempre à vista; o resto em "Detalhes". */
export default function BudgetPanel({ data, result, onChange, onUse }: { data: BudgetData; result: BudgetResult; onChange: (changes: Partial<BudgetData>) => void; onUse: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <aside className="flex flex-col rounded-3xl bg-charcoal/[0.045] p-4 lg:sticky lg:top-[calc(var(--app-top)+0.75rem)] lg:max-h-[calc(100vh-var(--app-top)-3.5rem)] lg:min-h-[480px]">
      <div className="rounded-2xl bg-tan px-4 py-4 text-on-accent">
        <p className="text-[12px] font-semibold opacity-80">Valor sugerido</p>
        <p data-money className="mt-0.5 truncate text-[30px] font-semibold leading-tight tracking-tight tabular-nums">
          {formatCurrencyBRL(result.suggestedPrice)}
        </p>
        <p className="mt-0.5 text-[12px] opacity-80">
          {result.totalHours > 0 ? (
            <>
              <span data-money>{formatCurrencyBRL(result.hourlyValue)}</span>/h · {formatHours(result.totalHours)} no total
            </>
          ) : (
            "Sem horas neste orçamento"
          )}
        </p>
      </div>

      <div className="noma-scroll -mr-2 mt-4 min-h-0 flex-1 overflow-y-auto pr-2">
        <p className="mb-1.5 text-[12px] text-charcoal/55">Margem</p>
        <div className="flex flex-wrap items-center gap-1">
          {MARGIN_SHORTCUTS.map((value) => (
            <button key={value} type="button" className="pill h-8 px-2 py-0 text-[12px]" aria-pressed={data.marginPercent === value} onClick={() => onChange({ marginPercent: value })}>
              {value}%
            </button>
          ))}
          <Percent value={data.marginPercent} label="Margem de lucro (%)" onChange={(marginPercent) => onChange({ marginPercent })} />
        </div>

        <div className="mt-3">
          <Row label="Imposto" value={result.tax}>
            <Percent value={data.taxPercent} label="Imposto sobre o valor cobrado (%)" onChange={(taxPercent) => onChange({ taxPercent: Math.min(taxPercent, 90) })} />
          </Row>
        </div>

        <div className="mt-3 flex justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12px] text-charcoal/55">Custo</p>
            <p data-money className="truncate text-[17px] font-semibold tabular-nums text-charcoal">
              {formatCurrencyBRL(result.estimatedCost)}
            </p>
          </div>
          <div className="min-w-0 text-right">
            <p className="text-[12px] text-charcoal/55">Lucro</p>
            <p data-money className="truncate text-[17px] font-semibold tabular-nums text-sage">
              {formatCurrencyBRL(result.profit)}
            </p>
          </div>
        </div>

        <button
          type="button"
          className="mt-3 flex w-full items-center justify-between border-t border-charcoal/[0.08] pt-3 text-[13px] font-medium text-charcoal/70 hover:text-charcoal"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          Detalhes
          <HiChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {open ? (
          <div className="space-y-2.5 pb-2 pt-3">
            <Row label="Operacionais" value={result.operationalCost}>
              <Percent value={data.operationalPercent} label="Custos operacionais (%)" onChange={(operationalPercent) => onChange({ operationalPercent })} />
            </Row>
            <Row label="Mínimo" value={result.minimumPrice}>
              <Percent value={data.minimumPercent} label="Valor mínimo: acréscimo sobre o custo (%)" onChange={(minimumPercent) => onChange({ minimumPercent })} />
            </Row>
            <Row label="Premium" value={result.premiumPrice}>
              <Percent value={data.premiumPercent} label="Valor premium: acréscimo sobre o sugerido (%)" onChange={(premiumPercent) => onChange({ premiumPercent })} />
            </Row>
            <p className="label-caps pt-2">Total por etapa</p>
            {data.stages.map((stage, index) => (
              <Row key={stage.id} label={stage.name.trim() || `Etapa ${index + 1}`} value={result.stageTotals[index]?.total || 0} />
            ))}
            <div className="space-y-3 border-t border-charcoal/[0.08] pt-3">
              <div>
                <span className="mb-1 block text-[12px] text-charcoal/55">Tipo de projeto</span>
                <OptionSelect list="budgetProjectType" value={data.projectType} onChange={(projectType) => onChange({ projectType })} />
              </div>
              <CustomFieldsInputs entity="budget" value={data.custom} onChange={(custom) => onChange({ custom })} />
            </div>
          </div>
        ) : null}
      </div>

      <button type="button" className="mt-4 h-11 shrink-0 rounded-full bg-pill text-[13.5px] font-semibold text-pill-ink shadow-soft transition hover:opacity-90 disabled:opacity-50" onClick={onUse} disabled={result.suggestedPrice <= 0}>
        Usar na proposta →
      </button>
    </aside>
  );
}
