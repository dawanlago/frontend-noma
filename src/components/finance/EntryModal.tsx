import { useEffect, useMemo, useState, type ReactNode } from "react";
import { HiOutlineChevronDown, HiOutlineDocumentDuplicate } from "react-icons/hi2";
import ContactForm from "@/components/base/ContactForm";
import EntityPicker from "@/components/base/EntityPicker";
import OptionSelect from "@/components/options/OptionSelect";
import Field from "@/components/tools/Field";
import Modal from "@/components/ui/Modal";
import MoneyInput from "@/components/ui/MoneyInput";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { FINANCE_STATUS_OPTIONS } from "@/lib/constants";
import { apiError } from "@/lib/errors";
import { CardBreakdownCard, CardFeeInput, CardReceiveChoice } from "@/components/finance/CardSaleFields";
import { InstallmentDates, ScheduleEditor } from "@/components/finance/InstallmentSchedule";
import { formatPercent, rememberedRate } from "@/lib/finance/cardFee";
import { computeLateCharge, hasLateRules, lateDaysLabel } from "@/lib/finance/lateCharge";
import {
  addMonths,
  autoSchedule,
  emptyEntryForm,
  entryToForm,
  formCardSale,
  formHasCardFee,
  formInterest,
  installmentCount,
  isSettledStatus,
  switchEntryType,
  validateEntryForm,
  type CategoryDefaults,
  type EntryForm,
} from "@/lib/finance/model";
import { resources } from "@/lib/resources";
import type { CardFeeMemory, Company, Contact, FinanceEntry, FinanceStatus, Lead, TransactionType } from "@/types";
import { formatCurrencyBRL, formatDateOnly, maskCurrencyBRL, parseCurrencyBRL, todayISO } from "@/utils/format";

interface EntryModalProps {
  open: boolean;
  month: string;
  initialType: TransactionType;
  entry: FinanceEntry | null;
  /** Formulário já preenchido (ex.: vindo de uma venda feita no CRM). */
  preset?: EntryForm | null;
  /** Caixa padrão das movimentações novas (a aba aberta no financeiro). */
  cashbox?: string;
  /** O formulário é uma cópia deste lançamento ("Duplicar"). */
  duplicateOf?: FinanceEntry | null;
  onClose: () => void;
  onSave: (form: EntryForm) => Promise<void>;
  /** Abre um lançamento novo copiando o que está sendo editado. */
  onDuplicate?: (entry: FinanceEntry) => void;
}

const TYPE_OPTIONS: { value: TransactionType; label: string }[] = [
  { value: "income", label: "Entrada" },
  { value: "expense", label: "Despesa" },
];

export function useCategoryDefaults(): CategoryDefaults {
  const { optionsOf } = useWorkspace();
  return {
    income: optionsOf("incomeCategory")[0]?.value,
    expense: optionsOf("expenseCategory")[0]?.value,
    payment: optionsOf("paymentMethod")[0]?.value,
    cashbox: optionsOf("financeCashbox")[0]?.value,
  };
}

