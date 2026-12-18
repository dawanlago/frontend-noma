import { useState, type FormEvent } from "react";
import { FormError, fieldClass, fieldLabel } from "@/components/backoffice/parts";
import DateInput from "@/components/ui/DateInput";
import Modal from "@/components/ui/Modal";
import MoneyInput from "@/components/ui/MoneyInput";
import Select from "@/components/ui/Select";
import { backofficeApi, formatCents, type BoCharge, type BoOrg } from "@/lib/backoffice";
import { apiError } from "@/lib/errors";
import { maskCurrencyBRL, parseCurrencyBRL, todayISO } from "@/utils/format";

/** Gerar cobrança (uma ou várias mensalidades) ou editar uma em aberto. */
export default function ChargeForm({ charge, account, accounts, onClose, onSaved }: { charge: BoCharge | null; /** Conta já escolhida (ficha da conta). */ account?: BoOrg; accounts: BoOrg[]; onClose: () => void; onSaved: (message: string) => void }) {
  const [form, setForm] = useState({
    accountId: charge?.accountId || account?._id || "",
    customerName: charge?.customerName || account?.name || "",
    customerEmail: charge?.customerEmail || account?.contact.email || "",
    description: charge?.description || "",
    amount: charge ? maskCurrencyBRL(charge.amountCents / 100) : "",
    dueDate: charge?.dueDate || todayISO(),
    notes: charge?.notes || "",
    months: "1",
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  const cents = Math.round(parseCurrencyBRL(form.amount) * 100);
  const months = Number(form.months);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaving(true);
    const body = {
      accountId: form.accountId,
      customerName: form.customerName,
      customerEmail: form.customerEmail,
      description: form.description,
      amountCents: cents,
      dueDate: form.dueDate,
      notes: form.notes,
    };
    try {
      if (charge) await backofficeApi.updateCharge(charge._id, body);
      else await backofficeApi.createCharges({ ...body, months });
      onSaved(charge ? "Cobrança atualizada." : months > 1 ? `${months} mensalidades geradas.` : "Cobrança gerada.");
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar a cobrança."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      variant="drawer"
      title={charge ? `Editar cobrança nº ${charge.number}` : "Gerar cobrança"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="charge-form" className="btn-primary" disabled={saving}>
            {saving ? "Salvando…" : charge ? "Salvar" : months > 1 ? `Gerar ${months} mensalidades` : "Gerar cobrança"}
          </button>
        </>
      }
    >
      <form id="charge-form" onSubmit={submit} className="grid gap-4">
        <div className={fieldLabel}>
          Conta no Noma (opcional)
          <Select
            value={form.accountId}
            placeholder="Sem vínculo"
            onChange={(accountId) => {
              const org = accounts.find((item) => item._id === accountId);
              set({ accountId, customerName: form.customerName || org?.name || "", customerEmail: form.customerEmail || org?.contact.email || "" });
            }}
            options={[{ value: "", label: "Sem vínculo" }, ...accounts.map((org) => ({ value: org._id, label: org.name }))]}
          />
        </div>
        <label className={fieldLabel}>
          Cliente
          <input className={fieldClass} value={form.customerName} onChange={(event) => set({ customerName: event.target.value })} required maxLength={120} />
        </label>
        <label className={fieldLabel}>
          E-mail do cliente (opcional)
          <input type="email" className={fieldClass} value={form.customerEmail} onChange={(event) => set({ customerEmail: event.target.value })} placeholder="Para enviar a cobrança" />
        </label>
        <label className={fieldLabel}>
          Descrição
          <input className={fieldClass} value={form.description} onChange={(event) => set({ description: event.target.value })} placeholder="Ex.: Assinatura mensal do Noma" required maxLength={300} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className={fieldLabel}>
            Valor
            <MoneyInput value={form.amount} onChange={(amount) => set({ amount })} ariaLabel="Valor" required />
          </div>
          <label className={fieldLabel}>
            {charge || months === 1 ? "Vencimento" : "Primeiro vencimento"}
            <DateInput className={fieldClass} value={form.dueDate} onChange={(dueDate) => set({ dueDate })} />
          </label>
        </div>
        {charge ? null : (
          <div className={fieldLabel}>
            Repetir
            <Select
              value={form.months}
              onChange={(value) => set({ months: value })}
              options={[{ value: "1", label: "Só uma vez" }, ...[2, 3, 6, 12, 24].map((count) => ({ value: String(count), label: `Todo mês, por ${count} meses` }))]}
            />
            {months > 1 ? (
              <span className="text-xs font-normal text-charcoal/60">
                {months} cobranças de {formatCents(cents)}, uma por mês no mesmo dia. Total: {formatCents(cents * months)}.
              </span>
            ) : null}
          </div>
        )}
        <label className={fieldLabel}>
          Observações internas (opcional)
          <textarea className={`${fieldClass} min-h-[80px] resize-y`} value={form.notes} onChange={(event) => set({ notes: event.target.value })} placeholder="O cliente não vê" />
        </label>
        <FormError>{error}</FormError>
      </form>
    </Modal>
  );
}
