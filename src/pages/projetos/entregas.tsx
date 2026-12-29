import { useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { HiOutlineArrowDownTray, HiOutlineEnvelope } from "react-icons/hi2";
import HubCard, { Segmented } from "@/components/hub/HubCard";
import ProjectsNav from "@/components/projects/ProjectsNav";
import DateInput from "@/components/ui/DateInput";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { deliveryReportApi, type DeliveryGroup, type DeliveryReport, type DeliveryRow } from "@/lib/deliveryReport";
import { localDay } from "@/lib/time";
import { formatDateOnly } from "@/utils/format";

const ALL = "*";
type Preset = "month" | "3m" | "6m" | "year" | "custom";
const PRESETS: { value: Preset; label: string }[] = [
  { value: "month", label: "Este mês" },
  { value: "3m", label: "3 meses" },
  { value: "6m", label: "6 meses" },
  { value: "year", label: "Este ano" },
  { value: "custom", label: "Período" },
];

/** Primeiro dia de N-1 meses atrás até hoje. */
function presetRange(preset: Preset, today: string) {
  const [year, month] = today.split("-").map(Number);
  if (preset === "year") return { from: `${year}-01-01`, to: today };
  const back = preset === "month" ? 0 : preset === "3m" ? 2 : 5;
  const start = new Date(Date.UTC(year, month - 1 - back, 1));
  return { from: start.toISOString().slice(0, 10), to: today };
}

const number = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const plural = (value: number, one: string, many: string) => `${number(value)} ${value === 1 ? one : many}`;
const percent = (value: number | null) => (value === null ? "—" : `${value}%`);

function monthLabel(month: string, long = false) {
  return new Date(`${month}-15T12:00:00`).toLocaleDateString("pt-BR", long ? { month: "long", year: "numeric" } : { month: "short" }).replace(".", "");
}

function Figure({ label, value, detail, alert }: { label: string; value: string; detail: string; alert?: boolean }) {
  return (
    <div className="card min-w-0 p-4 sm:p-5">
      <p className="text-[12.5px] font-medium text-charcoal/60">{label}</p>
      <p className={`mt-1.5 text-[28px] font-semibold leading-none tracking-tight tabular-nums sm:text-[34px] ${alert ? "text-burgundy" : "text-charcoal"}`}>{value}</p>
      <p className="mt-2 text-[12px] leading-snug text-charcoal/55">{detail}</p>
    </div>
  );
}

/** Entregas por mês, no prazo e com atraso (empilhadas). Passar o mouse ou focar mostra os números. */
function MonthsChart({ months }: { months: DeliveryReport["months"] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...months.map((item) => item.onTime + item.late));
  const shown = active === null ? null : months[active];
  return (
    <HubCard
      title="Entregas por mês"
      action={
        <div className="flex items-center gap-3 text-[11.5px] text-charcoal/65">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-charcoal/30" aria-hidden />No prazo ou sem prazo</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-burgundy" aria-hidden />Com atraso</span>
        </div>
      }
    >
      <div className="flex h-52 items-stretch gap-1 border-b border-charcoal/15" onMouseLeave={() => setActive(null)}>
        {months.map((item, index) => {
          const total = item.onTime + item.late;
          return (
            <button
              key={item.month}
              type="button"
              className={`group flex min-w-0 flex-1 flex-col items-center justify-end rounded-t-lg px-0.5 outline-none transition ${active === index ? "bg-charcoal/[0.05]" : ""}`}
              aria-label={`${monthLabel(item.month, true)}: ${plural(total, "entrega", "entregas")}, ${item.late} com atraso, ${plural(item.changes, "alteração", "alterações")}`}
              onMouseEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
            >
              {total ? <span className="mb-1 text-[11.5px] font-semibold tabular-nums text-charcoal/75">{total}</span> : null}
              <span className="flex w-full max-w-[34px] flex-col justify-end gap-[2px]" style={{ height: `${(total / max) * 84}%` }}>
                {item.late ? <span className="block w-full rounded-t-[4px] bg-burgundy" style={{ flexGrow: item.late, flexBasis: 0 }} /> : null}
                {item.onTime ? <span className={`block w-full bg-charcoal/30 ${item.late ? "" : "rounded-t-[4px]"}`} style={{ flexGrow: item.onTime, flexBasis: 0 }} /> : null}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-1">
        {months.map((item) => (
          <span key={item.month} className="min-w-0 flex-1 truncate text-center text-[11px] text-charcoal/55">
            {monthLabel(item.month)}
          </span>
        ))}
      </div>
      <p className="mt-3 min-h-[18px] text-[12px] text-charcoal/65" aria-live="polite">
        {shown
          ? `${monthLabel(shown.month, true)}: ${shown.onTime} no prazo ou sem prazo, ${shown.late} com atraso, ${plural(shown.changes, "alteração", "alterações")}`
          : "Escolha um mês para ver os detalhes."}
      </p>
    </HubCard>
  );
}

type GroupKey = "byClient" | "byProject" | "byPerson" | "byType";
const GROUPS: { value: GroupKey; label: string }[] = [
  { value: "byClient", label: "Cliente" },
  { value: "byProject", label: "Projeto" },
  { value: "byPerson", label: "Pessoa" },
  { value: "byType", label: "Tipo" },
];

function GroupsTable({ report }: { report: DeliveryReport }) {
  const [group, setGroup] = useState<GroupKey>("byClient");
  const [all, setAll] = useState(false);
  const list: DeliveryGroup[] = report[group];
  const max = Math.max(1, ...list.map((item) => item.delivered));
  const shown = all ? list : list.slice(0, 7);
  return (
    <HubCard title="Comparar por" action={<Segmented label="Comparar por" value={group} options={GROUPS} onChange={(value) => { setGroup(value); setAll(false); }} />}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[290px] text-[12.5px]">
          <thead>
            <tr className="text-[11.5px] text-charcoal/55">
              <th className="pb-2 text-left font-medium">{GROUPS.find((item) => item.value === group)!.label}</th>
              <th className="pb-2 pl-1.5 text-right font-medium">Entregas</th>
              <th className="pb-2 pl-1.5 text-right font-medium">Atraso</th>
              <th className="pb-2 pl-1.5 text-right font-medium">Dias</th>
              <th className="pb-2 pl-1.5 text-right font-medium">Alterações</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((item) => (
              <tr key={item.id || item.label} className="border-t border-charcoal/[0.07]">
                <td className="w-[32%] sm:w-[40%] max-w-0 py-2 pr-1">
                  <span className="block truncate font-medium text-charcoal" title={item.label}>{item.label}</span>
                  <span className="mt-1 block h-1 rounded-full bg-charcoal/30" style={{ width: `${Math.max(3, (item.delivered / max) * 100)}%` }} aria-hidden />
                </td>
                <td className="pl-1.5 text-right font-semibold tabular-nums text-charcoal">{item.delivered}</td>
                <td className={`pl-1.5 text-right tabular-nums ${item.late ? "font-semibold text-burgundy" : "text-charcoal/65"}`}>{percent(item.lateRate)}</td>
                <td className="pl-1.5 text-right tabular-nums text-charcoal/75">{item.lateDays}</td>
                <td className="pl-1.5 text-right tabular-nums text-charcoal/75">{item.changes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.length > 7 ? (
        <button type="button" className="mt-3 self-start text-[12.5px] font-semibold text-tan hover:underline" onClick={() => setAll(!all)}>
          {all ? "Mostrar menos" : `Ver todos (${list.length})`}
        </button>
      ) : null}
    </HubCard>
  );
}

type RowFilter = "all" | "late" | "changes";
const ROW_FILTERS: { value: RowFilter; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "late", label: "Com atraso" },
  { value: "changes", label: "Com alteração" },
];

function downloadCsv(rows: DeliveryRow[], period: { from: string; to: string }) {
  // Aspas dobradas e apóstrofo antes de =, +, - e @: a planilha não executa como fórmula.
  const cell = (value: string | number | null) => `"${String(value ?? "").replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
  const head = ["Demanda", "Cliente", "Projeto", "Responsável", "Tipo", "Prazo", "Entrega", "Dias de atraso", "Alterações", "Prazos a mais"];
  const lines = rows.map((row) => [row.title, row.client, row.project, row.owner, row.type, row.dueDate, row.doneDate, row.lateDays, row.changes, row.extraDeadlines].map(cell).join(";"));
  const url = URL.createObjectURL(new Blob(["\ufeff", [head.map(cell).join(";"), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `entregas-${period.from}-a-${period.to}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function RowsTable({ report }: { report: DeliveryReport }) {
  const [filter, setFilter] = useState<RowFilter>("all");
  const [limit, setLimit] = useState(20);
  const rows = report.rows.filter((row) => (filter === "late" ? (row.lateDays || 0) > 0 : filter === "changes" ? row.changes > 0 : true));
  return (
    <HubCard
      title="Entregas do período"
      action={
        <div className="flex items-center gap-2">
          <Segmented label="Quais entregas" value={filter} options={ROW_FILTERS} onChange={(value) => { setFilter(value); setLimit(20); }} />
          <button type="button" className="btn-secondary !px-3 !py-1.5 text-xs max-sm:hidden" disabled={!rows.length} onClick={() => downloadCsv(rows, report.period)}>
            <HiOutlineArrowDownTray className="h-4 w-4" /> Baixar planilha
          </button>
        </div>
      }
    >
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[12.5px]">
            <thead>
              <tr className="text-left text-[11.5px] text-charcoal/55">
                {["Demanda", "Cliente e projeto", "Responsável", "Prazo", "Entrega", "Atraso", "Alterações"].map((label) => (
                  <th key={label} className="pb-2 pr-3 font-medium">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map((row) => (
                <tr key={row.id} className="border-t border-charcoal/[0.07] align-top">
                  <td className="max-w-[260px] py-2.5 pr-3">
                    <Link href={`/projetos/${row.projectId}?demanda=${row.id}`} className="line-clamp-2 font-medium text-charcoal hover:text-tan">{row.title}</Link>
                    {row.type ? <span className="text-[11.5px] text-charcoal/50">{row.type}</span> : null}
                  </td>
                  <td className="max-w-[220px] py-2.5 pr-3 text-charcoal/75">
                    <span className="block truncate">{row.client}</span>
                    <span className="block truncate text-[11.5px] text-charcoal/50">{row.project}</span>
                  </td>
                  <td className="py-2.5 pr-3 text-charcoal/75">{row.owner}</td>
                  <td className="py-2.5 pr-3 tabular-nums text-charcoal/75">{row.dueDate ? formatDateOnly(row.dueDate) : "Sem prazo"}{row.extraDeadlines ? <span className="block text-[11.5px] text-charcoal/50">+{plural(row.extraDeadlines, "prazo", "prazos")} por alteração</span> : null}</td>
                  <td className="py-2.5 pr-3 tabular-nums text-charcoal/75">{formatDateOnly(row.doneDate)}</td>
                  <td className={`py-2.5 pr-3 tabular-nums ${row.lateDays ? "font-semibold text-burgundy" : "text-charcoal/55"}`}>{row.lateDays === null ? "—" : row.lateDays ? plural(row.lateDays, "dia", "dias") : "No prazo"}</td>
                  <td className="py-2.5 tabular-nums text-charcoal/75">{row.changes || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="py-6 text-center text-[13px] text-charcoal/55">Nenhuma entrega assim no período.</p>
      )}
      {rows.length > limit ? (
        <button type="button" className="mt-3 self-start text-[12.5px] font-semibold text-tan hover:underline" onClick={() => setLimit(limit + 50)}>
          Mostrar mais ({rows.length - limit})
        </button>
      ) : null}
    </HubCard>
  );
}

/** Dashboard de entregas: total, taxa de atraso, dias além do prazo e alterações, geral ou por cliente/projeto. */
export default function DeliveriesDashboardPage() {
  const { seesAll, isAdmin, isLoading: authLoading } = useAuth();
  const allowed = seesAll("projetos");
  const today = localDay();
  const [preset, setPreset] = useState<Preset>("6m");
  const [custom, setCustom] = useState(() => presetRange("month", localDay()));
  const [client, setClient] = useState(ALL);
  const [projectId, setProjectId] = useState(ALL);
  const range = preset === "custom" ? custom : presetRange(preset, today);
  const validRange = Boolean(range.from && range.to && range.from <= range.to);

  const { data, error, isLoading } = useAsyncData(
    () => (allowed && validRange ? deliveryReportApi.get({ ...range, client: client === ALL ? undefined : client, projectId: projectId === ALL ? undefined : projectId }) : Promise.resolve(null)),
    [allowed, range.from, range.to, client, projectId],
  );
  // Ao trocar o filtro, os números anteriores ficam na tela (esmaecidos) até os novos chegarem.
  const meta = data?.meta;
  const report = data?.data;
  const projects = useMemo(() => (meta?.projects || []).filter((item) => client === ALL || item.client === client), [meta, client]);
  const totals = report?.totals;

  return (
    <>
      <Head>
        <title>Entregas | Projetos | Noma</title>
      </Head>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ProjectsNav current="entregas" />
        {allowed ? <Segmented label="Período" value={preset} options={PRESETS} onChange={setPreset} /> : null}
      </div>

      {!allowed ? (
        authLoading ? null : <p className="card-muted px-4 py-10 text-center text-sm text-charcoal/60">Só quem vê todos os projetos acessa o dashboard de entregas.</p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="w-full sm:w-60">
              <Select value={client} onChange={(value) => { setClient(value); setProjectId(ALL); }} options={[{ value: ALL, label: "Todos os clientes" }, ...(meta?.clients || []).map((name) => ({ value: name, label: name }))]} />
            </div>
            <div className="w-full sm:w-72">
              <Select value={projectId} onChange={setProjectId} options={[{ value: ALL, label: "Todos os projetos" }, ...projects.map((item) => ({ value: item.id, label: item.archived ? `${item.name} (arquivado)` : item.name }))]} />
            </div>
            {preset === "custom" ? (
              <div className="flex items-center gap-2 text-[13px] text-charcoal/60">
                <DateInput className="input-search w-36" value={custom.from} onChange={(from) => setCustom({ ...custom, from })} />
                até
                <DateInput className="input-search w-36" value={custom.to} onChange={(to) => setCustom({ ...custom, to })} />
              </div>
            ) : null}
            {client !== ALL || projectId !== ALL ? (
              <button type="button" className="text-[13px] font-semibold text-tan hover:underline" onClick={() => { setClient(ALL); setProjectId(ALL); }}>
                Ver geral
              </button>
            ) : null}
            {isAdmin ? (
              <Link href="/configuracoes/relatorio#demandas" className="ml-auto inline-flex items-center gap-1.5 text-[13px] font-semibold text-charcoal/65 hover:text-charcoal">
                <HiOutlineEnvelope className="h-4 w-4" /> Receber por e-mail
              </Link>
            ) : null}
          </div>
          {!validRange ? <p className="mb-4 text-sm text-burgundy">A data final precisa ser depois da inicial.</p> : null}
          {error ? <p className="card mb-4 p-4 text-sm text-burgundy">{error}</p> : null}
          {!report || !totals ? (
            isLoading ? (
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[0, 1, 2, 3].map((n) => <div key={n} className="skeleton h-32" />)}</div>
            ) : null
          ) : (
            <div className={`space-y-4 transition-opacity ${isLoading ? "opacity-60" : ""}`} aria-busy={isLoading}>
              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                <Figure label="Entregas feitas" value={number(totals.delivered)} detail={totals.delivered ? `Em média ${plural(totals.avgLeadDays, "dia", "dias")} da criação à entrega` : "Nenhuma no período"} />
                <Figure
                  label="Taxa de atraso"
                  value={percent(totals.lateRate)}
                  alert={Boolean(totals.late)}
                  detail={totals.withDue ? `${totals.late} de ${plural(totals.withDue, "entrega", "entregas")} com prazo` : "Nenhuma entrega tinha prazo"}
                />
                <Figure label="Dias além do prazo" value={number(totals.lateDays)} detail={totals.late ? `Média de ${plural(totals.avgLateDays, "dia", "dias")} por entrega atrasada` : "Nada saiu depois do prazo"} />
                <Figure label="Alterações pedidas" value={number(totals.changes)} detail={totals.delivered ? `${number(totals.avgChanges)} por entrega · ${percent(totals.firstTimeRate)} sem nenhuma` : "Nenhuma no período"} />
              </div>
              {totals.openLate ? (
                <p className="card-muted flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px] text-charcoal/75">
                  <span>
                    <strong className="font-semibold text-burgundy">{plural(totals.openLate, "demanda em aberto já passou", "demandas em aberto já passaram")} do prazo</strong>, somando {plural(totals.openLateDays, "dia", "dias")} de atraso até hoje.
                  </span>
                  <Link href="/projetos/visao-geral?status=atrasadas" className="font-semibold text-tan hover:underline">Ver demandas</Link>
                </p>
              ) : null}
              <div className="grid gap-4 xl:grid-cols-2">
                <MonthsChart months={report.months} />
                <GroupsTable report={report} />
              </div>
              <RowsTable key={`${range.from}${range.to}${client}${projectId}`} report={report} />
            </div>
          )}
        </>
      )}
    </>
  );
}