/** Bloco do formulário com rótulo pequeno em caixa alta. */
function Section({ label, children, aside }: { label: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="grid content-start gap-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="label-caps">{label}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

const COUNT_OPTIONS = Array.from({ length: 24 }, (_, index) => ({
  value: String(index + 1),
  label: index === 0 ? "À vista (1x)" : `${index + 1}x`,
}));

export default function EntryModal({ open, month, initialType, entry, preset, cashbox, duplicateOf, onClose, onSave, onDuplicate }: EntryModalProps) {
  const { can } = useAuth();
  const { settings, optionsOf } = useWorkspace();
  const lateRules = settings?.finance;
  const baseDefaults = useCategoryDefaults();
  const defaults = { ...baseDefaults, cashbox: cashbox || baseDefaults.cashbox };
  const [form, setForm] = useState<EntryForm>(() => emptyEntryForm(month, initialType));
  const [leads, setLeads] = useState<Lead[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [cardFees, setCardFees] = useState<CardFeeMemory[]>([]);
  /** A taxa foi digitada à mão: não sobrescreve com a taxa lembrada. */
  const [feeTouched, setFeeTouched] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  /** Editando uma parcela: as outras parcelas da mesma compra/venda e os vencimentos alterados. */
  const [siblings, setSiblings] = useState<FinanceEntry[]>([]);
  const [siblingDates, setSiblingDates] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    const base = entry ? entryToForm(entry) : preset || emptyEntryForm(month, initialType, defaults);
    // Lançamento novo já recebido/pago: "Recebido em" começa em hoje (antes ficava vazio = hoje ao salvar).
    const initial = !entry && isSettledStatus(base.status) && !base.paidAt ? { ...base, paidAt: todayISO() } : base;
    setForm(initial);
    setFeeTouched(Boolean(entry));
    setMoreOpen(Boolean(initial.notes));
    setError("");
    setSiblings([]);
    setSiblingDates({});
    if (entry?.installmentGroupId) {
      void resources.finance
        .groupEntries(entry.installmentGroupId)
        .then(setSiblings)
        .catch(() => setSiblings([]));
    }
    void Promise.all([
      can("crm", "base") ? resources.leads.list() : Promise.resolve([]),
      resources.contacts.list(),
      resources.companies.list(),
    ])
      .then(([leadList, contactList, companyList]) => {
        setLeads(leadList);
        setContacts(contactList);
        setCompanies(companyList);
      })
      .catch(() => undefined);
    void resources.finance
      .cardFees()
      .then(setCardFees)
      .catch(() => setCardFees([]));
    // Os padrões só importam na abertura do formulário.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, entry, preset, month, initialType]);

  // Aberto logo ao carregar a página (ex.: menu "Criar"): as opções podem chegar depois.
  useEffect(() => {
    if (!open || entry || !defaults.cashbox) return;
    setForm((current) => (current.cashbox ? current : { ...current, cashbox: defaults.cashbox || "" }));
  }, [open, entry, defaults.cashbox]);

  // Venda no cartão: pré-preenche a última taxa usada para esta forma de pagamento/parcelas.
  const count = entry ? 1 : installmentCount(form);
  const cardFeeApplies = formHasCardFee(form);
  const receive = count > 1 ? form.cardReceive : "installments";
  useEffect(() => {
    if (!open || entry || feeTouched || !cardFeeApplies) return;
    const rate = rememberedRate(cardFees, form.payment, receive, count);
    setForm((current) => ({ ...current, cardFeeMode: "percent", cardFee: rate ? formatPercent(rate) : "" }));
  }, [open, entry, feeTouched, cardFeeApplies, cardFees, form.payment, receive, count]);

  const clientItems = useMemo(
    () => [
      ...companies.map((company) => ({ id: `company:${company._id}`, label: company.name, sublabel: "Empresa", image: company.logo })),
      ...contacts.map((contact) => ({ id: `contact:${contact._id}`, label: contact.name, sublabel: "Contato", image: contact.photo })),
    ],
    [companies, contacts],
  );

  function update<K extends keyof EntryForm>(key: K, value: EntryForm[K]) {
    // Mudou o valor, os juros ou o número de parcelas: o cronograma volta a ser automático.
    const resetsSchedule = ["value", "interest", "interestRate", "interestMode", "installments", "cardReceive"].includes(key);
    setForm((current) => ({ ...current, [key]: value, ...(resetsSchedule ? { schedule: null } : {}) }));
  }

  /** Vencimento da 1ª parcela: no cronograma editado, muda só a 1ª linha. */
  function changeDate(date: string) {
    setForm((current) => ({
      ...current,
      date,
      schedule: current.schedule ? current.schedule.map((row, index) => (index === 0 ? { ...row, date } : row)) : null,
    }));
  }

  function pickClient(clientRef: string) {
    const item = clientItems.find((option) => option.id === clientRef);
    setForm((current) => ({ ...current, clientRef, client: item?.label || current.client }));
  }

  function pickLead(leadId: string) {
    const lead = leads.find((item) => item._id === leadId);
    setForm((current) => {
      if (!lead) return { ...current, leadId };
      const clientRef = current.clientRef || (lead.companyId ? `company:${lead.companyId}` : lead.contactId ? `contact:${lead.contactId}` : "");
      return {
        ...current,
        leadId,
        clientRef,
        client: current.client || lead.company || lead.contactName,
        description: current.description || lead.name,
        value: current.value || (lead.value ? maskCurrencyBRL(lead.value) : ""),
      };
    });
  }

  async function handleSave() {
    const message = validateEntryForm(form);
    if (message) {
      setError(message);
      return;
    }
    setIsSaving(true);
    setError("");
    try {
      // Vencimentos alterados das outras parcelas da mesma compra/venda.
      const changed = siblings.filter((item) => item._id !== entry?._id && siblingDates[item._id] && siblingDates[item._id] !== item.date);
      if (changed.some((item) => !/^\d{4}-\d{2}-\d{2}$/.test(siblingDates[item._id]))) {
        setError("Informe a data de cada parcela.");
        setIsSaving(false);
        return;
      }
      for (const item of changed) await resources.finance.updateEntry(item._id, { date: siblingDates[item._id] });
      await onSave(form);
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar a movimentação."));
    } finally {
      setIsSaving(false);
    }
  }

  const isIncome = form.type === "income";
  const settled = isSettledStatus(form.status);

  /*
   * Juros/multa: sem mudar valor, vencimento, recebimento ou perdão, vale o que foi gravado
   * (mudar as taxas depois não muda o que já foi recebido); senão, prévia com as taxas atuais.
   */
  const lateCharge = useMemo(() => {
    if (!isIncome) return null;
    const value = parseCurrencyBRL(form.value);
    const paidAt = settled ? form.paidAt || todayISO() : todayISO();
    const unchanged =
      entry &&
      entry.status === form.status &&
      entry.value === value &&
      entry.date === form.date &&
      (entry.paidAt || "") === form.paidAt &&
      Boolean(entry.lateChargeWaived) === form.lateChargeWaived;
    if (unchanged && settled && !form.lateChargeWaived) return entry.lateCharge || null;
    return computeLateCharge(value, form.date, paidAt, lateRules);
  }, [isIncome, settled, form.value, form.date, form.paidAt, form.status, form.lateChargeWaived, entry, lateRules]);
  const lateValue = parseCurrencyBRL(form.value);

  // Parcelamento: só na criação (cada parcela vira uma movimentação no seu mês).
  const interestTotal = formInterest(form);
  const principal = parseCurrencyBRL(form.value);
  const gross = principal + interestTotal;
  const saleCard = formCardSale({ ...form, installments: String(count) });
  // Editando uma venda antecipada: mostra como antecipação (com as parcelas do cliente).
  const card =
    saleCard && entry?.cardPlan?.receive === "anticipation"
      ? { ...saleCard, anticipation: true, count: entry.cardPlan.installments }
      : saleCard;
  const anticipation = Boolean(card?.anticipation);
  const perInstallment = count > 0 ? gross / count : 0;
  const lastDate = count > 1 && /^\d{4}-\d{2}-\d{2}$/.test(form.date) ? addMonths(form.date, count - 1) : "";
  const showInterest = count > 1 || interestTotal > 0 || Boolean(entry?.interest);
  // Cronograma editável (criação parcelada, recebendo mês a mês).
  const showSchedule = !entry && count > 1 && !anticipation && principal > 0;
  const scheduleRows = showSchedule ? form.schedule || autoSchedule(gross, count, form.date) : [];
  const scheduleLast = scheduleRows.length ? scheduleRows[scheduleRows.length - 1].date : lastDate;
  const payments = optionsOf("paymentMethod");
  const paymentOrphan = form.payment && !payments.some((item) => item.value === form.payment);

  function changeStatus(status: FinanceStatus) {
    // Ao marcar como recebida/paga, a data do recebimento começa em hoje.
    setForm((current) => ({ ...current, status, paidAt: isSettledStatus(status) ? current.paidAt || todayISO() : "" }));
  }

  /** O que será criado ao salvar (linha do rodapé). */
  const summary = (() => {
    if (!(principal > 0)) return "";
    const money = formatCurrencyBRL;
    if (entry) return card && card.fee > 0 ? `Líquido ${money(card.net)}` : "";
    if (anticipation && card) return `1 entrada antecipada (cliente em ${count}x) · líquido ${money(card.net)}`;
    if (count > 1) {
      const base = form.schedule ? `${count} parcelas (cronograma editado) · total ${money(gross)}` : `${count} parcelas de ${money(perInstallment)}`;
      return card ? `${base} · líquido ${money(card.net)}` : `${base} · total ${money(gross)}`;
    }
    if (!isIncome && form.recurring) return `Despesa recorrente de ${money(gross)} por mês`;
    const kind = isIncome ? "entrada" : "despesa";
    return card && card.fee > 0 ? `1 ${kind} de ${money(gross)} · líquido ${money(card.net)}` : `1 ${kind} de ${money(gross)}`;
  })();

  const statusOptions = FINANCE_STATUS_OPTIONS[form.type];

  return (
    <>
      <Modal
        variant="drawer"
        open={open}
        onClose={onClose}
        size="xl"
        title={entry ? "Editar movimentação" : duplicateOf ? "Duplicar movimentação" : "Nova movimentação"}
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="min-w-0 flex-1 basis-full text-[13px] text-charcoal/65 sm:basis-auto" aria-live="polite">
              {summary ? <span data-money>{summary}</span> : null}
            </p>
            <div className="ml-auto flex gap-2">
              {entry && onDuplicate ? (
                <button type="button" className="btn-ghost" onClick={() => onDuplicate(entry)} disabled={isSaving} title="Criar um lançamento novo a partir deste">
                  <HiOutlineDocumentDuplicate className="h-4 w-4" /> <span className="hidden sm:inline">Duplicar</span>
                </button>
              ) : null}
              <button type="button" className="btn-secondary" onClick={onClose} disabled={isSaving}>
                Cancelar
              </button>
              <button type="button" className="btn-primary" onClick={() => void handleSave()} disabled={isSaving}>
                {isSaving ? "Salvando..." : "Salvar"}
              </button>
            </div>
          </div>
        }
      >
        <form
          className="grid gap-7"
          onSubmit={(event) => {
            event.preventDefault();
            void handleSave();
          }}
        >
          {duplicateOf ? (
            <p className="card-muted px-4 py-3 text-[13px] text-charcoal/70">
              Cópia de <strong className="text-charcoal">{duplicateOf.description}</strong>. Confira a data e os valores antes de salvar — o novo lançamento
              entra como {duplicateOf.type === "income" ? "a receber" : "previsto"}.
            </p>
          ) : null}
          <div className="seg justify-self-start" role="radiogroup" aria-label="Tipo de movimentação">
            {TYPE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={form.type === option.value}
                className="seg-item px-5"
                onClick={() => setForm((current) => switchEntryType(current, option.value, defaults))}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <Field label={count > 1 ? "Valor total (sem juros) *" : "Valor *"}>
              <MoneyInput size="lg" value={form.value} onChange={(value) => update("value", value)} required />
            </Field>
            <Field label="Descrição *">
              <input
                className="input-search !py-3 !text-[15px]"
                value={form.description}
                placeholder={isIncome ? "Ex.: Produção mensal de conteúdo" : "Ex.: Assinatura de software"}
                onChange={(event) => update("description", event.target.value)}
              />
            </Field>
          </div>

          <div className="grid gap-7 md:grid-cols-2 md:gap-x-8">
            <div className="grid content-start gap-7">
              <Section label="Data e situação">
                <Field label={count > 1 && !anticipation ? (isIncome ? "Vencimento da 1ª parcela *" : "Data da 1ª parcela *") : isIncome ? "Vencimento *" : "Data *"}>
                  <input type="date" className="input-search" value={form.date} onChange={(event) => changeDate(event.target.value)} />
                </Field>
                <Field label="Situação" group>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Situação">
                    {statusOptions.map((item) => (
                      <button
                        key={item.value}
                        type="button"
                        role="radio"
                        aria-checked={form.status === item.value}
                        className="pill"
                        onClick={() => changeStatus(item.value)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </Field>
                {settled ? (
                  <Field label={isIncome ? "Recebido em" : "Pago em"} hint={isIncome && hasLateRules(lateRules) ? "Depois do vencimento, entram juros e multa por atraso." : undefined}>
                    <input type="date" className="input-search" value={form.paidAt} onChange={(event) => update("paidAt", event.target.value)} />
                  </Field>
                ) : null}

                {isIncome && lateCharge ? (
                  <div className="rounded-xl border border-gold/30 bg-gold/5 p-4 text-sm">
                    {settled && form.lateChargeWaived ? (
                      <p className="text-charcoal/70">
                        {lateDaysLabel(lateCharge.days)} — juros/multa de <span data-money>{formatCurrencyBRL(lateCharge.total)}</span> perdoados.
                      </p>
                    ) : (
                      <>
                        <p className="font-semibold text-charcoal">
                          {settled ? "" : "Se receber hoje: "}
                          <span data-money>+ {formatCurrencyBRL(lateCharge.total)}</span> de juros/multa · {lateDaysLabel(lateCharge.days)}
                        </p>
                        <p className="mt-1 text-[13px] text-charcoal/60">
                          Valor <span data-money>{formatCurrencyBRL(lateValue)}</span> · multa <span data-money>{formatCurrencyBRL(lateCharge.fee)}</span> · juros{" "}
                          <span data-money>{formatCurrencyBRL(lateCharge.interest)}</span> · total{" "}
                          <strong data-money className="text-charcoal">
                            {formatCurrencyBRL(lateValue + lateCharge.total)}
                          </strong>
                        </p>
                      </>
                    )}
                    {settled ? (
                      <label className="mt-3 flex cursor-pointer items-center gap-2 text-[13px] text-charcoal/70">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-tan"
                          checked={form.lateChargeWaived}
                          onChange={(event) => update("lateChargeWaived", event.target.checked)}
                        />
                        Não cobrar juros/multa deste atraso
                      </label>
                    ) : null}
                  </div>
                ) : null}
                {isIncome && !hasLateRules(lateRules) && settled && form.paidAt > form.date ? (
                  <p className="text-[13px] text-charcoal/50">
                    Recebida com atraso. Para cobrar juros e multa, configure as taxas em Configurações → Geral.
                  </p>
                ) : null}
              </Section>

              <Section label="Pagamento">
                <Field label="Forma de pagamento" group>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Forma de pagamento">
                    {[...(paymentOrphan ? [{ _id: "orphan", value: form.payment, label: form.payment }] : []), ...payments].map((item) => (
                      <button
                        key={item._id}
                        type="button"
                        role="radio"
                        aria-checked={form.payment === item.value}
                        className="pill"
                        onClick={() => update("payment", item.value)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </Field>

                {!entry ? (
                  <Field label="Parcelas" hint={count > 1 && !anticipation ? "Cada parcela vai para o mês seguinte." : undefined}>
                    <Select
                      value={COUNT_OPTIONS.some((item) => item.value === String(count)) ? String(count) : "1"}
                      onChange={(value) => update("installments", value)}
                      options={COUNT_OPTIONS}
                    />
                  </Field>
                ) : null}

                {cardFeeApplies && count > 1 && !entry ? (
                  <CardReceiveChoice value={form.cardReceive} onChange={(value) => update("cardReceive", value)} />
                ) : null}

                {cardFeeApplies ? (
                  <CardFeeInput
                    label={anticipation ? "Taxa da antecipação" : entry && entry.installment ? "Taxa do cartão (desta parcela)" : "Taxa do cartão"}
                    hint={anticipation ? "Valor único descontado (MDR + antecipação)." : "MDR / juros da maquininha. É descontada do valor."}
                    mode={form.cardFeeMode}
                    value={form.cardFee}
                    breakdown={card}
                    onChange={({ mode, value }) => {
                      setFeeTouched(true);
                      setForm((current) => ({ ...current, cardFeeMode: mode, cardFee: value }));
                    }}
                  />
                ) : null}

                {showInterest ? (
                  <Field
                    group
                    label={entry ? "Juros desta movimentação" : isIncome ? "Juros pagos pelo cliente" : "Juros do parcelamento"}
                    hint={entry ? "Somam no total." : "Opcional. Total em R$ ou taxa ao mês; somam no valor."}
                  >
                    <div className="flex gap-2">
                      {!entry ? (
                        <div className="w-28 shrink-0">
                          <Select
                            value={form.interestMode}
                            onChange={(value) => update("interestMode", value as EntryForm["interestMode"])}
                            options={[
                              { value: "amount", label: "R$" },
                              { value: "rate", label: "% a.m." },
                            ]}
                          />
                        </div>
                      ) : null}
                      {form.interestMode === "rate" && !entry ? (
                        <span className="relative flex-1">
                          <input
                            className="input-search pr-[4.5rem] text-right"
                            inputMode="decimal"
                            placeholder="0"
                            value={form.interestRate}
                            aria-label="Taxa de juros ao mês"
                            onChange={(event) => update("interestRate", event.target.value.replace(/[^\d.,]/g, ""))}
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-charcoal/45">% a.m.</span>
                        </span>
                      ) : (
                        <div className="flex-1">
                          <MoneyInput value={form.interest} onChange={(value) => update("interest", value)} />
                        </div>
                      )}
                    </div>
                  </Field>
                ) : null}

                {card && principal > 0 ? <CardBreakdownCard breakdown={card} firstDate={form.date} lastDate={scheduleLast} /> : null}

                {!card && principal > 0 && count > 1 ? (
                  <p className="card-muted px-4 py-3 text-[13px] text-charcoal/70">
                    <strong className="text-charcoal">
                      {count}x de <span data-money>{formatCurrencyBRL(perInstallment)}</span>
                    </strong>{" "}
                    · de {formatDateOnly(form.date)} a {formatDateOnly(scheduleLast)} · total{" "}
                    <strong data-money className="text-charcoal">
                      {formatCurrencyBRL(gross)}
                    </strong>
                    {interestTotal > 0 ? (
                      <>
                        {" "}
                        (<span data-money>{formatCurrencyBRL(interestTotal)}</span> de juros)
                      </>
                    ) : null}
                    . A 1ª parcela fica com a situação escolhida; as próximas entram como {isIncome ? "a receber" : "previstas"}.
                  </p>
                ) : null}

                {showSchedule ? (
                  <ScheduleEditor
                    rows={scheduleRows}
                    gross={gross}
                    custom={Boolean(form.schedule)}
                    cardFee={card?.fee || 0}
                    onChange={(rows) =>
                      setForm((current) => ({ ...current, schedule: rows, date: rows[0]?.date || current.date }))
                    }
                    onReset={() => setForm((current) => ({ ...current, schedule: null }))}
                  />
                ) : null}

                {entry && siblings.length > 1 ? (
                  <InstallmentDates
                    entries={siblings}
                    currentId={entry._id}
                    currentDate={form.date}
                    dates={siblingDates}
                    onChange={(id, date) => setSiblingDates((current) => ({ ...current, [id]: date }))}
                    onCurrentChange={changeDate}
                  />
                ) : null}
              </Section>
            </div>

            <div className="grid content-start gap-7">
              <Section label="Classificação">
                <Field label={isIncome ? "Tipo de receita" : "Categoria"}>
                  <OptionSelect list={isIncome ? "incomeCategory" : "expenseCategory"} value={form.category} onChange={(value) => update("category", value)} />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Caixa">
                    <OptionSelect list="financeCashbox" value={form.cashbox} onChange={(value) => update("cashbox", value)} />
                  </Field>
                  <Field label="Conta">
                    <OptionSelect list="bankAccount" value={form.bank} onChange={(value) => update("bank", value)} emptyLabel="Não informada" />
                  </Field>
                </div>
              </Section>

              <Section label={isIncome ? "Cliente" : "Fornecedor"}>
                <Field label={isIncome ? "Cliente da base" : "Fornecedor da base"} group>
                  <EntityPicker
                    items={clientItems}
                    value={form.clientRef}
                    onChange={pickClient}
                    placeholder="Sem vínculo"
                    addLabel="+ Novo"
                    onAdd={() => setContactOpen(true)}
                  />
                </Field>
                {isIncome && leads.length ? (
                  <Field label="Negociação do CRM" group hint="Opcional. Vincula a entrada à venda.">
                    <EntityPicker
                      items={leads.map((lead) => ({
                        id: lead._id,
                        label: lead.name,
                        sublabel: `${formatCurrencyBRL(lead.value || 0)}${lead.status === "won" ? " · venda feita" : ""}`,
                      }))}
                      value={form.leadId}
                      onChange={pickLead}
                      placeholder="Sem vínculo"
                      showAvatar={false}
                    />
                  </Field>
                ) : null}
              </Section>

              {!isIncome && count === 1 ? (
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-charcoal/10 p-4 transition hover:border-charcoal/25">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-tan"
                    checked={form.recurring}
                    onChange={(event) => update("recurring", event.target.checked)}
                  />
                  <span>
                    <span className="block text-sm font-semibold text-charcoal">Despesa recorrente</span>
                    <span className="mt-0.5 block text-[13px] text-charcoal/55">Aparece como prevista nos próximos meses.</span>
                  </span>
                </label>
              ) : null}
            </div>
          </div>

          <div className="border-t border-charcoal/[0.08] pt-4">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 text-left"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((current) => !current)}
            >
              <span className="label-caps">Mais detalhes</span>
              <HiOutlineChevronDown className={`h-4 w-4 text-charcoal/50 transition ${moreOpen ? "rotate-180" : ""}`} />
            </button>
            {moreOpen ? (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {isIncome ? (
                  <Field label="Nome do cliente (texto)" hint="Quando o cliente não está na base.">
                    <input className="input-search" value={form.client} placeholder="Ex.: Empresa ABC" onChange={(event) => update("client", event.target.value)} />
                  </Field>
                ) : null}
                <Field label="Observações" full={!isIncome}>
                  <textarea
                    className="input-search min-h-[72px] resize-y"
                    value={form.notes}
                    placeholder="Nota fiscal, condições do pagamento..."
                    onChange={(event) => update("notes", event.target.value)}
                  />
                </Field>
              </div>
            ) : null}
          </div>

          {error ? <p className="text-sm font-medium text-burgundy">{error}</p> : null}
          <button type="submit" className="hidden" aria-hidden />
        </form>
      </Modal>

      <ContactForm
        open={contactOpen}
        contact={null}
        initial={{ kinds: isIncome ? ["client"] : ["supplier"] }}
        onClose={() => setContactOpen(false)}
        onSaved={(contact) => {
          setContacts((current) => [...current, contact]);
          setForm((current) => ({ ...current, clientRef: `contact:${contact._id}`, client: current.client || contact.name }));
          setContactOpen(false);
        }}
      />
    </>
  );
}
