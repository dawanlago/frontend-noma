import { HiOutlineArrowPath, HiOutlineLockClosed } from "react-icons/hi2";
import MoneyInput from "@/components/ui/MoneyInput";
import { ENTRY_STATUS_LABELS, entryStatusKind, rebalanceSchedule, scheduleDifference, type ScheduleRow } from "@/lib/finance/model";
import type { FinanceEntry } from "@/types";
import { formatCurrencyBRL, todayISO } from "@/utils/format";

interface ScheduleEditorProps {
  rows: ScheduleRow[];
  /** Total bruto (valor + juros) que as parcelas precisam somar. */
  gross: number;
  /** O cronograma foi editado (mostra "Voltar ao automático"). */
  custom: boolean;
  /** Taxa do cartão (R$) dividida entre as parcelas. */
  cardFee?: number;
  onChange: (rows: ScheduleRow[]) => void;
  onReset: () => void;
}

/**
 * Cronograma das parcelas na criação: cada vencimento e valor pode ser editado antes de salvar.
 * Ao digitar o valor de uma parcela, ela fica travada e as outras se reajustam para fechar o total.
 */
export function ScheduleEditor({ rows, gross, custom, cardFee = 0, onChange, onReset }: ScheduleEditorProps) {
  const diff = scheduleDifference(rows, gross);

  function setDate(index: number, date: string) {
    onChange(rows.map((row, i) => (i === index ? { ...row, date } : row)));
  }

  function setValue(index: number, value: string) {
    onChange(rebalanceSchedule(rows.map((row, i) => (i === index ? { ...row, value, locked: true } : row)), gross));
  }

  function unlock(index: number) {
    onChange(rebalanceSchedule(rows.map((row, i) => (i === index ? { ...row, locked: false } : row)), gross));
  }

  return (
    <div className="card-muted grid gap-3 p-3 sm:p-4" data-testid="installment-schedule">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[13px] font-semibold text-charcoal">Cronograma das parcelas</p>
        {custom ? (
          <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-tan hover:underline" onClick={onReset}>
            <HiOutlineArrowPath className="h-3.5 w-3.5" /> Voltar ao automático
          </button>
        ) : (
          <span className="text-xs text-charcoal/50">Edite datas e valores, se precisar</span>
        )}
      </div>
      <ol className="grid gap-2">
        {rows.map((row, index) => (
          <li key={index} className="grid grid-cols-[1.5rem_minmax(0,1.25fr)_minmax(0,1fr)] sm:grid-cols-[2.25rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2">
            <span className="text-xs font-semibold tabular-nums text-charcoal/55">{index + 1}ª</span>
            <input
              type="date"
              className="input-search !px-2 !py-2 text-[13px] sm:!px-2.5 sm:text-sm"
              value={row.date}
              aria-label={`Vencimento da parcela ${index + 1}`}
              onChange={(event) => setDate(index, event.target.value)}
            />
            <div className="relative">
              <MoneyInput value={row.value} ariaLabel={`Valor da parcela ${index + 1}`} onChange={(value) => setValue(index, value)} />
              {row.locked ? (
                <button
                  type="button"
                  className="absolute -right-1.5 -top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-surface text-tan shadow-soft"
                  title="Valor fixado à mão. Clique para voltar a reajustar automaticamente."
                  aria-label={`Destravar o valor da parcela ${index + 1}`}
                  onClick={() => unlock(index)}
                >
                  <HiOutlineLockClosed className="h-3 w-3" />
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      <p className={`text-xs ${Math.abs(diff) > 0.009 ? "font-semibold text-burgundy" : "text-charcoal/55"}`} aria-live="polite">
        {Math.abs(diff) > 0.009 ? (
          <>
            {diff > 0 ? "Sobram" : "Faltam"} <span data-money>{formatCurrencyBRL(Math.abs(diff))}</span> para fechar o total de{" "}
            <span data-money>{formatCurrencyBRL(gross)}</span>.
          </>
        ) : (
          <>
            Total <span data-money>{formatCurrencyBRL(gross)}</span>
            {cardFee > 0 ? " · juros e taxa do cartão divididos proporcionalmente ao valor de cada parcela" : " · juros divididos proporcionalmente"}.
          </>
        )}
      </p>
    </div>
  );
}

interface SiblingDatesProps {
  entries: FinanceEntry[];
  currentId: string;
  /** Vencimento da parcela aberta (é o campo principal do formulário). */
  currentDate: string;
  dates: Record<string, string>;
  onChange: (id: string, date: string) => void;
  onCurrentChange: (date: string) => void;
}

/** Depois de salvo: vencimento de cada parcela da mesma compra/venda, editável individualmente. */
export function InstallmentDates({ entries, currentId, currentDate, dates, onChange, onCurrentChange }: SiblingDatesProps) {
  const today = todayISO();
  return (
    <div className="card-muted grid gap-3 p-3 sm:p-4" data-testid="installment-dates">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[13px] font-semibold text-charcoal">Parcelas desta {entries[0]?.type === "income" ? "venda" : "compra"}</p>
        <span className="text-xs text-charcoal/50">Altere o vencimento de qualquer parcela</span>
      </div>
      <ol className="grid gap-2">
        {entries.map((item) => {
          const current = item._id === currentId;
          const kind = entryStatusKind(item, today);
          return (
            <li key={item._id} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] sm:grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-2">
              <span className={`text-xs font-semibold tabular-nums ${current ? "text-tan" : "text-charcoal/55"}`}>{item.installment?.number || "?"}ª</span>
              <input
                type="date"
                className={`input-search !px-2 !py-2 text-[13px] sm:!px-2.5 sm:text-sm ${current ? "!border-tan/60" : ""}`}
                value={current ? currentDate : dates[item._id] ?? item.date}
                aria-label={`Vencimento da parcela ${item.installment?.number || ""}`}
                onChange={(event) => (current ? onCurrentChange(event.target.value) : onChange(item._id, event.target.value))}
              />
              <span className="min-w-[6.5rem] text-right text-xs">
                <span data-money className="block font-semibold tabular-nums text-charcoal">
                  {formatCurrencyBRL((item.value || 0) + (item.interest || 0))}
                </span>
                <span className="text-charcoal/50">{current ? "esta parcela" : ENTRY_STATUS_LABELS[kind]}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
