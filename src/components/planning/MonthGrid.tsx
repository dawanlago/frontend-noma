import type { ClipboardEvent } from "react";
import { MONTH_LABELS, ROW_KEYS, ROW_META, aggregate, type ActualKey, type Num, type Row, type RowKey } from "@/lib/planning/calc";
import { fmtUnit, parseBR } from "@/lib/planning/format";
import { NumberField } from "./ui";

const EDITABLE = new Set<RowKey>([
  "projects",
  "gross",
  "taxes",
  "variableCost",
  "treasurySaving",
  "execSaving",
  "commissions",
  "partners",
  "structure",
  "team",
  "subscriptions",
  "mediaExtras",
  "proLabore",
  "debts",
  "distribution",
  "cash",
]);

/** De onde vem cada linha do Projetado (fórmula em português + seção da Projeção). */
export const ROW_ORIGIN: Partial<Record<RowKey, { formula: string; anchor: string }>> = {
  projects: { formula: "Projetos do cenário × % do trimestre ÷ 3.", anchor: "secao-a" },
  gross: { formula: "Receita do ano × % do trimestre ÷ 3.", anchor: "secao-a" },
  taxes: { formula: "Conforme o regime tributário.", anchor: "secao-b" },
  net: { formula: "Receita bruta − impostos.", anchor: "secao-b" },
  variableCost: { formula: "% de custo variável × receita líquida − economias.", anchor: "secao-c" },
  treasurySaving: { formula: "Custo variável × parte à vista × desconto à vista.", anchor: "secao-c" },
  execSaving: { formula: "Custo variável × % de economia da produção executiva.", anchor: "secao-c" },
  commissions: { formula: "Vendas + tesouraria + produção executiva.", anchor: "secao-c" },
  cm: { formula: "Receita líquida − custo variável − comissões.", anchor: "secao-c" },
  partners: { formula: "Itens de parceiros externos divididos pelos meses.", anchor: "secao-d" },
  structure: { formula: "Itens de custos fixos divididos pelos meses.", anchor: "secao-d" },
  team: { formula: "Fixo planejado de cada colaborador nos meses de atuação.", anchor: "secao-d" },
  subscriptions: { formula: "Assinaturas divididas pelos meses.", anchor: "secao-d" },
  mediaExtras: { formula: "Mídia + extras + verba extra (% da receita líquida).", anchor: "secao-d" },
  proLabore: { formula: "Pró-labore dividido pelos meses.", anchor: "secao-d" },
  fixedTotal: { formula: "Soma dos grupos de despesa fixa.", anchor: "secao-d" },
  ebitda: { formula: "Margem de contribuição − despesas fixas.", anchor: "secao-d" },
  debts: { formula: "Parcelas das dívidas nos meses.", anchor: "secao-e" },
  netProfit: { formula: "EBITDA − dívidas.", anchor: "secao-e" },
  distribution: { formula: "% de distribuição × lucro líquido do mês.", anchor: "secao-e" },
  cash: { formula: "Caixa do mês anterior + lucro retido − investimentos ± efeito do prazo ÷ 12.", anchor: "secao-g" },
  ticket: { formula: "Receita bruta ÷ projetos fechados.", anchor: "secao-a" },
  vcPct: { formula: "Custo variável ÷ receita líquida.", anchor: "secao-c" },
  cmPct: { formula: "Margem de contribuição ÷ receita líquida.", anchor: "secao-c" },
  savingTotal: { formula: "Economia da tesouraria + economia da produção executiva.", anchor: "secao-c" },
};

interface MonthGridProps {
  rows: Row[];
  yearRow: Row | null;
  quarters?: boolean;
  /** Índice do mês atual (destacado) ou −1. */
  currentMonth: number;
  launched?: boolean[];
  /** Realizado: células digitáveis. */
  onEdit?: (month: number, key: ActualKey, value: Num) => void;
  onOrigin?: (key: RowKey) => void;
  label: string;
}

