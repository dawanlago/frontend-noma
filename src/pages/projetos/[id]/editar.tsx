import { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineArrowLeft, HiOutlineMinus, HiOutlinePlus } from "react-icons/hi2";
import { ClientPicker, RecurrenceChips, TeamChips } from "@/components/projects/CardFields";
import PhasesEditor from "@/components/projects/PhasesEditor";
import { confirmDialog } from "@/components/ui/DialogHost";
import MoneyInput from "@/components/ui/MoneyInput";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import { recurrenceOf, recurrenceShape, type Recurrence } from "@/lib/projectBoard";
import {
  PROJECT_STATUSES,
  computeEndDate,
  durationLabel,
  projectsApi,
  type DurationUnit,
  type LinkableDoc,
  type ProjectDetail,
  type ProjectPayload,
  type ProjectPhase,
  type ProjectStatus,
} from "@/lib/projects";
import { resources } from "@/lib/resources";
import type { User } from "@/types";
import { formatDateOnly, maskCurrencyBRL, parseCurrencyBRL } from "@/utils/format";

interface FormState {
  name: string;
  contactId: string;
  companyId: string;
  clientName: string;
  startDate: string;
  dueDate: string;
  status: ProjectStatus;
  recurrence: Recurrence;
  durationValue: number;
  durationUnit: DurationUnit;
  autoRenew: boolean;
  deliveryType: string;
  format: string;
  value: string;
  ownerId: string;
  supervisorId: string;
  memberIds: string[];
  proposalId: string;
  briefingId: string;
  phases: ProjectPhase[];
}

function toForm(project: ProjectDetail): FormState {
  return {
    name: project.name,
    contactId: project.contactId || "",
    companyId: project.companyId || "",
    clientName: project.clientName || "",
    startDate: project.startDate || "",
    dueDate: project.dueDate || "",
    status: project.status,
    recurrence: recurrenceOf(project),
    durationValue: project.durationValue || 0,
    durationUnit: project.durationUnit || "meses",
    autoRenew: Boolean(project.autoRenew),
    deliveryType: project.deliveryType || "",
    format: project.format || "",
    value: project.value ? maskCurrencyBRL(project.value) : "",
    ownerId: project.ownerId,
    supervisorId: project.supervisorId || "",
    memberIds: project.memberIds || [],
    proposalId: project.proposalId || "",
    briefingId: project.briefingId || "",
    phases: project.phases.map((phase) => ({ ...phase })),
  };
}

const UNITS: { value: DurationUnit; label: string }[] = [
  { value: "dias", label: "Dias" },
  { value: "semanas", label: "Semanas" },
  { value: "meses", label: "Meses" },
];

const CADENCE: Record<Exclude<Recurrence, "none">, string> = {
  mensal: "mensais",
  trimestral: "trimestrais",
  semestral: "semestrais",
  anual: "anuais",
};

function Label({ children }: { children: React.ReactNode }) {
  return <span className="mb-1.5 block text-[12px] font-medium text-charcoal/60">{children}</span>;
}

function durationSentence(form: FormState) {
  const duration = durationLabel(form.durationValue, form.durationUnit);
  const end = computeEndDate(form.startDate, form.durationValue, form.durationUnit);
  const endText = end ? ` (até ${formatDateOnly(end)})` : "";
  if (form.recurrence === "none") {
    return duration ? `Projeto único, com duração prevista de ${duration}${endText}.` : "Projeto único, sem duração definida.";
  }
  return `Cobrança e entregas ${CADENCE[form.recurrence]}${duration ? `, por ${duration}${endText}` : ""}, ${form.autoRenew ? "com" : "sem"} renovação automática.`;
}

