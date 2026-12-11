import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect, useMemo, useState } from "react";
import {
  HiArrowTrendingDown,
  HiArrowTrendingUp,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineClock,
  HiOutlineDocumentArrowUp,
  HiOutlineLink,
  HiOutlinePlus,
  HiOutlineScale,
} from "react-icons/hi2";
import ClientRankingCard from "@/components/finance/ClientRankingCard";
import ContaAzulModal from "@/components/finance/ContaAzulModal";
import DeleteEntryModal from "@/components/finance/DeleteEntryModal";
import DistributionView from "@/components/finance/DistributionView";
import EntryList from "@/components/finance/EntryList";
import EntryModal, { useCategoryDefaults } from "@/components/finance/EntryModal";
import GoalCard from "@/components/finance/GoalCard";
import GoalModal from "@/components/finance/GoalModal";
import HealthCard from "@/components/finance/HealthCard";
import ImportModal from "@/components/finance/ImportModal";
import StatCard from "@/components/finance/StatCard";
import YearSheet from "@/components/finance/YearSheet";
import YearView from "@/components/finance/YearView";
import OptionSelect from "@/components/options/OptionSelect";
import OwnerFilter from "@/components/tools/OwnerFilter";
import FilterBar, { type FilterChip } from "@/components/ui/FilterBar";
import ListHeader from "@/components/ui/ListHeader";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { buildMonthInsights } from "@/lib/finance/insights";
import {
  clientRanking,
  computeMonthTotals,
  ENTRY_FILTERS,
  filterEntries,
  percentOf,
  type EntryFilter,
} from "@/lib/finance/metrics";
import { duplicateEntryForm, entryFromLead, formToEntryPayload, monthLabel, shiftMonth, type EntryForm } from "@/lib/finance/model";
import { resources } from "@/lib/resources";
import type { FinanceEntry, TransactionType } from "@/types";
import { currentMonthISO, formatCurrencyBRL, todayISO } from "@/utils/format";

type View = "month" | "year" | "sheet" | "distribution";

function apiError(err: unknown, fallback: string) {
  return (err as { response?: { data?: { error?: string } } }).response?.data?.error || fallback;
}

