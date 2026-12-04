import Head from "next/head";
import Link from "next/link";
import { useEffect, useState } from "react";
import { HiOutlineSquares2X2, HiOutlineUser } from "react-icons/hi2";
import DailyNotesWidget from "@/components/notes/DailyNotesWidget";
import TimerWidget from "@/components/time/TimerWidget";
import { FinanceCard, PipelineCard } from "@/components/hub/CommercialCards";
import EntryTile from "@/components/hub/EntryTile";
import HubCard from "@/components/hub/HubCard";
import SalesCard from "@/components/hub/SalesCard";
import SpacesCard from "@/components/hub/SpacesCard";
import TeamActivityCard from "@/components/hub/TeamActivityCard";
import TimelineCard from "@/components/hub/TimelineCard";
import HideValuesToggle from "@/components/ui/HideValuesToggle";
import OwnerFilter from "@/components/tools/OwnerFilter";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspaceMode } from "@/contexts/WorkspaceModeContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import type { ActivityEvent } from "@/lib/activity";
import { projectsApi, type Project } from "@/lib/projects";
import { resources } from "@/lib/resources";

type Tab = "producao" | "comercial";

const TABS: { value: Tab; label: string }[] = [
  { value: "producao", label: "Produção" },
  { value: "comercial", label: "Comercial" },
];

const isCommercialEvent = (event: ActivityEvent) => event.module === "CRM";
const isProductionEvent = (event: ActivityEvent) => event.module !== "CRM";

/*
 * Painel (hub). Três colunas no computador; no celular uma coluna na ordem
 * timer → atalhos → linha do tempo → atividade da equipe → notas → vendas
 * (as colunas viram `display: contents` e cada bloco recebe `order`).
 */
const COLUMN = "contents xl:flex xl:min-w-0 xl:flex-col xl:gap-4";

export default function HomePage() {
  const { can, org } = useAuth();
  const personal = org?.kind === "pessoal";
  const { mode } = useWorkspaceMode();
  const [tab, setTab] = useState<Tab>(mode);
  const [ownerId, setOwnerId] = useState("");
  // A aba acompanha o modo escolhido no topo (e pode ser trocada só aqui).
  useEffect(() => setTab(mode), [mode]);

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

  const crmTile = canCrm ? (
    <EntryTile href="/crm" icon={<HiOutlineUser className="h-5 w-5" />} title="Entrada no CRM" hint={`${openLeads} ${openLeads === 1 ? "lead ativo" : "leads ativos"}`} />
  ) : null;
  const projectsTile = canProjects ? (
    <EntryTile
      href="/projetos"
      accent
      icon={<HiOutlineSquares2X2 className="h-5 w-5" />}
      title="Entrada em projetos"
      hint={`${activeProjects} em andamento`}
    />
  ) : null;
  const tiles = crmTile || projectsTile ? (
    <div className={`grid gap-4 max-xl:order-2 ${crmTile && projectsTile ? "grid-cols-2" : "grid-cols-1"}`}>
      {crmTile}
      {projectsTile}
    </div>
  ) : null;

  const notes = canNotes ? (
    <HubCard
      className="max-xl:order-5"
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

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        {personal ? (
          <h1 className="text-[24px] font-semibold tracking-tight text-charcoal sm:text-[28px]">Início</h1>
        ) : (
          <div role="tablist" aria-label="Visão do painel" className="flex items-baseline gap-5">
          {TABS.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={tab === item.value}
              onClick={() => setTab(item.value)}
              className={`text-[24px] font-semibold tracking-tight transition sm:text-[28px] ${
                tab === item.value ? "text-charcoal" : "text-charcoal/35 hover:text-charcoal/60"
              }`}
            >
              {item.label}
            </button>
          ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          {commercial ? <HideValuesToggle /> : null}
          <OwnerFilter value={ownerId} onChange={setOwnerId} />
        </div>
      </div>

      <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.45fr)_minmax(0,1.1fr)] xl:items-start">
        {/* Coluna da esquerda: espaços e linha do tempo */}
        <div className={COLUMN}>
          <div className="max-xl:order-7">
            <SpacesCard />
          </div>
          {canAgenda ? (
            <div className="max-xl:order-3">
              <TimelineCard ownerId={ownerId || undefined} />
            </div>
          ) : null}
        </div>

        {/* Centro */}
        <div className={COLUMN}>
          {commercial ? (
            <>
              {canCrm ? <SalesCard series={data?.salesSeries} className="max-xl:order-1" /> : null}
              {tiles}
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
              {tiles}
              {canCrm ? <SalesCard series={data?.salesSeries} className="max-xl:order-6" /> : null}
            </>
          )}
        </div>

        {/* Coluna da direita: equipe e notas */}
        <div className={COLUMN}>
          <div className="max-xl:order-4">
            <TeamActivityCard key={tab} filter={commercial ? isCommercialEvent : isProductionEvent} />
          </div>
          {notes}
        </div>
      </div>
    </>
  );
}
