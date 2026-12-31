import { useState, type ReactNode } from "react";
import Link from "next/link";
import Modal from "@/components/ui/Modal";
import type { CommercialHistory, HistoryDemand, HistoryLead, ProductionHistory } from "@/lib/diary";
import { formatCurrencyBRL } from "@/utils/format";
import { ActivityRow } from "./CommercialDiary";
import StageGrid, { HistoryDetail, type DetailEvent, type GridCell, type GridRow } from "./StageGrid";
import { Ring, clock, hoursLabel, localDay, longDate, panelClass, shortDay, weekday } from "./ui";

const dayName = (date: string) => `${weekday(date)} ${shortDay(date)}`;
const hit = (query: string, ...values: string[]) => {
  const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return !query.trim() || plain(values.join(" ")).includes(plain(query.trim()));
};

/** Lista à esquerda e detalhe à direita (no celular, o detalhe abre em uma janela). */
function Split({ children, detail }: { children: (open: () => void) => ReactNode; detail: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
      <div className="min-w-0 flex-1 space-y-3">{children(() => window.innerWidth < 1024 && setOpen(true))}</div>
      {detail ? <aside className={`${panelClass} hidden max-h-[calc(100vh-var(--app-top)-6rem)] w-[300px] shrink-0 overflow-y-auto lg:sticky lg:top-[calc(var(--app-top)+0.75rem)] lg:block`}>{detail}</aside> : null}
      <Modal open={open && Boolean(detail)} onClose={() => setOpen(false)} title="Detalhe">
        {detail}
      </Modal>
    </div>
  );
}

/* ---------- Produção ---------- */

export type DemandStatus = "andamento" | "atrasadas" | "comecar" | "entregues";
export const DEMAND_STATUS: { id: DemandStatus; label: string; dot: string }[] = [
  { id: "andamento", label: "Andamento", dot: "bg-tan" },
  { id: "atrasadas", label: "Atrasadas", dot: "bg-burgundy" },
  { id: "comecar", label: "A começar", dot: "bg-charcoal/40" },
  { id: "entregues", label: "Entregues", dot: "bg-sage" },
];
export const statusOf = (item: HistoryDemand): DemandStatus => (item.done ? "entregues" : item.late ? "atrasadas" : item.current > 0 || item.hours.length || item.notes.length ? "andamento" : "comecar");
export const totalHours = (item: HistoryDemand) => item.hours.reduce((sum, entry) => sum + entry.sec, 0);

function demandRow(item: HistoryDemand, today: string): GridRow {
  const since = [...item.stages.slice(0, item.current)].reverse().find((stage) => stage.doneAt)?.doneAt;
  const cells = item.stages.map((stage, index): GridCell => {
    if (item.done || index < item.current) return { text: `✓ ${shortDay(localDay(stage.doneAt)) || ""}`.trim(), tone: "done" };
    if (index > item.current) return { text: "", tone: "empty" };
    if (item.late) return { text: `era ${shortDay(item.dueDate)}`, tone: "late" };
    if (item.dueDate === today) return { text: item.time ? `hoje ${item.time}` : "hoje", tone: "current" };
    return { text: since ? `desde ${shortDay(localDay(since))}` : item.dueDate ? `até ${shortDay(item.dueDate)}` : "atual", tone: "current" };
  });
  const isToday = item.dueDate === today;
  return {
    id: item._id,
    title: item.title,
    subtitle: [item.client || item.projectName, hoursLabel(totalHours(item))].filter(Boolean).join(" · "),
    columns: item.stages.map((stage) => stage.name),
    cells,
    due: item.done ? "entregue" : item.late ? "atrasada" : isToday ? `hoje ${item.time}`.trim() : shortDay(item.dueDate) || "sem prazo",
    dueTone: item.done ? "done" : item.late ? "late" : isToday ? "today" : "plain",
  };
}

function demandEvents(item: HistoryDemand): DetailEvent[] {
  const days = new Map<string, { titles: string[]; notes: string[]; sec: number }>();
  const at = (date: string) => {
    const day = days.get(date) || { titles: [], notes: [], sec: 0 };
    days.set(date, day);
    return day;
  };
  item.stages.forEach((stage) => stage.doneAt && at(localDay(stage.doneAt)).titles.push(`Concluiu ${stage.name}`));
  if (item.done && item.doneAt) at(localDay(item.doneAt)).titles.push("Entregue");
  item.changes.forEach((change) => {
    const day = at(localDay(change.at));
    day.titles.push("Alteração pedida");
    day.notes.push(change.text);
  });
  item.notes.forEach((note) => at(localDay(note.at)).notes.push(`${note.text} (${note.by})`));
  item.hours.forEach((entry) => (at(entry.date).sec += entry.sec));
  at(item.startDate).titles.unshift("Demanda criada");
  return [...days]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, day]) => ({ key: date, when: dayName(date), title: day.titles.join(" · ") || (day.sec ? "Em edição" : "Observação"), text: [day.sec ? hoursLabel(day.sec) : "", ...day.notes].filter(Boolean).join("\n") }));
}

