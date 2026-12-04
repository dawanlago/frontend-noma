import { useEffect, useMemo, useState } from "react";
import OptionSelect from "@/components/options/OptionSelect";
import Field from "@/components/tools/Field";
import Modal from "@/components/ui/Modal";
import MoneyInput from "@/components/ui/MoneyInput";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { leadDiscount } from "@/lib/crm/metrics";
import { apiError } from "@/lib/errors";
import { CardBreakdownCard, CardFeeInput, CardReceiveChoice } from "@/components/finance/CardSaleFields";
import {
  cardBreakdown,
  computeCardFee,
  formatPercent,
  isCardPayment,
  parsePercent,
  rememberedRate,
  type CardFeeMode,
} from "@/lib/finance/cardFee";
import { addMonths, splitInstallments } from "@/lib/finance/model";
import { resources } from "@/lib/resources";
import type { CardFeeMemory, CardReceive, FinanceEntry, Lead } from "@/types";
import { formatCurrencyBRL, formatDateOnly, maskCurrencyBRL, parseCurrencyBRL, todayISO } from "@/utils/format";

interface WonNoticeProps {
  lead: Lead | null;
  onClose: () => void;
  /** "won" = acabou de virar venda; "launch" = aberto pelo botão da negociação. */
  mode?: "won" | "launch";
  onLaunched?: (entries: FinanceEntry[]) => void;
  /** Negociação atualizada com o valor oferecido/fechado. */
  onLeadSaved?: (lead: Lead) => void;
}

const COUNT_OPTIONS = Array.from({ length: 24 }, (_, index) => ({
  value: String(index + 1),
  label: index === 0 ? "À vista (1x)" : `${index + 1}x`,
}));

interface Parcel {
  value: string;
  date: string;
}

/**
 * Venda feita → lançamento no financeiro. A pessoa escolhe se lança agora (à vista ou parcelado),
 * em qual caixa e banco, ou se deixa para depois. Nada é lançado sem confirmação, para evitar duplicidade.
 */
/** Valor oferecido x valor fechado, com o desconto calculado. */
function ClosingFields({ offered, closed, onOffered, onClosed }: { offered: string; closed: string; onOffered: (value: string) => void; onClosed?: (value: string) => void }) {
  const discount = leadDiscount({ offeredValue: parseCurrencyBRL(offered), closedValue: closed ? parseCurrencyBRL(closed) : undefined });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Valor oferecido" hint="O que foi proposto antes da negociação.">
        <MoneyInput value={offered} onChange={onOffered} />
      </Field>
      {onClosed ? (
        <Field label="Valor fechado">
          <MoneyInput value={closed} onChange={onClosed} />
        </Field>
      ) : null}
      <p className={`text-sm sm:col-span-2 ${discount ? "font-semibold text-gold" : "text-charcoal/50"}`}>
        {discount
          ? `Desconto de ${formatCurrencyBRL(discount.value)} (${(discount.percent * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%)`
          : "Sem desconto."}
      </p>
    </div>
  );
}

