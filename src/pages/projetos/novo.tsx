import { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineArrowLeft, HiOutlineChevronDown, HiOutlineCog6Tooth, HiOutlineEye, HiOutlineEyeSlash, HiOutlinePencil, HiOutlineXMark } from "react-icons/hi2";
import { ClientPicker, RecurrenceChips, TeamChips } from "@/components/projects/CardFields";
import ContractFields from "@/components/projects/ContractFields";
import TemplateManager from "@/components/projects/TemplateManager";
import TemplatePhasesEditor from "@/components/projects/TemplatePhasesEditor";
import { confirmDialog } from "@/components/ui/DialogHost";
import Select from "@/components/ui/Select";
import { api } from "@/lib/api";
import { apiError } from "@/lib/errors";
import {
  boardApi,
  recurrenceLabel,
  recurrenceShape,
  splitTemplates,
  type CardPayload,
  type CardTemplate,
  type Recurrence,
  type TemplatePhase,
  type TemplateShape,
} from "@/lib/projectBoard";
import { contractLabel, projectsApi, type DurationUnit, type Project } from "@/lib/projects";
import { resources } from "@/lib/resources";
import type { User } from "@/types";
import { todayISO } from "@/utils/format";

const BLANK = "blank";

const CARD_KINDS = [
  { simple: true, label: "Simples", hint: "Descrição, checklist, comentários e atividade" },
  { simple: false, label: "Completo", hint: "Também prazo, responsável, links, tempo e alterações" },
];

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
  return phases.map((phase) => ({
    name: phase.name,
    weight: phase.weight,
    demands: phase.demands.map((demand) => ({ ...demand, ...(demand.steps ? { steps: [...demand.steps] } : {}) })),
  }));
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
  // "Novo modelo" (/projetos/novo?modelo=1): cria só o modelo, sem cartão no quadro.
  const templateMode = router.query.modelo === "1";
  const [templates, setTemplates] = useState<CardTemplate[]>([]);
  const [templateId, setTemplateId] = useState(BLANK);
  // Quadro em branco: cartões simples por padrão (modelos continuam com os cartões completos).
  const [simpleCards, setSimpleCards] = useState(true);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saveTemplate, setSaveTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [managerOpen, setManagerOpen] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [existing, setExisting] = useState<Project | null>(null);
  // Cartões do quadro que podem servir de modelo ("MODELO BASE"...).
  const [cards, setCards] = useState<Project[]>([]);
  const [cardSource, setCardSource] = useState<{ id: string; name: string } | null>(null);
  const [loadingCard, setLoadingCard] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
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
    projectsApi
      .list()
      .then((list) => setCards([...list].sort((a, b) => Number(/modelo/i.test(b.name)) - Number(/modelo/i.test(a.name)) || a.name.localeCompare(b.name))))
      .catch(() => setCards([]));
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

  function apply(shape: Pick<TemplateShape, "recurrence" | "deliveryType" | "format" | "phases">) {
    setForm((current) => ({
      ...current,
      recurrence: shape.recurrence,
      ...recurrenceShapeFor(shape.recurrence),
      deliveryType: shape.deliveryType,
      format: shape.format,
      phases: clonePhases(shape.phases),
    }));
  }

  /** Usa um cartão existente como modelo (etapas, demandas, descrição e etapas das demandas). */
  async function pickCard(projectId: string) {
    const card = cards.find((item) => item._id === projectId);
    if (!card) return;
    setLoadingCard(true);
    setError("");
    try {
      apply(await boardApi.templateShape(projectId));
      setTemplateId(`card:${projectId}`);
      setCardSource({ id: projectId, name: card.name });
    } catch (err) {
      setError(apiError(err, "Não foi possível carregar o cartão."));
    } finally {
      setLoadingCard(false);
    }
  }

  async function setHidden(template: CardTemplate, hidden: boolean) {
    try {
      const saved = await boardApi.setTemplateHidden(template._id, hidden);
      setTemplates((current) => current.map((item) => (item._id === template._id ? { ...item, hidden: saved.hidden } : item)));
      if (hidden && templateId === template._id) pick(null);
    } catch (err) {
      setError(apiError(err, hidden ? "Não foi possível ocultar o modelo." : "Não foi possível mostrar o modelo."));
    }
  }

  async function saveRename() {
    if (!renaming) return;
    const current = templates.find((item) => item._id === renaming.id);
    const name = renaming.name.trim();
    setRenaming(null);
    if (!current || !name || name === current.name) return;
    setTemplates((list) => list.map((item) => (item._id === current._id ? { ...item, name } : item)));
    try {
      await boardApi.renameTemplate(current._id, name);
      setError("");
    } catch (err) {
      setTemplates((list) => list.map((item) => (item._id === current._id ? { ...item, name: current.name } : item)));
      setError(apiError(err, "Não foi possível renomear o modelo."));
    }
  }

  function pick(template: CardTemplate | null) {
    setCardSource(null);
    // Usar um modelo salvo nunca cria outro modelo.
    if (template) setSaveTemplate(false);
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

  const blank = !templateMode && templateId === BLANK && !leadId;
  const simple = blank && simpleCards;
  const selectedTemplate = templates.find((item) => item._id === templateId) || null;
  const { visible: visibleTemplates, hidden: hiddenTemplates } = splitTemplates(templates);
  const demandCount = useMemo(() => form.phases.reduce((sum, phase) => sum + phase.demands.filter((demand) => demand.title.trim()).length, 0), [form.phases]);

  async function submitTemplate() {
    setSaving(true);
    setError("");
    try {
      await boardApi.createTemplate({
        name: form.name.trim(),
        recurrence: form.recurrence,
        deliveryType: form.deliveryType,
        format: form.format,
        phases: form.phases
          .filter((phase) => phase.name.trim())
          .map((phase) => ({ ...phase, demands: phase.demands.filter((demand) => demand.title.trim()) })),
      });
      void router.push({ pathname: "/projetos", query: { modelos: "1" } });
    } catch (err) {
      setError(apiError(err, "Não foi possível criar o modelo."));
      setSaving(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.name.trim()) {
      setError(templateMode ? "Informe o nome do modelo." : "Informe o nome do cartão.");
      return;
    }
    if (templateMode) {
      await submitTemplate();
      return;
    }
    if (form.startDate && form.dueDate && form.dueDate < form.startDate) {
      setError("O deadline do projeto não pode ser antes do início.");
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
      ...(simple ? { simpleCards: true } : {}),
      ...(leadId ? { leadId } : {}),
      // "Adicionar cartão" numa coluna do quadro: o cartão nasce nessa etapa.
      ...(typeof router.query.etapa === "string" && router.query.etapa ? { stageId: router.query.etapa } : {}),
      // Só quando pedido (e nunca ao usar um modelo salvo).
      ...(saveTemplate && !selectedTemplate ? { saveAsTemplate: { name: templateName.trim() || form.name.trim() } } : {}),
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
        <title>{templateMode ? "Novo modelo | Noma" : "Novo cartão | Noma"}</title>
      </Head>
      <form onSubmit={submit} noValidate>
        <Link href="/projetos" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-tan hover:underline">
          <HiOutlineArrowLeft className="h-4 w-4" /> Voltar aos cartões
        </Link>
        <p className="mt-4 text-[12px] text-charcoal/55">Projetos</p>
        <h1 className="text-2xl font-semibold tracking-tight text-charcoal sm:text-3xl">{templateMode ? "Novo modelo" : "Novo cartão"}</h1>
        <p className="mt-1 text-[13px] text-charcoal/60">
          {templateMode
            ? "Monte as etapas e demandas do modelo (pode partir de outro modelo ou de um cartão). Nenhum cartão é criado no quadro."
            : leadId
              ? "Cartão da negociação ganha: dados do cliente já preenchidos."
              : "Comece de um modelo salvo ou de um cartão em branco."}
        </p>

        <TemplateManager
          open={managerOpen}
          onClose={() => setManagerOpen(false)}
          onChanged={(next) => {
            setTemplates(next);
            if (templateId !== BLANK && !templateId.startsWith("card:") && !next.some((item) => item._id === templateId && !item.hidden)) pick(null);
          }}
        />

        {existing ? (
          <p className="card-muted mt-4 p-3 text-[13px] text-charcoal/75">
            Esta negociação já tem o projeto <strong className="text-charcoal">{existing.name}</strong>.{" "}
            <Link href={`/projetos/${existing._id}`} className="font-semibold text-tan hover:underline">
              Abrir projeto →
            </Link>
          </p>
        ) : null}

        <section className="panel-glass mt-6 p-4 sm:p-6" aria-label="Modelos salvos">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="label-caps">Modelos salvos</p>
            <button type="button" className="flex items-center gap-1.5 text-[12.5px] font-semibold text-tan hover:underline" onClick={() => setManagerOpen(true)}>
              <HiOutlineCog6Tooth className="h-4 w-4" /> Gerenciar modelos
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[...visibleTemplates, null].map((template) => {
              const active = (template?._id || BLANK) === templateId;
              return (
                <div
                  key={template?._id || BLANK}
                  className={`relative rounded-2xl border transition ${active ? "border-transparent bg-pill text-pill-ink shadow-soft" : "border-charcoal/[0.08] bg-charcoal/[0.05] hover:bg-charcoal/[0.08]"}`}
                >
                  {template && renaming?.id === template._id ? (
                    <div className="p-3 pr-[100px]">
                      <input
                        autoFocus
                        className="input-search !py-1.5 text-[14px]"
                        aria-label="Novo nome do modelo"
                        maxLength={120}
                        onFocus={(event) => event.currentTarget.select()}
                        value={renaming.name}
                        onChange={(event) => setRenaming({ id: template._id, name: event.target.value })}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void saveRename();
                          }
                          if (event.key === "Escape") setRenaming(null);
                        }}
                        onBlur={() => void saveRename()}
                      />
                    </div>
                  ) : (
                  <button type="button" aria-pressed={active} onClick={() => pick(template)} className={`block w-full rounded-2xl p-4 text-left ${template ? "pr-[100px]" : ""}`}>
                    <span className={`block text-[14px] font-semibold ${active ? "" : "text-charcoal"}`}>{template ? template.name : "Em branco"}</span>
                    <span className={`mt-0.5 block text-[12px] ${active ? "opacity-70" : "text-charcoal/55"}`}>
                      {template ? template.summary || recurrenceLabel(template.recurrence) : "Comece do zero"}
                    </span>
                  </button>
                  )}
                  {template ? (
                    <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center">
                      <button
                        type="button"
                        aria-label={`Renomear modelo ${template.name}`}
                        title="Renomear modelo"
                        onClick={() => setRenaming({ id: template._id, name: template.name })}
                        className={`flex h-7 w-7 items-center justify-center rounded-full transition ${active ? "opacity-60 hover:opacity-100" : "text-charcoal/45 hover:bg-charcoal/[0.08] hover:text-charcoal"}`}
                      >
                        <HiOutlinePencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Ocultar modelo ${template.name}`}
                        title="Ocultar modelo (fica em “Modelos ocultos”)"
                        onClick={() => void setHidden(template, true)}
                        className={`flex h-7 w-7 items-center justify-center rounded-full transition ${active ? "opacity-60 hover:opacity-100" : "text-charcoal/45 hover:bg-charcoal/[0.08] hover:text-charcoal"}`}
                      >
                        <HiOutlineEyeSlash className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Excluir modelo ${template.name}`}
                        title="Excluir modelo"
                        onClick={() => void removeTemplate(template)}
                        className={`flex h-7 w-7 items-center justify-center rounded-full transition ${active ? "opacity-60 hover:opacity-100" : "text-charcoal/45 hover:bg-charcoal/[0.08] hover:text-charcoal"}`}
                      >
                        <HiOutlineXMark className="h-4 w-4" />
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          {cards.length ? (
            <div className="mt-4 flex flex-col gap-2 border-t border-charcoal/[0.07] pt-4 sm:flex-row sm:items-center">
              <span className="shrink-0 text-[12.5px] text-charcoal/60">Ou use um cartão existente como modelo:</span>
              <div className="min-w-0 sm:w-80">
                <Select
                  value={cardSource?.id || ""}
                  placeholder={loadingCard ? "Carregando…" : "Escolha o cartão"}
                  onChange={(value) => void pickCard(value)}
                  options={cards.map((card) => ({ value: card._id, label: `${card.name}${card.clientName ? ` · ${card.clientName}` : ""}${card.hiddenFromBoard ? " (oculto)" : ""}` }))}
                />
              </div>
              {cardSource ? (
                <button type="button" className="text-[12px] font-semibold text-tan hover:underline" onClick={() => pick(null)}>
                  Limpar
                </button>
              ) : null}
            </div>
          ) : null}

          {hiddenTemplates.length ? (
            <div className="mt-4 border-t border-charcoal/[0.07] pt-3">
              <button
                type="button"
                aria-expanded={showHidden}
                onClick={() => setShowHidden((value) => !value)}
                className="flex items-center gap-1.5 text-[12.5px] font-semibold text-charcoal/60 hover:text-charcoal"
              >
                <HiOutlineChevronDown className={`h-4 w-4 transition ${showHidden ? "rotate-180" : ""}`} />
                Modelos ocultos ({hiddenTemplates.length})
              </button>
              {showHidden ? (
                <ul className="mt-2 space-y-1.5">
                  {hiddenTemplates.map((template) => (
                    <li key={template._id} className="card-muted flex items-center gap-2 px-3 py-2">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-charcoal">{template.name}</span>
                        <span className="block truncate text-[11.5px] text-charcoal/50">{template.summary || recurrenceLabel(template.recurrence)}</span>
                      </span>
                      <button type="button" className="btn-secondary !px-3 !py-1.5 text-[12px]" onClick={() => void setHidden(template, false)}>
                        <HiOutlineEye className="h-3.5 w-3.5" /> Mostrar
                      </button>
                      <button type="button" className="btn-ghost !h-7 !w-7" aria-label={`Excluir modelo ${template.name}`} onClick={() => void removeTemplate(template)}>
                        <HiOutlineXMark className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </section>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="panel-glass p-4 sm:p-6" aria-label="Dados do cartão">
            <p className="label-caps mb-4">{templateMode ? "Dados do modelo" : "Dados do cartão"}</p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <Label>{templateMode ? "Nome do modelo" : "Nome do cartão"}</Label>
                <input
                  className="input-search"
                  value={form.name}
                  placeholder={templateMode ? "Ex.: Pacote mensal 4 Reels" : "(sem nome)"}
                  onChange={(event) => set("name", event.target.value)}
                />
              </label>
              {templateMode ? null : (
              <div>
                <Label>Cliente</Label>
                <ClientPicker
                  contactId={form.contactId}
                  companyId={form.companyId}
                  placeholder={form.clientName || "Buscar contato ou empresa"}
                  onChange={(client) => setForm((current) => ({ ...current, ...client, clientName: client.name }))}
                />
              </div>
              )}
              {blank ? (
                <div className="sm:col-span-2">
                  <Label>O que cada cartão mostra</Label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="O que cada cartão mostra">
                    {CARD_KINDS.map((kind) => (
                      <button
                        key={kind.label}
                        type="button"
                        role="radio"
                        aria-checked={simpleCards === kind.simple}
                        onClick={() => setSimpleCards(kind.simple)}
                        className={`rounded-2xl border p-3.5 text-left transition ${simpleCards === kind.simple ? "border-tan bg-tan/[0.07]" : "border-charcoal/[0.08] bg-charcoal/[0.04] hover:bg-charcoal/[0.07]"}`}
                      >
                        <span className="block text-[13.5px] font-semibold text-charcoal">{kind.label}</span>
                        <span className="mt-0.5 block text-[12px] text-charcoal/60">{kind.hint}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              {simple ? null : (
              <>
              <label className="block">
                <Label>Tipo de entrega</Label>
                <input className="input-search" value={form.deliveryType} placeholder="Ex.: Reels" onChange={(event) => set("deliveryType", event.target.value)} />
              </label>
              <label className="block">
                <Label>Formato</Label>
                <input className="input-search" value={form.format} placeholder="Ex.: 9:16 · 30s" onChange={(event) => set("format", event.target.value)} />
              </label>
              </>
              )}
            </div>

            {templateMode ? (
              <div className="mt-5">
                <Label>Recorrência</Label>
                <RecurrenceChips value={form.recurrence} onChange={(recurrence) => setForm((current) => ({ ...current, recurrence, ...recurrenceShapeFor(recurrence) }))} />
              </div>
            ) : (
              <>
                {simple ? null : (
                <div className="mt-5">
                  <ContractFields idPrefix="novo-contrato" value={form} onChange={(patch) => setForm((current) => ({ ...current, ...patch }))} />
                </div>
                )}

                <div className="mt-5">
                  <Label>Equipe</Label>
                  <TeamChips users={users} value={form.memberIds} onChange={(ids) => set("memberIds", ids)} />
                </div>
              </>
            )}

            <div className="mt-5">
              <Label>{templateMode ? "Etapas e demandas do modelo" : blank ? "Colunas do quadro" : "Etapas e demandas que vêm do modelo"}</Label>
              {!form.phases.length ? <p className="mb-2 text-[12.5px] text-charcoal/50">Nenhuma coluna ainda. Adicione agora ou depois, no próprio quadro.</p> : null}
              <TemplatePhasesEditor phases={form.phases} onChange={(phases) => set("phases", phases)} />
            </div>
          </section>

          <aside className="space-y-6">
            {templateMode ? null : selectedTemplate ? (
            <section className="panel-glass p-4 sm:p-6" aria-label="Modelo em uso">
              <p className="label-caps mb-2">Modelo em uso</p>
              <p className="text-[13px] text-charcoal/70">
                Este cartão usa o modelo <strong className="text-charcoal">{selectedTemplate.name}</strong>. Criar o cartão <strong className="text-charcoal">não</strong> cria outro modelo.
              </p>
            </section>
            ) : (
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
            )}

            <section className="panel-glass p-4 sm:p-6" aria-label="Resumo">
              <p className="label-caps mb-2">Resumo</p>
              <SummaryRow label="Modelo" value={cardSource ? `Cartão: ${cardSource.name}` : selectedTemplate?.name || "Em branco"} />
              {templateMode ? null : <SummaryRow label="Contrato" value={contractLabel({ ...form, kind: form.recurrence === "none" ? "unico" : "recorrente" })} />}
              <SummaryRow label="Recorrência" value={recurrenceLabel(form.recurrence)} />
              <SummaryRow label="Etapas" value={String(form.phases.filter((phase) => phase.name.trim()).length)} />
              <SummaryRow label="Demandas" value={String(demandCount)} />
              {templateMode ? null : <SummaryRow label="Salvar como modelo" value={saveTemplate && !selectedTemplate ? "Sim" : "Não"} />}
            </section>
          </aside>
        </div>

        {error ? <p className="mt-4 text-sm text-burgundy">{error}</p> : null}
        <div className="mt-6 flex justify-end gap-3">
          <Link href={templateMode ? "/projetos?modelos=1" : "/projetos"} className="btn-secondary">
            Cancelar
          </Link>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Criando..." : templateMode ? "Criar modelo" : "Criar cartão"}
          </button>
        </div>
      </form>
    </>
  );
}
