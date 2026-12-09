import { useEffect, useState } from "react";
import { ACTUAL_FIELDS, MONTH_LABELS, MONTH_NAMES, ROW_META, emptyActual, type ActualKey, type MonthActual, type Num, type RowKey } from "@/lib/planning/calc";
import { apiErrorMessage, planningApi, type FinanceSuggestion } from "@/lib/planning/api";
import { fmtMoney, fmtUnit } from "@/lib/planning/format";
import { useAuth } from "@/contexts/AuthContext";
import MonthGrid from "./MonthGrid";
import type { TabProps } from "./types";
import { NumberField, Pills, Sheet } from "./ui";

const COMPUTED: { key: RowKey; formula: string }[] = [
  { key: "net", formula: "Receita bruta − impostos" },
  { key: "cm", formula: "Receita líquida − custo variável − comissões" },
  { key: "fixedTotal", formula: "Soma dos grupos de despesa fixa" },
  { key: "ebitda", formula: "Margem de contribuição − despesas fixas" },
  { key: "netProfit", formula: "EBITDA − dívidas" },
  { key: "ticket", formula: "Receita bruta ÷ projetos fechados" },
  { key: "vcPct", formula: "Custo variável ÷ receita líquida" },
  { key: "cmPct", formula: "Margem de contribuição ÷ receita líquida" },
  { key: "savingTotal", formula: "Economia da tesouraria + economia da produção executiva" },
];

/** Mês padrão do formulário: o mês pendente mais antigo até o mês atual (ou o último mês). */
export function pendingMonth(launched: boolean[], year: number): number {
  const now = new Date();
  const limit = now.getFullYear() > year ? 12 : now.getFullYear() < year ? 1 : Math.max(1, now.getMonth());
  const first = launched.findIndex((flag, index) => !flag && index < limit);
  return first >= 0 ? first + 1 : Math.min(12, limit);
}

