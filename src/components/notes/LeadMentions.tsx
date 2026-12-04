import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { HiOutlineArrowTopRightOnSquare, HiOutlineMagnifyingGlass, HiOutlineXMark } from "react-icons/hi2";
import { normalizeStepText } from "@/lib/noteMentions";
import { resources } from "@/lib/resources";
import type { NoteLeadMention } from "@/types";
import { formatCurrencyBRL } from "@/utils/format";

/*
 * "Negociações" da nota/parecer do espaço Comercial: buscar negociações em aberto do CRM e
 * mencioná-las (o que foi feito fica ligado à negociação e aparece na página dela).
 */

interface Props {
  mentions: NoteLeadMention[];
  canEdit: boolean;
  onAdd: (lead: NoteLeadMention) => void;
  onRemove: (leadId: string) => void;
  /** Sem a caixa de fundo (para caber no Diário de bordo). */
  compact?: boolean;
}

export function leadSummary(lead: NoteLeadMention) {
  if (!lead.accessible) return "Você não tem acesso a esta negociação";
  return [lead.stageName, lead.value ? formatCurrencyBRL(lead.value) : "", lead.status === "won" ? "ganha" : lead.status === "lost" ? "perdida" : ""].filter(Boolean).join(" · ") || "Negociação";
}

export default function LeadMentions({ mentions, canEdit, onAdd, onRemove, compact }: Props) {
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [options, setOptions] = useState<NoteLeadMention[] | null>(null);
  const [loading, setLoading] = useState(false);
  const loaded = useRef(false);

  function load() {
    if (loaded.current) return;
    loaded.current = true;
    setLoading(true);
    resources.notes
      .searchLeads()
      .then(setOptions)
      .catch(() => setOptions([]))
      .finally(() => setLoading(false));
  }

  // Muitas negociações: o servidor devolve só as 20 mais recentes; com texto, busca lá também.
  useEffect(() => {
    const text = query.trim();
    if (!text || !loaded.current) return;
    const timer = window.setTimeout(() => {
      resources.notes
        .searchLeads(text)
        .then((found) => setOptions((current) => [...(current || []), ...found.filter((lead) => !(current || []).some((item) => item._id === lead._id))]))
        .catch(() => undefined);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const results = useMemo(() => {
    if (!options) return [];
    const text = normalizeStepText(query);
    const taken = new Set(mentions.map((lead) => lead._id));
    return options.filter((lead) => !taken.has(lead._id)).filter((lead) => !text || normalizeStepText(`${lead.name} ${lead.stageName}`).includes(text)).slice(0, 8);
  }, [options, query, mentions]);

  return (
    <div className={compact ? "" : "mt-5 rounded-2xl bg-charcoal/[0.04] p-4"}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="label-caps">Negociações</p>
        {!compact ? <span className="text-[11.5px] text-charcoal/45">O registro aparece na página da negociação.</span> : null}
      </div>

      {mentions.length ? (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {mentions.map((lead) => (
            <span key={lead._id} className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-charcoal/[0.08] bg-surface/40 py-1.5 pl-3 pr-1.5">
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold text-charcoal">{lead.name}</span>
                <span className="block truncate text-[11px] text-charcoal/50" data-money>
                  {leadSummary(lead)}
                </span>
              </span>
              {lead.accessible ? (
                <Link href={`/crm/${lead._id}`} className="shrink-0 rounded-md p-1 text-charcoal/40 transition hover:text-tan" aria-label={`Abrir ${lead.name}`}>
                  <HiOutlineArrowTopRightOnSquare className="h-4 w-4" />
                </Link>
              ) : null}
              {canEdit ? (
                <button type="button" className="shrink-0 rounded-md p-1 text-charcoal/40 transition hover:text-burgundy" aria-label={`Remover menção a ${lead.name}`} onClick={() => onRemove(lead._id)}>
                  <HiOutlineXMark className="h-4 w-4" />
                </button>
              ) : null}
            </span>
          ))}
        </div>
      ) : !compact ? (
        <p className="mt-2 text-[12.5px] text-charcoal/45">Nenhuma negociação mencionada.{canEdit ? " Busque abaixo uma negociação em aberto." : ""}</p>
      ) : null}

      {canEdit ? (
        <div className="relative mt-2.5">
          <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/35" />
          <input
            className="input-search rounded-xl pl-9"
            value={query}
            placeholder="Mencionar negociação em aberto"
            onFocus={() => {
              setFocused(true);
              load();
            }}
            onBlur={() => window.setTimeout(() => setFocused(false), 150)}
            onChange={(event) => setQuery(event.target.value)}
          />
          {focused ? (
            <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-charcoal/10 bg-surface p-1 shadow-soft">
              {loading ? <p className="px-3 py-2 text-[12.5px] text-charcoal/45">Carregando...</p> : null}
              {!loading && options && options.length === 0 ? <p className="px-3 py-2 text-[12.5px] text-charcoal/45">Nenhuma negociação em aberto.</p> : null}
              {options && options.length > 0 && results.length === 0 ? <p className="px-3 py-2 text-[12.5px] text-charcoal/45">Nada encontrado.</p> : null}
              {results.map((lead) => (
                <button
                  key={lead._id}
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onAdd(lead);
                    setQuery("");
                  }}
                  className="flex w-full flex-col items-start rounded-lg px-3 py-2 text-left hover:bg-charcoal/[0.05]"
                >
                  <span className="w-full truncate text-[13px] font-medium text-charcoal">{lead.name}</span>
                  <span className="w-full truncate text-[11.5px] text-charcoal/45" data-money>
                    {leadSummary(lead)}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