export default function WonNotice({ lead, onClose, mode = "won", onLaunched, onLeadSaved }: WonNoticeProps) {
  const { can } = useAuth();
  const { optionsOf } = useWorkspace();
  const canLaunch = can("financeiro");
  const [total, setTotal] = useState("");
  const [offered, setOffered] = useState("");
  const [count, setCount] = useState("1");
  const [firstDate, setFirstDate] = useState(todayISO);
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [payment, setPayment] = useState("");
  const [category, setCategory] = useState("");
  const [cashbox, setCashbox] = useState("");
  const [bank, setBank] = useState("");
  const [notes, setNotes] = useState("");
  const [firstReceived, setFirstReceived] = useState(false);
  /** Venda no cartão: taxa (% ou R$), como recebe e as taxas lembradas. */
  const [feeMode, setFeeMode] = useState<CardFeeMode>("percent");
  const [fee, setFee] = useState("");
  const [feeTouched, setFeeTouched] = useState(false);
  const [receive, setReceive] = useState<CardReceive>("installments");
  const [cardFees, setCardFees] = useState<CardFeeMemory[]>([]);
  const [existing, setExisting] = useState<FinanceEntry[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!lead) return;
    setTotal(lead.closedValue ?? lead.value ? maskCurrencyBRL(lead.closedValue ?? lead.value) : "");
    setOffered(lead.offeredValue ?? lead.value ? maskCurrencyBRL(lead.offeredValue ?? lead.value) : "");
    setCount("1");
    setFirstDate(todayISO());
    setPayment(optionsOf("paymentMethod")[0]?.value || "Pix");
    setCategory(optionsOf("incomeCategory")[0]?.value || "");
    setCashbox(optionsOf("financeCashbox")[0]?.value || "");
    setBank("");
    setNotes("");
    setFirstReceived(false);
    setFeeMode("percent");
    setFee("");
    setFeeTouched(false);
    setReceive("installments");
    setError("");
    setExisting([]);
    if (canLaunch) {
      void resources.finance.leadEntries(lead._id).then(setExisting).catch(() => undefined);
      void resources.finance.cardFees().then(setCardFees).catch(() => setCardFees([]));
    }
    // Só reinicia ao abrir para outra negociação.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead?._id]);

  // Regera as parcelas quando muda total, quantidade ou primeira data; depois cada uma pode ser ajustada.
  useEffect(() => {
    setParcels(
      splitInstallments(parseCurrencyBRL(total), Number(count), firstDate).map((item) => ({
        value: item.value ? maskCurrencyBRL(item.value) : "",
        date: item.date,
      })),
    );
  }, [total, count, firstDate]);

  const isCard = isCardPayment(payment);
  const countNumber = Number(count) || 1;
  const anticipation = isCard && countNumber > 1 && receive === "anticipation";
  const effectiveReceive: CardReceive = countNumber > 1 ? receive : "installments";

  // Pré-preenche a última taxa usada para esta forma de pagamento/parcelas.
  useEffect(() => {
    if (!lead || !isCard || feeTouched) return;
    const rate = rememberedRate(cardFees, payment, effectiveReceive, countNumber);
    setFeeMode("percent");
    setFee(rate ? formatPercent(rate) : "");
  }, [lead, isCard, feeTouched, cardFees, payment, effectiveReceive, countNumber]);

  const parcelSum = useMemo(() => parcels.reduce((sum, item) => sum + parseCurrencyBRL(item.value), 0), [parcels]);
  const existingTotal = existing.reduce((sum, entry) => sum + entry.value, 0);
  const mismatch = Math.abs(parcelSum - parseCurrencyBRL(total)) >= 0.01;
  // Antecipação: uma entrada só, com o valor cheio; parcelado: soma das parcelas.
  const saleGross = anticipation ? parseCurrencyBRL(total) : parcelSum;
  const breakdown = isCard
    ? cardBreakdown(saleGross, computeCardFee(saleGross, feeMode, feeMode === "percent" ? parsePercent(fee) : parseCurrencyBRL(fee)), countNumber, anticipation)
    : null;

  function updateParcel(index: number, patch: Partial<Parcel>) {
    setParcels((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  /** Guarda o valor oferecido e o fechado na negociação (para medir descontos). */
  async function saveClosing() {
    if (!lead) return;
    const offeredValue = offered ? parseCurrencyBRL(offered) : null;
    const closedValue = total ? parseCurrencyBRL(total) : null;
    if (offeredValue === (lead.offeredValue ?? null) && closedValue === (lead.closedValue ?? null)) return;
    try {
      onLeadSaved?.(await resources.leads.update(lead._id, { offeredValue, closedValue }));
    } catch {
      // O lançamento segue; o desconto pode ser ajustado depois na negociação.
    }
  }

  function close() {
    void saveClosing();
    onClose();
  }

  async function launch() {
    if (!lead) return;
    void saveClosing();
    const toLaunch = anticipation ? [{ value: parseCurrencyBRL(total), date: firstDate }] : parcels.map((item) => ({ value: parseCurrencyBRL(item.value), date: item.date }));
    if (toLaunch.some((item) => item.value <= 0 || !item.date)) {
      setError("Informe valor e data de cada parcela.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const saved = await resources.finance.createInstallments({
        description: lead.name,
        client: lead.company || lead.contactName || "",
        category,
        payment,
        cashbox,
        bank,
        notes,
        leadId: lead._id,
        contactId: lead.contactId || "",
        companyId: lead.companyId || "",
        firstReceived,
        installments: toLaunch,
        ...(breakdown
          ? {
              cardFee: breakdown.fee,
              cardFeeRate: breakdown.rate,
              ...(countNumber > 1 ? { cardPlan: { receive: effectiveReceive, installments: countNumber } } : {}),
            }
          : {}),
      });
      onLaunched?.(saved);
      onClose();
    } catch (err) {
      setError(apiError(err, "Não foi possível lançar no financeiro."));
    } finally {
      setSaving(false);
    }
  }

  const title = mode === "won" ? "Venda registrada 🎉" : "Lançar no financeiro";

  if (!canLaunch) {
    return (
      <Modal
        open={Boolean(lead)}
        onClose={close}
        title={title}
        description={lead ? `${lead.name} · ${formatCurrencyBRL(lead.value || 0)}` : ""}
        footer={
          <button type="button" className="btn-primary" onClick={close}>
            Fechar
          </button>
        }
      >
        <p className="text-sm text-charcoal/65">
          A negociação foi marcada como venda feita{lead?.contactName ? ` e fica no histórico de ${lead.contactName}` : ""}.
        </p>
        <div className="mt-4">
          <ClosingFields offered={offered} closed={total} onOffered={setOffered} onClosed={setTotal} />
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      variant="drawer"
      open={Boolean(lead)}
      onClose={close}
      size="lg"
      title={title}
      description={
        mode === "won"
          ? "Quer lançar esta venda no financeiro agora? Escolha à vista ou parcelado — cada parcela vira um recebimento."
          : "Cada parcela vira um recebimento no financeiro, vinculado a esta negociação."
      }
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={close} disabled={saving}>
            {mode === "won" ? "Não lançar agora" : "Cancelar"}
          </button>
          <button type="button" className="btn-primary" onClick={() => void launch()} disabled={saving || !parcels.length}>
            {saving ? "Lançando..." : `Lançar ${parcels.length > 1 && !anticipation ? `${parcels.length} parcelas` : "entrada"}`}
          </button>
        </>
      }
    >
      <div className="grid gap-5 pt-1">
        {existing.length ? (
          <p className="rounded-lg border border-gold/30 bg-gold/10 px-4 py-3 text-sm text-charcoal">
            Esta venda já tem {existing.length} lançamento{existing.length > 1 ? "s" : ""} no financeiro (
            {formatCurrencyBRL(existingTotal)}). Lance de novo só se for um valor adicional.
          </p>
        ) : null}

        <div className="rounded-xl border border-charcoal/10 p-4">
          <p className="mb-3 text-[13px] font-semibold text-charcoal">Fechamento</p>
          <ClosingFields offered={offered} closed={total} onOffered={setOffered} />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Valor fechado">
            <MoneyInput value={total} onChange={setTotal} />
          </Field>
          <Field label="Parcelas">
            <Select value={count} onChange={setCount} options={COUNT_OPTIONS} />
          </Field>
          <Field label={Number(count) > 1 && !anticipation ? "1º vencimento" : anticipation ? "Data do recebimento" : "Data"}>
            <input type="date" className="input-search" value={firstDate} onChange={(event) => setFirstDate(event.target.value)} />
          </Field>
        </div>

        {isCard && countNumber > 1 ? <CardReceiveChoice value={receive} onChange={setReceive} /> : null}

        {parcels.length > 1 && !anticipation ? (
          <div className="rounded-xl border border-charcoal/10">
            <div className="max-h-64 divide-y divide-charcoal/5 overflow-y-auto">
              {parcels.map((parcel, index) => (
                <div key={index} className="grid grid-cols-[64px_minmax(0,1fr)_minmax(0,1fr)] items-center gap-3 px-4 py-2">
                  <span className="text-xs font-semibold text-charcoal/50">
                    {index + 1}/{parcels.length}
                  </span>
                  <MoneyInput value={parcel.value} onChange={(value) => updateParcel(index, { value })} />
                  <input
                    type="date"
                    className="input-search"
                    aria-label={`Vencimento da parcela ${index + 1}`}
                    value={parcel.date}
                    onChange={(event) => updateParcel(index, { date: event.target.value })}
                  />
                </div>
              ))}
            </div>
            <p className={`border-t border-charcoal/5 px-4 py-2 text-xs ${mismatch ? "font-semibold text-burgundy" : "text-charcoal/50"}`}>
              Soma das parcelas: {formatCurrencyBRL(parcelSum)}
              {mismatch ? ` (total informado: ${formatCurrencyBRL(parseCurrencyBRL(total))})` : ""}
            </p>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Forma de pagamento">
            <OptionSelect list="paymentMethod" value={payment} onChange={setPayment} />
          </Field>
          {isCard ? (
            <CardFeeInput
              label={anticipation ? "Taxa da antecipação" : "Taxa do cartão"}
              hint={anticipation ? "Valor único descontado (MDR + antecipação)." : "MDR / juros da maquininha. É descontada do valor."}
              mode={feeMode}
              value={fee}
              breakdown={breakdown}
              onChange={({ mode, value }) => {
                setFeeTouched(true);
                setFeeMode(mode);
                setFee(value);
              }}
            />
          ) : null}
          {breakdown && saleGross > 0 ? (
            <div className="sm:col-span-2">
              <CardBreakdownCard
                breakdown={breakdown}
                firstDate={firstDate}
                lastDate={countNumber > 1 ? parcels[parcels.length - 1]?.date || addMonths(firstDate, countNumber - 1) : undefined}
              />
            </div>
          ) : null}
          <Field label="Tipo de receita">
            <OptionSelect list="incomeCategory" value={category} onChange={setCategory} />
          </Field>
          <Field label="Caixa">
            <OptionSelect list="financeCashbox" value={cashbox} onChange={setCashbox} />
          </Field>
          <Field label="Banco de entrada">
            <OptionSelect list="bankAccount" value={bank} onChange={setBank} emptyLabel="Não informado" />
          </Field>
          <Field label="Notas" full>
            <textarea
              className="input-search min-h-[64px] resize-y"
              value={notes}
              placeholder="Número da nota fiscal, condições combinadas..."
              onChange={(event) => setNotes(event.target.value)}
            />
          </Field>
        </div>

        <label className="flex cursor-pointer items-center gap-3 text-sm text-charcoal">
          <input type="checkbox" className="h-4 w-4" checked={firstReceived} onChange={(event) => setFirstReceived(event.target.checked)} />
          {parcels.length > 1 && !anticipation
            ? `A 1ª parcela (${formatDateOnly(parcels[0]?.date || firstDate)}) já foi recebida`
            : "Este valor já foi recebido"}
        </label>

        {error ? <p className="text-sm font-medium text-burgundy">{error}</p> : null}
      </div>
    </Modal>
  );
}