export function ProductionHistoryView({ data, status, query }: { data: ProductionHistory; status: DemandStatus | ""; query: string }) {
  const [selectedId, setSelectedId] = useState("");
  const [all, setAll] = useState(false);
  const shown = data.demands.filter((item) => (!status || statusOf(item) === status) && hit(query, item.title, item.client, item.projectName, item.type));
  const selected = shown.find((item) => item._id === selectedId) || shown[0];
  const stage = selected?.stages[selected.current];
  const next = selected?.stages[selected.current + 1];
  const worked = selected?.hours.length || 0;

  if (!shown.length) return <p className="card p-10 text-center text-sm text-charcoal/55">Nenhuma entrega neste período.</p>;
  return (
    <Split
      detail={
        selected ? (
          <HistoryDetail
            title={selected.title}
            subtitle={[selected.client || selected.projectName, worked ? `${worked} ${worked === 1 ? "dia" : "dias"}` : "", hoursLabel(totalHours(selected))].filter(Boolean).join(" · ")}
            tone={selected.done ? "done" : selected.late ? "late" : "current"}
            stage={
              selected.done
                ? { kicker: "Entregue", name: selected.doneAt ? shortDay(localDay(selected.doneAt)) : "Concluída", hint: selected.dueDate ? `prazo ${shortDay(selected.dueDate)}` : "" }
                : stage
                  ? { kicker: `Etapa ${selected.current + 1} de ${selected.stages.length}${selected.late ? " · atrasada" : ""}`, name: stage.name, hint: [next ? `depois: ${next.name}` : "", selected.dueDate ? `prazo ${selected.late ? "era " : ""}${shortDay(selected.dueDate)}` : ""].filter(Boolean).join(" · ") }
                  : undefined
            }
            events={demandEvents(selected)}
            all={all}
            onToggleAll={() => setAll(!all)}
            action={
              <Link href={selected.link} className="btn-primary flex h-11 w-full items-center justify-center rounded-full">
                Abrir no projeto
              </Link>
            }
          />
        ) : null
      }
    >
      {(open) => {
        const select = (id: string) => {
          setSelectedId(id);
          setAll(false);
          open();
        };
        return (
          <>
            <StageGrid title="Entregas longas" rows={shown.filter((item) => item.long).map((item) => demandRow(item, data.today))} selectedId={selected?._id || ""} onSelect={select} />
            <StageGrid title="Entregas curtas" rows={shown.filter((item) => !item.long).map((item) => demandRow(item, data.today))} selectedId={selected?._id || ""} onSelect={select} />
          </>
        );
      }}
    </Split>
  );
}

/* ---------- Comercial: por dia ---------- */