/** Grade de meses: cabeçalho e coluna dos itens fixos, subtotais em negrito, indicadores no fim. */
export default function MonthGrid({ rows, yearRow, quarters, currentMonth, launched, onEdit, onOrigin, label }: MonthGridProps) {
  const columns = quarters
    ? [0, 1, 2, 3].map((q) => ({ label: `${q + 1}º tri`, row: aggregate(rows, q * 3 + 1, q * 3 + 3, !onEdit), month: -1, index: q }))
    : rows.map((row, index) => ({ label: MONTH_LABELS[index], row, month: index, index }));
  const editable = !!onEdit && !quarters;

  // Colar uma coluna de 12 valores (ou parte) a partir do mês da célula.
  const paste = (month: number, key: ActualKey) => (event: ClipboardEvent) => {
    const text = event.clipboardData.getData("text");
    const values = text.split(/[\t\r\n]+/).filter((item) => item.trim() !== "");
    if (values.length < 2 || !onEdit) return;
    event.preventDefault();
    values.slice(0, 12 - month).forEach((value, offset) => onEdit(month + offset, key, parseBR(value)));
  };

  return (
    <div className="plan-scroll overflow-x-auto rounded-2xl border border-charcoal/[0.07] bg-surface" role="region" aria-label={label} tabIndex={0}>
      <table className="w-max min-w-full border-separate border-spacing-0 text-[12.5px]">
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 top-0 z-20 min-w-[140px] max-w-[160px] bg-beige px-3 py-2 text-left font-semibold text-charcoal/70 sm:min-w-[240px] sm:max-w-[260px]">
              Item
            </th>
            {columns.map((col) => (
              <th
                key={col.label}
                scope="col"
                className={`px-2 py-2 text-right font-semibold ${col.month === currentMonth ? "bg-tan/15 text-charcoal" : "bg-beige text-charcoal/70"} ${editable ? "min-w-[118px]" : "min-w-[92px]"}`}
              >
                <span className="block">{col.label}</span>
                {launched && col.month >= 0 ? (
                  <span className={`mt-0.5 inline-block rounded-full px-1.5 text-[9.5px] font-semibold ${launched[col.month] ? "bg-sage/15 text-sage" : "bg-charcoal/10 text-charcoal/55"}`}>
                    {launched[col.month] ? "fechado" : "pendente"}
                  </span>
                ) : null}
              </th>
            ))}
            <th scope="col" className="min-w-[110px] bg-beige px-3 py-2 text-right font-semibold text-charcoal">
              Ano
            </th>
          </tr>
        </thead>
        <tbody>
          {ROW_KEYS.map((key) => {
            const meta = ROW_META[key];
            const canEdit = editable && EDITABLE.has(key);
            const firstIndicator = key === "ticket";
            return (
              <tr key={key} className={meta.subtotal ? "font-semibold" : ""}>
                <th
                  scope="row"
                  className={`sticky left-0 z-10 max-w-[160px] px-3 sm:max-w-[260px] py-1.5 text-left text-[12.5px] ${meta.subtotal ? "border-t border-charcoal/20 bg-beige text-charcoal" : "bg-surface font-normal text-charcoal/80"} ${firstIndicator ? "border-t-[14px] border-t-canvas" : ""}`}
                >
                  {meta.label}
                </th>
                {columns.map((col) => {
                  const value = col.row[key];
                  const cellClass = `px-2 py-1 text-right tabular-nums ${meta.subtotal ? "border-t border-charcoal/20 bg-beige/70" : ""} ${col.month === currentMonth ? "bg-tan/[0.06]" : ""} ${firstIndicator ? "border-t-[14px] border-t-canvas" : ""}`;
                  if (canEdit)
                    return (
                      <td key={col.label} className={cellClass} onPasteCapture={paste(col.month, key as ActualKey)}>
                        <NumberField
                          compact
                          kind={meta.unit === "int" ? "int" : "currency"}
                          allowNegative={key === "cash"}
                          ariaLabel={`${meta.label} em ${col.label}`}
                          value={value}
                          onChange={(next) => onEdit!(col.month, key as ActualKey, next)}
                        />
                      </td>
                    );
                  return (
                    <td key={col.label} data-money={meta.unit === "currency" || undefined} className={`${cellClass} ${editable ? "text-charcoal/55" : "text-charcoal"}`}>
                      {onOrigin && ROW_ORIGIN[key] ? (
                        <button type="button" title={`De onde vem: ${ROW_ORIGIN[key]!.formula} Toque para abrir na Projeção.`} onClick={() => onOrigin(key)} className="tabular-nums hover:text-tan">
                          {fmtUnit(value, meta.unit, false)}
                        </button>
                      ) : (
                        fmtUnit(value, meta.unit, false)
                      )}
                    </td>
                  );
                })}
                <td
                  data-money={meta.unit === "currency" || undefined}
                  className={`px-3 py-1.5 text-right font-semibold tabular-nums text-charcoal ${meta.subtotal ? "border-t border-charcoal/20 bg-beige" : "bg-charcoal/[0.025]"} ${firstIndicator ? "border-t-[14px] border-t-canvas" : ""}`}
                >
                  {yearRow ? fmtUnit(yearRow[key], meta.unit, false) : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
