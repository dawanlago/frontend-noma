import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { Segmented } from "@/components/hub/HubCard";
import AgendaCard from "@/components/mydash/AgendaCard";
import { Skeleton } from "@/components/mydash/bits";
import CrmCard from "@/components/mydash/CrmCard";
import KpiCards from "@/components/mydash/KpiCards";
import ProductivityGauge from "@/components/mydash/ProductivityGauge";
import InsightsCard from "@/components/mydash/InsightsCard";
import MonthFinance from "@/components/mydash/MonthFinance";
import PersonWeekCard from "@/components/mydash/PersonWeekCard";
import QuickAccess from "@/components/mydash/QuickAccess";
import UpcomingTasks from "@/components/mydash/UpcomingTasks";
import ProjectsCard from "@/components/mydash/ProjectsCard";
import ProjectsOverviewCard from "@/components/mydash/ProjectsOverviewCard";
import TimeTrackingCard from "@/components/mydash/TimeTrackingCard";
import WorkSplitCard from "@/components/mydash/WorkSplitCard";
import HideValuesToggle from "@/components/ui/HideValuesToggle";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { useActiveTimer } from "@/contexts/TimerContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { myDashboardApi, type DashRange } from "@/lib/myDashboard";

const RANGES: { value: DashRange; label: string }[] = [
  { value: "week", label: "Semana" },
  { value: "month", label: "Mês" },
];

function greeting(date = new Date()) {
  const hour = date.getHours();
  return hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
}

const firstName = (name = "") => name.trim().split(/\s+/)[0] || name;

/*
 * Meu painel (dashboard individual). De cima para baixo: o que decidir agora (insights e a semana), o mês
 * (recebido, meta e próximos lançamentos, para quem tem o Financeiro), próximas tarefas e acesso rápido;
 * depois, o ritmo do período (indicadores, projetos, tempo) e o calendário do mês.
 * Quem pode ver o painel dos outros (admin ou "Todos" em projetos) escolhe a pessoa em ?usuario=.
 */
export default function MyDashboardPage() {
  const router = useRouter();
  const { user } = useAuth();
  const timer = useActiveTimer();
  const [range, setRange] = useState<DashRange>("week");
  const userId = typeof router.query.usuario === "string" ? router.query.usuario : "";

  const { data, error, isLoading, reload } = useAsyncData(
    () => (router.isReady ? myDashboardApi.get({ userId: userId || undefined, range }) : Promise.resolve(null)),
    [router.isReady, userId, range, user?.orgId],
  );

  // Timer iniciado/parado (aqui ou na barra do topo) atualiza horas e registros do próprio painel.
  const [timerVersion, setTimerVersion] = useState(timer.version);
  useEffect(() => {
    if (timer.version === timerVersion) return;
    setTimerVersion(timer.version);
    if (data?.self) void reload();
  }, [timer.version, timerVersion, data?.self, reload]);

  const selectPerson = (id: string) => {
    const query = { ...router.query };
    if (!id || id === user?._id) delete query.usuario;
    else query.usuario = id;
    void router.replace({ pathname: router.pathname, query }, undefined, { shallow: true });
  };

  const self = data ? data.self : !userId;
  const title = self ? "Meu painel" : `Painel de ${firstName(data?.profile.name)}`;

  return (
    <>
      <Head>
        <title>{`${title} | Noma`}</title>
      </Head>

      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] font-semibold text-charcoal">{title}</p>
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
          {data?.members ? (
            <div className="min-w-0 flex-1 sm:w-56 sm:flex-none">
              <Select
                value={data.profile._id}
                onChange={selectPerson}
                options={data.members.map((member) => ({ value: member._id, label: member._id === user?._id ? `${member.name} (eu)` : member.name }))}
              />
            </div>
          ) : null}
          {data?.crm || data?.finance ? <HideValuesToggle /> : null}
        </div>
      </header>

      {error ? (
        <div className="panel-glass p-6 text-center text-[14px] text-charcoal/70">
          <p>{error}</p>
          {userId ? (
            <button type="button" className="btn-secondary mt-4" onClick={() => selectPerson("")}>
              Voltar para o meu painel
            </button>
          ) : null}
        </div>
      ) : !data ? (
        <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_360px]" aria-busy={isLoading}>
          <Skeleton className="h-[420px]" />
          <div className="flex flex-col gap-4">
            <Skeleton className="h-28" />
            <Skeleton className="h-72" />
            <Skeleton className="h-72" />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            {data.self ? (
              <InsightsCard data={data} greeting={`${greeting()}, ${firstName(user?.name)}.`} />
            ) : (
              <ProjectsOverviewCard data={data} />
            )}
            <PersonWeekCard key={data.profile._id} data={data} />
          </div>

          {data.finance ? <MonthFinance finance={data.finance} /> : null}

          <div className={`grid gap-4 ${data.self ? "xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]" : ""}`}>
            <UpcomingTasks data={data} onChanged={() => void reload()} />
            {data.self ? <QuickAccess saved={data.shortcuts ?? null} onSaved={() => void reload()} /> : null}
          </div>

          <div className="mt-4 flex items-center justify-between gap-3">
            <h2 className="text-[17px] font-semibold tracking-tight text-charcoal">Ritmo e projetos</h2>
            <Segmented label="Período" value={range} options={RANGES} onChange={setRange} />
          </div>
          <KpiCards data={data} />
          {data.self ? <ProjectsOverviewCard data={data} /> : null}
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <TimeTrackingCard entries={data.time.recent} self={data.self} />
            <ProjectsCard data={data} />
          </div>
          <div className={`grid gap-4 md:grid-cols-2 ${data.crm ? "xl:grid-cols-3" : ""}`}>
            <ProductivityGauge data={data} />
            <WorkSplitCard data={data} />
            {data.crm ? <CrmCard crm={data.crm} range={data.range} className="md:max-xl:col-span-2" /> : null}
          </div>
          <AgendaCard userId={data.self ? undefined : data.profile._id} onChanged={() => void reload()} />
        </div>
      )}
    </>
  );
}
