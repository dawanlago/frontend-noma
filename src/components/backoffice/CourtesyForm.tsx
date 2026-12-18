import { useState, type FormEvent } from "react";
import { FormError, fieldClass, fieldLabel } from "@/components/backoffice/parts";
import DateInput from "@/components/ui/DateInput";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { backofficeApi, type BoCourtesy, type BoOrg } from "@/lib/backoffice";
import { apiError } from "@/lib/errors";
import { todayISO } from "@/utils/format";

function Segment({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  return (
    <div className="seg w-full" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" role="radio" aria-checked={value === option.value} className="seg-item flex-1" onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Nova cortesia (conta nova ou existente) ou mudança da validade de uma que já existe. */
export default function CourtesyForm({
  courtesy,
  accounts,
  emailReady,
  onClose,
  onSaved,
}: {
  courtesy: BoCourtesy | null;
  accounts: BoOrg[];
  emailReady: boolean;
  onClose: () => void;
  onSaved: (result?: { courtesy: BoCourtesy; invite: string; emailed: boolean }) => void;
}) {
  const [target, setTarget] = useState("new");
  const [form, setForm] = useState({
    accountId: courtesy?.accountId || "",
    accountName: "",
    contactName: "",
    contactEmail: "",
    kind: "empresa",
    reason: courtesy?.reason || "",
    sendInvite: emailReady,
    endless: courtesy ? !courtesy.endsAt : false,
    endsAt: courtesy?.endsAt || "",
    // Conta nova é cortesia pura: termina junto. Numa que já usa o sistema, bloquear é escolha de quem cadastra.
    blockOnEnd: courtesy ? courtesy.blockOnEnd : true,
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  const isNew = !courtesy && target === "new";
  const primary = accounts.find((org) => org._id === form.accountId)?.isPrimary;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!form.endless && !form.endsAt) return setError("Escolha até quando vale, ou marque “Sem validade”.");
    if (!courtesy && target === "existing" && !form.accountId) return setError("Escolha a conta.");
    setError("");
    setSaving(true);
    const common = { endsAt: form.endless ? "" : form.endsAt, blockOnEnd: form.blockOnEnd && !primary, reason: form.reason };
    try {
      if (courtesy) {
        await backofficeApi.updateCourtesy(courtesy._id, { ...common, ...(courtesy.state === "revoked" ? { restore: true } : {}) });
        onSaved();
      } else {
        onSaved(
          await backofficeApi.createCourtesy(
            isNew
              ? { ...common, accountName: form.accountName, contactName: form.contactName, contactEmail: form.contactEmail, kind: form.kind, sendInvite: form.sendInvite }
              : { ...common, accountId: form.accountId },
          ),
        );
      }
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar a cortesia."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      variant="drawer"
      title={courtesy ? (courtesy.state === "revoked" ? "Reativar cortesia" : "Editar cortesia") : "Nova cortesia"}
      description={courtesy?.accountName}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="courtesy-form" className="btn-primary" disabled={saving}>
            {saving ? "Salvando…" : courtesy ? "Salvar" : "Dar cortesia"}
          </button>
        </>
      }
    >
      <form id="courtesy-form" onSubmit={submit} className="grid gap-4">
        {courtesy ? null : (
          <Segment
            label="Para quem"
            value={target}
            onChange={(value) => {
              setTarget(value);
              set({ blockOnEnd: value === "new" });
            }}
            options={[
              { value: "new", label: "Conta nova" },
              { value: "existing", label: "Conta que já existe" },
            ]}
          />
        )}
        {isNew ? (
          <>
            <Segment
              label="Tipo de conta"
              value={form.kind}
              onChange={(kind) => set({ kind })}
              options={[
                { value: "empresa", label: "Empresa" },
                { value: "pessoal", label: "Pessoa física" },
              ]}
            />
            <label className={fieldLabel}>
              Nome da conta
              <input className={fieldClass} value={form.accountName} onChange={(event) => set({ accountName: event.target.value })} placeholder="Ex.: Produtora Aurora" required maxLength={120} />
            </label>
            <label className={fieldLabel}>
              Responsável
              <input className={fieldClass} value={form.contactName} onChange={(event) => set({ contactName: event.target.value })} placeholder="Nome de quem vai usar" required maxLength={120} />
            </label>
            <label className={fieldLabel}>
              E-mail do responsável
              <input type="email" className={fieldClass} value={form.contactEmail} onChange={(event) => set({ contactEmail: event.target.value })} required />
            </label>
            <label className="flex items-start gap-2.5 text-[13px] text-charcoal">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--c-tan))]" checked={form.sendInvite} disabled={!emailReady} onChange={(event) => set({ sendInvite: event.target.checked })} />
              <span>
                Enviar o convite por e-mail
                <span className="block text-xs text-charcoal/55">A pessoa cria a própria senha. O link também aparece aqui para você copiar.</span>
              </span>
            </label>
          </>
        ) : courtesy ? null : (
          <div className={fieldLabel}>
            Conta
            <Select
              value={form.accountId}
              placeholder="Escolha a conta"
              onChange={(accountId) => set({ accountId })}
              options={accounts.filter((org) => org.isActive).map((org) => ({ value: org._id, label: org.name }))}
            />
          </div>
        )}

        <div className="grid gap-3 rounded-2xl bg-charcoal/[0.04] p-4">
          <Segment
            label="Validade"
            value={form.endless ? "endless" : "date"}
            onChange={(value) => set({ endless: value === "endless" })}
            options={[
              { value: "date", label: "Com validade" },
              { value: "endless", label: "Sem validade" },
            ]}
          />
          {form.endless ? null : (
            <label className={fieldLabel}>
              Vale até (inclusive)
              <DateInput className={fieldClass} value={form.endsAt} min={todayISO()} onChange={(endsAt) => set({ endsAt })} />
            </label>
          )}
          <label className="flex items-start gap-2.5 text-[13px] text-charcoal">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--c-tan))]" checked={form.blockOnEnd && !primary} disabled={primary} onChange={(event) => set({ blockOnEnd: event.target.checked })} />
            <span>
              Bloquear a conta quando a cortesia terminar
              <span className="block text-xs text-charcoal/55">
                {primary ? "A empresa principal da Noma nunca é bloqueada." : "Os dados ficam guardados; a equipe da conta só deixa de entrar."}
              </span>
            </span>
          </label>
        </div>
        <label className={fieldLabel}>
          Motivo (opcional)
          <input className={fieldClass} value={form.reason} onChange={(event) => set({ reason: event.target.value })} placeholder="Ex.: Parceria, teste, indicação" maxLength={500} />
        </label>
        <FormError>{error}</FormError>
      </form>
    </Modal>
  );
}
