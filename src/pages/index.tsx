import Head from "next/head";
import Link from "next/link";
import { useState } from "react";
import { HiOutlineBanknotes, HiOutlineFlag, HiOutlineSquares2X2, HiOutlineUser } from "react-icons/hi2";
import DailyNotesWidget from "@/components/notes/DailyNotesWidget";
import TimerWidget from "@/components/time/TimerWidget";
import { FinanceCard, PipelineCard } from "@/components/hub/CommercialCards";
import CashflowCard from "@/components/hub/CashflowCard";
import EntryTile from "@/components/hub/EntryTile";
import HubCard from "@/components/hub/HubCard";
import SalesCard from "@/components/hub/SalesCard";
import ProjectsCard from "@/components/hub/ProjectsCard";
import TeamActivityCard from "@/components/hub/TeamActivityCard";
import TimelineCard from "@/components/hub/TimelineCard";
import WorkspaceSwitch from "@/components/layout/WorkspaceSwitch";
import { OwnerPill } from "@/components/tools/OwnerFilter";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspaceMode } from "@/contexts/WorkspaceModeContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { projectsApi, type Project } from "@/lib/projects";
import { resources } from "@/lib/resources";

/*
 * Painel (hub). No computador cabe inteiro na tela, sem rolar a página: três colunas da altura da janela, em que
 * os blocos flexíveis esticam e as listas rolam por dentro. "Ocultar valores" fica nos cartões de dinheiro e o
 * filtro por usuário na Linha do tempo. No celular vira uma coluna (as colunas são `display: contents` e cada
 * bloco recebe `order`).
 * Cada área mostra só o que é dela: vendas no Comercial, projetos no Operacional, financeiro na Gestão.
 */
const COLUMN = "contents noma-scroll xl:flex xl:min-h-0 xl:min-w-0 xl:flex-col xl:gap-3 xl:overflow-y-auto";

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
  const { data: projects, isLoading: loadingProjects } = useAsyncData(
    () => (canProjects ? projectsApi.list({ status: "active", ownerId: ownerId || undefined }).catch(() => [] as Project[]) : Promise.resolve([] as Project[])),
    [ownerId, canProjects],
  );

  const openLeads = data?.crm?.openCount ?? 0;
  const activeProjects = projects?.length ?? 0;
  const commercial = tab === "comercial";
  const management = tab === "gestao";
  const operational = !commercial && !management;
  const canFinance = can("financeiro");
  const canPlanning = can("planejamento");

  const crmTile = canCrm && (personal || !operational) ? (
    <EntryTile rowOnDesktop href="/crm" icon={<HiOutlineUser className="h-5 w-5" />} title="Entrada no CRM" hint={`${openLeads} ${openLeads === 1 ? "lead ativo" : "leads ativos"}`} />
  ) : null;
  const projectsTile = canProjects && (personal || !commercial) ? (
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
      className="max-xl:order-5 xl:min-h-[240px] xl:flex-1"
      title="Notas do dia"
      action={
        <Link href="/anotacoes" className="text-[12px] font-semibold text-charcoal/50 transition hover:text-charcoal">
          Ver todas
        </Link>
      }
    >
      <div className="noma-scroll min-h-0 xl:flex-1 xl:overflow-y-auto">
        <DailyNotesWidget />
      </div>
    </HubCard>
  ) : null;

  return (
    <>
      <Head>
        <title>Início | Noma</title>
      </Head>

      <h1 className="sr-only">{personal ? "Início" : `Início: ${commercial ? "Comercial" : management ? "Gestão" : "Operacional"}`}</h1>
      {/* Comercial | Operacional | Gestão fica só no topo no computador; no celular o mesmo seletor aparece aqui. */}
      {personal ? null : <WorkspaceSwitch className="mb-4 md:hidden" />}

      <div className="flex flex-col gap-4 xl:grid xl:h-[calc(100vh-154px)] xl:min-h-[600px] xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.45fr)_minmax(0,1.1fr)] xl:grid-rows-[minmax(0,1fr)] xl:gap-3">
        {/* Esquerda: linha do tempo (estica) e atalhos */}
        <div className={COLUMN}>
          {canAgenda ? (
            <div className="max-xl:order-3 xl:flex xl:flex-1 xl:flex-col">
              <TimelineCard ownerId={ownerId || undefined} className="xl:flex-1" filter={<OwnerPill value={ownerId} onChange={setOwnerId} />} />
            </div>
          ) : (
            <div className="self-start max-xl:order-3">
              <OwnerPill value={ownerId} onChange={setOwnerId} />
            </div>
          )}
          {tiles}
        </div>

        {/* Centro: o resultado da área */}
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
                    <EntryTile rowOnDesktop href="/financeiro" icon={<HiOutlineBanknotes className="h-5 w-5" />} title="Financeiro" hint="Entradas e despesas" />
                  ) : null}
                  {canPlanning ? (
                    <EntryTile rowOnDesktop href="/planejamento" accent icon={<HiOutlineFlag className="h-5 w-5" />} title="Planejamento" hint="Metas do ano" />
                  ) : null}
                </div>
              ) : null}
              {data?.finance?.series ? <CashflowCard series={data.finance.series} className="max-xl:order-4 xl:flex-1" /> : null}
            </>
          ) : commercial ? (
            <>
              {canCrm ? <SalesCard series={data?.salesSeries} fill className="max-xl:order-1 xl:flex-1" /> : null}
              {canCrm ? (
                <div className="max-xl:order-6">
                  <PipelineCard crm={data?.crm} openPipeline={data?.openPipeline || 0} />
                </div>
              ) : null}
            </>
          ) : (
            <>
              <div className="panel-glass p-5 max-xl:order-1">
                <TimerWidget variant="hub" />
              </div>
              {canProjects ? <ProjectsCard projects={projects || []} loading={loadingProjects} className="max-xl:order-6 xl:min-h-[220px] xl:flex-1" /> : null}
            </>
          )}
        </div>

        {/* Direita: equipe (só vendas ou só projetos) e notas */}
        <div className={COLUMN}>
          {management ? null : (
            <div className="max-xl:order-4">
              <TeamActivityCard key={tab} area={commercial ? "comercial" : "operacional"} />
            </div>
          )}
          {notes}
        </div>
      </div>
    </>
  );
}
