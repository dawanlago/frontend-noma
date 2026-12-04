import Link from "next/link";
import { HiOutlinePlay, HiOutlineStop } from "react-icons/hi2";
import HubCard from "@/components/hub/HubCard";
import { alertDialog } from "@/components/ui/DialogHost";
import { useActiveTimer } from "@/contexts/TimerContext";
import { apiError } from "@/lib/errors";
import type { DashEntry } from "@/lib/myDashboard";
import { clockTime, dayLabel, entryContext, formatClock, localDay } from "@/lib/time";
import { hoursLabel } from "./bits";

/**
 * Registro de tempo: o timer rodando (só no próprio painel) e os últimos registros.
 * "Retomar" começa um timer novo com o mesmo projeto/atividade/rótulo do registro.
 */
export default function TimeTrackingCard({
  entries,
  self,
  className = "",
}: {
  entries: DashEntry[];
  self: boolean;
  className?: string;
}) {
  const timer = useActiveTimer();

  async function run(action: () => Promise<unknown>, fallback: string) {
    try {
      await action();
    } catch (error) {
      await alertDialog({ title: "Não foi possível", message: apiError(error, fallback) });
    }
  }

  const resume = (entry: DashEntry) =>
    run(
      () =>
        timer.start({
          projectId: entry.projectId,
          taskId: entry.taskId,
          taskIds: entry.taskIds?.length ? entry.taskIds : undefined,
          label: entry.projectId || entry.taskId ? undefined : entry.label || undefined,
        }),
      "Não foi possível iniciar o timer.",
    );

  // No próprio painel, a lista usa o timer ao vivo; de outra pessoa, o que veio do servidor.
  const list = self ? entries.filter((entry) => !entry.running) : entries;

  return (
    <HubCard
      title="Registro de tempo"
      className={className}
      action={
        <Link href="/registro-de-tempo" className="text-[12px] font-semibold text-charcoal/50 transition hover:text-charcoal">
          Ver todos
        </Link>
      }
    >
      {self ? (
        <div className="mb-3 flex items-center gap-3 rounded-2xl bg-charcoal/[0.04] p-3">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${timer.running ? "animate-pulse bg-sage" : "bg-charcoal/20"}`} aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-charcoal">{timer.entry ? entryContext(timer.entry) : "Nenhum timer rodando"}</p>
            <p className="text-[12px] text-charcoal/55 [font-variant-numeric:tabular-nums]">
              {timer.running ? formatClock(timer.elapsedSec) : "Retome um registro abaixo ou inicie pelo painel."}
            </p>
          </div>
          {timer.running ? (
            <button
              type="button"
              className="pill is-active h-9 gap-1.5 px-4"
              disabled={timer.busy}
              onClick={() => void run(timer.stop, "Não foi possível parar o timer.")}
            >
              <HiOutlineStop className="h-3.5 w-3.5" /> Parar
            </button>
          ) : null}
        </div>
      ) : null}

      {list.length ? (
        <ul className="-my-1">
          {list.map((entry) => (
            <li key={entry._id} className="flex items-center gap-3 border-b border-charcoal/[0.06] py-2.5 last:border-b-0">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-charcoal">{entryContext(entry)}</p>
                <p className="truncate text-[11.5px] text-charcoal/50">
                  {entry.taskTitle && entry.projectName ? `${entry.projectName} · ` : ""}
                  {dayLabel(localDay(entry.startedAt))} · {clockTime(entry.startedAt)}
                  {entry.running ? " · rodando" : ""}
                </p>
              </div>
              <span className="shrink-0 text-[13px] font-semibold text-charcoal [font-variant-numeric:tabular-nums]">{hoursLabel(entry.durationSec)}</span>
              {self ? (
                <button
                  type="button"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-charcoal/[0.06] text-charcoal/70 transition hover:bg-gold hover:text-on-accent disabled:opacity-40"
                  title="Retomar"
                  aria-label={`Retomar ${entryContext(entry)}`}
                  disabled={timer.busy}
                  onClick={() => void resume(entry)}
                >
                  <HiOutlinePlay className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-6 text-center text-[13px] text-charcoal/50">Nenhum registro de tempo ainda.</p>
      )}
    </HubCard>
  );
}
