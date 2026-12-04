import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ListSubheader from "@mui/material/ListSubheader";
import { HiOutlineChevronDown, HiOutlinePlay, HiOutlineStop } from "react-icons/hi2";
import { alertDialog, confirmDialog } from "@/components/ui/DialogHost";
import { useActiveTimer } from "@/contexts/TimerContext";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import { projectsApi } from "@/lib/projects";
import { TimerWorkingOn, useStartWithDemands } from "./TimerTasks";
import {
  dayLabel,
  entryContext,
  entrySeconds,
  entryTaskIds,
  formatClock,
  formatDuration,
  localDay,
  shiftDay,
  timeApi,
  type TimeEntry,
  type TimeSummary,
} from "@/lib/time";

export interface TimerWidgetProps {
  projectId?: string;
  taskId?: string;
  /** Contexto exibido; sem projeto/atividade também vira o rótulo do registro (ex.: "Comercial"). */
  label?: string;
  variant: "hub" | "compact";
  /** compact: mostrar as linhas "Hoje · Nome · 1h 30min" (padrão: sim). */
  showLines?: boolean;
  className?: string;
}

type HubRange = "today" | "week" | "month";
const RANGES: { value: HubRange; label: string; caption: string }[] = [
  { value: "today", label: "Hoje", caption: "hoje" },
  { value: "week", label: "Semana", caption: "na semana" },
  { value: "month", label: "Mês", caption: "no mês" },
];

/** Rótulos rápidos para tempo sem projeto. */
export const QUICK_LABELS = ["Comercial"];

async function guard<T>(action: () => Promise<T>, fallback: string): Promise<T | null> {
  try {
    return await action();
  } catch (error) {
    await alertDialog({ title: "Não foi possível", message: apiError(error, fallback) });
    return null;
  }
}

/** O timer rodando é deste projeto/atividade? */
function matches(entry: TimeEntry | null, projectId?: string, taskId?: string) {
  if (!entry) return false;
  if (taskId) return entryTaskIds(entry).includes(taskId);
  if (projectId) return entry.projectId === projectId;
  return true;
}

/** Linha suave (sparkline) da série de tempo por dia. */
export function TimeSparkline({ series, className = "" }: { series: { date: string; sec: number }[]; className?: string }) {
  const width = 300;
  const height = 64;
  const path = useMemo(() => {
    if (series.length < 2) return null;
    const max = Math.max(...series.map((point) => point.sec), 1);
    const points = series.map((point, index) => ({
      x: (index / (series.length - 1)) * width,
      y: height - 6 - (point.sec / max) * (height - 14),
    }));
    let line = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i += 1) {
      const prev = points[i - 1];
      const curr = points[i];
      const mid = (prev.x + curr.x) / 2;
      line += ` C ${mid} ${prev.y}, ${mid} ${curr.y}, ${curr.x} ${curr.y}`;
    }
    return { line, area: `${line} L ${width} ${height} L 0 ${height} Z` };
  }, [series]);
  if (!path) return <div className={className} style={{ height }} />;
  const total = series.reduce((sum, point) => sum + point.sec, 0);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className={`block w-full text-charcoal ${className}`}
      style={{ height }}
      role="img"
      aria-label={`Tempo por dia: ${formatDuration(total)} no período`}
    >
      <defs>
        <linearGradient id="noma-time-spark" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.16" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={path.area} fill="url(#noma-time-spark)" />
      <path d={path.line} fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

interface ProjectOption {
  _id: string;
  name: string;
}

/** Projetos para escolher no timer: os que a pessoa acessa (módulo projetos) e os que usou recentemente. */
function useProjectOptions(enabled: boolean) {
  const { can } = useAuth();
  const [options, setOptions] = useState<ProjectOption[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = async () => {
      const [projects, recent] = await Promise.all([
        can("projetos") ? projectsApi.list().catch(() => []) : Promise.resolve([]),
        timeApi.entries({ from: shiftDay(localDay(), -30) }).catch(() => [] as TimeEntry[]),
      ]);
      const map = new Map<string, ProjectOption>();
      for (const entry of recent) if (entry.projectId && entry.projectName) map.set(entry.projectId, { _id: entry.projectId, name: entry.projectName });
      for (const project of projects as { _id: string; name: string; status?: string }[]) {
        if (project.status === "concluido" || project.status === "cancelado") continue;
        map.set(project._id, { _id: project._id, name: project.name });
      }
      if (alive) setOptions([...map.values()]);
    };
    void load();
    return () => {
      alive = false;
    };
  }, [enabled, can]);
  return options;
}

