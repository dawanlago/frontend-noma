import { useState, type DragEvent } from "react";
import Divider from "@mui/material/Divider";
import ListSubheader from "@mui/material/ListSubheader";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import {
  HiOutlineChatBubbleLeftEllipsis,
  HiOutlineClock,
  HiOutlineEllipsisHorizontal,
} from "react-icons/hi2";
import { daysSince, eventLabel, formatDays, isLeadOverdue } from "@/lib/crm/metrics";
import { leadDateOnly, leadSubtitle } from "@/lib/crm/model";
import type { FunnelStage, Lead } from "@/types";
import { formatCurrencyBRL, formatDateOnly } from "@/utils/format";
import { LeadLabelChips } from "./LeadLabels";
import type { CardField } from "@/lib/crm/cardFields";
import { TemperatureDot } from "./Temperature";

interface LeadCardProps {
  lead: Lead;
  stages: FunnelStage[];
  today: string;
  showOwner: boolean;
  isDragging: boolean;
  /** Informações a mais escolhidas em "O que mostrar no cartão". */
  fields: CardField[];
  /** Acabou de virar venda feita: toca o pulso de comemoração. */
  celebrating?: boolean;
  serviceLabel: string;
  /** Motivo da perda (texto da lista), quando a negociação está perdida. */
  lostReasonLabel?: string;
  onOpen: (lead: Lead) => void;
  onEdit: (lead: Lead) => void;
  onDelete: (lead: Lead) => void;
  onMove: (lead: Lead, stageId: string) => void;
  onSubStage: (lead: Lead, subStageId: string) => void;
  onWon: (lead: Lead) => void;
  onDragStart: (event: DragEvent<HTMLElement>, lead: Lead) => void;
  onDragEnd: () => void;
}