export default function FinancePage() {
  const router = useRouter();
  const { user } = useAuth();
  const { seesAll } = useAuth();
  const isAdmin = seesAll("financeiro");
  const defaults = useCategoryDefaults();
  const { optionsOf } = useWorkspace();
  const [view, setView] = useState<View>("month");
  const [month, setMonth] = useState(currentMonthISO);
  const [year, setYear] = useState(() => currentMonthISO().slice(0, 4));
  const [ownerId, setOwnerId] = useState("");
  /** Caixa aberto ("" = todos os caixas somados). */
  const [cashbox, setCashbox] = useState("");
  const cashboxes = optionsOf("financeCashbox");
  const [filter, setFilter] = useState<EntryFilter>("all");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [sheetVersion, setSheetVersion] = useState(0);
  const [entryModal, setEntryModal] = useState<{
    open: boolean;
    type: TransactionType;
    entry: FinanceEntry | null;
    preset?: EntryForm | null;
    duplicateOf?: FinanceEntry | null;
  }>({
    open: false,
    type: "income",
    entry: null,
  });
  const [deleting, setDeleting] = useState<FinanceEntry | null>(null);
  /** Entrada recebida que vai ser distribuída nas caixas. */
  const [distributing, setDistributing] = useState<FinanceEntry | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  /** Importador aberto no modo "planilha da Conta Azul". */
  const [importSource, setImportSource] = useState<"generic" | "contaazul">("generic");
  const [contaAzulOpen, setContaAzulOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const today = todayISO();

  const monthData = useAsyncData(
    () => (view === "month" ? resources.finance.entries(month, { ownerId, cashbox }) : Promise.resolve(null)),
    [view, month, ownerId, cashbox],
  );
  const yearData = useAsyncData(
    () => (view === "year" ? resources.finance.summary(year, { ownerId, cashbox }) : Promise.resolve(null)),
    [view, year, ownerId, cashbox],
  );

  const entries = useMemo(() => monthData.data?.entries || [], [monthData.data]);
  const goal = monthData.data?.goal || 0;
  const totals = useMemo(() => computeMonthTotals(entries), [entries]);
  const insights = useMemo(() => buildMonthInsights(totals, goal), [totals, goal]);
  const ranking = useMemo(() => clientRanking(entries), [entries]);
  // Filtro por categoria e busca somam-se ao filtro de tipo/situação.
  const narrowed = useMemo(() => {
    const term = search.trim().toLowerCase();
    return entries.filter(
      (entry) =>
        (!category || entry.category === category) &&
        (!term || `${entry.description} ${entry.client}`.toLowerCase().includes(term)),
    );
  }, [entries, category, search]);
  const visible = useMemo(() => filterEntries(narrowed, filter), [narrowed, filter]);
  const counts = useMemo(
    () =>
      Object.fromEntries(ENTRY_FILTERS.map((item) => [item.value, filterEntries(narrowed, item.value).length])) as Record<
        EntryFilter,
        number
      >,
    [narrowed],
  );

  const chips: FilterChip[] = [
    search ? { key: "search", label: `Busca: ${search}`, onRemove: () => setSearch("") } : null,
    category ? { key: "category", label: category, onRemove: () => setCategory("") } : null,
  ].filter((chip): chip is FilterChip => Boolean(chip));

  // Admin vendo outro usuário: a meta exibida é a dele e não pode ser alterada aqui.
  const canEditGoal = !ownerId || ownerId === user?._id;
  const monthLoading = monthData.isLoading;

  function openNew(type: TransactionType) {
    setEntryModal({ open: true, type, entry: null });
  }

  // Botão "Criar" do topo: /financeiro?novo=entrada ou ?novo=despesa.
  useEffect(() => {
    const novo = router.query.novo;
    if (!router.isReady || typeof novo !== "string") return;
    openNew(novo === "despesa" ? "expense" : "income");
    void router.replace({ pathname: router.pathname }, undefined, { shallow: true });
    // Só reage à chegada do parâmetro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.novo]);

  // "Lançar no financeiro" a partir de uma venda feita no CRM: /financeiro?negociacao=<id>.
  useEffect(() => {
    const leadId = router.query.negociacao;
    if (!router.isReady || typeof leadId !== "string") return;
    void resources.leads
      .get(leadId)
      .then((lead) => setEntryModal({ open: true, type: "income", entry: null, preset: entryFromLead(lead, month, defaults) }))
      .catch(() => setNotice("Não foi possível carregar a negociação."));
    void router.replace({ pathname: router.pathname }, undefined, { shallow: true });
    // Só reage à chegada do parâmetro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.negociacao]);

  // Volta da autorização da Conta Azul: /financeiro?contaazul=conectado|erro|cancelado.
  useEffect(() => {
    if (!router.isReady) return;
    const result = router.query.contaazul;
    if (typeof result !== "string") return;
    setNotice(
      result === "conectado"
        ? "Conta Azul conectada. A primeira sincronização já foi feita."
        : result === "cancelado"
          ? "Conexão com a Conta Azul cancelada."
          : "Não foi possível conectar a Conta Azul. Tente de novo.",
    );
    setContaAzulOpen(true);
    if (result === "conectado") void monthData.reload();
    void router.replace({ pathname: router.pathname }, undefined, { shallow: true });
    // Só reage à chegada do parâmetro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.contaazul]);

  function openImport(source: "generic" | "contaazul" = "generic") {
    setImportSource(source);
    setContaAzulOpen(false);
    setImportOpen(true);
  }

  function openEdit(entry: FinanceEntry) {
    setEntryModal({ open: true, type: entry.type, entry });
  }

  /** Duplicar: abre um lançamento novo, pré-preenchido com os dados deste (editável antes de salvar). */
  function openDuplicate(entry: FinanceEntry) {
    setEntryModal({ open: true, type: entry.type, entry: null, preset: duplicateEntryForm(entry), duplicateOf: entry });
  }

  function closeEntryModal() {
    setEntryModal((current) => ({ ...current, open: false }));
  }

  async function handleSaveEntry(form: EntryForm) {
    const payload = formToEntryPayload(form);
    if (entryModal.entry) {
      await resources.finance.updateEntry(entryModal.entry._id, payload);
    } else {
      await resources.finance.createEntry(payload);
    }
    closeEntryModal();
    const savedMonth = form.date.slice(0, 7);
    if (payload.cardPlan?.receive === "anticipation") {
      setNotice(`Venda antecipada lançada em ${monthLabel(savedMonth)} (cliente em ${payload.cardPlan.installments}x).`);
    } else if (payload.installments && payload.installments > 1) {
      const last = payload.schedule?.length ? payload.schedule[payload.schedule.length - 1].date.slice(0, 7) : shiftMonth(savedMonth, payload.installments - 1);
      setNotice(`${payload.installments} parcelas lançadas, de ${monthLabel(savedMonth)} a ${monthLabel(last)}.`);
    } else if (entryModal.duplicateOf) {
      setNotice(`Lançamento duplicado${savedMonth !== month ? ` em ${monthLabel(savedMonth)}` : ""}.`);
    } else if (view === "month" && savedMonth !== month) {
      setNotice(`Movimentação salva em ${monthLabel(savedMonth)}.`);
    }
    setSheetVersion((current) => current + 1);
    if (view === "month") await monthData.reload();
  }

  async function handleSettle(entry: FinanceEntry) {
    const status = entry.type === "income" ? "received" : "paid";
    setBusyId(entry._id);
    try {
      // O servidor grava a data do recebimento e os juros/multa por atraso.
      const saved = await resources.finance.updateEntry(entry._id, { status });
      monthData.setData((current) =>
        current
          ? {
              ...current,
              entries: current.entries.map((item) =>
                item._id === entry._id ? { ...item, ...saved, projectedLateCharge: undefined } : item,
              ),
            }
          : current,
      );
    } catch (err) {
      setNotice(apiError(err, "Não foi possível atualizar a movimentação."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(entry: FinanceEntry, scope?: "series" | "installments") {
    await resources.finance.removeEntry(entry._id, scope);
    setDeleting(null);
    setSheetVersion((current) => current + 1);
    monthData.setData((current) =>
      current ? { ...current, entries: current.entries.filter((item) => item._id !== entry._id) } : current,
    );
  }

  async function handleSaveGoal(value: number) {
    await resources.finance.setGoal(month, value, cashbox);
    monthData.setData((current) => (current ? { ...current, goal: value } : current));
    setGoalOpen(false);
  }

  function switchView(next: View) {
    if (next !== "month" && view === "month") setYear(month.slice(0, 4));
    setView(next);
  }

  function openMonth(target: string) {
    setMonth(target);
    setView("month");
  }

  // Mostra a categoria filtrada só no seletor do tipo a que ela pertence.
  function categoryInList(type: TransactionType) {
    if (!category) return "";
    return optionsOf(type === "income" ? "incomeCategory" : "expenseCategory").some((item) => item.value === category) ? category : "";
  }

  const pendingText =
    totals.pendingCount === 0
      ? "Nenhum recebimento pendente."
      : `${totals.pendingCount} ${totals.pendingCount === 1 ? "recebimento pendente" : "recebimentos pendentes"}${
          totals.pendingLate > 0 ? `, com ${formatCurrencyBRL(totals.pendingLate)} de juros/multa se receber hoje` : ""
        }.`;

  const navLabel = view === "month" ? monthLabel(month) : year;

  function step(delta: number) {
    if (view === "month") setMonth((current) => shiftMonth(current, delta));
    else setYear((current) => String(Number(current) + delta));
  }

  return (
    <>
      <Head>
        <title>Financeiro | Noma</title>
      </Head>

      <ListHeader
        title="Financeiro"
        description="O que entrou, o que saiu e o que ainda falta receber."
        mobile={{
          actions: (
            <>
              <button type="button" className="btn-ghost" aria-label="Conta Azul" title="Conta Azul" onClick={() => setContaAzulOpen(true)}>
                <HiOutlineLink className="h-5 w-5" />
              </button>
              <button type="button" className="btn-ghost" aria-label="Importar planilha" title="Importar planilha" onClick={() => openImport()}>
                <HiOutlineDocumentArrowUp className="h-5 w-5" />
              </button>
            </>
          ),
          below: (
            <div className="flex gap-2">
              <button type="button" className="btn-primary flex-1" onClick={() => openNew("income")}>
                <HiOutlinePlus className="h-4 w-4" /> Entrada
              </button>
              <button type="button" className="btn-secondary flex-1" onClick={() => openNew("expense")}>
                <HiOutlinePlus className="h-4 w-4" /> Despesa
              </button>
            </div>
          ),
        }}
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => setContaAzulOpen(true)}>
              <HiOutlineLink className="h-4 w-4" /> Conta Azul
            </button>
            <button type="button" className="btn-secondary" onClick={() => openImport()}>
              <HiOutlineDocumentArrowUp className="h-4 w-4" /> Importar planilha
            </button>
            <button type="button" className="btn-secondary" onClick={() => openNew("expense")}>
              <HiOutlinePlus className="h-4 w-4" /> Despesa
            </button>
            <button type="button" className="btn-primary" onClick={() => openNew("income")}>
              <HiOutlinePlus className="h-4 w-4" /> Entrada
            </button>
          </>
        }
      />

      {cashboxes.length > 1 ? (
        <div role="tablist" aria-label="Caixa" className="mb-4 flex flex-wrap items-center gap-2">
          {[{ value: "", label: "Todos os caixas" }, ...cashboxes.map((item) => ({ value: item.value, label: `Caixa ${item.label}` }))].map(
            (item) => (
              <button
                key={item.value || "all"}
                type="button"
                role="tab"
                aria-selected={cashbox === item.value}
                onClick={() => setCashbox(item.value)}
                className={`rounded-full border px-3 py-1 text-[12.5px] font-semibold transition ${
                  cashbox === item.value
                    ? "border-charcoal bg-charcoal text-surface"
                    : "border-charcoal/10 bg-surface text-charcoal/60 hover:border-charcoal/25 hover:text-charcoal"
                }`}
              >
                {item.label}
              </button>
            ),
          )}
        </div>
      ) : null}

      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-1">
          <button type="button" className="btn-ghost shrink-0" aria-label="Anterior" onClick={() => step(-1)}>
            <HiOutlineChevronLeft className="h-5 w-5" />
          </button>
          <span className="min-w-0 flex-1 truncate text-center text-[15px] font-semibold capitalize text-charcoal sm:min-w-[150px] sm:flex-none">{navLabel}</span>
          <button type="button" className="btn-ghost shrink-0" aria-label="Próximo" onClick={() => step(1)}>
            <HiOutlineChevronRight className="h-5 w-5" />
          </button>
          {view === "month" && month !== currentMonthISO() ? (
            <button type="button" className="ml-1 text-xs font-semibold text-tan hover:underline" onClick={() => setMonth(currentMonthISO())}>
              Mês atual
            </button>
          ) : null}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div
            role="tablist"
            className="-mx-1 max-w-full self-stretch overflow-x-auto px-1 [scrollbar-width:thin] sm:mx-0 sm:self-start sm:px-0"
          >
            <div className="inline-flex min-w-max gap-0.5 rounded-lg bg-beige p-0.5">
              {(
                [
                  { value: "month", label: "Mês", full: "Visão do mês" },
                  { value: "year", label: "Ano", full: "Visão do ano" },
                  { value: "sheet", label: "Planilha", full: "Planilha" },
                  { value: "distribution", label: "Distribuição", full: "Distribuição" },
                ] as { value: View; label: string; full: string }[]
              ).map((item) => (
                <button
                  key={item.value}
                  type="button"
                  role="tab"
                  aria-selected={view === item.value}
                  aria-label={item.full}
                  onClick={() => switchView(item.value)}
                  className={`shrink-0 rounded-md px-2.5 py-1.5 text-[13px] font-semibold transition sm:px-3 ${
                    view === item.value ? "bg-surface text-charcoal shadow-soft" : "text-charcoal/55 hover:text-charcoal"
                  }`}
                >
                  <span className="sm:hidden">{item.label}</span>
                  <span className="hidden sm:inline">{item.full}</span>
                </button>
              ))}
            </div>
          </div>
          <OwnerFilter module="financeiro" value={ownerId} onChange={setOwnerId} />
        </div>
      </div>

      {notice ? (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-tan/20 bg-tan/[0.06] px-4 py-3 text-sm font-medium text-charcoal">
          <span>{notice}</span>
          <button type="button" className="text-xs font-semibold text-tan" onClick={() => setNotice("")}>
            Fechar
          </button>
        </div>
      ) : null}

      {view === "distribution" ? (
        <DistributionView
          year={year}
          ownerId={ownerId}
          cashbox={cashbox}
          pending={distributing}
          onPendingDone={() => setDistributing(null)}
        />
      ) : view === "sheet" ? (
        <YearSheet
          year={year}
          ownerId={ownerId}
          cashbox={cashbox}
          version={sheetVersion}
          onEdit={openEdit}
          onImport={() => openImport()}
        />
      ) : view === "year" ? (
        <YearView
          year={year}
          months={yearData.data?.months || []}
          isLoading={yearData.isLoading}
          error={yearData.error}
          onOpenMonth={openMonth}
        />
      ) : (
        <>
          <section className="noma-stagger mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Entradas recebidas"
              value={formatCurrencyBRL(totals.received)}
              text="Valores que já entraram no caixa."
              tone="sage"
              icon={<HiArrowTrendingUp className="h-4 w-4" />}
              loading={monthLoading}
            />
            <StatCard
              label="Despesas pagas"
              value={formatCurrencyBRL(totals.paid)}
              text={
                totals.received > 0
                  ? `As despesas representam ${percentOf(totals.paid, totals.received)}% do valor recebido.${
                      totals.paidInterest > 0 ? ` Inclui ${formatCurrencyBRL(totals.paidInterest)} de juros.` : ""
                    }`
                  : "Nenhum valor recebido para comparar ainda."
              }
              tone="burgundy"
              icon={<HiArrowTrendingDown className="h-4 w-4" />}
              loading={monthLoading}
            />
            <StatCard
              label="Resultado do mês"
              value={formatCurrencyBRL(totals.result)}
              text={
                totals.received > 0
                  ? `Você ficou com ${percentOf(totals.result, totals.received)}% do valor recebido.`
                  : "Recebido menos despesas pagas."
              }
              tone={totals.result < 0 ? "burgundy" : "default"}
              icon={<HiOutlineScale className="h-4 w-4" />}
              loading={monthLoading}
            />
            <StatCard
              label="A receber"
              value={formatCurrencyBRL(totals.pending)}
              text={pendingText}
              tone="gold"
              icon={<HiOutlineClock className="h-4 w-4" />}
              loading={monthLoading}
            />
          </section>

          {monthData.error ? (
            <div className="mb-4 rounded-lg border border-burgundy/20 bg-burgundy/[0.06] px-4 py-3 text-sm font-medium text-burgundy">
              {monthData.error}
            </div>
          ) : null}

          {/* O total de movimentações já aparece nas abas da lista; no celular os filtros ficam numa folha. */}
          <FilterBar
            search={{ value: search, onChange: setSearch, placeholder: "Buscar movimentação" }}
            chips={chips}
            mobileSheet
          >
            <OptionSelect list="incomeCategory" noAdd value={categoryInList("income")} onChange={setCategory} emptyLabel="Todas as receitas" />
            <OptionSelect list="expenseCategory" noAdd value={categoryInList("expense")} onChange={setCategory} emptyLabel="Todas as despesas" />
          </FilterBar>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            <EntryList
              entries={visible}
              counts={counts}
              filter={filter}
              onFilterChange={setFilter}
              today={today}
              isLoading={monthLoading}
              showOwner={isAdmin}
              showCashbox={!cashbox && cashboxes.length > 1}
              busyId={busyId}
              onSettle={handleSettle}
              onEdit={openEdit}
              onDuplicate={openDuplicate}
              onDelete={setDeleting}
              onDistribute={(entry) => {
                setYear(entry.date.slice(0, 4));
                setDistributing(entry);
                setView("distribution");
              }}
            />
            <aside className="grid gap-6 self-start lg:sticky lg:top-20">
              <GoalCard goal={goal} received={totals.received} canEdit={canEditGoal} onEdit={() => setGoalOpen(true)} />
              <HealthCard insights={insights} isLoading={monthLoading} />
              <ClientRankingCard rows={ranking} />
            </aside>
          </div>
        </>
      )}

      <EntryModal
        open={entryModal.open}
        month={month}
        initialType={entryModal.type}
        entry={entryModal.entry}
        preset={entryModal.preset}
        cashbox={cashbox}
        duplicateOf={entryModal.duplicateOf}
        onClose={closeEntryModal}
        onSave={handleSaveEntry}
        onDuplicate={openDuplicate}
      />
      <ContaAzulModal
        open={contaAzulOpen}
        onClose={() => setContaAzulOpen(false)}
        onImportSheet={() => openImport("contaazul")}
        onSynced={() => {
          setSheetVersion((current) => current + 1);
          if (view === "month") void monthData.reload();
          if (view === "year") void yearData.reload();
        }}
      />
      <ImportModal
        open={importOpen}
        cashbox={cashbox}
        source={importSource}
        onClose={() => setImportOpen(false)}
        onChanged={() => {
          setSheetVersion((current) => current + 1);
          if (view === "month") void monthData.reload();
          if (view === "year") void yearData.reload();
        }}
      />
      <DeleteEntryModal entry={deleting} onClose={() => setDeleting(null)} onConfirm={handleDelete} />
      <GoalModal
        open={goalOpen}
        label={`${monthLabel(month)}${cashbox ? ` · Caixa ${cashbox}` : ""}`}
        goal={goal}
        onClose={() => setGoalOpen(false)}
        onSave={handleSaveGoal}
      />
    </>
  );
}
