import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { Segmented } from "@/components/hub/HubCard";
import AgendaCard from "@/components/mydash/AgendaCard";
import { Skeleton } from "@/components/mydash/bits";
import CrmCard from "@/components/mydash/CrmCard";
import KpiCards from "@/components/mydash/KpiCards";
import ProductivityGauge from "@/components/mydash/ProductivityGauge";
import ProfileCard from "@/components/mydash/ProfileCard";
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
 * Meu painel (dashboard individual). No computador: perfil, produtividade e comercial à esquerda e, à direita,
 * indicadores, visão geral dos projetos, registro de tempo ao lado de projetos + divisão do tempo, e a agenda; as duas colunas terminam juntas
 * (o último cartão de cada uma estica). Sem comercial, a divisão do tempo fecha a coluna da esquerda. No celular uma coluna na ordem
 * perfil → indicadores → registro de tempo → agenda → produtividade → projetos → divisão → comercial
 * (as colunas viram `display: contents` e cada bloco recebe `order`).
 * Quem pode ver o painel dos outros (admin ou "Todos" em projetos) escolhe a pessoa em ?usuario=.
 */
const COLUMN = "contents xl:flex xl:min-w-0 xl:flex-col xl:gap-4";
const ROW = "contents xl:grid xl:gap-4";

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

      <header className="mb-5 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <p className="text-[11.5px] font-medium text-charcoal/45">{self ? "Meu painel" : "Painel individual"}</p>
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal sm:text-[28px]">
            {self ? `${greeting()}, ${firstName(user?.name)}!` : data ? data.profile.name : "Painel individual"}
          </h1>
          <p className="mt-0.5 text-[13px] text-charcoal/60">
            {self ? "Vamos ter um dia produtivo. Aqui estão o seu ritmo, o seu tempo e o que vem pela frente." : "Ritmo, tempo e agenda desta pessoa."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data?.members ? (
            <div className="w-full sm:w-56">
              <Select
                value={data.profile._id}
                onChange={selectPerson}
                options={data.members.map((member) => ({ value: member._id, label: member._id === user?._id ? `${member.name} (eu)` : member.name }))}
              />
            </div>
          ) : null}
          {data?.crm ? <HideValuesToggle /> : null}
          <Segmented label="Período" value={range} options={RANGES} onChange={setRange} />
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
        <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[300px_minmax(0,1fr)]" aria-busy={isLoading}>
          <Skeleton className="h-[420px]" />
          <div className="flex flex-col gap-4">
            <Skeleton className="h-28" />
            <Skeleton className="h-72" />
            <Skeleton className="h-72" />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[300px_minmax(0,1fr)] xl:items-stretch">
          {/* Esquerda: perfil, produtividade e comercial (sem comercial, a divisão do tempo vem para cá) */}
          <div className={COLUMN}>
            <div className="max-xl:order-1">
              <ProfileCard data={data} />
            </div>
            <ProductivityGauge data={data} className="max-xl:order-5" />
            {data.crm ? (
              <CrmCard crm={data.crm} range={data.range} className="max-xl:order-8 xl:flex-1" />
            ) : (
              <WorkSplitCard data={data} className="max-xl:order-7 xl:flex-1" />
            )}
          </div>

          {/* Direita: indicadores, registro de tempo ao lado de projetos (+ divisão do tempo) e a agenda, que estica até o fim */}
          <div className={COLUMN}>
            <div className="max-xl:order-2">
              <KpiCards data={data} />
            </div>
            <ProjectsOverviewCard data={data} className="max-xl:order-6" />
            <div className={`${ROW} xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] xl:items-stretch`}>
              <TimeTrackingCard entries={data.time.recent} self={data.self} className="max-xl:order-3" />
              <div className={COLUMN}>
                <ProjectsCard data={data} className="max-xl:order-6 xl:flex-1" />
                {data.crm ? <WorkSplitCard data={data} className="max-xl:order-7" /> : null}
              </div>
            </div>
            <AgendaCard userId={data.self ? undefined : data.profile._id} onChanged={() => void reload()} className="max-xl:order-4 xl:flex-1" />
          </div>
        </div>
      )}
    </>
  );
}
