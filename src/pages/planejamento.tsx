import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect, useMemo, useState } from "react";
import { HiOutlineCheckCircle, HiOutlineExclamationTriangle } from "react-icons/hi2";
import ActualTab, { pendingMonth } from "@/components/planning/ActualTab";
import CollaboratorsTab from "@/components/planning/CollaboratorsTab";
import ComparisonTab from "@/components/planning/ComparisonTab";
import DashboardTab from "@/components/planning/DashboardTab";
import OkrsTab from "@/components/planning/OkrsTab";
import ProjectedTab from "@/components/planning/ProjectedTab";
import ProjectionTab from "@/components/planning/ProjectionTab";
import SetupWizard from "@/components/planning/SetupWizard";
import SummaryCard from "@/components/planning/SummaryCard";
import { TABS, type TabKey, type TabProps } from "@/components/planning/types";
import { PLAN_STYLE, Pills } from "@/components/planning/ui";
import { confirmDialog } from "@/components/ui/DialogHost";
import ListHeader from "@/components/ui/ListHeader";
import { MONTH_LABELS, MONTH_NAMES, SCENARIOS, SCENARIO_LABELS, defaultRefMonth } from "@/lib/planning/calc";
import { apiErrorMessage, planningApi } from "@/lib/planning/api";
import { usePlan, usePlanResults, type SaveState } from "@/lib/planning/usePlan";

function SaveIndicator({ state, savedAt }: { state: SaveState; savedAt: Date | null }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(id);
  }, []);
  if (state === "error")
    return (
      <span role="status" className="inline-flex items-center gap-1 text-[12.5px] font-medium text-burgundy">
        <HiOutlineExclamationTriangle className="h-4 w-4" /> Não salvou
      </span>
    );
  if (state === "pending" || state === "saving")
    return (
      <span role="status" className="text-[12.5px] text-charcoal/55">
        Salvando…
      </span>
    );
  if (!savedAt) return null;
  const seconds = (Date.now() - savedAt.getTime()) / 1000;
  const when = seconds < 60 ? "agora" : seconds < 3600 ? `há ${Math.round(seconds / 60)} min` : savedAt.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  return (
    <span role="status" className="inline-flex items-center gap-1 text-[12.5px] text-charcoal/55">
      <HiOutlineCheckCircle className="h-4 w-4 text-sage" /> Salvo {when}
    </span>
  );
}

const isTab = (value: unknown): value is TabKey => TABS.some((tab) => tab.key === value);

export default function PlanningPage() {
  const router = useRouter();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState<number | null>(null);
  const [knownYears, setKnownYears] = useState<number[] | null>(null);

  // Ano inicial: ?ano= ou o planejamento mais relevante (ano seguinte em dezembro, senão o atual, senão o último).
  useEffect(() => {
    if (!router.isReady || year !== null) return;
    const fromQuery = Number(router.query.ano);
    planningApi
      .list()
      .then((list) => {
        const years = list.map((item) => item.year);
        setKnownYears(years);
        if (fromQuery >= 2000 && fromQuery <= 2100) return setYear(fromQuery);
        const preferNext = new Date().getMonth() === 11;
        const choice = preferNext && years.includes(thisYear + 1) ? thisYear + 1 : years.includes(thisYear) ? thisYear : years[0] ?? (preferNext ? thisYear + 1 : thisYear);
        setYear(choice);
      })
      .catch(() => setYear(fromQuery || thisYear));
  }, [router.isReady, router.query.ano, year, thisYear]);

  return year === null ? (
    <div className="space-y-3">
      <div className="skeleton h-10 w-60" />
      <div className="skeleton h-40" />
    </div>
  ) : (
    <PlanningYear year={year} setYear={setYear} knownYears={knownYears} />
  );
}

