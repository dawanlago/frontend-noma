import { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineArrowLeft, HiOutlineXMark } from "react-icons/hi2";
import { ClientPicker, TeamChips } from "@/components/projects/CardFields";
import ContractFields from "@/components/projects/ContractFields";
import TemplatePhasesEditor from "@/components/projects/TemplatePhasesEditor";
import { confirmDialog } from "@/components/ui/DialogHost";
import { api } from "@/lib/api";
import { apiError } from "@/lib/errors";
import { boardApi, recurrenceLabel, recurrenceShape, type CardPayload, type CardTemplate, type Recurrence, type TemplatePhase } from "@/lib/projectBoard";
import { contractLabel, type DurationUnit, type Project } from "@/lib/projects";
import { resources } from "@/lib/resources";
import type { User } from "@/types";
import { todayISO } from "@/utils/format";

const BLANK = "blank";

interface FormState {
  name: string;
  contactId: string;
  companyId: string;
  clientName: string;
  startDate: string;
  dueDate: string;
  recurrence: Recurrence;
  durationValue: number;
  durationUnit: DurationUnit;
  deliveryType: string;
  format: string;
  memberIds: string[];
  phases: TemplatePhase[];
}

const EMPTY_FORM: FormState = {
  name: "",
  contactId: "",
  companyId: "",
  clientName: "",
  startDate: todayISO(),
  dueDate: "",
  recurrence: "none",
  durationValue: 0,
  durationUnit: "meses",
  deliveryType: "",
  format: "",
  memberIds: [],
  phases: [],
};

/** Duração sugerida pela recorrência do modelo (mensal = 1 mês...). */
function recurrenceShapeFor(recurrence: Recurrence) {
  const { durationValue, durationUnit } = recurrenceShape(recurrence);
  return { durationValue, durationUnit };
}

function clonePhases(phases: TemplatePhase[]) {
  return phases.map((phase) => ({ name: phase.name, weight: phase.weight, demands: phase.demands.map((demand) => ({ ...demand })) }));
}

function Label({ children }: { children: React.ReactNode }) {
  return <span className="mb-1.5 block text-[12px] font-medium text-charcoal/60">{children}</span>;
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-charcoal/[0.07] py-3 text-[13px] last:border-b-0">
      <span className="text-charcoal/60">{label}</span>
      <span className="min-w-0 truncate text-right font-semibold text-charcoal">{value}</span>
    </div>
  );
}

