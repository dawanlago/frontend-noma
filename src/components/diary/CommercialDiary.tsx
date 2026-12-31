import { useState } from "react";
import Link from "next/link";
import TaskCreateModal from "@/components/tasks/TaskCreateModal";
import Modal from "@/components/ui/Modal";
import { showToast } from "@/components/ui/Toast";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { apiError } from "@/lib/errors";
import { diaryApi, type CommercialDiary as Data, type DiaryActivity } from "@/lib/diary";
import { tasksApi } from "@/lib/tasks";
import { formatCurrencyBRL, maskCurrencyBRL, parseCurrencyBRL } from "@/utils/format";
import DiaryGuides from "./DiaryGuides";
import { DoneCircle, Ring, addDays, longDate, panelClass, shortDay, weekday } from "./ui";

/* Diário comercial: metas do dia, atividades por horário, próximos dias e a meta do mês. */

export function ActivityRow({ item, current, onToggle, busy }: { item: DiaryActivity; current?: boolean; onToggle?: () => void; busy?: boolean }) {
  const { labelOf } = useWorkspace();
  return (
    <li className={`flex items-center gap-3 rounded-xl px-2 py-1.5 ${current ? "bg-tan/15" : ""} ${busy ? "opacity-60" : ""}`}>
      <span className={`w-10 shrink-0 text-right text-[12px] tabular-nums ${item.late ? "font-semibold text-burgundy" : current ? "font-semibold text-tan" : "text-charcoal/50"}`}>{item.late ? shortDay(item.dueDate) : item.time || "—"}</span>
      <DoneCircle done={item.done} late={item.late} label={item.done ? `Reabrir ${item.title}` : `Concluir ${item.title}`} disabled={busy} onClick={onToggle} />
      <Link href={item.link} className="min-w-0 flex-1">
        <span className={`block truncate text-[13.5px] font-semibold ${item.done ? "text-charcoal/50" : "text-charcoal"}`}>{item.title}</span>
        <span className="block truncate text-[11.5px] text-charcoal/50">{[item.subtitle, item.late ? "atrasada" : ""].filter(Boolean).join(" · ")}</span>
      </Link>
      <span className={`hidden max-w-[130px] shrink-0 truncate text-[12px] sm:block ${current ? "text-tan" : "text-charcoal/50"}`}>{item.type ? labelOf("taskType", item.type) : ""}</span>
    </li>
  );
}

