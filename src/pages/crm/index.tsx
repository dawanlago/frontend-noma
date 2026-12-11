import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useCallback, useEffect, useMemo, useState } from "react";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import {
  HiChevronDown,
  HiOutlineCog6Tooth,
  HiOutlineEllipsisHorizontal,
  HiOutlineEye,
  HiOutlineEyeSlash,
  HiOutlinePlus,
} from "react-icons/hi2";
import EmptyState from "@/components/crm/EmptyState";
import FunnelPicker from "@/components/crm/FunnelPicker";
import LeadModal from "@/components/crm/LeadModal";
import LeadsTable from "@/components/crm/LeadsTable";
import OnTableSummary from "@/components/crm/OnTableSummary";
import { useLostReason } from "@/components/crm/LostReasonDialog";
import PipelineBoard from "@/components/crm/PipelineBoard";
import ReportsView from "@/components/crm/ReportsView";
import WonNotice from "@/components/crm/WonNotice";
import OptionSelect from "@/components/options/OptionSelect";
import OwnerFilter, { useOwnerName } from "@/components/tools/OwnerFilter";
import FilterBar, { type FilterChip } from "@/components/ui/FilterBar";
import ListHeader from "@/components/ui/ListHeader";
import HideValuesToggle from "@/components/ui/HideValuesToggle";
import AnimatedValue from "@/components/ui/AnimatedValue";
import Select from "@/components/ui/Select";
import { LEAD_TEMPERATURES, MONTH_NAMES } from "@/lib/constants";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { computeLeadMetrics, EMPTY_LEAD_FILTERS, filterLeads, formatPercent, type LeadFilters } from "@/lib/crm/metrics";
import { formToPayload, type LeadFormState } from "@/lib/crm/model";
import { useOnCreated } from "@/lib/createdEvents";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import type { Lead } from "@/types";
import { formatCurrencyBRL, todayISO } from "@/utils/format";
import { useValuesHidden } from "@/lib/privacy";
import { confirmDialog } from "@/components/ui/DialogHost";

type CrmTab = "pipeline" | "list" | "reports";

const FUNNEL_KEY = "noma:crm:funnel";
/** Funil em tela larga: o "Na mesa" (todos os funis) fica recolhido para o quadro ganhar altura. */
const ON_TABLE_KEY = "noma:crm:on-table-open";

const TABS: { value: CrmTab; label: string }[] = [
  { value: "pipeline", label: "Funil" },
  { value: "list", label: "Lista" },
  { value: "reports", label: "Painel" },
];