function HubTimer({ className = "" }: { className?: string }) {
  const timer = useActiveTimer();
  const [range, setRange] = useState<HubRange>("today");
  const [summary, setSummary] = useState<(TimeSummary & { fetchedAt: number }) | null>(null);
  const [pick, setPick] = useState<{ projectId?: string; label?: string; name: string } | null>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const projects = useProjectOptions(Boolean(anchor));
  const starter = useStartWithDemands();

  useEffect(() => {
    let alive = true;
    const fetchedAt = Date.now();
    timeApi
      .summary({ range })
      .then((data) => alive && setSummary({ ...data, fetchedAt }))
      .catch(() => alive && setSummary(null));
    return () => {
      alive = false;
    };
  }, [range, timer.version]);

  // O total do período continua correndo enquanto o timer roda (desde o momento da consulta).
  const liveTotal =
    (summary?.totalSec || 0) + (timer.running && summary ? Math.max(0, Math.floor((Date.now() - summary.fetchedAt) / 1000)) : 0);

  // O seletor "Projeto:" mostra o projeto/rótulo; as demandas aparecem em "Trabalhando em".
  const context = timer.entry ? timer.entry.projectName || timer.entry.label || (timer.entry.tasks?.length ? "Sem projeto" : entryContext(timer.entry)) : pick?.name;
  const caption = RANGES.find((item) => item.value === range)?.caption || "";
  const clock = timer.running ? timer.elapsedSec : 0;

  async function choose(next: { projectId?: string; label?: string; name: string } | null) {
    setAnchor(null);
    setPick(next);
    if (timer.entry) {
      // Troca o projeto do timer que já está rodando.
      await guard(async () => {
        // Trocar o projeto solta as demandas mencionadas (são de outro projeto).
        await timeApi.update(timer.entry!._id, { projectId: next?.projectId || "", taskIds: [], label: next?.label || "" });
        await timer.refresh();
      }, "Não foi possível trocar o projeto.");
    }
  }

  async function reset() {
    if (!timer.entry) return;
    const ok = await confirmDialog({
      title: "Zerar o timer?",
      message: "O tempo que está correndo agora é descartado e não entra nos registros.",
      confirmLabel: "Zerar",
      danger: true,
    });
    if (!ok) return;
    await guard(async () => {
      await timeApi.remove(timer.entry!._id);
      await timer.refresh();
      timer.notifyChange();
    }, "Não foi possível zerar o timer.");
  }

  return (
    <div className={`flex min-w-0 flex-col ${className}`}>
      <header className="mb-3 flex min-h-[32px] items-center justify-between gap-3">
        <h2 className="truncate text-[14px] font-semibold text-charcoal">Timer</h2>
        <div className="seg" role="tablist" aria-label="Período do timer">
          {RANGES.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={range === option.value}
              className="seg-item px-3 py-1 text-[12px]"
              onClick={() => setRange(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </header>

      <p className="text-[44px] font-semibold leading-none tracking-tight text-charcoal [font-variant-numeric:tabular-nums] sm:text-[56px]" aria-live="off">
        {formatClock(clock)}
      </p>

      <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] text-charcoal/55">
        <span>Projeto:</span>
        <button
          type="button"
          className="inline-flex max-w-[220px] items-center gap-0.5 truncate font-semibold text-charcoal/80 hover:text-charcoal"
          onClick={(event) => setAnchor(event.currentTarget)}
          aria-haspopup="menu"
        >
          <span className="truncate">{context || "selecionar"}</span>
          <HiOutlineChevronDown className="shrink-0 text-[12px]" />
        </button>
        <span aria-hidden>·</span>
        <span>
          {formatDuration(liveTotal)} {caption}
        </span>
        <span aria-hidden>·</span>
        <Link href="/registro-de-tempo" className="font-semibold text-tan underline-offset-2 hover:underline">
          ver registros
        </Link>
      </p>
      <TimerWorkingOn className="mt-1" />

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {timer.running ? (
          <button type="button" className="pill is-active h-10 gap-1.5 px-5" disabled={timer.busy} onClick={() => void guard(timer.stop, "Não foi possível parar o timer.")}>
            <HiOutlineStop className="text-[15px]" /> Parar
          </button>
        ) : (
          <button
            type="button"
            className="pill is-active h-10 gap-1.5 px-5"
            disabled={timer.busy}
            onClick={() => starter.begin({ projectId: pick?.projectId, label: pick?.label })}
          >
            <HiOutlinePlay className="text-[15px]" /> Iniciar
          </button>
        )}
        <button type="button" className="btn-secondary h-10 px-5" disabled={!timer.running || timer.busy} onClick={() => void reset()}>
          Zerar
        </button>
      </div>

      <TimeSparkline series={summary?.series || []} className="mt-5" />
      {starter.modal}

      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        slotProps={{ paper: { sx: { width: 260, maxHeight: 360, mt: 0.5 } } }}
      >
        <MenuItem onClick={() => void choose(null)} sx={{ fontSize: 13 }}>
          Sem projeto
        </MenuItem>
        {QUICK_LABELS.map((label) => (
          <MenuItem key={label} onClick={() => void choose({ label, name: label })} sx={{ fontSize: 13 }}>
            {label}
          </MenuItem>
        ))}
        {projects.length ? <ListSubheader sx={{ fontSize: 11, lineHeight: "28px" }}>Projetos</ListSubheader> : null}
        {projects.map((project) => (
          <MenuItem key={project._id} onClick={() => void choose({ projectId: project._id, name: project.name })} sx={{ fontSize: 13 }}>
            <span className="truncate">{project.name}</span>
          </MenuItem>
        ))}
      </Menu>
    </div>
  );
}

function CompactTimer({ projectId, taskId, label, showLines = true, className = "" }: Omit<TimerWidgetProps, "variant">) {
  const timer = useActiveTimer();
  const starter = useStartWithDemands();
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const mine = matches(timer.entry, projectId, taskId) && (projectId || taskId || label) ? timer.entry : null;
  const elsewhere = timer.running && !mine;

  useEffect(() => {
    if (!showLines || (!projectId && !taskId)) return;
    let alive = true;
    const today = localDay();
    timeApi
      .entries({ from: shiftDay(today, -1), to: today, projectId: taskId ? undefined : projectId, taskId })
      .then((data) => alive && setEntries(data))
      .catch(() => alive && setEntries([]));
    return () => {
      alive = false;
    };
  }, [projectId, taskId, showLines, timer.version]);

  const lines = useMemo(() => {
    const now = Date.now();
    const groups = new Map<string, { day: string; name: string; sec: number }>();
    for (const entry of entries) {
      const day = localDay(entry.startedAt);
      const key = `${day}:${entry.userId}`;
      const sec = entry.endedAt ? entrySeconds(entry, now) : timer.entry?._id === entry._id ? timer.elapsedSec : entrySeconds(entry, now);
      const group = groups.get(key) || { day, name: entry.userName, sec: 0 };
      group.sec += sec;
      groups.set(key, group);
    }
    return [...groups.values()].sort((a, b) => (a.day === b.day ? b.sec - a.sec : b.day.localeCompare(a.day)));
  }, [entries, timer.entry, timer.elapsedSec]);

  function start() {
    // Pergunta as demandas (a desta tela já vem marcada).
    starter.begin({ projectId, label: projectId || taskId ? undefined : label }, taskId ? [taskId] : [], projectId);
  }

  return (
    <div className={`min-w-0 ${className}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[30px] font-semibold leading-none tracking-tight text-charcoal [font-variant-numeric:tabular-nums]">
          {formatClock(mine ? timer.elapsedSec : 0)}
        </span>
        {mine ? (
          <button type="button" className="pill is-active h-9 gap-1.5 px-4" disabled={timer.busy} onClick={() => void guard(timer.stop, "Não foi possível parar o timer.")}>
            <HiOutlineStop className="text-[14px]" /> Parar
          </button>
        ) : (
          <button type="button" className="pill is-active h-9 gap-1.5 px-4" disabled={timer.busy} onClick={start}>
            <HiOutlinePlay className="text-[14px]" /> Iniciar timer
          </button>
        )}
      </div>
      {mine ? <TimerWorkingOn className="mt-2" projectId={projectId} /> : null}
      {elsewhere && timer.entry ? (
        <p className="mt-2 text-[12px] text-charcoal/50">
          Timer rodando em <span className="font-semibold text-charcoal/70">{entryContext(timer.entry)}</span> — iniciar aqui encerra aquele.
        </p>
      ) : null}
      {showLines && lines.length ? (
        <ul className="mt-3">
          {lines.map((line) => (
            <li
              key={`${line.day}:${line.name}`}
              className="flex items-center justify-between gap-3 border-b border-charcoal/[0.06] py-2 text-[13px] last:border-b-0"
            >
              <span className="min-w-0 truncate text-charcoal/55">
                {dayLabel(line.day)} <span className="ml-1.5 text-charcoal/80">{line.name}</span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums text-charcoal">{formatDuration(line.sec)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {starter.modal}
    </div>
  );
}

/**
 * Timer compartilhado (o mesmo em todo o sistema, via useActiveTimer).
 * - hub: Hoje/Semana/Mês, relógio grande, escolha de projeto, Iniciar/Parar/Zerar e gráfico do período;
 * - compact: relógio + Iniciar timer/Parar para o projeto/demanda e o tempo de hoje e ontem por pessoa.
 */
export default function TimerWidget({ variant, ...props }: TimerWidgetProps) {
  if (variant === "hub") return <HubTimer className={props.className} />;
  return <CompactTimer {...props} />;
}
