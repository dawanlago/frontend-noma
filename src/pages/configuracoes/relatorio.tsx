import { useEffect, useState } from "react";
import Head from "next/head";
import DemandReportCard from "@/components/settings/DemandReportCard";
import RecipientsField from "@/components/settings/RecipientsField";
import SettingsHeader from "@/components/settings/SettingsHeader";
import Field from "@/components/tools/Field";
import Select from "@/components/ui/Select";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import type { WeeklyReportSettings } from "@/types";

const WEEKDAYS = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];

/** Relatórios por e-mail da empresa ativa: demandas e vendas da semana. */
export default function WeeklyReportSettingsPage() {
  const { settings, setSettings } = useWorkspace();
  const [form, setForm] = useState<WeeklyReportSettings>({ enabled: false, recipients: [], weekday: 1, hour: 8 });
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (settings?.weeklyReport) setForm(settings.weeklyReport);
  }, [settings]);

  async function save() {
    setBusy(true);
    setStatus("");
    try {
      setSettings(await resources.settings.update({ weeklyReport: { ...form } }));
      setStatus("Salvo.");
    } catch (err) {
      setStatus(apiError(err, "Não foi possível salvar."));
    } finally {
      setBusy(false);
    }
  }

  async function test(toMe: boolean) {
    setBusy(true);
    setStatus("");
    try {
      await resources.weeklyReport.test(toMe);
      setStatus(toMe ? "Relatório de teste enviado para o seu e-mail." : "Relatório enviado para os destinatários.");
    } catch (err) {
      setStatus(apiError(err, "Não foi possível enviar."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Head>
        <title>Relatórios por e-mail | Configurações | Noma</title>
      </Head>
      <SettingsHeader
        title="Relatórios por e-mail"
        description="Escolha o que chega, quando e para quem."
      />
      <div className="space-y-5">
      <DemandReportCard />
      <section className="card grid max-w-2xl gap-5 p-5 sm:p-6">
        <div>
          <h2 className="text-[17px] font-semibold tracking-tight text-charcoal">Relatório semanal de vendas</h2>
          <p className="mt-1 text-[13px] text-charcoal/60">Negociações criadas, em andamento, vendas realizadas, valor vendido e perdidas nos últimos 7 dias.</p>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold text-charcoal">
          <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
          Enviar o relatório de vendas por e-mail
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Dia">
            <Select value={String(form.weekday)} onChange={(value) => setForm({ ...form, weekday: Number(value) })} options={WEEKDAYS.map((label, value) => ({ value: String(value), label }))} />
          </Field>
          <Field label="Horário (Brasília)" hint="O envio automático roda uma vez por dia, às 8h. Horários depois das 8h saem às 8h do dia escolhido.">
            <Select
              value={String(form.hour)}
              onChange={(value) => setForm({ ...form, hour: Number(value) })}
              options={Array.from({ length: 24 }, (_, hour) => ({ value: String(hour), label: `${String(hour).padStart(2, "0")}:00` }))}
            />
          </Field>
        </div>
        <Field label="Destinatários" hint="Sem destinatários, vai para os administradores da empresa.">
          <RecipientsField value={form.recipients} onChange={(recipients) => setForm({ ...form, recipients })} />
        </Field>
        {form.lastSentAt ? <p className="text-xs text-charcoal/50">Último envio: {new Date(form.lastSentAt).toLocaleString("pt-BR")}</p> : null}
        {status ? <p className={`text-sm ${status === "Salvo." || status.startsWith("Relatório") ? "text-sage" : "text-burgundy"}`}>{status}</p> : null}
        <div className="flex flex-wrap justify-between gap-2">
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => void test(true)}>
            Enviar um teste para mim
          </button>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}>
            {busy ? "Salvando..." : "Salvar"}
          </button>
        </div>
      </section>
      </div>
    </>
  );
}
