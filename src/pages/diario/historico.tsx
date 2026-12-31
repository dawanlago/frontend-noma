import { useCallback, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineArrowDownTray, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlineMagnifyingGlass } from "react-icons/hi2";
import { CommercialDaysView, CommercialLeadsView, DEMAND_STATUS, ProductionHistoryView, leadStatus, statusOf, totalHours, type DemandStatus } from "@/components/diary/HistoryViews";
import { AreaSwitch, DiaryHeader, PersonPicker, addDays, localDay, periodLabel, shortDay } from "@/components/diary/ui";
import { useAuth } from "@/contexts/AuthContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { diaryApi, type CommercialHistory, type DiaryArea, type ProductionHistory } from "@/lib/diary";
import { downloadFile } from "@/utils/document";

const SPAN = 14;
const MAX_SPAN = 90;

/** Célula de CSV: aspas dobradas e sem deixar o texto virar fórmula na planilha. */
const cell = (value: string | number) => {
  const text = String(value);
  return `"${(typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};
const csv = (rows: (string | number)[][]) => `\ufeff${rows.map((row) => row.map(cell).join(";")).join("\n")}`;

function exportRows(data: ProductionHistory | CommercialHistory, view: "dia" | "lead"): (string | number)[][] {
  if (data.area === "producao") {
    return [
      ["Entrega", "Cliente", "Tipo", "Situação", "Etapa", "Prazo", "Entregue em", "Dias trabalhados", "Horas", "Alterações"],
      ...data.demands.map((item) => [item.title, item.client || item.projectName, item.type, DEMAND_STATUS.find((status) => status.id === statusOf(item))!.label, item.done ? "Entregue" : item.stages[item.current]?.name || "", shortDay(item.dueDate), shortDay(localDay(item.doneAt)), item.hours.length, (totalHours(item) / 3600).toFixed(2).replace(".", ","), item.rounds]),
    ];
  }
  if (view === "lead") return [["Negociação", "Empresa", "Valor", "Situação", "Etapa", "Próxima ação"], ...data.leads.map((lead) => [lead.name, lead.company, lead.value.toFixed(2).replace(".", ","), leadStatus(lead), lead.stage, shortDay(lead.nextActionDate)])];
  return [["Dia", "Feitas", "Não feitas", "% das metas", ...(data.days[0]?.goals.map((goal) => goal.label) || []), "Observação"], ...data.days.map((day) => [shortDay(day.date), day.done.length, day.notDone.length, day.pct, ...day.goals.map((goal) => goal.value), day.note])];
}

/** Histórico do diário: produção por entrega; comercial por dia ou por negociação. */
export default function DiaryHistoryPage() {
  const router = useRouter();
  const { user, can } = useAuth();
  const areas: DiaryArea[] = [...(can("projetos") ? (["producao"] as const) : []), ...(can("crm") ? (["comercial"] as const) : [])];
  const asked: DiaryArea = router.query.area === "comercial" ? "comercial" : "producao";
  const area = areas.includes(asked) ? asked : areas[0] || "producao";
  const userId = typeof router.query.pessoa === "string" && router.query.pessoa !== user?._id ? router.query.pessoa : "";
  const today = localDay(new Date().toISOString());

  const [to, setTo] = useState(today);
  const [span, setSpan] = useState(SPAN);
  const [view, setView] = useState<"dia" | "lead">("dia");
  const [status, setStatus] = useState<DemandStatus | "">("");
  const [query, setQuery] = useState("");
  const from = addDays(to, 1 - span);
  const ready = router.isReady && Boolean(user);
  const loader = useCallback(() => (ready ? diaryApi.history(area, from, to, userId) : Promise.resolve(null)), [ready, area, from, to, userId]);
  const { data: loaded, isLoading, error } = useAsyncData(loader, [loader]);
  const data = loaded?.area === area ? loaded : null;

  const go = (next: { area?: DiaryArea; pessoa?: string }) => {
    const pessoa = next.pessoa ?? userId;
    void router.replace({ pathname: "/diario/historico", query: { area: next.area || area, ...(pessoa ? { pessoa } : {}) } }, undefined, { shallow: true });
  };

  return (
    <>
      <Head>
        <title>Histórico do diário | Noma</title>
      </Head>
      <DiaryHeader area={area} title="Histórico">
        <AreaSwitch areas={areas} area={area} onChange={(next) => go({ area: next })} />
        {data ? <PersonPicker people={data.people} person={data.person} currentUserId={user?._id || ""} onChange={(pessoa) => go({ pessoa })} /> : null}
        <button type="button" className="btn-secondary h-9 rounded-full px-3 text-[12.5px]" disabled={!data} onClick={() => data && downloadFile(`diario-${area}-${from}-a-${to}.csv`, csv(exportRows(data, view)), "text/csv;charset=utf-8")}>
          <HiOutlineArrowDownTray className="h-4 w-4" /> Exportar
        </button>
        <Link href={{ pathname: "/diario", query: { area, ...(userId ? { pessoa: userId } : {}) } }} className="btn-primary h-9 rounded-full px-4 text-[12.5px]">
          Hoje
        </Link>
      </DiaryHeader>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {area === "producao" ? (
          <div className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-charcoal/[0.05] p-1" role="group" aria-label="Situação">
            {[{ id: "" as const, label: "Tudo", dot: "" }, ...DEMAND_STATUS].map((item) => (
              <button key={item.id || "tudo"} type="button" aria-pressed={status === item.id} className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-medium transition ${status === item.id ? "bg-surface text-charcoal shadow-sm" : "text-charcoal/60 hover:text-charcoal"}`} onClick={() => setStatus(item.id)}>
                {item.dot ? <span className={`h-1.5 w-1.5 rounded-full ${item.dot}`} /> : null}
                {item.label} {data?.area === "producao" ? data.demands.filter((demand) => !item.id || statusOf(demand) === item.id).length : ""}
              </button>
            ))}
          </div>
        ) : (
          <div className="seg" role="tablist" aria-label="Ver histórico">
            {(["dia", "lead"] as const).map((item) => (
              <button key={item} type="button" role="tab" aria-selected={view === item} className="seg-item px-4 py-1.5 text-[12.5px]" onClick={() => setView(item)}>
                {item === "dia" ? "Por dia" : "Por lead"}
              </button>
            ))}
          </div>
        )}
        {area === "producao" || view === "lead" ? (
          <label className="relative min-w-[150px] flex-1 sm:max-w-[240px]">
            <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" />
            <input className="input-search h-9 !rounded-full !pl-9 text-[13px]" value={query} placeholder={area === "producao" ? "Buscar entrega" : "Buscar lead"} aria-label="Buscar no histórico" onChange={(event) => setQuery(event.target.value)} />
          </label>
        ) : null}
        <div className="ml-auto flex items-center gap-1 rounded-full bg-charcoal/[0.05] p-1">
          <button type="button" className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-charcoal/10" aria-label="Período anterior" onClick={() => setTo(addDays(to, -span))}>
            <HiOutlineChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[96px] text-center text-[12.5px] font-medium text-charcoal">{periodLabel(from, to)}</span>
          <button type="button" className="flex h-7 w-7 items-center justify-center rounded-full enabled:hover:bg-charcoal/10 disabled:opacity-30" aria-label="Próximo período" disabled={to >= today} onClick={() => setTo(addDays(to, span) > today ? today : addDays(to, span))}>
            <HiOutlineChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
      {error ? <p className="mb-3 text-sm text-burgundy">{error}</p> : null}
      {!data ? (
        isLoading || !ready ? <div className="skeleton h-[420px] rounded-3xl" /> : null
      ) : data.area === "producao" ? (
        <ProductionHistoryView data={data} status={status} query={query} />
      ) : view === "dia" ? (
        <CommercialDaysView data={data} />
      ) : (
        <CommercialLeadsView data={data} query={query} onEarlier={() => setSpan(Math.min(MAX_SPAN, span + 14))} />
      )}
    </>
  );
}
