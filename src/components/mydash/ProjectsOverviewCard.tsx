import Link from "next/link";
import { useState } from "react";
import HubCard, { Segmented } from "@/components/hub/HubCard";
import type { MyDashboard, ProjectOverviewCounts } from "@/lib/myDashboard";

type Scope = "team" | "mine";

const SCOPES: { value: Scope; label: string }[] = [
  { value: "team", label: "Equipe" },
  { value: "mine", label: "Minhas" },
];

/**
 * "Visão geral dos projetos": demandas de projeto por situação, com as mesmas regras da página
 * /projetos/visao-geral. A visão da equipe só aparece para quem vê todos os projetos (no próprio
 * painel); os demais veem só as próprias demandas. Cada número leva à visão geral (quem pode abri-la)
 * já filtrada pela pessoa, ou às atividades.
 */
export default function ProjectsOverviewCard({ data, className = "" }: { data: MyDashboard; className?: string }) {
  const overview = data.projectsOverview;
  const [scope, setScope] = useState<Scope>("team");
  if (!overview) return null;
  const current: Scope = overview.team && scope === "team" ? "team" : "mine";
  const counts: ProjectOverviewCounts = current === "team" && overview.team ? overview.team : overview.mine;
  const href = overview.canOpenOverview
    ? current === "team"
      ? "/projetos/visao-geral"
      : `/projetos/visao-geral?pessoa=${encodeURIComponent(data.profile._id)}`
    : "/atividades";
  const whose = current === "team" ? "da equipe" : data.self ? "suas" : "desta pessoa";

  const tiles: { key: keyof ProjectOverviewCounts; label: string; hint: string; tone?: string }[] = [
    { key: "late", label: "Atrasadas", hint: "prazo vencido", tone: counts.late ? "text-burgundy" : undefined },
    { key: "thisWeek", label: "Esta semana", hint: "prazo até domingo" },
    { key: "inProgress", label: "Em andamento", hint: "sem prazo próximo" },
    { key: "inChange", label: "Em alteração", hint: "alteração pedida" },
    { key: "delivered", label: "Entregues", hint: data.range === "week" ? "nesta semana" : "neste mês", tone: counts.delivered ? "text-sage" : undefined },
  ];

  return (
    <HubCard
      title="Visão geral dos projetos"
      className={className}
      action={
        <div className="flex items-center gap-2">
          {overview.team ? <Segmented label="Demandas de quem" value={current} options={SCOPES} onChange={setScope} /> : null}
          <Link href={href} className="hidden text-[12px] font-semibold text-charcoal/50 transition hover:text-charcoal sm:inline">
            {overview.canOpenOverview ? "Abrir visão geral" : "Ver atividades"}
          </Link>
        </div>
      }
    >
      <p className="-mt-2 mb-3 text-[12px] text-charcoal/50">Demandas {whose} nos projetos, por situação.</p>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {tiles.map((tile) => (
          <li key={tile.key} className="min-w-0 max-sm:last:col-span-2">
            <Link
              href={href}
              className="flex h-full min-w-0 flex-col rounded-2xl bg-charcoal/[0.04] px-3 py-2.5 transition hover:bg-charcoal/[0.08]"
              aria-label={`${tile.label}: ${counts[tile.key]}`}
            >
              <span className="stat-label truncate">{tile.label}</span>
              <span className={`mt-0.5 text-[22px] font-semibold leading-tight [font-variant-numeric:tabular-nums] ${tile.tone || "text-charcoal"}`}>{counts[tile.key]}</span>
              <span className="truncate text-[11px] text-charcoal/45">{tile.hint}</span>
            </Link>
          </li>
        ))}
      </ul>
    </HubCard>
  );
}