/** Realizado: lançamento mensal (formulário do mês ou grade de 12 meses). Vazio = não informado. */
export default function ActualTab({ inputs, results, update, year, goTo, setRefMonth, initialMonth }: TabProps & { initialMonth?: number }) {
  const { can, seesAll } = useAuth();
  const [mode, setMode] = useState<"form" | "table">("form");
  const [month, setMonth] = useState(() => initialMonth || pendingMonth(results.launched, year));
  const [suggestion, setSuggestion] = useState<FinanceSuggestion | null>(null);
  const [pulling, setPulling] = useState(false);
  const [pullError, setPullError] = useState("");
  useEffect(() => {
    if (initialMonth) setMonth(initialMonth);
  }, [initialMonth]);

  const actual = inputs.actuals[month - 1] || emptyActual();
  const projected = results.projection.months[month - 1];
  const computed = results.actualRows[month - 1];
  const setField = (monthIndex: number, key: ActualKey, value: Num) =>
    update((current) => ({
      ...current,
      actuals: current.actuals.map((item, index) => (index === monthIndex ? { ...item, [key]: value } : item)),
    }));
  const patchMonth = (patch: Partial<MonthActual>) =>
    update((current) => ({ ...current, actuals: current.actuals.map((item, index) => (index === month - 1 ? { ...item, ...patch } : item)) }));
  const fillEmpty = () => patchMonth(Object.fromEntries(ACTUAL_FIELDS.filter((field) => actual[field.key] === null && field.key !== "cash").map((field) => [field.key, 0])));
  const canPull = can("financeiro") && seesAll("financeiro");

  const pull = async () => {
    setPulling(true);
    setPullError("");
    try {
      setSuggestion(await planningApi.financeSuggestion(year, month));
    } catch (error) {
      setPullError(apiErrorMessage(error, "Não foi possível ler o Financeiro."));
    } finally {
      setPulling(false);
    }
  };

  const now = new Date();
  const currentMonth = now.getFullYear() === year ? now.getMonth() : -1;
  const launchedCount = results.launched.filter(Boolean).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] text-charcoal/55">Lance o mês fechado até o dia 10 do mês seguinte. Campo vazio = não informado (não conta como zero).</p>
        <Pills
          label="Forma de lançamento"
          size="sm"
          value={mode}
          onChange={setMode}
          options={[
            { value: "form", label: "Formulário do mês" },
            { value: "table", label: "Tabela do ano" },
          ]}
        />
      </div>

      {mode === "table" ? (
        <>
          <p className="text-[12px] text-charcoal/50">Dica: cole uma coluna de até 12 valores (copiada da planilha) numa célula para preencher os meses seguintes.</p>
          <MonthGrid
            label="Realizado mês a mês"
            rows={results.actualRows}
            yearRow={results.actualYear}
            currentMonth={currentMonth}
            launched={results.launched}
            onEdit={setField}
          />
          {launchedCount === 0 ? <p className="text-[12.5px] text-charcoal/55">Os totais do ano aparecem quando houver ao menos um mês lançado.</p> : null}
        </>
      ) : (
        <>
          <div className="plan-scroll -mx-1 overflow-x-auto px-1">
            <div className="flex min-w-max gap-1.5" role="group" aria-label="Mês do lançamento">
              {MONTH_LABELS.map((label, index) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={month === index + 1}
                  onClick={() => setMonth(index + 1)}
                  className={`flex min-h-[48px] min-w-[56px] flex-col items-center justify-center rounded-xl border px-2 text-[12.5px] font-semibold ${
                    month === index + 1 ? "border-tan bg-tan/10 text-charcoal" : "border-charcoal/10 text-charcoal/70"
                  }`}
                >
                  {label}
                  <span className={`mt-0.5 rounded-full px-1.5 text-[9.5px] ${results.launched[index] ? "bg-sage/15 text-sage" : "bg-charcoal/10 text-charcoal/50"}`}>
                    {results.launched[index] ? "fechado" : "pendente"}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <section className="card p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-charcoal">
                {MONTH_NAMES[month - 1].charAt(0).toUpperCase() + MONTH_NAMES[month - 1].slice(1)} de {year}
              </h2>
              <div className="flex flex-wrap gap-2">
                {canPull ? (
                  <button type="button" className="btn-secondary min-h-[40px]" onClick={pull} disabled={pulling}>
                    {pulling ? "Lendo o Financeiro…" : "Puxar do Financeiro"}
                  </button>
                ) : null}
                <button type="button" className="btn-secondary min-h-[40px]" onClick={fillEmpty}>
                  Preencher vazios com 0
                </button>
              </div>
            </div>
            {pullError ? <p className="mb-2 text-[12.5px] text-burgundy">{pullError}</p> : null}
            <div className="hidden grid-cols-[1fr_170px_130px] gap-3 border-b border-charcoal/[0.06] pb-1.5 text-[11.5px] font-semibold text-charcoal/50 sm:grid">
              <span>Campo</span>
              <span className="text-right">Realizado</span>
              <span className="text-right">Projetado</span>
            </div>
            <ul className="divide-y divide-charcoal/[0.05]">
              {ACTUAL_FIELDS.map((field) => (
                <li key={field.key} className="grid grid-cols-[1fr_150px] items-center gap-x-3 gap-y-0.5 py-1.5 sm:grid-cols-[1fr_170px_130px]">
                  <span className="text-[13px] text-charcoal/80">{field.label}</span>
                  <NumberField
                    compact
                    kind={field.unit === "int" ? "int" : "currency"}
                    allowNegative={field.key === "cash"}
                    ariaLabel={`${field.label} realizado em ${MONTH_NAMES[month - 1]}`}
                    value={actual[field.key]}
                    onChange={(value) => setField(month - 1, field.key, value)}
                  />
                  <span data-money className="col-span-2 text-right text-[12px] tabular-nums text-charcoal/50 sm:col-span-1 sm:text-[13px]">
                    <span className="sm:hidden">Projetado: </span>
                    {fmtUnit(projected[field.key as RowKey], ROW_META[field.key as RowKey].unit)}
                  </span>
                </li>
              ))}
            </ul>
            <h3 className="mt-4 text-[13px] font-semibold text-charcoal">Calculados</h3>
            <ul className="mt-1 divide-y divide-charcoal/[0.05] rounded-xl bg-charcoal/[0.03] px-3">
              {COMPUTED.map((item) => (
                <li key={item.key} className="grid grid-cols-[1fr_auto] items-center gap-x-3 py-1.5 sm:grid-cols-[1fr_170px_130px]">
                  <span className="text-[13px] text-charcoal/75" title={item.formula}>
                    {ROW_META[item.key].label}
                    <span className="block text-[11px] text-charcoal/45">{item.formula}</span>
                  </span>
                  <span data-money className="text-right text-[13.5px] font-semibold tabular-nums text-charcoal">
                    {fmtUnit(computed[item.key], ROW_META[item.key].unit)}
                  </span>
                  <span data-money className="hidden text-right text-[13px] tabular-nums text-charcoal/50 sm:block">
                    {fmtUnit(projected[item.key], ROW_META[item.key].unit)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="btn-primary min-h-[44px]"
                disabled={!results.launched[month - 1]}
                onClick={() => {
                  setRefMonth(month);
                  goTo("comparacao");
                }}
              >
                Ver como foi o mês
              </button>
            </div>
          </section>
        </>
      )}

      <Sheet
        open={!!suggestion}
        onClose={() => setSuggestion(null)}
        title={`Sugestão do Financeiro · ${MONTH_NAMES[month - 1]}`}
        footer={
          <>
            <button type="button" className="btn-secondary min-h-[44px]" onClick={() => setSuggestion(null)}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn-primary min-h-[44px]"
              disabled={!suggestion || !Object.keys(suggestion.fields).length}
              onClick={() => {
                if (suggestion) patchMonth(suggestion.fields as Partial<MonthActual>);
                setSuggestion(null);
              }}
            >
              Aplicar nos campos
            </button>
          </>
        }
      >
        {suggestion ? (
          <div className="space-y-3 text-[13px]">
            <p className="text-charcoal/65">
              {suggestion.incomeCount} entradas (recebidas ou a receber) e {suggestion.expenseCount} despesas pagas com data em {MONTH_NAMES[month - 1]}. Os campos abaixo
              substituem os do mês; confira antes de aplicar.
            </p>
            {Object.keys(suggestion.fields).length ? (
              <ul className="divide-y divide-charcoal/[0.06] rounded-xl border border-charcoal/[0.08]">
                {Object.entries(suggestion.fields).map(([key, value]) => (
                  <li key={key} className="flex justify-between gap-3 px-3 py-2">
                    <span>{ROW_META[key as RowKey].label}</span>
                    <b data-money className="tabular-nums">
                      {fmtMoney(value, true)}
                    </b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl bg-beige p-3">Nada lançado no Financeiro neste mês.</p>
            )}
            {suggestion.unmapped.length ? (
              <div className="rounded-xl bg-beige p-3">
                <p className="font-semibold">Sem linha correspondente (não aplicados):</p>
                <ul className="mt-1">
                  {suggestion.unmapped.map((item) => (
                    <li key={item.category} className="flex justify-between gap-3">
                      <span>{item.category}</span>
                      <span data-money className="tabular-nums">
                        {fmtMoney(item.total, true)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <p className="text-[12px] text-charcoal/50">Projetos fechados, equipe, pró-labore e caixa no banco continuam com você.</p>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
