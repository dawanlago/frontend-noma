import { useMemo, useState } from "react";
import Link from "next/link";
import { HiArrowUp } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { showToast } from "@/components/ui/Toast";
import { apiError } from "@/lib/errors";
import type { DiaryDemand, DiaryStage, ProductionDiary as Data } from "@/lib/diary";
import { tasksApi } from "@/lib/tasks";
import DiaryGuides from "./DiaryGuides";
import { DoneCircle, StagePills, addDays, clock, demandSubtitle, localDay, panelClass, shortDay, weekday } from "./ui";

/*
 * Diário de produção: as demandas da pessoa em Projetos, por prazo. Um clique na etapa atual conclui e avança;
 * o círculo entrega a demanda (também em Projetos). Tudo pode ser desfeito no aviso que aparece embaixo.
 */

const SHORTCUTS = ["Falta trilha", "Falta material", "Com o cliente"];

interface Group {
  key: string;
  label: string;
  tone?: "late" | "today" | "done";
  items: DiaryDemand[];
}

export function groupDemands(demands: DiaryDemand[], today: string): Group[] {
  const tomorrow = addDays(today, 1);
  const day = new Date(`${today}T12:00:00Z`).getUTCDay();
  const weekEnd = addDays(today, day === 0 ? 0 : 7 - day);
  const nextEnd = addDays(weekEnd, 7);
  const groups = new Map<string, Group>();
  const put = (order: string, label: string, item: DiaryDemand, tone?: Group["tone"]) => {
    const group = groups.get(order) || { key: order, label, tone, items: [] };
    group.items.push(item);
    groups.set(order, group);
  };
  const name = (date: string) => `${weekday(date)} ${Number(date.slice(8))}`;
  for (const item of demands) {
    const due = item.dueDate;
    if (item.done) put("9", "Entregue hoje", item, "done");
    else if (!due) put("8", "Sem prazo", item);
    else if (due < today) put("0", "Atrasada", item, "late");
    else if (due === today) put("1", `Hoje, ${name(due)}`, item, "today");
    else if (due === tomorrow) put("2", `Amanhã, ${name(due)}`, item);
    else if (due <= weekEnd) put(`3${due}`, name(due), item);
    else if (due <= nextEnd) put("4", "Semana que vem", item);
    else put("5", "Mais para frente", item);
  }
  const list = [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
  return list.map((group) => (group.key === "0" && group.items.length > 1 ? { ...group, label: "Atrasadas" } : group));
}

function when(iso: string) {
  const day = localDay(iso);
  const today = localDay(new Date().toISOString());
  return `${day === today ? "Hoje" : day === addDays(today, -1) ? "Ontem" : shortDay(day)}, ${clock(iso)}`;
}

interface DetailProps {
  demand: DiaryDemand;
  busy: boolean;
  onAdvance: () => void;
  onNote: (text: string) => Promise<void>;
}

function DemandDetail({ demand, busy, onAdvance, onNote }: DetailProps) {
  const [tab, setTab] = useState<"alteracoes" | "observacoes">(demand.changes.length && !demand.notes.length ? "alteracoes" : "observacoes");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const stage = demand.stages[demand.current];
  const items: { key: string; text: string; by: string; at: string }[] = tab === "alteracoes" ? demand.changes.map((item, index) => ({ key: `c${index}`, ...item })) : demand.notes.map((item) => ({ key: item._id, ...item }));

  async function send(value: string) {
    if (!value.trim() || sending) return;
    setSending(true);
    await onNote(value.trim())
      .then(() => {
        setText("");
        setTab("observacoes");
      })
      .catch(() => undefined);
    setSending(false);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Link href={demand.link} className="text-[17px] font-semibold leading-snug text-charcoal hover:underline">
            {demand.title}
          </Link>
          <p className="mt-0.5 text-[12.5px] text-charcoal/55">{demandSubtitle(demand)}</p>
        </div>
        {demand.previousDue || demand.late ? <span className="chip shrink-0 bg-burgundy/15 text-burgundy">era {shortDay(demand.late && !demand.done ? demand.dueDate : demand.previousDue || demand.dueDate)}</span> : null}
      </div>
      {demand.stages.length ? (
        <div className="mt-3">
          <p className="flex justify-between text-[13px]">
            <span className="font-semibold text-charcoal">{stage?.name || "Entregue"}</span>
            <span className="tabular-nums text-charcoal/55">
              {Math.min(demand.current + 1, demand.stages.length)} de {demand.stages.length}
            </span>
          </p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-charcoal/10">
            <div className={`h-full rounded-full ${demand.late && !demand.done ? "bg-burgundy" : demand.done ? "bg-sage" : "bg-tan"}`} style={{ width: `${(Math.min(demand.current + 1, demand.stages.length) / demand.stages.length) * 100}%` }} />
          </div>
        </div>
      ) : null}
      <div className="seg mt-4 w-full" role="tablist" aria-label="Alterações e observações">
        <button type="button" role="tab" aria-selected={tab === "alteracoes"} className="seg-item flex-1 py-1.5 text-[12.5px]" onClick={() => setTab("alteracoes")}>
          Alterações {demand.changes.length || ""}
        </button>
        <button type="button" role="tab" aria-selected={tab === "observacoes"} className="seg-item flex-1 py-1.5 text-[12.5px]" onClick={() => setTab("observacoes")}>
          Observações {demand.notes.length || ""}
        </button>
      </div>
      <ul className="mt-3 min-h-[90px] flex-1 space-y-2 overflow-y-auto">
        {items.map((item) => (
          <li key={item.key} className="rounded-xl bg-charcoal/[0.05] px-3 py-2">
            <p className="text-[11.5px] text-charcoal/50">
              {when(item.at)} · {item.by}
            </p>
            <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] text-charcoal">{item.text}</p>
          </li>
        ))}
        {items.length ? null : <li className="py-4 text-center text-[12.5px] text-charcoal/45">{tab === "alteracoes" ? "Nenhuma alteração pedida." : "Nenhuma observação ainda."}</li>}
      </ul>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {SHORTCUTS.map((item) => (
          <button key={item} type="button" className="rounded-full bg-charcoal/[0.06] px-3 py-1 text-[12px] font-medium text-charcoal/75 transition hover:bg-charcoal/10" disabled={sending} onClick={() => void send(item)}>
            {item}
          </button>
        ))}
      </div>
      <form
        className="mt-2 flex items-center gap-1.5 rounded-full bg-charcoal/[0.06] p-1 pl-3.5"
        onSubmit={(event) => {
          event.preventDefault();
          void send(text);
        }}
      >
        <input className="min-w-0 flex-1 bg-transparent text-[13px] text-charcoal outline-none placeholder:text-charcoal/45" value={text} maxLength={2000} placeholder="Escrever observação" aria-label="Escrever observação" onChange={(event) => setText(event.target.value)} />
        <button type="submit" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-charcoal/10 text-charcoal transition enabled:hover:bg-tan enabled:hover:text-on-accent disabled:opacity-50" disabled={!text.trim() || sending} aria-label="Registrar observação">
          <HiArrowUp className="h-4 w-4" />
        </button>
      </form>
      {demand.done ? null : (
        <button type="button" className="btn-primary mt-3 h-11 w-full rounded-full" disabled={busy} onClick={onAdvance}>
          ✓ Concluir {stage ? stage.name.toLowerCase() : "demanda"}
        </button>
      )}
    </div>
  );
}

