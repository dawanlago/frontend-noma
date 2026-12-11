import Head from "next/head";
import Link from "next/link";
import { useState } from "react";
import { HiOutlineBanknotes, HiOutlineFlag, HiOutlineSquares2X2, HiOutlineUser } from "react-icons/hi2";
import DailyNotesWidget from "@/components/notes/DailyNotesWidget";
import TimerWidget from "@/components/time/TimerWidget";
import { FinanceCard, PipelineCard } from "@/components/hub/CommercialCards";
import EntryTile from "@/components/hub/EntryTile";
import HubCard from "@/components/hub/HubCard";
import SalesCard from "@/components/hub/SalesCard";
import SpacesCard from "@/components/hub/SpacesCard";
import TeamActivityCard from "@/components/hub/TeamActivityCard";
import TimelineCard from "@/components/hub/TimelineCard";
import WorkspaceSwitch from "@/components/layout/WorkspaceSwitch";
import HideValuesToggle from "@/components/ui/HideValuesToggle";
import OwnerFilter from "@/components/tools/OwnerFilter";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspaceMode } from "@/contexts/WorkspaceModeContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import type { ActivityEvent } from "@/lib/activity";
import { projectsApi, type Project } from "@/lib/projects";
import { resources } from "@/lib/resources";

const isCommercialEvent = (event: ActivityEvent) => event.module === "CRM";
const isProductionEvent = (event: ActivityEvent) => event.module !== "CRM";
const isAnyEvent = () => true;

/*
 * Painel (hub). Três colunas no computador que terminam juntas (o último bloco flexível de cada coluna
 * estica); no celular uma coluna na ordem timer → atalhos → linha do tempo → atividade da equipe → notas → vendas
 * (as colunas viram `display: contents` e cada bloco recebe `order`).
 * Comercial | Operacional | Gestão é o modo global do topo (useWorkspaceMode); no celular o mesmo seletor aparece aqui.
 * Gestão reaproveita os cartões do Comercial (financeiro e funil) e atalhos para Financeiro e Planejamento.
 */
const COLUMN = "contents xl:flex xl:min-w-0 xl:flex-col xl:gap-4";
/** Bloco que estica até o fim da coluna no computador. */
const GROW = "xl:flex xl:flex-1 xl:flex-col";

