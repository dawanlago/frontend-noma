import { useEffect, useState } from "react";
import RecipientsField from "@/components/settings/RecipientsField";
import Field from "@/components/tools/Field";
import Select from "@/components/ui/Select";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import type { DemandReportSettings } from "@/types";

const WEEKDAYS = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];

/** Relatório de demandas por e-mail: frequência, dia, hora e destinatários. */
export default function DemandReportCard() {
  const { settings, setSettings } = useWorkspace();
  const [form, setForm] = useState<DemandReportSettings>({ enabled: false, recipients: [], frequency: "weekly", weekday: 1, monthday: 1, hour: 8 });
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (settings?.demandReport) setForm(settings.demandReport);
  }, [settings]);

  async function run(action: () => Promise<unknown>, done: string, failed: string) {
    setBusy(true);
    setStatus(null);
    try {
      await action();
      setStatus({ text: done, ok: true });
    } catch (err) {
      setStatus({ text: apiError(err, failed), ok: false });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="demandas" className="card grid max-w-2xl scroll-mt-24 gap-5 p-5 sm:p-6">
      <div>
        <h2 className="text-[17px] font-semibold tracking-tight text-charcoal">Relatório de demandas</h2>
        <p className="mt-1 text-[13px] text-charcoal/60">Demandas entregues no período, atrasadas e com prazo chegando.</p>
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold text-charcoal">
        <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
        Enviar o relatório de demandas por e-mail
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Frequência">
          <Select
            value={form.frequency}
            onChange={(value) => setForm({ ...form, frequency: value as DemandReportSettings["frequency"] })}
            options={[
              { value: "daily", label: "Todo dia" },
              { value: "weekly", label: "Toda semana" },
              { value: "monthly", label: "Todo mês" },
            ]}
          />
        </Field>
        {form.frequency === "weekly" ? (
          <Field label="Dia">
            <Select value={String(form.weekday)} onChange={(value) => setForm({ ...form, weekday: Number(value) })} options={WEEKDAYS.map((label, value) => ({ value: String(value), label }))} />
          </Field>
        ) : form.frequency === "monthly" ? (
          <Field label="Dia do mês">
            <Select value={String(form.monthday)} onChange={(value) => setForm({ ...form, monthday: Number(value) })} options={Array.from({ length: 28 }, (_, index) => ({ value: String(index + 1), label: `Dia ${index + 1}` }))} />
          </Field>
        ) : null}
        <Field label="Horário (Brasília)">
          <Select value={String(form.hour)} onChange={(value) => setForm({ ...form, hour: Number(value) })} options={Array.from({ length: 24 }, (_, hour) => ({ value: String(hour), label: `${String(hour).padStart(2, "0")}:00` }))} />
        </Field>
      </div>
      <p className="-mt-2 text-xs text-charcoal/55">O envio automático roda uma vez por dia, às 8h. Horários depois das 8h saem às 8h do dia escolhido.</p>
      <Field label="Destinatários" hint="Sem destinatários, vai para os administradores da empresa.">
        <RecipientsField value={form.recipients} onChange={(recipients) => setForm({ ...form, recipients })} />
      </Field>
      {form.lastSentAt ? <p className="text-xs text-charcoal/50">Último envio: {new Date(form.lastSentAt).toLocaleString("pt-BR")}</p> : null}
      {status ? <p role="status" className={`text-sm ${status.ok ? "text-sage" : "text-burgundy"}`}>{status.text}</p> : null}
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(() => resources.demandReport.test(), "Relatório de teste enviado para o seu e-mail.", "Não foi possível enviar.")}>
          Enviar um teste para mim
        </button>
        <button
          type="button"
          className="btn-primary"
          disabled={busy}
          onClick={() => void run(async () => setSettings(await resources.settings.update({ demandReport: { ...form } })), "Salvo.", "Não foi possível salvar.")}
        >
          {busy ? "Aguarde…" : "Salvar"}
        </button>
      </div>
    </section>
  );
}
