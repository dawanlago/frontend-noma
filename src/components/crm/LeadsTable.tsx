import { isLeadOverdue } from "@/lib/crm/metrics";
import { leadContactLabel, leadDateOnly } from "@/lib/crm/model";
import type { Funnel, Lead } from "@/types";
import { formatCurrencyBRL, formatDateOnly } from "@/utils/format";
import StageChip from "./StageChip";
import { LeadLabelChips } from "./LeadLabels";
import { TemperatureBadge, TemperatureDot } from "./Temperature";

interface LeadsTableProps {
  leads: Lead[];
  funnels: Funnel[];
  today: string;
  showOwner: boolean;
  onOpen: (lead: Lead) => void;
}

export default function LeadsTable({ leads, funnels, today, showOwner, onOpen }: LeadsTableProps) {
  const stageOf = (lead: Lead) => funnels.find((funnel) => funnel._id === lead.funnelId)?.stages.find((stage) => stage._id === lead.stageId);

  return (
    <>
    {/* Celular: linhas compactas (nome, valor, etapa, contato e próxima ação), sem rolagem lateral. */}
    <ul className="card divide-y divide-charcoal/[0.06] overflow-hidden sm:hidden">
      {leads.map((lead) => {
        const date = leadDateOnly(lead);
        const overdue = isLeadOverdue(lead, today);
        const stage = stageOf(lead);
        const subtitle = [leadContactLabel(lead), lead.company].filter(Boolean).join(" · ");
        return (
          <li key={lead._id}>
            <button type="button" className="block w-full px-3.5 py-3 text-left active:bg-charcoal/[0.04]" onClick={() => onOpen(lead)}>
              <span className="flex items-center gap-2">
                <TemperatureDot value={lead.temperature} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-charcoal">{lead.name}</span>
                <span data-money className="shrink-0 text-sm font-semibold tabular-nums text-charcoal">{formatCurrencyBRL(lead.value || 0)}</span>
              </span>
              <span className="mt-1 flex items-center gap-2 pl-4 text-xs text-charcoal/60">
                {stage ? <span className={`shrink-0 font-semibold ${stage.kind === "won" ? "text-sage" : stage.kind === "lost" ? "text-burgundy" : "text-tan"}`}>{stage.name}</span> : null}
                <span className="min-w-0 flex-1 truncate">{subtitle || (showOwner ? lead.ownerName : "") || ""}</span>
                {date ? (
                  <span className={`shrink-0 ${overdue ? "font-semibold text-burgundy" : ""}`}>{formatDateOnly(date).slice(0, 5)}</span>
                ) : null}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
    <div className="card overflow-hidden max-sm:hidden">
      <div className="overflow-x-auto [scrollbar-width:thin]">
        <table className="data-table min-w-[640px] text-sm sm:min-w-[820px]">
          <thead>
            <tr>
              <th className="px-4 py-3 text-left">Negociação</th>
              <th className="px-4 py-3 text-left">Contato / empresa</th>
              <th className="px-4 py-3 text-left">Etapa</th>
              <th className="px-4 py-3 text-left">Termômetro</th>
              <th className="px-4 py-3 text-right">Valor</th>
              <th className="px-4 py-3 text-left">Próxima ação</th>
              {showOwner ? <th className="px-4 py-3 text-left">Responsável</th> : null}
            </tr>
          </thead>
          <tbody>
            {leads.map((lead) => {
              const date = leadDateOnly(lead);
              const overdue = isLeadOverdue(lead, today);
              const stage = stageOf(lead);
              return (
                <tr key={lead._id} className="cursor-pointer" onClick={() => onOpen(lead)}>
                  <td className="px-4 py-3 font-semibold text-charcoal">{lead.name}</td>
                  <td className="px-4 py-3 text-charcoal/70">{[leadContactLabel(lead), lead.company].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="px-4 py-3">{stage ? <StageChip kind={stage.kind} label={stage.name} /> : "—"}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <TemperatureBadge value={lead.temperature} />
                      <LeadLabelChips ids={lead.labelIds} />
                    </div>
                  </td>
                  <td data-money className="px-4 py-3 text-right font-semibold tabular-nums text-charcoal">{formatCurrencyBRL(lead.value || 0)}</td>
                  <td className={`px-4 py-3 ${overdue ? "font-semibold text-burgundy" : "text-charcoal/70"}`}>
                    {date ? formatDateOnly(date) : <span className="text-charcoal/35">—</span>}
                  </td>
                  {showOwner ? <td className="px-4 py-3 text-charcoal/70">{lead.ownerName || "—"}</td> : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
    </>
  );
}
