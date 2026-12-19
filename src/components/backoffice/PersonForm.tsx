import { useState, type FormEvent } from "react";
import { Check, FormError, fieldClass, fieldLabel } from "@/components/backoffice/parts";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { backofficeApi, type BoOrg } from "@/lib/backoffice";
import { apiError } from "@/lib/errors";

const ROLES = [
  { value: "admin", label: "Administrador (vê tudo)" },
  { value: "manager", label: "Gestor" },
  { value: "seller", label: "Vendedor" },
];

/** Dá acesso a uma conta que já existe. Quem já usa o Noma mantém o login e troca de conta pelo topo. */
export default function PersonForm({
  account,
  initial,
  emailReady,
  onClose,
  onSaved,
}: {
  account: BoOrg;
  initial?: { name: string; email: string };
  emailReady: boolean;
  onClose: () => void;
  onSaved: (result: { name: string; invite: string; emailed: boolean }) => void;
}) {
  const [form, setForm] = useState({ name: initial?.name || "", email: initial?.email || "", role: "admin", sendInvite: emailReady });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      onSaved(await backofficeApi.addPerson(account._id, form));
    } catch (err) {
      setError(apiError(err, "Não foi possível dar o acesso."));
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      title="Dar acesso à conta"
      description={account.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="person-form" className="btn-primary" disabled={saving}>
            {saving ? "Salvando…" : "Dar acesso"}
          </button>
        </>
      }
    >
      <form id="person-form" onSubmit={submit} className="grid gap-4">
        <label className={fieldLabel}>
          E-mail de login
          <input type="email" className={fieldClass} value={form.email} onChange={(event) => set({ email: event.target.value })} required />
          <span className="text-xs font-normal text-charcoal/60">Se a pessoa já usa o Noma, coloque o mesmo e-mail com que ela entra: o login e a senha continuam iguais.</span>
        </label>
        <label className={fieldLabel}>
          Nome
          <input className={fieldClass} value={form.name} onChange={(event) => set({ name: event.target.value })} maxLength={120} required />
        </label>
        <div className={fieldLabel}>
          Função nesta conta
          <Select value={form.role} onChange={(role) => set({ role })} options={ROLES} />
        </div>
        <Check
          checked={form.sendInvite}
          disabled={!emailReady}
          onChange={(sendInvite) => set({ sendInvite })}
          label="Enviar o convite por e-mail"
          hint="Só para quem ainda não tem cadastro: a pessoa cria a própria senha."
        />
        <FormError>{error}</FormError>
      </form>
    </Modal>
  );
}