export default function ProductionDiary({ data, reload }: { data: Data; reload: () => Promise<void> }) {
  const [selectedId, setSelectedId] = useState("");
  const [detailOpen, setDetailOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const groups = useMemo(() => groupDemands(data.demands, data.today), [data.demands, data.today]);
  const open = data.demands.filter((item) => !item.done);
  const selected = data.demands.find((item) => item._id === selectedId) || groups[0]?.items[0];
  const doneToday = data.demands.length - open.length;
  const forToday = doneToday + open.filter((item) => item.dueDate && item.dueDate <= data.today).length;
  const days = Array.from({ length: 14 }, (_, index) => addDays(data.today, index))
    .filter((date, index) => index === 0 || ![0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay()) || open.some((item) => item.dueDate === date))
    .slice(0, 5);

  async function run(demand: DiaryDemand, action: () => Promise<unknown>, message = "", undo?: () => Promise<unknown>) {
    setBusy(demand._id);
    setError("");
    try {
      await action();
      await reload();
      if (message) showToast({ message, ...(undo ? { action: { label: "Desfazer", onClick: () => void run(demand, undo) } } : {}) });
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar. Tente de novo."));
    } finally {
      setBusy("");
    }
  }

  const reopen = (demand: DiaryDemand) => () => tasksApi.update(demand._id, { done: false, ...(demand.phaseId ? { phaseId: demand.phaseId } : {}) });

  function finish(demand: DiaryDemand) {
    if (demand.done) return void run(demand, () => tasksApi.update(demand._id, { done: false }), `${demand.title} reaberta`);
    void run(demand, () => tasksApi.update(demand._id, { done: true }), `✓ ${demand.title} entregue · concluída em Projetos`, reopen(demand));
  }

  function toStage(demand: DiaryDemand, stage: DiaryStage, index: number) {
    if (demand.source === "steps") {
      const done = !stage.done;
      const last = done && demand.stages.every((item) => item.done || item.id === stage.id);
      const undoStep = () => tasksApi.updateStep(demand._id, stage.id, { done: !done });
      // A última etapa entrega a demanda.
      if (last) {
        return void run(
          demand,
          async () => {
            await tasksApi.updateStep(demand._id, stage.id, { done: true });
            await tasksApi.update(demand._id, { done: true });
          },
          `✓ ${demand.title} entregue · concluída em Projetos`,
          async () => {
            await reopen(demand)();
            await undoStep();
          },
        );
      }
      return void run(demand, undoStepOf(demand, stage, done), `${done ? "✓ Etapa concluída" : "Etapa reaberta"}: ${stage.name}`, undoStep);
    }
    // Colunas do projeto: a etapa atual passa para a próxima; outra etapa leva direto para ela.
    const target = index === demand.current ? demand.stages[index + 1] : stage;
    if (!target) return finish(demand);
    void run(demand, () => tasksApi.update(demand._id, { phaseId: target.id }), `✓ ${demand.title} → ${target.name}`, reopen(demand));
  }

  function advance(demand: DiaryDemand) {
    const stage = demand.stages[demand.current];
    if (stage) toStage(demand, stage, demand.current);
    else finish(demand);
  }

  async function addNote(demand: DiaryDemand, text: string) {
    setError("");
    try {
      await tasksApi.addComment(demand._id, text);
      await reload();
    } catch (err) {
      setError(apiError(err, "Não foi possível registrar a observação."));
      throw err;
    }
  }

  const detail = selected ? <DemandDetail key={selected._id} demand={selected} busy={busy === selected._id} onAdvance={() => advance(selected)} onNote={(text) => addNote(selected, text)} /> : null;

  return (
    <>
      {error ? <p className="mb-3 text-sm text-burgundy">{error}</p> : null}
      <DiaryGuides guides={data.guides} reload={reload} />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <section className={`${panelClass} min-w-0 flex-1 !px-2 sm:!px-3`} aria-label="Minhas demandas">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2">
            <h2 className="text-[15px] font-semibold text-charcoal">
              {data.own ? "Minhas demandas" : `Demandas de ${data.person.name}`} <span className="ml-1 text-[13px] font-normal text-charcoal/50">{open.length}</span>
            </h2>
            {forToday ? (
              <div className="ml-auto flex items-center gap-2 text-[12.5px] text-charcoal/60">
                {doneToday} de {forToday} de hoje {doneToday === 1 ? "entregue" : "entregues"}
                <span className="block h-1.5 w-20 overflow-hidden rounded-full bg-charcoal/10">
                  <span className="block h-full rounded-full bg-sage" style={{ width: `${(doneToday / forToday) * 100}%` }} />
                </span>
              </div>
            ) : null}
          </div>
          {groups.map((group) => (
            <div key={group.key} className="mt-3">
              <p className={`label-caps px-2 pb-1 ${group.tone === "late" ? "!text-burgundy" : group.tone === "today" ? "!text-tan" : group.tone === "done" ? "!text-sage" : ""}`}>{group.label}</p>
              <ul>
                {group.items.map((demand) => (
                  <li
                    key={demand._id}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 transition ${selected?._id === demand._id ? "lg:bg-tan/15" : "hover:bg-charcoal/[0.04]"} ${busy === demand._id ? "opacity-60" : ""}`}
                    onClick={() => {
                      setSelectedId(demand._id);
                      if (window.innerWidth < 1024) setDetailOpen(true);
                    }}
                  >
                    <DoneCircle done={demand.done} late={demand.late} label={demand.done ? `Reabrir ${demand.title}` : `Entregar ${demand.title}`} disabled={Boolean(busy)} onClick={() => finish(demand)} />
                    <div className="min-w-0 flex-1 md:w-[190px] md:flex-none">
                      <p className="flex items-center gap-1.5">
                        <button type="button" className={`truncate text-left text-[13.5px] font-semibold ${demand.done ? "text-charcoal/45 line-through" : "text-charcoal"}`}>
                          {demand.title}
                        </button>
                        {demand.rounds ? (
                          <span className="shrink-0 rounded-full bg-tan/20 px-1.5 text-[10.5px] font-semibold text-tan" title={`${demand.rounds} ${demand.rounds === 1 ? "alteração" : "alterações"}`}>
                            R{demand.rounds}
                          </span>
                        ) : null}
                      </p>
                      <p className="truncate text-[11.5px] text-charcoal/50">{demandSubtitle(demand)}</p>
                    </div>
                    <div className="hidden min-w-0 flex-1 md:flex">
                      <StagePills demand={demand} busy={Boolean(busy)} onStage={(stage, index) => toStage(demand, stage, index)} />
                    </div>
                    {!demand.done && demand.stages[demand.current] ? (
                      <button
                        type="button"
                        className={`h-7 max-w-[120px] shrink-0 truncate rounded-full px-3 text-[11.5px] font-medium md:hidden ${demand.late ? "bg-burgundy text-white" : "bg-tan text-on-accent"}`}
                        aria-label={`Concluir ${demand.stages[demand.current].name}`}
                        disabled={Boolean(busy)}
                        onClick={(event) => {
                          event.stopPropagation();
                          advance(demand);
                        }}
                      >
                        {demand.stages[demand.current].name}
                      </button>
                    ) : null}
                    <span className={`w-11 shrink-0 text-right text-[12px] font-medium tabular-nums ${demand.done ? "text-sage" : demand.late ? "text-burgundy" : demand.dueDate === data.today ? "text-tan" : "text-charcoal/55"}`}>
                      {demand.done ? clock(demand.doneAt) : !demand.late && demand.time ? demand.time : shortDay(demand.dueDate)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {data.demands.length ? null : (
            <p className="px-2 py-10 text-center text-[13.5px] text-charcoal/50">Nenhuma demanda em aberto. As demandas de Projetos em que {data.own ? "você é mencionado(a)" : "a pessoa é mencionada"} aparecem aqui.</p>
          )}
        </section>
        <aside className="w-full space-y-3 lg:sticky lg:top-[calc(var(--app-top)+0.75rem)] lg:w-[310px] lg:shrink-0">
          {detail ? <section className={`${panelClass} hidden max-h-[calc(100vh-var(--app-top)-200px)] min-h-[420px] lg:flex`}>{detail}</section> : null}
          <section className={panelClass}>
            <h2 className="mb-2.5 text-[14px] font-semibold text-charcoal">Próximos dias</h2>
            <div className="flex gap-1.5">
              {days.map((date) => {
                const count = open.filter((item) => (date === data.today ? item.dueDate && item.dueDate <= date : item.dueDate === date)).length;
                return (
                  <div key={date} className={`flex-1 rounded-2xl py-2 text-center ${date === data.today ? "bg-tan text-on-accent" : "bg-charcoal/[0.05] text-charcoal"}`}>
                    <p className="text-[11px] opacity-75">{date === data.today ? "Hoje" : weekday(date)}</p>
                    <p className="text-[17px] font-semibold leading-tight">{Number(date.slice(8))}</p>
                    <p className="text-[11px] opacity-75" title={`${count} demandas`}>
                      {count || "–"}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
      <Modal open={detailOpen && Boolean(selected)} onClose={() => setDetailOpen(false)} title="Demanda">
        {detail}
      </Modal>
    </>
  );
}

const undoStepOf = (demand: DiaryDemand, stage: DiaryStage, done: boolean) => () => tasksApi.updateStep(demand._id, stage.id, { done });