export function CommercialDaysView({ data }: { data: CommercialHistory }) {
  const [date, setDate] = useState("");
  const [all, setAll] = useState(false);
  const days = [...data.days].reverse();
  const day = data.days.find((item) => item.date === date) || data.days[0];
  if (!day) return <p className="card p-10 text-center text-sm text-charcoal/55">Nenhum dia registrado neste período.</p>;
  const average = Math.round(days.reduce((sum, item) => sum + item.pct, 0) / days.length);
  const items = [...day.done, ...day.notDone].sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
  const shown = all ? items : items.slice(0, 8);
  return (
    <>
      <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
        {days.map((item) => {
          const total = item.done.length + item.notDone.length;
          return (
            <button
              key={item.date}
              type="button"
              aria-pressed={item.date === day.date}
              className={`flex min-w-[104px] flex-1 flex-col items-center gap-1.5 rounded-2xl border py-3 transition ${item.date === day.date ? "border-tan bg-tan/15" : "border-transparent bg-charcoal/[0.04] hover:bg-charcoal/[0.07]"}`}
              onClick={() => {
                setDate(item.date);
                setAll(false);
              }}
            >
              <span className="text-[12.5px] font-semibold text-charcoal">{`${weekday(item.date)} ${Number(item.date.slice(8))}`}</span>
              <Ring pct={item.pct}>
                <span className="text-[11.5px]">{item.pct}%</span>
              </Ring>
              <span className="text-[11.5px] text-charcoal/55">
                {total ? `${item.done.length} de ${total}` : "sem atividade"}
                {item.date === data.today ? " · hoje" : ""}
              </span>
            </button>
          );
        })}
        <div className="flex min-w-[104px] flex-1 flex-col items-center justify-center rounded-2xl bg-charcoal/[0.04] py-3">
          <span className="text-[11.5px] text-charcoal/55">No período</span>
          <span className="text-[22px] font-semibold text-tan">{average}%</span>
          <span className="text-[11.5px] text-charcoal/55">das metas</span>
        </div>
      </div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <section className={`${panelClass} min-w-0 flex-1 !px-2 sm:!px-3`}>
          <div className="mb-2 flex flex-wrap items-baseline gap-x-2 px-2">
            <h2 className="text-[15px] font-semibold text-charcoal">{longDate(day.date)}</h2>
            <span className="text-[12.5px] text-charcoal/50">{items.length ? `${day.done.length} de ${items.length} feitas` : ""}</span>
            {day.startedAt ? (
              <span className="ml-auto text-[12px] text-charcoal/50">
                presença {clock(day.startedAt)}
                {day.endedAt ? ` às ${clock(day.endedAt)}` : ""}
                {day.auto ? " · encerrado pelo sistema" : ""}
              </span>
            ) : null}
          </div>
          <ul className="space-y-0.5">
            {shown.map((item) => (
              <ActivityRow key={item._id} item={item} />
            ))}
          </ul>
          {items.length ? null : <p className="py-8 text-center text-[13px] text-charcoal/50">Nenhuma atividade neste dia.</p>}
          {items.length > 8 ? (
            <button type="button" className="mt-2 px-2 text-[12.5px] font-semibold text-tan hover:underline" onClick={() => setAll(!all)}>
              {all ? "Mostrar menos" : `Ver as ${items.length} atividades`}
            </button>
          ) : null}
        </section>
        <aside className={`${panelClass} w-full lg:w-[300px] lg:shrink-0`}>
          <h2 className="mb-3 text-[14px] font-semibold text-charcoal">Metas do dia</h2>
          <div className="space-y-3">
            {day.goals.map((goal) => {
              const reached = goal.target > 0 && goal.value >= goal.target;
              return (
                <div key={goal.key}>
                  <p className="flex justify-between text-[12.5px]">
                    <span className="font-semibold text-charcoal">{goal.label}</span>
                    <span className={reached ? "text-sage" : "text-charcoal/60"}>
                      {goal.target ? `${goal.value} de ${goal.target}` : goal.value}
                      {reached ? " ✓" : ""}
                    </span>
                  </p>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-charcoal/10">
                    <div className={`h-full rounded-full ${reached ? "bg-sage" : "bg-tan"}`} style={{ width: `${goal.target ? Math.min(100, (goal.value / goal.target) * 100) : 0}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="label-caps mb-1 mt-5">Observação do dia</p>
          <p className="whitespace-pre-wrap break-words text-[13px] text-charcoal/75">{day.note || "Nenhuma observação."}</p>
        </aside>
      </div>
    </>
  );
}

/* ---------- Comercial: por negociação ---------- */

type LeadStatus = "" | "andamento" | "atrasados" | "ganhos" | "perdidos";
export const leadStatus = (lead: HistoryLead): Exclude<LeadStatus, ""> => (lead.status === "won" ? "ganhos" : lead.status === "lost" ? "perdidos" : lead.late ? "atrasados" : "andamento");
const LEAD_STATUS: { id: LeadStatus; label: string; tone: string }[] = [
  { id: "", label: "Todos", tone: "text-charcoal" },
  { id: "andamento", label: "Em andamento", tone: "text-tan" },
  { id: "atrasados", label: "Atrasados", tone: "text-burgundy" },
  { id: "ganhos", label: "Ganhos", tone: "text-sage" },
  { id: "perdidos", label: "Perdidos", tone: "text-charcoal/50" },
];

function leadRow(lead: HistoryLead, today: string): GridRow {
  const due = lead.nextActionDate;
  const cells = lead.stages.map((stage, index): GridCell => {
    const date = shortDay(localDay(stage.at));
    if (lead.status === "won" || index < lead.stageIndex) return { text: date ? `✓ ${date}` : "✓", tone: "done" };
    if (index > lead.stageIndex) return { text: "", tone: "empty" };
    if (lead.status === "lost") return { text: "✕", tone: "lost" };
    if (lead.late) return { text: `era ${shortDay(due)}`, tone: "late" };
    return { text: date ? `desde ${date}` : "atual", tone: "current" };
  });
  return {
    id: lead._id,
    title: lead.name,
    subtitle: [lead.company, lead.value ? formatCurrencyBRL(lead.value) : ""].filter(Boolean).join(" · "),
    columns: lead.stages.map((stage) => stage.name),
    cells,
    due: lead.status === "won" ? "ganho" : lead.status === "lost" ? "perdido" : lead.late ? "atrasado" : due === today ? "hoje" : shortDay(due) || "sem data",
    dueTone: lead.status === "won" ? "done" : lead.late ? "late" : due === today ? "today" : "plain",
  };
}

export function CommercialLeadsView({ data, query, onEarlier }: { data: CommercialHistory; query: string; onEarlier: () => void }) {
  const [status, setStatus] = useState<LeadStatus>("");
  const [selectedId, setSelectedId] = useState("");
  const [all, setAll] = useState(false);
  const found = data.leads.filter((lead) => hit(query, lead.name, lead.company));
  const shown = found.filter((lead) => !status || leadStatus(lead) === status);
  const selected = shown.find((lead) => lead._id === selectedId) || shown[0];
  const next = selected?.stages[selected.stageIndex + 1];
  return (
    <>
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {LEAD_STATUS.map((item) => {
          const list = found.filter((lead) => !item.id || leadStatus(lead) === item.id);
          return (
            <button key={item.id || "todos"} type="button" aria-pressed={status === item.id} className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition ${status === item.id ? "border-tan bg-tan/10" : "border-transparent bg-charcoal/[0.04] hover:bg-charcoal/[0.07]"}`} onClick={() => setStatus(item.id)}>
              <span className={`text-[22px] font-semibold tabular-nums ${item.tone}`}>{list.length}</span>
              <span className="min-w-0">
                <span className="block text-[12.5px] font-semibold text-charcoal">{item.label}</span>
                <span className="block truncate text-[11.5px] text-charcoal/55">{formatCurrencyBRL(list.reduce((sum, lead) => sum + lead.value, 0))}</span>
              </span>
            </button>
          );
        })}
      </div>
      {shown.length ? (
        <Split
          detail={
            selected ? (
              <HistoryDetail
                title={selected.name}
                subtitle={[selected.company, selected.value ? formatCurrencyBRL(selected.value) : ""].filter(Boolean).join(" · ")}
                tone={selected.status === "won" ? "done" : selected.late ? "late" : "current"}
                stage={{
                  kicker: selected.status === "won" ? "Ganho" : selected.status === "lost" ? "Perdido" : selected.stageIndex >= 0 ? `Etapa ${selected.stageIndex + 1} de ${selected.stages.length}${selected.late ? " · atrasada" : ""}` : "Etapa",
                  name: selected.stage || "—",
                  hint: selected.status === "open" ? [next ? `depois: ${next.name}` : "", selected.nextActionDate ? `próxima ação ${shortDay(selected.nextActionDate)}` : ""].filter(Boolean).join(" · ") : "",
                }}
                events={selected.events.map((event, index) => ({ key: String(index), when: `${dayName(localDay(event.at))}, ${clock(event.at)}`, title: event.text, text: event.by }))}
                all={all}
                onToggleAll={() => setAll(!all)}
                action={
                  <Link href={`/crm/${selected._id}`} className="btn-primary flex h-11 w-full items-center justify-center rounded-full">
                    Abrir no CRM
                  </Link>
                }
              />
            ) : null
          }
        >
          {(open) => {
            const select = (id: string) => {
              setSelectedId(id);
              setAll(false);
              open();
            };
            return (
              <>
                <StageGrid title="Propostas" rows={shown.filter((lead) => lead.group === "propostas").map((lead) => leadRow(lead, data.today))} selectedId={selected?._id || ""} onSelect={select} />
                <StageGrid title="Prospecção" rows={shown.filter((lead) => lead.group === "prospeccao").map((lead) => leadRow(lead, data.today))} selectedId={selected?._id || ""} onSelect={select} />
              </>
            );
          }}
        </Split>
      ) : (
        <p className="card p-10 text-center text-sm text-charcoal/55">Nenhuma negociação neste período.</p>
      )}
      <button type="button" className="mt-3 text-[12.5px] font-semibold text-tan hover:underline" onClick={onEarlier}>
        Carregar semanas anteriores
      </button>
    </>
  );
}
