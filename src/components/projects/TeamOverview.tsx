import { useEffect, useState } from "react";
import EntityAvatar from "@/components/base/Avatar";
import { useActiveTimer } from "@/contexts/TimerContext";
import { apiError } from "@/lib/errors";
import { formatDuration, timeApi, type TeamMember } from "@/lib/time";

type TeamRow = TeamMember;

type Range = "today" | "week";

function StatusLabel({ row }: { row: TeamRow }) {
  if (row.status === "ativo") {
    const what = row.current?.taskTitle || row.current?.projectName;
    return (
      <span className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-charcoal">
        <span className="h-2 w-2 shrink-0 rounded-full bg-gold" aria-hidden />
        <span className="truncate">Em atividade{what ? ` · ${what}` : ""}</span>
      </span>
    );
  }
  // Sem timer (antes "Livre"): não mostra status.
  if (row.status !== "pausa") return null;
  return (
    <span className="flex items-center gap-2 text-[13px] font-medium text-charcoal/75">
      <span className="h-2 w-2 shrink-0 rounded-full bg-charcoal/25" aria-hidden />
      Pausa
    </span>
  );
}

function Metric({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] text-charcoal/55">{label}</p>
      <p className={`text-[15px] font-semibold tabular-nums ${warn ? "text-gold" : "text-charcoal"}`}>{value}</p>
    </div>
  );
}

/** "Visão da equipe": quem está fazendo o quê, carga e atrasos (para o gestor). */
export default function TeamOverview() {
  const [range, setRange] = useState<Range>("today");
  const [rows, setRows] = useState<TeamRow[] | null>(null);
  const [error, setError] = useState("");
  // Recarrega quando o timer de quem está logado inicia ou para.
  const { version } = useActiveTimer();

  useEffect(() => {
    let alive = true;
    const load = () =>
      timeApi
        .team(range)
        .then((list) => {
          if (!alive) return;
          setRows(list || []);
          setError("");
        })
        .catch((err) => {
          if (!alive) return;
          setRows([]);
          setError(apiError(err, "Não foi possível carregar a equipe."));
        });
    void load();
    // Status muda quando alguém inicia/para o timer.
    const timer = window.setInterval(load, 60_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [range, version]);

  return (
    <section className="panel-glass mb-5 p-4 sm:p-6" aria-label="Visão da equipe">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold uppercase tracking-tight text-charcoal sm:text-xl">Visão da equipe</h2>
          <p className="text-[12.5px] text-charcoal/60">Para o gestor: quem está fazendo o quê, carga e atrasos.</p>
        </div>
        <div className="seg" role="tablist" aria-label="Período">
          {(
            [
              ["today", "Hoje"],
              ["week", "Semana"],
            ] as const
          ).map(([value, label]) => (
            <button key={value} type="button" role="tab" aria-selected={range === value} className="seg-item" onClick={() => setRange(value)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {rows === null ? (
        <div className="space-y-2">
          <div className="skeleton h-16" />
          <div className="skeleton h-16" />
        </div>
      ) : !rows.length ? (
        <p className="card-muted p-4 text-sm text-charcoal/60">{error || "Ninguém na equipe ainda."}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => {
            const load = Math.min(100, Math.max(0, Math.round(row.loadPct || 0)));
            return (
              <li
                key={row.userId}
                className="card-muted grid grid-cols-2 items-center gap-x-4 gap-y-3 p-3 sm:p-4 lg:grid-cols-[minmax(150px,1.3fr)_minmax(160px,1.6fr)_repeat(3,minmax(70px,0.6fr))_minmax(120px,1fr)]"
              >
                <div className="col-span-2 flex min-w-0 items-center gap-3 lg:col-span-1">
                  <EntityAvatar name={row.name} image={row.avatar} size={34} />
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-charcoal">{row.name}</p>
                    <p className="truncate text-[11.5px] text-charcoal/55">{row.roleName || row.role || "—"}</p>
                  </div>
                </div>
                {/* Sem status (ninguém no timer): no celular a linha some; no computador a coluna fica vazia. */}
                <div className={`col-span-2 min-w-0 lg:col-span-1 ${row.status === "ativo" || row.status === "pausa" ? "" : "max-lg:hidden"}`}>
                  <StatusLabel row={row} />
                </div>
                <Metric label="Em andamento" value={String(row.openTasks || 0)} />
                <Metric label="Atrasadas" value={String(row.overdueTasks || 0)} warn={row.overdueTasks > 0} />
                <Metric label="Tempo" value={formatDuration(row.sec || 0)} />
                <div className="min-w-0">
                  <p className="text-[11px] text-charcoal/55">Carga {load}%</p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-charcoal/[0.1]" role="progressbar" aria-valuenow={load} aria-valuemin={0} aria-valuemax={100}>
                    <div className={`h-full rounded-full ${load >= 85 ? "bg-gold" : "bg-charcoal/70"}`} style={{ width: `${load}%` }} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
