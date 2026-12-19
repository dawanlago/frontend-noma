import { useState, type FormEvent } from "react";
import PhoneInput from "@/components/ui/PhoneInput";
import { Check, FormError, Segment, fieldClass, fieldLabel } from "@/components/backoffice/parts";
import DateInput from "@/components/ui/DateInput";
import Modal from "@/components/ui/Modal";
import MoneyInput from "@/components/ui/MoneyInput";
import Select from "@/components/ui/Select";
import { backofficeApi, formatCents, type BoOrg } from "@/lib/backoffice";
import { apiError } from "@/lib/errors";
import { parseCurrencyBRL, todayISO } from "@/utils/format";

/** Nova conta (agência/empresa com o responsável e a forma de cobrança) ou edição dos dados de uma que existe. */
export default function AccountForm({
  account,
  emailReady,
  onClose,
  onSaved,
}: {
  account: BoOrg | null;
  emailReady: boolean;
  onClose: () => void;
  onSaved: (created?: { _id: string; invite: string; emailed: boolean; name: string }) => void;
}) {
  const [form, setForm] = useState({
    name: account?.name || "",
    kind: account?.kind || "empresa",
    contactName: account?.contact.name || "",
    contactEmail: account?.contact.email || "",
    contactPhone: account?.contact.phone || "",
    billing: "paid",
    amount: "",
    dueDate: todayISO(),
    months: "12",
    endless: false,
    endsAt: "",
    blockOnEnd: true,
    reason: "",
    sendInvite: emailReady,
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  const cents = Math.round(parseCurrencyBRL(form.amount) * 100);
  const months = Number(form.months);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!account && form.billing === "paid" && (!cents || !form.dueDate)) return setError("Informe o valor e o vencimento da assinatura.");
    if (!account && form.billing === "courtesy" && !form.endless && !form.endsAt) return setError("Escolha até quando vale a cortesia, ou marque “Sem validade”.");
    setError("");
    setSaving(true);
    const contact = { contactName: form.contactName, contactEmail: form.contactEmail, contactPhone: form.contactPhone };
    try {
      if (account) {
        await backofficeApi.updateAccount(account._id, { name: form.name, ...contact });
        onSaved();
      } else {
        const created = await backofficeApi.createAccount({
          accountName: form.name,
          kind: form.kind,
          ...contact,
          sendInvite: form.sendInvite,
          billing: form.billing,
          ...(form.billing === "paid" ? { amountCents: cents, dueDate: form.dueDate, months } : {}),
          ...(form.billing === "courtesy" ? { endsAt: form.endless ? "" : form.endsAt, blockOnEnd: form.blockOnEnd, reason: form.reason } : {}),
        });
        onSaved({ ...created, name: form.contactName });
      }
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar a conta."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      variant="drawer"
      title={account ? "Editar conta" : "Nova conta"}
      description={account ? account.name : "Um espaço só da agência, separado das outras."}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="account-form" className="btn-primary" disabled={saving}>
            {saving ? "Salvando…" : account ? "Salvar" : "Criar conta"}
          </button>
        </>
      }
    >
      <form id="account-form" onSubmit={submit} className="grid gap-4">
        {account ? null : (
          <Segment
            label="Tipo de conta"
            value={form.kind}
            onChange={(kind) => set({ kind: kind as "empresa" | "pessoal" })}
            options={[
              { value: "empresa", label: "Empresa ou agência" },
              { value: "pessoal", label: "Pessoa física" },
            ]}
          />
        )}
        <label className={fieldLabel}>
          Nome da conta
          <input className={fieldClass} value={form.name} onChange={(event) => set({ name: event.target.value })} placeholder="Ex.: Agência Aurora" required maxLength={120} />
        </label>
        <label className={fieldLabel}>
          Responsável
          <input className={fieldClass} value={form.contactName} onChange={(event) => set({ contactName: event.target.value })} placeholder="Quem vai administrar a conta" required={!account} maxLength={120} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={fieldLabel}>
            E-mail
            <input type="email" className={fieldClass} value={form.contactEmail} onChange={(event) => set({ contactEmail: event.target.value })} required={!account} />
          </label>
          <label className={fieldLabel}>
            WhatsApp (opcional)
            <PhoneInput className={fieldClass} value={form.contactPhone} onChange={(contactPhone) => set({ contactPhone })} />
          </label>
        </div>
        {account ? (
          <p className="text-xs text-charcoal/55">Estes dados são para você falar e cobrar. Para a pessoa entrar na conta, use “Dar acesso” na ficha.</p>
        ) : (
          <>
            <div className="grid gap-3 rounded-2xl bg-charcoal/[0.04] p-4">
              <p className="text-[13px] font-semibold text-charcoal">Cobrança</p>
              <Segment
                label="Cobrança"
                value={form.billing}
                onChange={(billing) => set({ billing })}
                options={[
                  { value: "paid", label: "Assinatura" },
                  { value: "courtesy", label: "Cortesia" },
                  { value: "none", label: "Depois" },
                ]}
              />
              {form.billing === "paid" ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className={fieldLabel}>
                      Valor por mês
                      <MoneyInput value={form.amount} onChange={(amount) => set({ amount })} ariaLabel="Valor por mês" />
                    </div>
                    <label className={fieldLabel}>
                      Primeiro vencimento
                      <DateInput className={fieldClass} value={form.dueDate} onChange={(dueDate) => set({ dueDate })} />
                    </label>
                  </div>
                  <div className={fieldLabel}>
                    Gerar
                    <Select
                      value={form.months}
                      onChange={(value) => set({ months: value })}
                      options={[1, 3, 6, 12, 24].map((count) => ({ value: String(count), label: count === 1 ? "Só a primeira cobrança" : `${count} mensalidades` }))}
                    />
                    <span className="text-xs font-normal text-charcoal/60">{cents ? `Total: ${formatCents(cents * months)}. ` : ""}A conta é liberada já; atraso não bloqueia sozinho.</span>
                  </div>
                </>
              ) : form.billing === "courtesy" ? (
                <>
                  <Check checked={form.endless} onChange={(endless) => set({ endless })} label="Sem validade" />
                  {form.endless ? null : (
                    <label className={fieldLabel}>
                      Vale até (inclusive)
                      <DateInput className={fieldClass} value={form.endsAt} min={todayISO()} onChange={(endsAt) => set({ endsAt })} />
                    </label>
                  )}
                  <Check checked={form.blockOnEnd} onChange={(blockOnEnd) => set({ blockOnEnd })} label="Bloquear a conta quando a cortesia terminar" hint="Os dados ficam guardados." />
                  <label className={fieldLabel}>
                    Motivo (opcional)
                    <input className={fieldClass} value={form.reason} onChange={(event) => set({ reason: event.target.value })} placeholder="Ex.: Parceria, teste" maxLength={500} />
                  </label>
                </>
              ) : (
                <p className="text-xs text-charcoal/60">A conta é liberada sem cobrança. Você gera depois, na ficha da conta.</p>
              )}
            </div>
            <Check
              checked={form.sendInvite}
              disabled={!emailReady}
              onChange={(sendInvite) => set({ sendInvite })}
              label="Enviar o convite por e-mail"
              hint="A pessoa cria a própria senha. O link também aparece aqui para você copiar."
            />
          </>
        )}
        <FormError>{error}</FormError>
      </form>
    </Modal>
  );
}