export default function LeadCard({
  lead,
  stages,
  today,
  showOwner,
  isDragging,
  fields,
  celebrating,
  serviceLabel,
  lostReasonLabel,
  onOpen,
  onEdit,
  onDelete,
  onMove,
  onSubStage,
  onWon,
  onDragStart,
  onDragEnd,
}: LeadCardProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const date = leadDateOnly(lead);
  const overdue = isLeadOverdue(lead, today);
  const subtitle = leadSubtitle(lead);
  const inFunnel = daysSince(lead.funnelEnteredAt || lead.createdAt);
  const inStage = daysSince(lead.stageEnteredAt || lead.funnelEnteredAt || lead.createdAt);
  const subStages = stages.find((stage) => stage._id === lead.stageId)?.subStages || [];
  const subStage = subStages.find((sub) => sub._id === lead.subStageId);
  const inSubStage = subStage ? daysSince(lead.subStageEnteredAt || lead.stageEnteredAt || lead.createdAt) : null;
  const lastContact = daysSince(lead.lastContactAt);
  // "Avançar": próxima etapa do funil (pula as de perda; perder pede o motivo pelo menu ou arrastando).
  const stageIndex = stages.findIndex((stage) => stage._id === lead.stageId);
  const nextStage = lead.status === "open" && stageIndex >= 0 ? stages.slice(stageIndex + 1).find((stage) => stage.kind !== "lost") : undefined;

  const hasTags =
    (fields.includes("labels") && Boolean(lead.labelIds?.length)) ||
    (fields.includes("service") && Boolean(serviceLabel)) ||
    (fields.includes("comments") && Boolean(subStage)) ||
    (fields.includes("owner") && showOwner && Boolean(lead.ownerName));

  function close() {
    setAnchor(null);
  }

  return (
    <article
      draggable
      onDragStart={(event) => onDragStart(event, lead)}
      onDragEnd={onDragEnd}
      onClick={() => onOpen(lead)}
      className={`group cursor-pointer rounded-2xl border bg-surface p-3 transition duration-150 hover:border-charcoal/[0.16] hover:shadow-lift active:cursor-grabbing ${
        lead.status === "won" ? "border-sage/40" : lead.status === "lost" ? "border-burgundy/25 opacity-75" : "border-charcoal/[0.06]"
      } ${isDragging ? "opacity-40" : ""} ${celebrating ? "noma-won" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-charcoal">
            <TemperatureDot value={lead.temperature} />
            <span className="truncate">{lead.name}</span>
          </h3>
          {subtitle ? <p className="mt-0.5 truncate pl-4 text-xs text-charcoal/55">{subtitle}</p> : null}
        </div>
        <button
          type="button"
          aria-label="Ações da negociação"
          className="-mr-1.5 -mt-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-charcoal/50 transition hover:bg-charcoal/[0.08] hover:text-charcoal focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
          onClick={(event) => {
            event.stopPropagation();
            setAnchor(event.currentTarget);
          }}
        >
          <HiOutlineEllipsisHorizontal className="h-5 w-5" />
        </button>
      </div>

      {hasTags ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-4">
          {fields.includes("labels") ? <LeadLabelChips ids={lead.labelIds} /> : null}
          {fields.includes("service") && serviceLabel ? <span className="chip bg-charcoal/[0.06] text-charcoal/70">{serviceLabel}</span> : null}
          {fields.includes("comments") && subStage ? (
            <span className="chip bg-charcoal/[0.06] text-charcoal/70" title="Microetapa">
              ↳ {subStage.name}
            </span>
          ) : null}
          {fields.includes("owner") && showOwner && lead.ownerName ? (
            <span className="chip bg-charcoal/[0.06] text-charcoal/60" title={`Responsável: ${lead.ownerName}`}>
              {lead.ownerName}
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Só aparece quando há problema: a data do evento caiu num período sem atendimento. */}
      {lead.eventDate && lead.eventUnavailable ? (
        <p className="mt-2 truncate pl-4 text-[11px] font-medium text-burgundy" title="A data do evento caiu num período sem atendimento">
          {eventLabel(lead.eventDate)} · data indisponível
        </p>
      ) : null}

      {lead.status === "lost" && lostReasonLabel ? (
        <p className="mt-2 truncate pl-4 text-[11px] font-medium text-burgundy" title={lead.lostNote ? `${lostReasonLabel} — ${lead.lostNote}` : lostReasonLabel}>
          Perdida: {lostReasonLabel}
        </p>
      ) : null}

      {fields.includes("time") && inFunnel !== null && inStage !== null ? (
        <p
          className="mt-2 flex items-center gap-1 pl-4 text-[11px] text-charcoal/50"
          title={[
            subStage && inSubStage !== null ? `Na microetapa "${subStage.name}" há ${formatDays(inSubStage)}` : "",
            `Na etapa atual há ${formatDays(inStage)}`,
            `No funil há ${formatDays(inFunnel)}`,
            lastContact !== null ? `Último contato: ${formatDays(lastContact)}${lastContact ? " atrás" : ""}` : "Sem contato registrado",
          ]
            .filter(Boolean)
            .join(" · ")}
        >
          <HiOutlineClock className="h-3.5 w-3.5 shrink-0" />
          <span>
            {subStage && inSubStage !== null ? (
              <>
                <strong className="font-semibold text-charcoal/70">{inSubStage}d</strong> micro ·{" "}
              </>
            ) : null}
            <strong className="font-semibold text-charcoal/70">{inStage}d</strong> etapa ·{" "}
            <strong className="font-semibold text-charcoal/70">{inFunnel}d</strong> funil
          </span>
        </p>
      ) : null}

      <div className="mt-2 flex items-center justify-between gap-2 pl-4">
        <span data-money className="min-w-0 truncate text-[13px] font-medium text-charcoal/85">{lead.value ? formatCurrencyBRL(lead.value) : "Sem valor"}</span>
        <div className="flex shrink-0 items-center gap-2 text-xs text-charcoal/50">
          {fields.includes("comments") && lead.commentsCount ? (
            <span className="inline-flex items-center gap-0.5" title="Pareceres">
              <HiOutlineChatBubbleLeftEllipsis className="h-3.5 w-3.5" /> {lead.commentsCount}
            </span>
          ) : null}
          {date ? (
            <span className={overdue ? "font-semibold text-burgundy" : ""} title={overdue ? "Próxima ação vencida" : "Próxima ação"}>
              {formatDateOnly(date).slice(0, 5)}
            </span>
          ) : null}
        </div>
      </div>

      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={close} onClick={(event) => event.stopPropagation()}>
        <MenuItem
          onClick={() => {
            close();
            onOpen(lead);
          }}
        >
          Abrir negociação
        </MenuItem>
        {nextStage ? (
          <MenuItem
            onClick={() => {
              close();
              onMove(lead, nextStage._id);
            }}
          >
            Avançar para {nextStage.name}
          </MenuItem>
        ) : null}
        <MenuItem
          onClick={() => {
            close();
            onEdit(lead);
          }}
        >
          Editar
        </MenuItem>
        {lead.status === "open" ? (
          <MenuItem
            sx={{ color: "success.main" }}
            onClick={() => {
              close();
              onWon(lead);
            }}
          >
            Venda feita
          </MenuItem>
        ) : null}
        <MenuItem
          sx={{ color: "error.main" }}
          onClick={() => {
            close();
            onDelete(lead);
          }}
        >
          Excluir
        </MenuItem>
        {subStages.length ? <Divider /> : null}
        {subStages.length ? <ListSubheader sx={{ lineHeight: "32px", fontSize: 12 }}>Microetapa</ListSubheader> : null}
        {subStages.map((sub) => (
          <MenuItem
            key={sub._id}
            dense
            selected={sub._id === lead.subStageId}
            onClick={() => {
              close();
              if (sub._id !== lead.subStageId) onSubStage(lead, sub._id);
            }}
          >
            {sub.name}
          </MenuItem>
        ))}
        <Divider />
        <ListSubheader sx={{ lineHeight: "32px", fontSize: 12 }}>Mover para</ListSubheader>
        {stages
          .filter((stage) => stage._id !== lead.stageId)
          .map((stage) => (
            <MenuItem
              key={stage._id}
              dense
              onClick={() => {
                close();
                onMove(lead, stage._id);
              }}
            >
              {stage.name}
            </MenuItem>
          ))}
      </Menu>
    </article>
  );
}