export default function EditProjectPage() {
  const router = useRouter();
  const id = typeof router.query.id === "string" ? router.query.id : "";
  const { seesAll } = useAuth();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [proposals, setProposals] = useState<LinkableDoc[]>([]);
  const [briefings, setBriefings] = useState<LinkableDoc[]>([]);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    projectsApi
      .get(id)
      .then((data) => {
        if (!alive) return;
        setProject(data);
        setForm(toForm(data));
      })
      .catch((err) => alive && setLoadError(apiError(err, "Projeto não encontrado.")));
    resources.users
      .list()
      .then((list) => alive && setUsers(list.filter((user) => user.isActive !== false)))
      .catch(() => undefined);
    projectsApi
      .documents("proposal")
      .then((list) => alive && setProposals(list))
      .catch(() => undefined);
    projectsApi
      .documents("briefing")
      .then((list) => alive && setBriefings(list))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [id]);

  const totalWeight = useMemo(() => (form?.phases || []).reduce((sum, phase) => sum + (Number(phase.weight) || 0), 0), [form?.phases]);

  if (loadError) {
    return (
      <div className="panel-glass p-8 text-center">
        <p className="text-sm text-charcoal/70">{loadError}</p>
        <Link href="/projetos" className="btn-secondary mt-4">
          Voltar aos projetos
        </Link>
      </div>
    );
  }

  if (!project || !form) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-8 w-56" />
        <div className="skeleton h-64" />
        <div className="skeleton h-48" />
      </div>
    );
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((current) => (current ? { ...current, [key]: value } : current));
  const back = `/projetos/${project._id}`;
  const canChangeOwner = seesAll("projetos");
  const supervisor = users.find((user) => user._id === form.supervisorId);

  function changeRecurrence(value: Recurrence) {
    setForm((current) => {
      if (!current) return current;
      // Ao virar recorrente sem duração, sugere um ciclo (mensal = 1 mês...).
      const shape = recurrenceShape(value);
      const needsDuration = value !== "none" && !current.durationValue;
      return {
        ...current,
        recurrence: value,
        ...(needsDuration ? { durationValue: shape.durationValue, durationUnit: shape.durationUnit } : {}),
        autoRenew: value === "none" ? false : current.autoRenew,
      };
    });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form || !project) return;
    if (!form.name.trim()) {
      setError("Informe o nome do projeto.");
      return;
    }
    setSaving(true);
    setError("");
    const payload: ProjectPayload = {
      name: form.name.trim(),
      contactId: form.contactId,
      companyId: form.companyId,
      startDate: form.startDate,
      dueDate: form.dueDate,
      status: form.status,
      recurrence: form.recurrence,
      kind: form.recurrence === "none" ? "unico" : "recorrente",
      durationValue: Math.max(0, Math.round(form.durationValue)),
      durationUnit: form.durationUnit,
      autoRenew: form.autoRenew,
      deliveryType: form.deliveryType,
      format: form.format,
      value: parseCurrencyBRL(form.value),
      supervisorId: form.supervisorId,
      memberIds: form.memberIds,
      proposalId: form.proposalId,
      briefingId: form.briefingId,
      phases: form.phases.filter((phase) => phase.name.trim()),
      ...(canChangeOwner && form.ownerId ? { ownerId: form.ownerId } : {}),
    };
    try {
      await projectsApi.update(project._id, payload);
      void router.push(back);
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar o projeto."));
      setSaving(false);
    }
  }

  async function remove() {
    if (!project) return;
    const ok = await confirmDialog({
      title: `Excluir o projeto "${project.name}"?`,
      message: "As demandas continuam nas Atividades, sem projeto. Isso não pode ser desfeito.",
      confirmLabel: "Excluir projeto",
      danger: true,
    });
    if (!ok) return;
    try {
      await projectsApi.remove(project._id);
      void router.push("/projetos");
    } catch (err) {
      setError(apiError(err, "Não foi possível excluir o projeto."));
    }
  }

  return (
    <>
      <Head>
        <title>Editar projeto | Noma</title>
      </Head>
      <form onSubmit={submit} noValidate>
        <Link href={back} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-tan hover:underline">
          <HiOutlineArrowLeft className="h-4 w-4" /> Voltar ao projeto
        </Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-charcoal sm:text-3xl">Editar projeto</h1>
        <p className="mt-1 text-[13px] text-charcoal/60">Dados gerais, etapas com peso, equipe e documentos.</p>

        <section className="panel-glass mt-6 p-4 sm:p-6" aria-label="Dados gerais">
          <p className="label-caps mb-4">Dados gerais</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <label className="block">
              <Label>Nome do projeto</Label>
              <input className="input-search" value={form.name} onChange={(event) => set("name", event.target.value)} />
            </label>
            <div>
              <Label>Cliente</Label>
              <ClientPicker
                contactId={form.contactId}
                companyId={form.companyId}
                placeholder={form.clientName || "Buscar contato ou empresa"}
                onChange={(client) => setForm((current) => (current ? { ...current, ...client, clientName: client.name } : current))}
              />
            </div>
            <label className="block">
              <Label>Início</Label>
              <input type="date" className="input-search" value={form.startDate} onChange={(event) => set("startDate", event.target.value)} />
            </label>
            <label className="block">
              <Label>Entrega</Label>
              <input type="date" className="input-search" value={form.dueDate} onChange={(event) => set("dueDate", event.target.value)} />
            </label>
            <label className="block">
              <Label>Tipo de entrega</Label>
              <input className="input-search" value={form.deliveryType} placeholder="Ex.: Reels" onChange={(event) => set("deliveryType", event.target.value)} />
            </label>
            <label className="block">
              <Label>Formato</Label>
              <input className="input-search" value={form.format} placeholder="Ex.: 9:16 · 30s" onChange={(event) => set("format", event.target.value)} />
            </label>
            <div>
              <Label>Valor</Label>
              <MoneyInput value={form.value} onChange={(value) => set("value", value)} />
            </div>
          </div>

          <div className="mt-5">
            <Label>Status</Label>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Status">
              {PROJECT_STATUSES.map((item) => (
                <button key={item.value} type="button" role="radio" aria-checked={form.status === item.value} className="pill" onClick={() => set("status", item.value)}>
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5">
            <Label>Recorrência</Label>
            <RecurrenceChips value={form.recurrence} onChange={changeRecurrence} />
          </div>

          <div className="mt-5">
            <Label>Duração</Label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="pill !h-10 !w-10 !px-0"
                aria-label="Diminuir duração"
                onClick={() => set("durationValue", Math.max(0, form.durationValue - 1))}
              >
                <HiOutlineMinus className="h-4 w-4" />
              </button>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                aria-label="Duração"
                className="w-14 bg-transparent text-center text-xl font-semibold tabular-nums text-charcoal focus:outline-none"
                value={form.durationValue}
                onChange={(event) => set("durationValue", Math.max(0, Math.round(Number(event.target.value) || 0)))}
              />
              <button type="button" className="pill !h-10 !w-10 !px-0" aria-label="Aumentar duração" onClick={() => set("durationValue", form.durationValue + 1)}>
                <HiOutlinePlus className="h-4 w-4" />
              </button>
              <div className="ml-1 flex gap-2" role="radiogroup" aria-label="Unidade">
                {UNITS.map((unit) => (
                  <button key={unit.value} type="button" role="radio" aria-checked={form.durationUnit === unit.value} className="pill" onClick={() => set("durationUnit", unit.value)}>
                    {unit.label}
                  </button>
                ))}
              </div>
              {form.recurrence !== "none" ? (
                <label className="ml-2 flex cursor-pointer items-center gap-2.5 text-[13px] text-charcoal/80">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={form.autoRenew}
                    aria-label="Renovação automática"
                    onClick={() => set("autoRenew", !form.autoRenew)}
                    className={`relative h-7 w-12 shrink-0 rounded-full transition ${form.autoRenew ? "bg-gold" : "bg-charcoal/[0.15]"}`}
                  >
                    <span className={`absolute top-1 h-5 w-5 rounded-full bg-surface shadow transition-all ${form.autoRenew ? "left-6" : "left-1"}`} />
                  </button>
                  Renovação automática
                </label>
              ) : null}
            </div>
            <p className="mt-2 text-[12px] text-charcoal/55">{durationSentence(form)}</p>
          </div>
        </section>

        <section className="panel-glass mt-6 p-4 sm:p-6" aria-label="Etapas e pesos">
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="label-caps">Etapas e pesos</p>
            <span className="text-[12px] text-charcoal/55">Soma dos pesos: {totalWeight}</span>
          </div>
          <PhasesEditor phases={form.phases} onChange={(phases) => set("phases", phases)} />
        </section>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="panel-glass p-4 sm:p-6" aria-label="Equipe e supervisão">
            <p className="label-caps mb-4">Equipe e supervisão</p>
            <Label>Equipe</Label>
            <TeamChips users={users} value={form.memberIds} onChange={(ids) => set("memberIds", ids)} />
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {canChangeOwner ? (
                <div>
                  <Label>Responsável</Label>
                  <Select value={form.ownerId} onChange={(value) => set("ownerId", value)} options={users.map((user) => ({ value: user._id, label: user.name }))} />
                </div>
              ) : null}
              <div>
                <Label>Supervisão</Label>
                <Select
                  value={form.supervisorId}
                  onChange={(value) => set("supervisorId", value)}
                  placeholder="Sem supervisão"
                  options={[{ value: "", label: "Sem supervisão" }, ...users.map((user) => ({ value: user._id, label: user.name }))]}
                />
              </div>
            </div>
            <p className="mt-3 text-[12px] text-charcoal/55">
              Responsável: {users.find((user) => user._id === form.ownerId)?.name || project.ownerName || "—"} · Supervisão: {supervisor?.name || "ninguém"}
            </p>
          </section>

          <section className="panel-glass p-4 sm:p-6" aria-label="Documentos">
            <p className="label-caps mb-4">Documentos</p>
            <div className="space-y-3">
              <div>
                <Label>Proposta</Label>
                <Select
                  value={form.proposalId}
                  onChange={(value) => set("proposalId", value)}
                  placeholder="Proposta · vincular existente"
                  options={[
                    { value: "", label: "Sem proposta" },
                    ...(project.proposal && !proposals.some((doc) => doc._id === project.proposal?._id) ? [{ value: project.proposal._id, label: project.proposal.title }] : []),
                    ...proposals.map((doc) => ({ value: doc._id, label: doc.clientName ? `${doc.title} · ${doc.clientName}` : doc.title })),
                  ]}
                />
              </div>
              <div>
                <Label>Briefing</Label>
                <Select
                  value={form.briefingId}
                  onChange={(value) => set("briefingId", value)}
                  placeholder="Briefing · vincular existente"
                  options={[
                    { value: "", label: "Sem briefing" },
                    ...(project.briefing && !briefings.some((doc) => doc._id === project.briefing?._id) ? [{ value: project.briefing._id, label: project.briefing.title }] : []),
                    ...briefings.map((doc) => ({ value: doc._id, label: doc.clientName ? `${doc.title} · ${doc.clientName}` : doc.title })),
                  ]}
                />
              </div>
            </div>
          </section>
        </div>

        {error ? <p className="mt-4 text-sm text-burgundy">{error}</p> : null}
        <div className="mt-6 flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
          <button type="button" className="self-start text-[13px] text-charcoal/60 underline underline-offset-2 hover:text-burgundy" onClick={() => void remove()}>
            Excluir projeto
          </button>
          <div className="flex justify-end gap-3">
            <Link href={back} className="btn-secondary">
              Cancelar
            </Link>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Salvando..." : "Salvar projeto"}
            </button>
          </div>
        </div>
      </form>
    </>
  );
}