export default function CommercialDiary({ data, reload }: { data: Data; reload: () => Promise<void> }) {
  const [day, setDay] = useState(data.week.find((item, index) => index > 0 && item.items.length)?.date || addDays(data.today, 1));
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [goal, setGoal] = useState<{ value: string; contracts: string; proposals: string } | null>(null);
  const { labelOf } = useWorkspace();

  const list = [...data.activities].sort((a, b) => Number(b.late) - Number(a.late) || (a.time || "99").localeCompare(b.time || "99"));
  const done = list.filter((item) => item.done).length;
  const currentId = list.find((item) => !item.done && !item.late)?._id;
  const days = data.week.filter((item, index) => index === 0 || ![0, 6].includes(new Date(`${item.date}T12:00:00Z`).getUTCDay()) || item.items.length).slice(0, 5);
  const chosen = data.week.find((item) => item.date === day);
  const pct = data.month.goal ? Math.round((data.month.value / data.month.goal) * 100) : 0;
  const monthName = new Date(`${data.today}T12:00:00`).toLocaleDateString("pt-BR", { month: "long" });

  async function toggle(item: DiaryActivity, undoing = false) {
    setBusy(item._id);
    setError("");
    try {
      await tasksApi.update(item._id, { done: !item.done });
      await reload();
      if (!undoing) showToast({ message: item.done ? `${item.title} reaberta` : `✓ ${item.title} concluída`, action: { label: "Desfazer", onClick: () => void toggle({ ...item, done: !item.done }, true) } });
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar. Tente de novo."));
    } finally {
      setBusy("");
    }
  }

  async function saveGoal() {
    if (!goal) return;
    try {
      await diaryApi.setGoal({ value: parseCurrencyBRL(goal.value), contracts: Number(goal.contracts) || 0, proposals: Number(goal.proposals) || 0 });
      setGoal(null);
      await reload();
    } catch (err) {
      setGoal(null);
      setError(apiError(err, "Não foi possível salvar a meta."));
    }
  }

  return (
    <>
      {error ? <p className="mb-3 text-sm text-burgundy">{error}</p> : null}
      <DiaryGuides guides={data.guides} reload={reload} />
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {data.goals.map((item) => (
          <div key={item.key} className={`${panelClass} flex items-center gap-3 !p-3`}>
            <Ring pct={item.target ? (item.value / item.target) * 100 : 0}>{item.value}</Ring>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold leading-tight text-charcoal">{item.label}</p>
              <p className="mt-0.5 text-[12px] text-charcoal/55">{item.target ? `de ${item.target} hoje` : "hoje"}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <section className={`${panelClass} min-w-0 flex-1 !px-2 sm:!px-3`} aria-label="Atividades de hoje">
          <div className="mb-2 flex items-center px-2">
            <h2 className="text-[15px] font-semibold text-charcoal">
              Atividades de hoje <span className="ml-1 text-[13px] font-normal text-charcoal/50">{list.length ? `${done} de ${list.length}` : ""}</span>
            </h2>
            {data.own ? (
              <button type="button" className="ml-auto text-[13px] font-semibold text-tan hover:underline" onClick={() => setCreating(true)}>
                + Atividade
              </button>
            ) : null}
          </div>
          <ul className="space-y-0.5">
            {list.map((item) => (
              <ActivityRow key={item._id} item={item} current={item._id === currentId} busy={busy === item._id} onToggle={() => void toggle(item)} />
            ))}
          </ul>
          {list.length ? null : <p className="py-10 text-center text-[13.5px] text-charcoal/50">Nenhuma atividade para hoje.</p>}
        </section>
        <aside className="w-full space-y-3 lg:w-[320px] lg:shrink-0">
          <section className={panelClass}>
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-charcoal">Visão geral</h2>
              <Link href="/agenda" className="text-[12.5px] font-semibold text-tan hover:underline">
                Abrir agenda
              </Link>
            </div>
            <div className="flex gap-1.5">
              {days.map((item) => (
                <button key={item.date} type="button" aria-pressed={item.date === day} className={`flex-1 rounded-2xl py-2 text-center transition ${item.date === day ? "bg-tan text-on-accent" : "bg-charcoal/[0.05] text-charcoal hover:bg-charcoal/10"}`} onClick={() => setDay(item.date)}>
                  <span className="block text-[11px] opacity-75">{item.date === data.today ? "Hoje" : weekday(item.date)}</span>
                  <span className="block text-[17px] font-semibold leading-tight">{Number(item.date.slice(8))}</span>
                  <span className="block text-[11px] opacity-75">{item.items.length ? `${item.items.length} ativ.` : "livre"}</span>
                </button>
              ))}
            </div>
            <p className="mb-1.5 mt-3 flex justify-between text-[12.5px]">
              <span className="font-semibold text-charcoal">{day === data.today ? "Hoje" : longDate(day)}</span>
              <span className="text-charcoal/50">
                {chosen?.items.length || 0} {chosen?.items.length === 1 ? "atividade" : "atividades"}
              </span>
            </p>
            <ul className="space-y-1.5">
              {(chosen?.items || []).slice(0, 4).map((item) => (
                <li key={item._id}>
                  <Link href={item.link} className="flex items-center gap-2.5 rounded-xl border-l-[3px] border-tan bg-charcoal/[0.05] px-3 py-2 hover:bg-charcoal/[0.08]">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-charcoal">{item.title}</span>
                      <span className="block truncate text-[11.5px] text-charcoal/50">{[item.type ? labelOf("taskType", item.type) : "", item.subtitle].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="shrink-0 text-[12px] font-semibold tabular-nums text-charcoal">{item.time}</span>
                  </Link>
                </li>
              ))}
              {(chosen?.items.length || 0) > 4 ? <li className="px-1 text-[12px] text-charcoal/50">+ {chosen!.items.length - 4} na agenda</li> : null}
            </ul>
          </section>
          <section className={panelClass}>
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-charcoal">Meta de {monthName}</h2>
              {data.own ? (
                <button type="button" className="text-[12.5px] font-semibold text-tan hover:underline" onClick={() => setGoal({ value: maskCurrencyBRL(data.month.goal), contracts: String(data.month.contractsGoal || ""), proposals: String(data.month.proposalsGoal || "") })}>
                  {data.month.goal ? "editar" : "definir"}
                </button>
              ) : null}
            </div>
            <div className="flex items-center gap-4">
              <Ring pct={pct} size={84}>
                <span className="text-[16px]">{data.month.goal ? `${pct}%` : "–"}</span>
              </Ring>
              <div className="min-w-0 space-y-0.5 text-[12.5px] text-charcoal/60">
                <p>
                  <span className="text-[14px] font-semibold text-charcoal">{formatCurrencyBRL(data.month.value)}</span>
                  {data.month.goal ? ` de ${formatCurrencyBRL(data.month.goal)}` : ""}
                </p>
                <p>
                  Contratos <b className="font-semibold text-charcoal">{data.month.contracts}</b>
                  {data.month.contractsGoal ? ` de ${data.month.contractsGoal}` : ""}
                </p>
                <p>
                  Propostas <b className="font-semibold text-charcoal">{data.month.proposals}</b>
                  {data.month.proposalsGoal ? ` de ${data.month.proposalsGoal}` : ""}
                </p>
              </div>
            </div>
          </section>
        </aside>
      </div>
      <TaskCreateModal
        open={creating}
        defaults={{ dueDate: data.today }}
        onClose={() => setCreating(false)}
        onCreated={() => {
          setCreating(false);
          void reload();
        }}
      />
      <Modal
        open={Boolean(goal)}
        onClose={() => setGoal(null)}
        title={`Meta de ${monthName}`}
        footer={
          <div className="flex w-full justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setGoal(null)}>
              Cancelar
            </button>
            <button type="button" className="btn-primary" onClick={() => void saveGoal()}>
              Salvar
            </button>
          </div>
        }
      >
        {goal ? (
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ["value", "Vendas (R$)"],
                ["contracts", "Contratos"],
                ["proposals", "Propostas"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="block">
                <span className="label-caps mb-1.5 block">{label}</span>
                <input className="input-search" inputMode="numeric" value={goal[key]} onChange={(event) => setGoal({ ...goal, [key]: key === "value" ? maskCurrencyBRL(event.target.value) : event.target.value.replace(/\D/g, "").slice(0, 4) })} />
              </label>
            ))}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