export default function HomePage() {
  const { can, org } = useAuth();
  const personal = org?.kind === "pessoal";
  const { mode: tab } = useWorkspaceMode();
  const [ownerId, setOwnerId] = useState("");

  const canCrm = can("crm");
  const canAgenda = can("agenda") || can("atividades");
  const canProjects = can("projetos");
  const canNotes = can("anotacoes");

  const { data } = useAsyncData(() => resources.dashboard({ ownerId }), [ownerId]);
  const { data: projects } = useAsyncData(
    () => (canProjects ? projectsApi.list({ status: "active", ownerId: ownerId || undefined }).catch(() => [] as Project[]) : Promise.resolve([] as Project[])),
    [ownerId, canProjects],
  );

  const openLeads = data?.crm?.openCount ?? 0;
  const activeProjects = projects?.length ?? 0;
  const commercial = tab === "comercial";
  const management = tab === "gestao";
  const canFinance = can("financeiro");
  const canPlanning = can("planejamento");

  const crmTile = canCrm ? (
    <EntryTile rowOnDesktop href="/crm" icon={<HiOutlineUser className="h-5 w-5" />} title="Entrada no CRM" hint={`${openLeads} ${openLeads === 1 ? "lead ativo" : "leads ativos"}`} />
  ) : null;
  const projectsTile = canProjects ? (
    <EntryTile
      rowOnDesktop
      href="/projetos"
      accent
      icon={<HiOutlineSquares2X2 className="h-5 w-5" />}
      title="Entrada em projetos"
      hint={`${activeProjects} em andamento`}
    />
  ) : null;
  const tiles = crmTile || projectsTile ? (
    <div className={`grid gap-4 max-xl:order-2 xl:grid-cols-1 xl:gap-3 ${crmTile && projectsTile ? "grid-cols-2" : "grid-cols-1"}`}>
      {crmTile}
      {projectsTile}
    </div>
  ) : null;

  const notes = canNotes ? (
    <HubCard
      className="max-xl:order-5 xl:flex-1"
      title="Notas do dia"
      action={
        <Link href="/anotacoes" className="text-[12px] font-semibold text-charcoal/50 transition hover:text-charcoal">
          Ver todas
        </Link>
      }
    >
      <DailyNotesWidget />
    </HubCard>
  ) : null;

  return (
    <>
      <Head>
        <title>Início | Noma</title>
      </Head>

      {/* Comercial | Operacional | Gestão fica só no topo no computador; no celular o mesmo seletor aparece aqui. */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        {personal ? (
          <h1 className="text-[24px] font-semibold tracking-tight text-charcoal sm:text-[28px]">Início</h1>
        ) : (
          <>
            <h1 className="sr-only">{`Início: ${commercial ? "Comercial" : management ? "Gestão" : "Operacional"}`}</h1>
            <WorkspaceSwitch className="md:hidden" />
          </>
        )}
        <div className="ml-auto flex min-w-0 items-center gap-2 max-sm:w-full">
          {commercial || management ? <HideValuesToggle /> : null}
          <OwnerFilter value={ownerId} onChange={setOwnerId} />
        </div>
      </div>

      <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.45fr)_minmax(0,1.1fr)] xl:items-stretch">
        {/* Coluna da esquerda: espaços, linha do tempo (estica) e atalhos */}
        <div className={COLUMN}>
          <div className="max-xl:order-7">
            <SpacesCard />
          </div>
          {canAgenda ? (
            <div className={`max-xl:order-3 ${GROW}`}>
              <TimelineCard ownerId={ownerId || undefined} className="xl:flex-1" />
            </div>
          ) : null}
          {tiles}
        </div>

        {/* Centro */}
        <div className={COLUMN}>
          {management ? (
            <>
              {data?.finance ? (
                <div className="max-xl:order-1">
                  <FinanceCard finance={data.finance} />
                </div>
              ) : null}
              {canFinance || canPlanning ? (
                <div className={`grid gap-4 max-xl:order-2 xl:gap-3 ${canFinance && canPlanning ? "grid-cols-2" : "grid-cols-1"}`}>
                  {canFinance ? (
                    <EntryTile href="/financeiro" icon={<HiOutlineBanknotes className="h-5 w-5" />} title="Financeiro" hint="Entradas, despesas e fluxo de caixa" />
                  ) : null}
                  {canPlanning ? (
                    <EntryTile href="/planejamento" accent icon={<HiOutlineFlag className="h-5 w-5" />} title="Planejamento" hint="Metas e resumo do ano" />
                  ) : null}
                </div>
              ) : null}
              {canCrm ? <SalesCard series={data?.salesSeries} fill className="max-xl:order-6 xl:flex-1" /> : null}
            </>
          ) : commercial ? (
            <>
              {canCrm ? <SalesCard series={data?.salesSeries} fill className="max-xl:order-1 xl:flex-1" /> : null}
              {canCrm ? (
                <div className="max-xl:order-6">
                  <PipelineCard crm={data?.crm} openPipeline={data?.openPipeline || 0} />
                </div>
              ) : null}
              {data?.finance ? (
                <div className="max-xl:order-6">
                  <FinanceCard finance={data.finance} />
                </div>
              ) : null}
            </>
          ) : (
            <>
              <div className="panel-glass p-5 max-xl:order-1">
                <TimerWidget variant="hub" />
              </div>
              {canCrm ? <SalesCard series={data?.salesSeries} fill className="max-xl:order-6 xl:flex-1" /> : null}
            </>
          )}
        </div>

        {/* Coluna da direita: equipe e notas */}
        <div className={COLUMN}>
          <div className="max-xl:order-4">
            <TeamActivityCard key={tab} filter={commercial ? isCommercialEvent : management ? isAnyEvent : isProductionEvent} />
          </div>
          {notes}
        </div>
      </div>
    </>
  );
}
