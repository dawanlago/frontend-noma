import { useState } from "react";
import { HiOutlineDocumentDuplicate, HiOutlineTrash } from "react-icons/hi2";
import { MONTH_LABELS, allMonths, itemMonthly, itemTotal, newId, type CostItem } from "@/lib/planning/calc";
import { fmtMoney, fmtPct } from "@/lib/planning/format";
import { InlineText, NumberField, Sheet } from "./ui";

export type PeriodView = "year" | "quarters" | "months";

export function monthsSummary(months: boolean[]): string {
  const on = months.map((flag, index) => (flag !== false ? index : -1)).filter((index) => index >= 0);
  if (on.length === 12) return "Todos os meses";
  if (!on.length) return "Nenhum mês";
  const contiguous = on.every((value, index) => index === 0 || value === on[index - 1] + 1);
  if (contiguous) return on.length === 1 ? MONTH_LABELS[on[0]] : `${MONTH_LABELS[on[0]]}–${MONTH_LABELS[on[on.length - 1]]}`;
  return on.map((index) => MONTH_LABELS[index]).join(", ");
}

/** Escolha dos meses (todos / escolher). */
export function MonthsPicker({ open, value, onClose, onChange, title }: { open: boolean; value: boolean[]; onClose: () => void; onChange: (months: boolean[]) => void; title: string }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <button type="button" className="btn-primary min-h-[44px]" onClick={onClose}>
          Concluir
        </button>
      }
    >
      <div className="mb-3 flex flex-wrap gap-2">
        <button type="button" className="pill min-h-[40px]" onClick={() => onChange(allMonths())}>
          Todos os meses
        </button>
        <button type="button" className="pill min-h-[40px]" onClick={() => onChange(allMonths().map(() => false))}>
          Limpar
        </button>
      </div>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {MONTH_LABELS.map((label, index) => (
          <label key={label} className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border text-[13px] font-semibold ${value[index] !== false ? "border-tan/60 bg-tan/10 text-charcoal" : "border-charcoal/10 text-charcoal/50"}`}>
            <input
              type="checkbox"
              className="sr-only"
              checked={value[index] !== false}
              onChange={() => onChange(value.map((flag, i) => (i === index ? !(flag !== false) : flag !== false)))}
            />
            {label}
          </label>
        ))}
      </div>
      <p className="mt-3 text-[12px] text-charcoal/55">O valor total do item é dividido igualmente pelos meses marcados.</p>
    </Sheet>
  );
}

const periodValues = (item: CostItem, view: PeriodView) => {
  const monthly = itemMonthly(item);
  if (view === "months") return monthly;
  return [0, 1, 2, 3].map((q) => monthly.slice(q * 3, q * 3 + 3).reduce((a, b) => a + b, 0));
};

/** Itens de um grupo: Quantidade × Valor unitário = Total, % da receita líquida e meses. */
export default function CostItems({
  items,
  onChange,
  net,
  view,
  addLabel = "+ adicionar item",
  qtyLabel = "Qtd.",
  unitLabel = "Valor unitário",
  groupLabel,
}: {
  items: CostItem[];
  onChange: (items: CostItem[]) => void;
  net: number;
  view: PeriodView;
  addLabel?: string;
  qtyLabel?: string;
  unitLabel?: string;
  groupLabel: string;
}) {
  const [picking, setPicking] = useState<string | null>(null);
  const set = (id: string, patch: Partial<CostItem>) => onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const total = items.reduce((acc, item) => acc + itemTotal(item), 0);
  const periods = view === "months" ? MONTH_LABELS : view === "quarters" ? ["1º tri", "2º tri", "3º tri", "4º tri"] : [];
  const pickingItem = items.find((item) => item.id === picking);

  return (
    <div>
      {items.length ? (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id} className="rounded-xl border border-charcoal/[0.07] p-2.5">
              <div className="grid grid-cols-[1fr_auto] items-center gap-2 lg:grid-cols-[minmax(140px,1fr)_84px_140px_130px_auto]">
                <InlineText value={item.name} placeholder="Nome do item" ariaLabel={`Nome do item em ${groupLabel}`} onChange={(name) => set(item.id, { name })} className="text-[14px] font-medium" />
                <div className="flex items-center gap-0.5 lg:order-last">
                  <button type="button" className="btn-ghost h-10 w-10" aria-label={`Duplicar ${item.name || "item"}`} onClick={() => onChange([...items, { ...item, id: newId(), name: `${item.name} (cópia)` }])}>
                    <HiOutlineDocumentDuplicate className="h-4 w-4" />
                  </button>
                  <button type="button" className="btn-ghost h-10 w-10 hover:text-burgundy" aria-label={`Remover ${item.name || "item"}`} onClick={() => onChange(items.filter((other) => other.id !== item.id))}>
                    <HiOutlineTrash className="h-4 w-4" />
                  </button>
                </div>
                <div className="col-span-2 grid grid-cols-[84px_1fr] gap-2 lg:col-span-2 lg:grid-cols-[84px_140px]">
                  <NumberField compact kind="int" ariaLabel={`${qtyLabel} de ${item.name}`} value={item.qty} onChange={(qty) => set(item.id, { qty })} placeholder={qtyLabel} />
                  <NumberField compact kind="currency" ariaLabel={`${unitLabel} de ${item.name}`} value={item.unit} onChange={(unit) => set(item.id, { unit })} />
                </div>
                <div className="col-span-2 flex items-center justify-between gap-2 text-right lg:col-span-1 lg:block">
                  <span data-money className="block text-[14px] font-semibold tabular-nums text-charcoal">
                    {fmtMoney(itemTotal(item))}
                  </span>
                  <span className="block text-[11.5px] text-charcoal/50">{net ? fmtPct((itemTotal(item) / net) * 100) : "—"} da rec. líquida</span>
                </div>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-2">
                <button type="button" className="text-[12px] font-semibold text-tan hover:underline" onClick={() => setPicking(item.id)}>
                  Distribuição: {monthsSummary(item.months)}
                </button>
              </div>
              {periods.length ? (
                <div className="plan-scroll mt-2 overflow-x-auto">
                  <div className="flex min-w-max gap-1">
                    {periodValues(item, view).map((value, index) => (
                      <div key={index} className="w-[76px] rounded-lg bg-beige px-2 py-1 text-right">
                        <span className="block text-[10.5px] text-charcoal/50">{periods[index]}</span>
                        <span data-money className="block text-[12px] tabular-nums text-charcoal">
                          {fmtMoney(value)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-charcoal/15 px-3 py-3 text-[13px] text-charcoal/55">Nenhum item ainda. Adicione o primeiro.</p>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <button type="button" className="btn-secondary min-h-[40px]" onClick={() => onChange([...items, { id: newId(), name: "", qty: 12, unit: null, months: allMonths() }])}>
          {addLabel}
        </button>
        <span className="text-[13px] text-charcoal/60">
          Total do grupo:{" "}
          <b data-money className="tabular-nums text-charcoal">
            {fmtMoney(total)}
          </b>
        </span>
      </div>
      {pickingItem ? (
        <MonthsPicker
          open
          title={`Meses de “${pickingItem.name || "item"}”`}
          value={pickingItem.months}
          onClose={() => setPicking(null)}
          onChange={(months) => set(pickingItem.id, { months })}
        />
      ) : null}
    </div>
  );
}
