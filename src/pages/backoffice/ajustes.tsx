import { useState, type FormEvent } from "react";
import BackofficeShell from "@/components/backoffice/BackofficeShell";
import { FormError, LoadError, Panel, fieldClass, fieldLabel, useLoad } from "@/components/backoffice/parts";
import { showToast } from "@/components/ui/Toast";
import { backofficeApi, type BoSettings } from "@/lib/backoffice";
import { apiError } from "@/lib/errors";

const load = () => backofficeApi.settings();

function PixForm({ settings, onSaved }: { settings: BoSettings; onSaved: (settings: BoSettings) => void }) {
  const [form, setForm] = useState(settings);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<BoSettings>) => setForm((current) => ({ ...current, ...patch }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const saved = await backofficeApi.saveSettings({ pixKey: form.pixKey, pixName: form.pixName, pixCity: form.pixCity, instructions: form.instructions });
      setForm(saved);
      onSaved(saved);
      showToast({ message: "Dados de recebimento salvos." });
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <label className={fieldLabel}>
        Chave Pix
        <input className={fieldClass} value={form.pixKey} onChange={(event) => set({ pixKey: event.target.value })} placeholder="CPF, CNPJ, e-mail, +55 celular ou chave aleatória" />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={fieldLabel}>
          Nome de quem recebe
          <input className={fieldClass} value={form.pixName} maxLength={25} onChange={(event) => set({ pixName: event.target.value })} />
        </label>
        <label className={fieldLabel}>
          Cidade
          <input className={fieldClass} value={form.pixCity} maxLength={15} onChange={(event) => set({ pixCity: event.target.value })} />
        </label>
      </div>
      <label className={fieldLabel}>
        Outras instruções de pagamento (opcional)
        <textarea className={`${fieldClass} min-h-[90px] resize-y`} value={form.instructions} maxLength={1000} onChange={(event) => set({ instructions: event.target.value })} placeholder="Ex.: Depois de pagar, mande o comprovante no WhatsApp." />
      </label>
      <FormError>{error}</FormError>
      <button type="submit" className="btn-primary justify-self-start" disabled={saving}>
        {saving ? "Salvando…" : "Salvar"}
      </button>
    </form>
  );
}

function Settings() {
  const { data, setData, error, reload } = useLoad(load);
  if (error) return <LoadError message={error} onRetry={() => void reload()} />;
  if (!data) return <div className="skeleton h-72 rounded-3xl" />;
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <Panel title="Recebimento por Pix" hint="Aparece no link de cada cobrança, com QR Code e o valor já preenchido.">
        <PixForm settings={data} onSaved={setData} />
      </Panel>
      <Panel title="Como funciona">
        <ul className="list-disc space-y-2 pl-4 text-[13px] leading-6 text-charcoal/75 marker:text-tan">
          <li>O Pix cai direto na conta da chave cadastrada. O sistema não é avisado do pagamento: confira no banco e marque a cobrança como paga.</li>
          <li>Trocar a chave vale na hora para todos os links em aberto.</li>
          <li>{data.emailReady ? "O envio por e-mail está ligado: dá para mandar cobranças e convites daqui." : "O envio por e-mail não está configurado no servidor. Use “Copiar link” para mandar pelo WhatsApp."}</li>
        </ul>
      </Panel>
    </div>
  );
}

export default function BackofficeSettingsPage() {
  return (
    <BackofficeShell title="Ajustes" description="Dados usados nas cobranças.">
      <Settings />
    </BackofficeShell>
  );
}