export default function CrmPage() {
  const router = useRouter();
  const { user, can, seesAll } = useAuth();
  // Quem tem o CRM no nível "todos" vê de quem é cada negociação e filtra por usuário.
  const isAdmin = seesAll("crm");
  const { funnels, isReady, labelOf, labels } = useWorkspace();
  const [tab, setTab] = useState<CrmTab>("pipeline");
  const [funnelId, setFunnelId] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [filters, setFilters] = useState<LeadFilters>(EMPTY_LEAD_FILTERS);
  const [modal, setModal] = useState<{ open: boolean; lead: Lead | null }>({ open: false, lead: null });
  const [preset, setPreset] = useState<{ contactId?: string; companyId?: string; stageId?: string }>({});
  const [wonLead, setWonLead] = useState<Lead | null>(null);
  const [celebrateId, setCelebrateId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const loss = useLostReason();
  // Celular: menu "⋯" do cabeçalho e o "Resumo" (fechado por padrão).
  const [moreAnchor, setMoreAnchor] = useState<HTMLElement | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [valuesHidden, setValuesHidden] = useValuesHidden();
  const [onTableOpen, setOnTableOpen] = useState(false);
  useEffect(() => {
    try {
      setOnTableOpen(localStorage.getItem(ON_TABLE_KEY) === "1");
    } catch {
      // Sem armazenamento local: começa recolhido.
    }
  }, []);
  function toggleOnTable() {
    setOnTableOpen((open) => {
      try {
        localStorage.setItem(ON_TABLE_KEY, open ? "0" : "1");
      } catch {
        // Só não lembra a escolha.
      }
      return !open;
    });
  }
  const today = todayISO();

  const { data, isLoading, error, setData } = useAsyncData(() => resources.leads.list({ ownerId }), [ownerId]);
  const openCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    (data || []).forEach((lead) => {
      if (lead.status === "open") counts[lead.funnelId] = (counts[lead.funnelId] || 0) + 1;
    });
    return counts;
  }, [data]);
  // Funil aberto: o escolhido; senão o último usado neste navegador; senão o que tem mais negociações em aberto.
  const funnel = useMemo(() => {
    const chosen = funnels.find((item) => item._id === funnelId);
    if (chosen) return chosen;
    let saved = "";
    try {
      saved = localStorage.getItem(FUNNEL_KEY) || "";
    } catch {
      saved = "";
    }
    const remembered = funnels.find((item) => item._id === saved);
    if (remembered) return remembered;
    return [...funnels].sort((a, b) => (openCounts[b._id] || 0) - (openCounts[a._id] || 0))[0];
  }, [funnels, funnelId, openCounts]);

  function pickFunnel(id: string) {
    setFunnelId(id);
    try {
      localStorage.setItem(FUNNEL_KEY, id);
    } catch {
      // Sem armazenamento local: só não lembra a escolha.
    }
  }
  const leads = useMemo(() => (data || []).filter((lead) => lead.funnelId === funnel?._id), [data, funnel]);
  const filtered = useMemo(() => filterLeads(leads, filters), [leads, filters]);
  const metrics = useMemo(() => computeLeadMetrics(filtered), [filtered]);
  const openCount = useMemo(() => filtered.filter((lead) => lead.status === "open").length, [filtered]);
  const ownerName = useOwnerName(ownerId, "crm");
  // Total "Na mesa" (em aberto em todos os funis), mostrado no botão que abre o resumo no Funil.
  const onTableTotal = useMemo(
    () => (data || []).filter((lead) => lead.status === "open").reduce((total, lead) => total + (Number(lead.value) || 0), 0),
    [data],
  );
  // Quadro fixo (Funil em tela larga): resumo mais baixo e "Na mesa" recolhível.
  const compact = tab === "pipeline";
  const chips: FilterChip[] = [
    filters.search ? { key: "search", label: `Busca: ${filters.search}`, onRemove: () => setFilters((f) => ({ ...f, search: "" })) } : null,
    filters.service
      ? { key: "service", label: labelOf("leadService", filters.service), onRemove: () => setFilters((f) => ({ ...f, service: "" })) }
      : null,
    filters.temperature
      ? {
          key: "temperature",
          label: LEAD_TEMPERATURES.find((item) => item.value === filters.temperature)?.label || filters.temperature,
          onRemove: () => setFilters((f) => ({ ...f, temperature: "" })),
        }
      : null,
    filters.label
      ? {
          key: "label",
          label: `Etiqueta: ${labels.find((item) => item._id === filters.label)?.name || "—"}`,
          onRemove: () => setFilters((f) => ({ ...f, label: "" })),
        }
      : null,
    filters.month
      ? {
          key: "month",
          label: MONTH_NAMES[Number(filters.month) - 1]?.replace(/^./, (c) => c.toUpperCase()) || filters.month,
          onRemove: () => setFilters((f) => ({ ...f, month: "" })),
        }
      : null,
    ownerId ? { key: "owner", label: ownerName || "Usuário", onRemove: () => setOwnerId("") } : null,
  ].filter((chip): chip is FilterChip => Boolean(chip));

  const stats: { label: string; value: string; hint?: string; money?: boolean; fill?: number; fillTone?: string; tone?: string }[] = [
    {
      label: "Valor em aberto",
      value: formatCurrencyBRL(metrics.openValue),
      hint: `${openCount} negociaç${openCount === 1 ? "ão aberta" : "ões abertas"}`,
      money: true,
      fill: metrics.total ? openCount / metrics.total : 0,
    },
    {
      label: "Vendas feitas",
      fillTone: "bg-sage",
      value: formatCurrencyBRL(metrics.wonValue),
      hint: `${metrics.wonCount} venda${metrics.wonCount === 1 ? "" : "s"}`,
      money: true,
      fill: metrics.total ? metrics.wonCount / metrics.total : 0,
      tone: "text-sage",
    },
    { label: "Ticket médio", value: formatCurrencyBRL(metrics.averageTicket), money: true },
    {
      label: "Taxa de conversão",
      value: formatPercent(metrics.conversionRate),
      hint: `${metrics.wonCount} de ${metrics.total}`,
      fill: metrics.conversionRate,
    },
    { label: "Negociações no funil", value: String(metrics.total) },
  ];

  const openNew = useCallback(() => {
    setPreset({});
    setModal({ open: true, lead: null });
  }, []);

  // "+ Nova negociação" de uma coluna do funil: o assistente já abre naquela etapa.
  const openNewInStage = useCallback((stageId: string) => {
    setPreset({ stageId });
    setModal({ open: true, lead: null });
  }, []);

  // "Nova negociação" (barra superior, perfis) abre /crm?novo=1[&contato=id][&empresa=id].
  useEffect(() => {
    if (!router.isReady || router.query.novo !== "1") return;
    const { contato, empresa } = router.query;
    setPreset({
      contactId: typeof contato === "string" ? contato : undefined,
      companyId: typeof empresa === "string" ? empresa : undefined,
    });
    setModal({ open: true, lead: null });
    const query = { ...router.query };
    delete query.novo;
    delete query.contato;
    delete query.empresa;
    void router.replace({ pathname: router.pathname, query }, undefined, { shallow: true });
  }, [router]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Criada pelo "Criar" do topo com o CRM aberto: entra no funil sem recarregar.
  useOnCreated<Lead>("lead", (saved) => setData((current) => (current && !current.some((item) => item._id === saved._id) ? [saved, ...current] : current)));

  const replaceLead = (saved: Lead) =>
    setData((current) =>
      (current || []).map((item) => (item._id === saved._id ? { ...item, ...saved, ownerName: item.ownerName, commentsCount: item.commentsCount } : item)),
    );

  async function handleSave(form: LeadFormState) {
    const payload = formToPayload(form);
    if (modal.lead) {
      // Edição que leva para uma etapa de perda: pede o motivo antes de salvar.
      const target = funnels.find((item) => item._id === form.funnelId)?.stages.find((item) => item._id === form.stageId);
      if (target?.kind === "lost" && modal.lead.status !== "lost") {
        const answer = await loss.ask(modal.lead.name);
        if (!answer) return;
        Object.assign(payload, answer);
      }
      replaceLead(await resources.leads.update(modal.lead._id, payload));
    } else {
      const saved = await resources.leads.create(payload);
      setData((current) => [{ ...saved, ownerName: saved.ownerName || user?.name }, ...(current || [])]);
      if (saved.funnelId !== funnel?._id) pickFunnel(saved.funnelId);
    }
    setModal({ open: false, lead: null });
  }

  async function handleDelete(lead: Lead) {
    await resources.leads.remove(lead._id);
    setData((current) => (current || []).filter((item) => item._id !== lead._id));
    setModal({ open: false, lead: null });
  }

  async function quickDelete(lead: Lead) {
    if (!(await confirmDialog({ title: `Excluir a negociação "${lead.name}"?`, message: "Essa ação não pode ser desfeita.", confirmLabel: "Excluir", danger: true }))) return;
    try {
      await handleDelete(lead);
    } catch (err) {
      setNotice(apiError(err, "Não foi possível excluir a negociação."));
    }
  }

  async function moveLead(lead: Lead, stageId: string) {
    const stage = funnel?.stages.find((item) => item._id === stageId);
    // Etapa de perda: o motivo é obrigatório (cancelar deixa a negociação onde estava).
    const answer = stage?.kind === "lost" && lead.status !== "lost" ? await loss.ask(lead.name) : null;
    if (stage?.kind === "lost" && lead.status !== "lost" && !answer) return;
    const previous = data;
    setData((current) =>
      (current || []).map((item) => (item._id === lead._id ? { ...item, stageId, status: stage?.kind || item.status, ...answer } : item)),
    );
    try {
      replaceLead(await resources.leads.update(lead._id, { stageId, ...answer }));
      if (stage?.kind === "won") celebrate(lead);
    } catch (err) {
      setData(previous);
      setNotice(apiError(err, `Não foi possível mover "${lead.name}".`));
    }
  }

  async function moveSubStage(lead: Lead, subStageId: string) {
    const previous = data;
    setData((current) =>
      (current || []).map((item) => (item._id === lead._id ? { ...item, subStageId, subStageEnteredAt: new Date().toISOString() } : item)),
    );
    try {
      replaceLead(await resources.leads.update(lead._id, { subStageId }));
    } catch (err) {
      setData(previous);
      setNotice(apiError(err, `Não foi possível mudar a microetapa de "${lead.name}".`));
    }
  }

  async function markWon(lead: Lead) {
    try {
      const saved = await resources.leads.setStatus(lead._id, "won");
      replaceLead(saved);
      celebrate(saved);
    } catch (err) {
      setNotice(apiError(err, "Não foi possível registrar a venda."));
    }
  }

  // Pulso de comemoração no card; o modal de "Venda registrada" abre logo depois.
  function celebrate(lead: Lead) {
    setCelebrateId(lead._id);
    window.setTimeout(() => setCelebrateId((current) => (current === lead._id ? null : current)), 1000);
    window.setTimeout(() => setWonLead(lead), 650);
  }

  const openLead = (lead: Lead) => void router.push(`/crm/${lead._id}`);

  function renderContent() {
    if (isLoading || !isReady) {
      return (
        <div className="flex gap-2 overflow-hidden sm:gap-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="skeleton h-72 w-[min(260px,82vw)] shrink-0 sm:w-[272px]" />
          ))}
        </div>
      );
    }
    if (error) return <EmptyState title="Não foi possível carregar as negociações" text={error} />;
    if (!funnel) {
      return (
        <EmptyState
          title="Nenhum funil cadastrado"
          text="Crie um funil com as etapas da sua venda para começar."
          action={
            can("configuracoes") ? (
              <Link href="/configuracoes/funis" className="btn-primary">
                Criar funil
              </Link>
            ) : undefined
          }
        />
      );
    }
    if (tab === "pipeline") {
      return (
        <PipelineBoard
          funnel={funnel}
          leads={filtered}
          today={today}
          showOwner={isAdmin}
          onOpen={openLead}
          onEdit={(lead) => setModal({ open: true, lead })}
          onDelete={(lead) => void quickDelete(lead)}
          onMove={(lead, stageId) => void moveLead(lead, stageId)}
          onSubStage={(lead, subStageId) => void moveSubStage(lead, subStageId)}
          onWon={(lead) => void markWon(lead)}
          celebrateId={celebrateId}
          onCreate={openNewInStage}
        />
      );
    }
    if (tab === "reports") return <ReportsView leads={filtered} funnel={funnel} />;
    if (!filtered.length) {
      return (
        <EmptyState
          title={leads.length ? "Nada encontrado" : "Nenhuma negociação neste funil"}
          text={leads.length ? "Nenhuma negociação corresponde aos filtros." : "Cadastre uma negociação para acompanhar do primeiro contato ao fechamento."}
          action={
            <button type="button" className="btn-primary" onClick={openNew}>
              <HiOutlinePlus className="h-4 w-4" /> Nova negociação
            </button>
          }
        />
      );
    }
    return <LeadsTable leads={filtered} funnels={funnels} today={today} showOwner={isAdmin} onOpen={openLead} />;
  }

  return (
    <>
      <Head>
        <title>CRM Comercial | Noma</title>
      </Head>

      <ListHeader
        title="CRM"
        aside={
          <>
          {funnels.length ? (
            <FunnelPicker funnels={funnels} value={funnel?._id || ""} counts={openCounts} canManage={can("configuracoes")} onChange={pickFunnel} />
          ) : null}
          </>
        }
        actions={
          <>
          <div role="tablist" className="seg">
            {TABS.map((item) => (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={item.value === tab}
                onClick={() => setTab(item.value)}
                className="seg-item px-4"
              >
                {item.label}
              </button>
            ))}
          </div>
          <HideValuesToggle />
          {can("configuracoes") ? (
            <Link href="/configuracoes/funis" className="btn-ghost h-9 w-9" aria-label="Gerenciar funis" title="Gerenciar funis">
              <HiOutlineCog6Tooth className="h-5 w-5" />
            </Link>
          ) : null}
          <button type="button" className="btn-secondary border-transparent bg-charcoal/[0.12] hover:bg-charcoal/[0.18]" onClick={openNew}>
            <HiOutlinePlus className="h-4 w-4" />
            {/* No Funil cada coluna já tem o seu "+ Nova negociação": aqui o rótulo encurta para o cabeçalho caber numa linha. */}
            <span className={compact ? "hidden min-[1536px]:inline" : "hidden sm:inline"}>Nova negociação</span>
            <span className={compact ? "min-[1536px]:hidden" : "sm:hidden"}>Nova</span>
          </button>
          </>
        }
        back={{ href: "/", label: "Painel" }}
        mobile={{
          aside: funnels.length ? (
            <FunnelPicker compact funnels={funnels} value={funnel?._id || ""} counts={openCounts} canManage={can("configuracoes")} onChange={pickFunnel} />
          ) : null,
          actions: (
            <>
              <button type="button" className="btn-secondary h-9 w-9 border-transparent bg-charcoal/[0.12] !p-0 hover:bg-charcoal/[0.18]" aria-label="Nova negociação" title="Nova negociação" onClick={openNew}>
                <HiOutlinePlus className="h-5 w-5" />
              </button>
              <button
                type="button"
                className="btn-ghost"
                aria-label="Mais opções"
                aria-haspopup="menu"
                aria-expanded={Boolean(moreAnchor)}
                onClick={(event) => setMoreAnchor(event.currentTarget)}
              >
                <HiOutlineEllipsisHorizontal className="h-5 w-5" />
              </button>
              <Menu
                anchorEl={moreAnchor}
                open={Boolean(moreAnchor)}
                onClose={() => setMoreAnchor(null)}
                anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                transformOrigin={{ vertical: "top", horizontal: "right" }}
              >
                <MenuItem
                  onClick={() => {
                    setValuesHidden(!valuesHidden);
                    setMoreAnchor(null);
                  }}
                >
                  {valuesHidden ? <HiOutlineEye className="mr-2.5 h-4 w-4" /> : <HiOutlineEyeSlash className="mr-2.5 h-4 w-4" />}
                  {valuesHidden ? "Mostrar valores" : "Ocultar valores"}
                </MenuItem>
                {can("configuracoes") ? (
                  <MenuItem component={Link} href="/configuracoes/funis" onClick={() => setMoreAnchor(null)}>
                    <HiOutlineCog6Tooth className="mr-2.5 h-4 w-4" /> Gerenciar funis
                  </MenuItem>
                ) : null}
              </Menu>
            </>
          ),
          below: (
            <div role="tablist" className="seg grid w-full grid-cols-3">
              {TABS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  role="tab"
                  aria-selected={item.value === tab}
                  onClick={() => setTab(item.value)}
                  className="seg-item !py-1 text-center !text-[12.5px]"
                >
                  {item.label}
                </button>
              ))}
            </div>
          ),
        }}
      />

      <FilterBar
        search={{ value: filters.search, onChange: (search) => setFilters({ ...filters, search }), placeholder: "Buscar negociação, contato ou empresa" }}
        // No Funil o total já aparece no resumo e em cada coluna: sem a linha do contador, o quadro ganha altura.
        count={
          compact
            ? undefined
            : filtered.length === leads.length
            ? `${filtered.length} negociaç${filtered.length === 1 ? "ão" : "ões"} neste funil`
            : `${filtered.length} de ${leads.length} negociações neste funil`
        }
        chips={chips}
        mobileSheet
        onClear={() => {
          setFilters((f) => ({ ...EMPTY_LEAD_FILTERS, search: f.search }));
          setOwnerId("");
        }}
      >
        <OptionSelect
          list="leadService"
          noAdd
          value={filters.service}
          onChange={(service) => setFilters({ ...filters, service })}
          emptyLabel="Todos os serviços"
        />
        <Select
          value={filters.temperature}
          onChange={(temperature) => setFilters({ ...filters, temperature })}
          placeholder="Termômetro"
          options={[{ value: "", label: "Todos os termômetros" }, ...LEAD_TEMPERATURES.map((item) => ({ value: item.value, label: item.label }))]}
        />
        {labels.length ? (
          <Select
            value={filters.label}
            onChange={(label) => setFilters({ ...filters, label })}
            placeholder="Etiqueta"
            options={[{ value: "", label: "Todas as etiquetas" }, ...labels.map((item) => ({ value: item._id, label: item.name }))]}
          />
        ) : null}
        <Select
          value={filters.month}
          onChange={(month) => setFilters({ ...filters, month })}
          placeholder="Todos os meses"
          options={[{ value: "", label: "Todos os meses" }, ...MONTH_NAMES.map((name, index) => ({ value: String(index + 1), label: name.charAt(0).toUpperCase() + name.slice(1) }))]}
        />
        {isAdmin ? <OwnerFilter module="crm" value={ownerId} onChange={setOwnerId} /> : null}
      </FilterBar>

      {/* Resumo do funil aberto (com os filtros), em linha como nos modelos: rótulo, número grande e uma barra fina. */}
      {/* Celular: tudo isso fica dentro do "Resumo", fechado por padrão, para o quadro aparecer logo. */}
      <section className="mb-3 sm:hidden" aria-label="Resumo do funil">
        <button
          type="button"
          aria-expanded={summaryOpen}
          aria-controls="crm-mobile-summary"
          onClick={() => setSummaryOpen((open) => !open)}
          className="flex w-full items-center gap-2 rounded-2xl bg-charcoal/[0.05] px-3.5 py-2.5 text-left"
        >
          <span className="label-caps shrink-0">Resumo</span>
          <span className="min-w-0 flex-1 truncate text-[12.5px] text-charcoal/65">
            <strong data-money className="font-semibold text-charcoal">{formatCurrencyBRL(metrics.openValue)}</strong> em aberto ·{" "}
            {filtered.length === leads.length ? `${filtered.length} neste funil` : `${filtered.length} de ${leads.length}`}
          </span>
          <HiChevronDown className={`h-4 w-4 shrink-0 text-charcoal/50 transition ${summaryOpen ? "rotate-180" : ""}`} />
        </button>
        {summaryOpen ? (
          <div id="crm-mobile-summary" className="mt-2 space-y-2">
            <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {stats.map((stat) => (
                <div key={stat.label} className="min-w-[8.5rem] shrink-0 rounded-2xl border border-charcoal/[0.06] bg-charcoal/[0.04] px-3 py-2">
                  <p data-money={stat.money || undefined} className={`truncate text-[15px] font-semibold tabular-nums text-charcoal ${stat.tone || ""}`}>
                    {stat.value}
                  </p>
                  <p className="truncate text-[11px] text-charcoal/55">{stat.label}</p>
                  {stat.hint ? <p className="truncate text-[10.5px] text-charcoal/40">{stat.hint}</p> : null}
                </div>
              ))}
            </div>
            {data && funnels.length ? (
              <OnTableSummary
                leads={data}
                funnels={funnels}
                currentFunnelId={funnel?._id}
                ownerName={ownerId ? ownerName : ""}
                onPickFunnel={pickFunnel}
                className="mb-0"
              />
            ) : null}
          </div>
        ) : null}
      </section>

      <section
        className={`noma-stagger mb-6 grid grid-cols-2 max-sm:hidden gap-x-6 gap-y-5 border-b border-charcoal/[0.07] pb-6 min-[701px]:gap-x-4 lg:gap-x-6 ${
          compact ? "min-[701px]:mb-4 min-[701px]:grid-cols-6 min-[701px]:pb-4 [@media(min-width:701px)_and_(max-height:800px)]:mb-3 [@media(min-width:701px)_and_(max-height:800px)]:pb-3" : "min-[701px]:grid-cols-5"
        }`}
      >
        {stats.map((stat) => (
          <div key={stat.label} className="min-w-0 max-sm:last:col-span-2">
            <p className="stat-label truncate">{stat.label}</p>
            <p
              data-money={stat.money || undefined}
              className={`stat-number mt-1 truncate !text-[22px] sm:!text-[26px] ${compact ? "min-[701px]:!text-[20px] lg:!text-[22px] [@media(min-width:701px)_and_(max-height:800px)]:mt-0.5 [@media(min-width:701px)_and_(max-height:800px)]:!text-[18px]" : ""} ${stat.tone || ""}`}
            >
              <AnimatedValue value={stat.value} />
            </p>
            <p className={`mt-0.5 h-4 truncate text-[12px] text-charcoal/55 ${compact ? "[@media(min-width:701px)_and_(max-height:800px)]:hidden" : ""}`}>{stat.hint || ""}</p>
            {/* Janela baixa no Funil: só rótulo e número, para sobrar altura para o quadro. */}
            <div className={`mt-2.5 h-[3px] overflow-hidden rounded-full bg-charcoal/[0.1] ${compact ? "min-[701px]:mt-2 [@media(min-width:701px)_and_(max-height:800px)]:hidden" : ""}`} aria-hidden>
              {stat.fill ? (
                <div className={`h-full rounded-full ${stat.fillTone || "bg-charcoal/45"}`} style={{ width: `${Math.min(100, Math.max(2, (stat.fill || 0) * 100))}%` }} />
              ) : null}
            </div>
          </div>
        ))}
        {compact && data && funnels.length ? (
          <button
            type="button"
            aria-expanded={onTableOpen}
            aria-controls="crm-on-table"
            onClick={toggleOnTable}
            className="hidden min-w-0 flex-col items-start rounded-2xl text-left transition hover:opacity-80 min-[701px]:flex"
          >
            <span className="stat-label flex w-full items-center gap-1 truncate !text-tan">
              Na mesa <HiChevronDown className={`h-3.5 w-3.5 shrink-0 transition ${onTableOpen ? "rotate-180" : ""}`} />
            </span>
            <span data-money className="stat-number mt-1 block w-full truncate !text-[20px] text-tan lg:!text-[22px] [@media(min-width:701px)_and_(max-height:800px)]:mt-0.5 [@media(min-width:701px)_and_(max-height:800px)]:!text-[18px]">
              <AnimatedValue value={formatCurrencyBRL(onTableTotal)} />
            </span>
            <span className="mt-0.5 h-4 w-full truncate text-[12px] text-charcoal/55 [@media(min-width:701px)_and_(max-height:800px)]:hidden">todos os funis</span>
          </button>
        ) : null}
      </section>

      {/* "Na mesa" soma todos os funis; o resumo acima é só do funil aberto, com os filtros. */}
      {/* No Funil em tela larga fica recolhido (abre pelo "Na mesa" do resumo) para o quadro ganhar altura. */}
      {data && funnels.length ? (
        <div id="crm-on-table" className={`max-sm:hidden ${compact && !onTableOpen ? "min-[701px]:hidden" : ""}`}>
          <OnTableSummary leads={data} funnels={funnels} currentFunnelId={funnel?._id} ownerName={ownerId ? ownerName : ""} onPickFunnel={pickFunnel} />
        </div>
      ) : null}

      {notice ? (
        <div role="alert" className="mb-4 rounded-lg border border-burgundy/20 bg-burgundy/[0.06] px-4 py-3 text-sm font-medium text-burgundy">
          {notice}
        </div>
      ) : null}

      {renderContent()}

      <LeadModal
        open={modal.open}
        lead={modal.lead}
        funnelId={funnel?._id}
        preset={preset}
        onClose={() => setModal({ open: false, lead: null })}
        onSave={handleSave}
        onDelete={handleDelete}
      />
      <WonNotice lead={wonLead} onClose={() => setWonLead(null)} onLeadSaved={replaceLead} />
      {loss.dialog}
    </>
  );
}