function PlanningYear({ year, setYear, knownYears }: { year: number; setYear: (year: number) => void; knownYears: number[] | null }) {
  const router = useRouter();
  const plan = usePlan(year);
  const { inputs } = plan;
  const [refMonth, setRefMonthState] = useState<number | undefined>(undefined);
  const [wizard, setWizard] = useState(false);
  const [creating, setCreating] = useState<"" | "blank" | "previous">("");
  const [actualMonth, setActualMonth] = useState<number | undefined>(undefined);
  const results = usePlanResults(inputs, refMonth);
  const queryTab = router.query.aba;
  const tab: TabKey = isTab(queryTab) ? queryTab : "dashboard";

  useEffect(() => setRefMonthState(undefined), [year]);
  // Mês de referência padrão = último mês fechado.
  useEffect(() => {
    if (inputs && refMonth === undefined) setRefMonthState(defaultRefMonth(inputs));
  }, [inputs, refMonth]);
  useEffect(() => {
    if (inputs && !inputs.setupDone) setWizard(true);
  }, [inputs]);

  const years = useMemo(() => {
    const set = new Set<number>([...(plan.years.map((item) => item.year) || []), ...(knownYears || []), thisYearOf(), thisYearOf() + 1, year]);
    return [...set].sort((a, b) => b - a);
  }, [plan.years, knownYears, year]);
  const hasPrevious = plan.years.some((item) => item.year < year) || (knownYears || []).some((item) => item < year);

  const goTo = (next: TabKey, anchor?: string) => {
    void router.replace({ pathname: "/planejamento", query: { ano: year, aba: next }, hash: anchor || undefined }, undefined, { shallow: true, scroll: !anchor });
  };
  const chooseYear = (next: number) => {
    void plan.flush();
    setYear(next);
    void router.replace({ pathname: "/planejamento", query: { ano: next, aba: tab } }, undefined, { shallow: true });
  };

  const create = async (from: "blank" | "previous") => {
    setCreating(from);
    try {
      const data = await plan.create(from);
      if (from === "blank") setWizard(true);
      else if (!data.inputs.setupDone) setWizard(true);
      goTo("dashboard");
    } catch (error) {
      plan.setError(apiErrorMessage(error, "Não foi possível criar o planejamento."));
    } finally {
      setCreating("");
    }
  };

  const closeMonth = () => {
    if (!results) return;
    setActualMonth(pendingMonth(results.launched, year));
    goTo("realizado");
  };

  const props: TabProps | null =
    inputs && results
      ? { year, inputs, results, update: plan.update, refMonth: results.refMonth, setRefMonth: setRefMonthState, goTo }
      : null;

  return (
    <div className="plan-root">
      <Head>
        <title>Planejamento Estratégico · Noma</title>
      </Head>
      <style>{PLAN_STYLE}</style>
      <ListHeader
        title="Planejamento"
        description="Planeje o ano, lance o realizado de cada mês e veja se está no alvo."
        actions={plan.exists ? <SaveIndicator state={plan.saveState} savedAt={plan.savedAt} /> : undefined}
      />

      <div className="mb-3 flex flex-wrap items-end gap-x-4 gap-y-3">
        <label className="block text-[12px] font-medium text-charcoal/60">
          Ano
          <select className="input-search mt-1 block h-11 w-[120px]" value={year} onChange={(event) => chooseYear(Number(event.target.value))}>
            {years.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        {inputs ? (
          <>
            <div>
              <span className="mb-1 block text-[12px] font-medium text-charcoal/60">Cenário</span>
              <Pills label="Cenário" value={inputs.scenario} onChange={(scenario) => plan.update((current) => ({ ...current, scenario }))} options={SCENARIOS.map((value) => ({ value, label: SCENARIO_LABELS[value] }))} />
            </div>
            <label className="block text-[12px] font-medium text-charcoal/60">
              Mês de referência
              <select className="input-search mt-1 block h-11 w-[150px]" value={results?.refMonth || 1} onChange={(event) => setRefMonthState(Number(event.target.value))}>
                {MONTH_LABELS.map((label, index) => (
                  <option key={label} value={index + 1}>
                    {MONTH_NAMES[index]}
                    {results?.launched[index] ? " · fechado" : ""}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="btn-secondary min-h-[44px]" onClick={closeMonth}>
              Fechar o mês
            </button>
          </>
        ) : null}
      </div>

      {plan.error ? (
        <div role="alert" className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-burgundy/10 px-4 py-3 text-[13px] text-burgundy">
          <span>{plan.error}</span>
          <button type="button" className="font-semibold" onClick={() => plan.setError("")}>
            Fechar
          </button>
        </div>
      ) : null}

      {plan.loading ? (
        <div className="space-y-3">
          <div className="skeleton h-12" />
          <div className="skeleton h-48" />
        </div>
      ) : !plan.exists ? (
        <section className="card mx-auto max-w-xl p-6 text-center">
          <p className="text-[17px] font-semibold text-charcoal">Ainda não há planejamento para {year}</p>
          <p className="mt-1 text-[13.5px] text-charcoal/60">
            Comece pelo passo a passo (5 telas curtas) ou copie custos, equipe e metas do ano anterior.
          </p>
          <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
            <button type="button" className="btn-primary min-h-[48px]" disabled={!!creating} onClick={() => create("blank")}>
              {creating === "blank" ? "Criando…" : `Criar planejamento de ${year}`}
            </button>
            {hasPrevious ? (
              <button type="button" className="btn-secondary min-h-[48px]" disabled={!!creating} onClick={() => create("previous")}>
                {creating === "previous" ? "Copiando…" : "Copiar do ano anterior"}
              </button>
            ) : null}
          </div>
        </section>
      ) : props ? (
        <>
          <nav aria-label="Abas do planejamento" className="plan-scroll -mx-1 mb-3 overflow-x-auto px-1">
            <div className="seg plan-scroll" role="tablist">
              {TABS.map((item) => (
                <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} className="seg-item min-h-[40px]" onClick={() => goTo(item.key)}>
                  {item.label}
                </button>
              ))}
            </div>
          </nav>
          <SummaryCard results={props.results} />
          {tab === "projecao" ? <ProjectionTab {...props} /> : null}
          {tab === "dashboard" ? <DashboardTab {...props} /> : null}
          {tab === "projetado" ? <ProjectedTab {...props} /> : null}
          {tab === "realizado" ? <ActualTab {...props} initialMonth={actualMonth} /> : null}
          {tab === "comparacao" ? <ComparisonTab {...props} /> : null}
          {tab === "okrs" ? <OkrsTab {...props} /> : null}
          {tab === "colaboradores" ? <CollaboratorsTab {...props} /> : null}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-charcoal/[0.06] pt-4 text-[12.5px] text-charcoal/50">
            <span>Os valores calculados são refeitos a cada alteração; salva sozinho.</span>
            <button
              type="button"
              className="font-semibold text-burgundy/80 hover:underline"
              onClick={async () => {
                if (
                  await confirmDialog({
                    title: `Excluir o planejamento de ${year}?`,
                    message: "Projeção, realizado, OKRs e colaboradores deste ano serão apagados. Não dá para desfazer.",
                    danger: true,
                    confirmLabel: "Excluir",
                  })
                )
                  await plan.remove();
              }}
            >
              Excluir planejamento de {year}
            </button>
          </div>
          <SetupWizard
            open={wizard}
            year={year}
            inputs={props.inputs}
            results={props.results}
            update={plan.update}
            onFinish={() => {
              setWizard(false);
              goTo("dashboard");
            }}
          />
        </>
      ) : null}
    </div>
  );
}

function thisYearOf() {
  return new Date().getFullYear();
}