export default function NewCardPage() {
  const router = useRouter();
  const leadId = typeof router.query.leadId === "string" ? router.query.leadId : "";
  const [templates, setTemplates] = useState<CardTemplate[]>([]);
  const [templateId, setTemplateId] = useState(BLANK);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saveTemplate, setSaveTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [existing, setExisting] = useState<Project | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    resources.users
      .list()
      .then((list) => setUsers(list.filter((user) => user.isActive !== false)))
      .catch(() => undefined);
    boardApi
      .templates()
      .then(setTemplates)
      .catch(() => setTemplates([]));
  }, []);

  // Negociação ganha (/projetos/novo?leadId=): preenche nome, cliente e prazo; avisa se já tem projeto.
  useEffect(() => {
    if (!leadId) return;
    let alive = true;
    resources.leads
      .get(leadId)
      .then((lead) => {
        if (!alive) return;
        setForm((current) => ({
          ...current,
          name: current.name || lead.name,
          contactId: lead.companyId ? "" : lead.contactId || "",
          companyId: lead.companyId || "",
          clientName: lead.company || lead.contactName || "",
          dueDate: current.dueDate || (lead.eventDate && /^\d{4}-\d{2}-\d{2}$/.test(lead.eventDate) ? lead.eventDate : ""),
        }));
      })
      .catch((err) => alive && setError(apiError(err, "Não foi possível carregar a negociação.")));
    api
      .get<{ data: Project[] }>("/projects", { params: { leadId } })
      .then((response) => alive && setExisting(response.data.data[0] || null))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [leadId]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function pick(template: CardTemplate | null) {
    setTemplateId(template?._id || BLANK);
    setForm((current) => ({
      ...current,
      recurrence: template?.recurrence || "none",
      ...recurrenceShapeFor(template?.recurrence || "none"),
      deliveryType: template?.deliveryType || "",
      format: template?.format || "",
      phases: template ? clonePhases(template.phases) : [],
    }));
  }

  async function removeTemplate(template: CardTemplate) {
    const ok = await confirmDialog({
      title: `Excluir o modelo "${template.name}"?`,
      message: "Os cartões já criados com ele não mudam.",
      confirmLabel: "Excluir modelo",
      danger: true,
    });
    if (!ok) return;
    try {
      await boardApi.removeTemplate(template._id);
      setTemplates((current) => current.filter((item) => item._id !== template._id));
      if (templateId === template._id) setTemplateId(BLANK);
    } catch (err) {
      setError(apiError(err, "Não foi possível excluir o modelo."));
    }
  }

  const selectedTemplate = templates.find((item) => item._id === templateId) || null;
  const demandCount = useMemo(() => form.phases.reduce((sum, phase) => sum + phase.demands.filter((demand) => demand.title.trim()).length, 0), [form.phases]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.name.trim()) {
      setError("Informe o nome do cartão.");
      return;
    }
    if (form.startDate && form.dueDate && form.dueDate < form.startDate) {
      setError("O prazo final não pode ser antes do início.");
      return;
    }
    setSaving(true);
    setError("");
    const phases = form.phases
      .filter((phase) => phase.name.trim())
      .map((phase) => ({ ...phase, demands: phase.demands.filter((demand) => demand.title.trim()) }));
    const payload: CardPayload = {
      name: form.name.trim(),
      contactId: form.contactId,
      companyId: form.companyId,
      ...(form.clientName && !form.contactId && !form.companyId ? { clientName: form.clientName } : {}),
      startDate: form.startDate,
      dueDate: form.dueDate,
      recurrence: form.recurrence,
      durationValue: Math.max(0, Math.round(form.durationValue)),
      durationUnit: form.durationUnit,
      deliveryType: form.deliveryType,
      format: form.format,
      memberIds: form.memberIds,
      phases,
      ...(leadId ? { leadId } : {}),
      ...(saveTemplate ? { saveAsTemplate: { name: templateName.trim() || form.name.trim() } } : {}),
    };
    try {
      const result = await boardApi.createCard(payload);
      void router.push({ pathname: "/projetos", query: { p: result.data._id } });
    } catch (err) {
      setError(apiError(err, "Não foi possível criar o cartão."));
      setSaving(false);
    }
  }

  return (
    <>
      <Head>
        <title>Novo cartão | Noma</title>
      </Head>
      <form onSubmit={submit} noValidate>
        <Link href="/projetos" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-tan hover:underline">
          <HiOutlineArrowLeft className="h-4 w-4" /> Voltar aos cartões
        </Link>
        <p className="mt-4 text-[12px] text-charcoal/55">Projetos</p>
        <h1 className="text-2xl font-semibold tracking-tight text-charcoal sm:text-3xl">Novo cartão</h1>
        <p className="mt-1 text-[13px] text-charcoal/60">
          {leadId ? "Cartão da negociação ganha: dados do cliente já preenchidos." : "Comece de um modelo salvo ou de um cartão em branco."}
        </p>

        {existing ? (
          <p className="card-muted mt-4 p-3 text-[13px] text-charcoal/75">
            Esta negociação já tem o projeto <strong className="text-charcoal">{existing.name}</strong>.{" "}
            <Link href={`/projetos/${existing._id}`} className="font-semibold text-tan hover:underline">
              Abrir projeto →
            </Link>
          </p>
        ) : null}

        <section className="panel-glass mt-6 p-4 sm:p-6" aria-label="Modelos salvos">
          <p className="label-caps mb-3">Modelos salvos</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[...templates, null].map((template) => {
              const active = (template?._id || BLANK) === templateId;
              return (
                <div
                  key={template?._id || BLANK}
                  className={`relative rounded-2xl border transition ${active ? "border-transparent bg-pill text-pill-ink shadow-soft" : "border-charcoal/[0.08] bg-charcoal/[0.05] hover:bg-charcoal/[0.08]"}`}
                >
                  <button type="button" aria-pressed={active} onClick={() => pick(template)} className="block w-full rounded-2xl p-4 pr-10 text-left">
                    <span className={`block text-[14px] font-semibold ${active ? "" : "text-charcoal"}`}>{template ? template.name : "Em branco"}</span>
                    <span className={`mt-0.5 block text-[12px] ${active ? "opacity-70" : "text-charcoal/55"}`}>
                      {template ? template.summary || recurrenceLabel(template.recurrence) : "Sem etapas nem demandas"}
                    </span>
                  </button>
                  {template ? (
                    <button
                      type="button"
                      aria-label={`Excluir modelo ${template.name}`}
                      onClick={() => void removeTemplate(template)}
                      className={`absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full transition ${active ? "opacity-60 hover:opacity-100" : "text-charcoal/45 hover:bg-charcoal/[0.08] hover:text-charcoal"}`}
                    >
                      <HiOutlineXMark className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="panel-glass p-4 sm:p-6" aria-label="Dados do cartão">
            <p className="label-caps mb-4">Dados do cartão</p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <Label>Nome do cartão</Label>
                <input className="input-search" value={form.name} placeholder="(sem nome)" onChange={(event) => set("name", event.target.value)} />
              </label>
              <div>
                <Label>Cliente</Label>
                <ClientPicker
                  contactId={form.contactId}
                  companyId={form.companyId}
                  placeholder={form.clientName || "Buscar contato ou empresa"}
                  onChange={(client) => setForm((current) => ({ ...current, ...client, clientName: client.name }))}
                />
              </div>
              <label className="block">
                <Label>Tipo de entrega</Label>
                <input className="input-search" value={form.deliveryType} placeholder="Ex.: Reels" onChange={(event) => set("deliveryType", event.target.value)} />
              </label>
              <label className="block">
                <Label>Formato</Label>
                <input className="input-search" value={form.format} placeholder="Ex.: 9:16 · 30s" onChange={(event) => set("format", event.target.value)} />
              </label>
            </div>

            <div className="mt-5">
              <ContractFields idPrefix="novo-contrato" value={form} onChange={(patch) => setForm((current) => ({ ...current, ...patch }))} />
            </div>

            <div className="mt-5">
              <Label>Equipe</Label>
              <TeamChips users={users} value={form.memberIds} onChange={(ids) => set("memberIds", ids)} />
            </div>

            <div className="mt-5">
              <Label>Etapas e demandas que vêm do modelo</Label>
              {!form.phases.length ? <p className="mb-2 text-[12.5px] text-charcoal/50">Cartão em branco: sem etapas nem demandas. Adicione se quiser.</p> : null}
              <TemplatePhasesEditor phases={form.phases} onChange={(phases) => set("phases", phases)} />
            </div>
          </section>

          <aside className="space-y-6">
            <section className="panel-glass p-4 sm:p-6" aria-label="Salvar como modelo">
              <p className="label-caps mb-4">Salvar como modelo</p>
              <div className="flex items-center justify-between gap-3">
                <span id="save-template-label" className="text-[14px] font-medium text-charcoal">
                  Guardar este cartão como modelo
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={saveTemplate}
                  aria-labelledby="save-template-label"
                  onClick={() => setSaveTemplate((value) => !value)}
                  className={`relative h-7 w-12 shrink-0 rounded-full transition ${saveTemplate ? "bg-gold" : "bg-charcoal/[0.15]"}`}
                >
                  <span className={`absolute top-1 h-5 w-5 rounded-full bg-surface shadow transition-all ${saveTemplate ? "left-6" : "left-1"}`} />
                </button>
              </div>
              <p className="mt-3 text-[12px] text-charcoal/55">O modelo aparece na lista acima na próxima vez que você criar um cartão.</p>
              {saveTemplate ? (
                <label className="mt-3 block">
                  <Label>Nome do modelo</Label>
                  <input className="input-search" value={templateName} placeholder={form.name || "Nome do modelo"} onChange={(event) => setTemplateName(event.target.value)} />
                </label>
              ) : null}
            </section>

            <section className="panel-glass p-4 sm:p-6" aria-label="Resumo">
              <p className="label-caps mb-2">Resumo</p>
              <SummaryRow label="Modelo" value={selectedTemplate?.name || "Em branco"} />
              <SummaryRow label="Contrato" value={contractLabel({ ...form, kind: form.recurrence === "none" ? "unico" : "recorrente" })} />
              <SummaryRow label="Recorrência" value={recurrenceLabel(form.recurrence)} />
              <SummaryRow label="Etapas" value={String(form.phases.filter((phase) => phase.name.trim()).length)} />
              <SummaryRow label="Demandas" value={String(demandCount)} />
              <SummaryRow label="Salvar como modelo" value={saveTemplate ? "Sim" : "Não"} />
            </section>
          </aside>
        </div>

        {error ? <p className="mt-4 text-sm text-burgundy">{error}</p> : null}
        <div className="mt-6 flex justify-end gap-3">
          <Link href="/projetos" className="btn-secondary">
            Cancelar
          </Link>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Criando..." : "Criar cartão"}
          </button>
        </div>
      </form>
    </>
  );
}
