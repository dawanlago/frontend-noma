import { useCallback, useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineArrowLeft, HiOutlinePencilSquare, HiOutlinePlay, HiOutlinePlus, HiOutlineStop, HiOutlineTrash, HiOutlineXMark } from "react-icons/hi2";
import TimeEntryModal, { type ProjectChoice } from "@/components/time/TimeEntryModal";
import { TimerWorkingOn, useStartWithDemands } from "@/components/time/TimerTasks";
import { QUICK_LABELS } from "@/components/time/TimerWidget";
import { alertDialog, confirmDialog } from "@/components/ui/DialogHost";
import { useAuth } from "@/contexts/AuthContext";
import { useActiveTimer } from "@/contexts/TimerContext";
import { api } from "@/lib/api";
import { apiError } from "@/lib/errors";
import { projectsApi } from "@/lib/projects";
import {
  clockTime,
  dayLabel,
  entrySeconds,
  entryTasksLabel,
  formatClock,
  formatDuration,
  localDay,
  shiftDay,
  timeApi,
  type TimeEntry,
} from "@/lib/time";

/** Filtro de projeto/rótulo: "p:<id>" (projeto) ou "l:<rótulo>" (tempo sem projeto). */
type FilterKey = string;
const keyOf = (entry: Pick<TimeEntry, "projectId" | "label">): FilterKey =>
  entry.projectId ? `p:${entry.projectId}` : entry.label ? `l:${entry.label}` : "l:";
const nameOf = (entry: Pick<TimeEntry, "projectId" | "projectName" | "label">) =>
  entry.projectId ? entry.projectName || "Projeto" : entry.label || "Sem projeto";

interface Pick_ {
  key: FilterKey;
  name: string;
  projectId?: string;
  label?: string;
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <p className="stat-label">{label}</p>
      <p className="stat-number truncate">{value}</p>
      {hint ? <p className="mt-0.5 truncate text-[11.5px] text-charcoal/50">{hint}</p> : null}
    </div>
  );
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

export default function TimeLogPage() {
  const router = useRouter();
  const { user, can, seesAll } = useAuth();
  const timer = useActiveTimer();
  const starter = useStartWithDemands();
  const isManager = user?.role === "admin" || seesAll("projetos");
  const taskFilter = typeof router.query.taskId === "string" ? router.query.taskId : "";
  const projectFilter = typeof router.query.projectId === "string" ? router.query.projectId : "";

  const [days, setDays] = useState(30);
  const [entries, setEntries] = useState<TimeEntry[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<FilterKey>("");
  const [person, setPerson] = useState("");
  const [people, setPeople] = useState<{ _id: string; name: string }[]>([]);
  const [projects, setProjects] = useState<ProjectChoice[]>([]);
  const [pick, setPick] = useState<Pick_ | null>(null);
  const [editing, setEditing] = useState<TimeEntry | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const today = localDay();

  const load = useCallback(async () => {
    try {
      const data = await timeApi.entries({
        from: shiftDay(localDay(), -days),
        taskId: taskFilter || undefined,
        projectId: projectFilter || undefined,
        userId: person || undefined,
      });
      setEntries(data);
      setError("");
    } catch (err) {
      setError(apiError(err, "Não foi possível carregar os registros."));
      setEntries((previous) => previous || []);
    }
  }, [days, taskFilter, projectFilter, person]);

  useEffect(() => {
    if (!router.isReady) return;
    void load();
  }, [router.isReady, load, timer.version]);

  useEffect(() => {
    if (!isManager) return;
    api
      .get<{ data: { _id: string; name: string; isActive?: boolean }[] }>("/users")
      .then((response) => setPeople(response.data.data.filter((item) => item.isActive !== false).sort((a, b) => a.name.localeCompare(b.name))))
      .catch(() => setPeople([]));
  }, [isManager]);

  useEffect(() => {
    if (!can("projetos")) return;
    projectsApi
      .list()
      .then((list) =>
        setProjects(list.filter((item) => item.status !== "concluido" && item.status !== "cancelado").map((item) => ({ _id: item._id, name: item.name }))),
      )
      .catch(() => setProjects([]));
  }, [can]);

  const now = Date.now();
  const secOf = useCallback((entry: TimeEntry) => (timer.entry?._id === entry._id ? timer.elapsedSec : entrySeconds(entry, now)), [timer.entry, timer.elapsedSec, now]);

  // Chips do timer: projetos usados recentemente (por mim) + os em andamento + rótulos rápidos.
  const timerChoices = useMemo(() => {
    const map = new Map<FilterKey, Pick_>();
    for (const entry of entries || []) {
      if (entry.userId !== user?._id) continue;
      if (entry.projectId) map.set(keyOf(entry), { key: keyOf(entry), name: nameOf(entry), projectId: entry.projectId });
    }
    for (const project of projects) {
      if (map.size >= 6) break;
      map.set(`p:${project._id}`, { key: `p:${project._id}`, name: project.name, projectId: project._id });
    }
    const list = [...map.values()].slice(0, 6);
    for (const label of QUICK_LABELS) list.push({ key: `l:${label}`, name: label, label });
    return list;
  }, [entries, projects, user?._id]);

  const runningKey = timer.entry ? keyOf(timer.entry) : "";
  const activeChoice = timer.running ? runningKey : pick?.key || "";

  async function choose(choice: Pick_) {
    const next = pick?.key === choice.key ? null : choice;
    setPick(next);
    if (timer.entry) {
      try {
        // Trocar o projeto solta as demandas mencionadas.
        await timeApi.update(timer.entry._id, { projectId: next?.projectId || "", taskIds: [], label: next?.label || "" });
        await timer.refresh();
        timer.notifyChange();
      } catch (err) {
        await alertDialog({ title: "Não foi possível trocar o projeto", message: apiError(err, "Tente de novo.") });
      }
    }
  }

  async function toggleTimer() {
    try {
      if (timer.running) await timer.stop();
      else starter.begin({ projectId: pick?.projectId, label: pick?.label });
    } catch (err) {
      await alertDialog({ title: "Não foi possível", message: apiError(err, "Tente de novo.") });
    }
  }

  async function remove(entry: TimeEntry) {
    const ok = await confirmDialog({
      title: "Excluir este registro?",
      message: `${nameOf(entry)} · ${formatDuration(secOf(entry))}. Não dá para desfazer.`,
      confirmLabel: "Excluir",
      danger: true,
    });
    if (!ok) return;
    try {
      await timeApi.remove(entry._id);
      if (timer.entry?._id === entry._id) await timer.refresh();
      timer.notifyChange();
    } catch (err) {
      await alertDialog({ title: "Não foi possível excluir", message: apiError(err, "Tente de novo.") });
    }
  }

  // Estatísticas (sem o filtro de chips; respeitam pessoa/projeto/demanda da URL).
  const stats = useMemo(() => {
    const list = entries || [];
    const weekStart = shiftDay(today, -6);
    const todayList = list.filter((entry) => localDay(entry.startedAt) === today);
    const weekList = list.filter((entry) => localDay(entry.startedAt) >= weekStart);
    const byProject = new Map<FilterKey, { name: string; sec: number }>();
    for (const entry of weekList) {
      const key = keyOf(entry);
      const item = byProject.get(key) || { name: nameOf(entry), sec: 0 };
      item.sec += secOf(entry);
      byProject.set(key, item);
    }
    const top = [...byProject.values()].sort((a, b) => b.sec - a.sec)[0];
    return {
      todaySec: todayList.reduce((sum, entry) => sum + secOf(entry), 0),
      todayCount: todayList.length,
      weekSec: weekList.reduce((sum, entry) => sum + secOf(entry), 0),
      weekCount: weekList.length,
      top,
      total: list.length,
    };
  }, [entries, today, secOf]);

  const filterChips = useMemo(() => {
    const map = new Map<FilterKey, string>();
    for (const entry of entries || []) map.set(keyOf(entry), nameOf(entry));
    return [...map.entries()].map(([key, name]) => ({ key, name }));
  }, [entries]);

  const visible = useMemo(() => (entries || []).filter((entry) => !filter || keyOf(entry) === filter), [entries, filter]);

  const groups = useMemo(() => {
    const map = new Map<string, TimeEntry[]>();
    for (const entry of visible) {
      const day = localDay(entry.startedAt);
      map.set(day, [...(map.get(day) || []), entry]);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [visible]);

  const filterTitle = taskFilter
    ? entries?.flatMap((entry) => entry.tasks || []).find((task) => task._id === taskFilter)?.title ||
      entries?.find((entry) => entry.taskId === taskFilter)?.taskTitle ||
      "demanda"
    : projectFilter
      ? entries?.find((entry) => entry.projectId === projectFilter)?.projectName || "projeto"
      : "";

  const canEdit = (entry: TimeEntry) => entry.userId === user?._id || isManager;

  return (
    <>
      <Head>
        <title>Registro de tempo | Noma</title>
      </Head>

      <header className="mb-5 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <p className="text-[11.5px] font-medium text-charcoal/45">Rotina</p>
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal">Registro de tempo</h1>
          <p className="mt-0.5 text-[13px] text-charcoal/60">Tudo que o timer registra fica salvo aqui, ligado ao projeto, à atividade e a quem trabalhou.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          >
            <HiOutlinePlus className="h-4 w-4" /> Lançar tempo
          </button>
          <Link href="/" className="btn-secondary">
            <HiOutlineArrowLeft className="h-4 w-4" /> Painel
          </Link>
        </div>
      </header>

      {/* Timer */}
      <section className="panel-glass mb-6 flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between" aria-label="Timer">
        <div className="flex min-w-0 flex-col gap-4 md:flex-row md:items-center md:gap-6">
          <div className="shrink-0">
            <p className="label-caps">Timer</p>
            <p className="mt-1 text-[40px] font-semibold leading-none tracking-tight text-charcoal [font-variant-numeric:tabular-nums] sm:text-[48px]">
              {formatClock(timer.elapsedSec)}
            </p>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2" role="group" aria-label="Projeto do timer">
            {timerChoices.map((choice) => (
              <button key={choice.key} type="button" className="pill max-w-[220px]" aria-pressed={activeChoice === choice.key} onClick={() => void choose(choice)}>
                <span className="truncate">{choice.name}</span>
              </button>
            ))}
            {timer.running && timer.entry && !timerChoices.some((choice) => choice.key === runningKey) ? (
              <span className="pill is-active max-w-[260px]">
                <span className="truncate">{nameOf(timer.entry)}</span>
              </span>
            ) : null}
            <TimerWorkingOn className="w-full" />
          </div>
        </div>
        <button type="button" className="pill is-active h-11 shrink-0 gap-1.5 self-start px-6 md:self-auto" disabled={timer.busy} onClick={() => void toggleTimer()}>
          {timer.running ? <HiOutlineStop className="h-4 w-4" /> : <HiOutlinePlay className="h-4 w-4" />}
          {timer.running ? "Parar" : "Iniciar"}
        </button>
      </section>

      {/* Resumo */}
      <div className="mb-6 grid grid-cols-2 gap-x-4 gap-y-5 border-b border-charcoal/[0.08] pb-6 md:grid-cols-4">
        <Stat label="Hoje" value={entries ? formatDuration(stats.todaySec) : "—"} hint={entries ? `${stats.todayCount} ${stats.todayCount === 1 ? "registro" : "registros"}` : undefined} />
        <Stat
          label="Últimos 7 dias"
          value={entries ? formatDuration(stats.weekSec) : "—"}
          hint={entries ? `${stats.weekCount} ${stats.weekCount === 1 ? "registro" : "registros"}` : undefined}
        />
        <Stat label="Projeto com mais tempo" value={stats.top?.name || "—"} hint={stats.top ? `${formatDuration(stats.top.sec)} em 7 dias` : undefined} />
        <Stat label="Registros" value={entries ? String(stats.total) : "—"} hint={`últimos ${days} dias`} />
      </div>

      {/* Filtros */}
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="group" aria-label="Filtrar por projeto">
          <button type="button" className="pill" aria-pressed={!filter} onClick={() => setFilter("")}>
            Todos
          </button>
          {filterChips.map((chip) => (
            <button key={chip.key} type="button" className="pill max-w-[220px]" aria-pressed={filter === chip.key} onClick={() => setFilter(filter === chip.key ? "" : chip.key)}>
              <span className="truncate">{chip.name}</span>
            </button>
          ))}
        </div>
        {isManager && people.length ? (
          <label className="flex shrink-0 items-center gap-2 text-[12.5px] text-charcoal/60">
            Pessoa
            <select className="input-search !w-auto min-w-[180px] !py-1.5" value={person} onChange={(event) => setPerson(event.target.value)}>
              <option value="">Toda a equipe</option>
              {people.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {filterTitle ? (
        <p className="mb-4 flex flex-wrap items-center gap-2 text-[13px] text-charcoal/60">
          Mostrando o tempo de <span className="font-semibold text-charcoal">{filterTitle}</span> (toda a equipe).
          <Link href="/registro-de-tempo" className="inline-flex items-center gap-1 font-semibold text-tan hover:underline">
            <HiOutlineXMark className="h-3.5 w-3.5" /> Limpar
          </Link>
        </p>
      ) : null}

      {error ? <p className="mb-3 text-sm text-burgundy">{error}</p> : null}

      {entries === null ? (
        <div className="space-y-2">
          {[0, 1, 2].map((item) => (
            <div key={item} className="skeleton h-16 rounded-2xl" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <div className="card-muted px-5 py-10 text-center">
          <p className="text-[14px] font-semibold text-charcoal">Nenhum registro {filter ? "neste filtro" : `nos últimos ${days} dias`}.</p>
          <p className="mt-1 text-[13px] text-charcoal/55">Inicie o timer acima ou use “Lançar tempo” para registrar o que já foi feito.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map(([day, list]) => (
            <section key={day} aria-label={dayLabel(day, today)}>
              <header className="mb-2 flex items-center justify-between gap-3">
                <h2 className="text-[14px] font-semibold capitalize text-charcoal">{dayLabel(day, today)}</h2>
                <span className="text-[12px] text-charcoal/50 [font-variant-numeric:tabular-nums]">{formatDuration(list.reduce((sum, entry) => sum + secOf(entry), 0))}</span>
              </header>
              <ul className="space-y-1.5">
                {list.map((entry) => {
                  const live = !entry.endedAt;
                  const tasksLabel = entryTasksLabel(entry);
                  const title = tasksLabel || entry.description || nameOf(entry);
                  const subtitle = tasksLabel && entry.description ? `${nameOf(entry)} · ${entry.description}` : nameOf(entry);
                  return (
                    <li key={entry._id} className="card-muted group flex items-center gap-3 px-4 py-3 sm:gap-5">
                      <span className="hidden w-[104px] shrink-0 text-[12px] text-charcoal/55 [font-variant-numeric:tabular-nums] sm:block">
                        {clockTime(entry.startedAt)} – {live ? "agora" : clockTime(entry.endedAt as string)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold text-charcoal" title={title}>
                          {(entry.tasks?.length || 0) > 1 ? <span className="mr-1 hidden font-medium text-charcoal/50 sm:inline">{entry.tasks!.length} demandas:</span> : null}
                          {title}
                        </p>
                        <p className="truncate text-[12px] text-charcoal/50">
                          <span className="sm:hidden [font-variant-numeric:tabular-nums]">
                            {clockTime(entry.startedAt)} – {live ? "agora" : clockTime(entry.endedAt as string)} ·{" "}
                          </span>
                          {title === nameOf(entry) ? (entry.source === "manual" ? "Lançamento manual" : "Timer") : subtitle}
                        </p>
                      </div>
                      <span className="chip hidden shrink-0 bg-charcoal/[0.07] text-charcoal/70 sm:inline-flex" title={entry.userName}>
                        {firstName(entry.userName)}
                      </span>
                      <span className={`w-[72px] shrink-0 text-right text-[14px] font-semibold [font-variant-numeric:tabular-nums] ${live ? "text-tan" : "text-charcoal"}`}>
                        {formatDuration(secOf(entry))}
                      </span>
                      {canEdit(entry) ? (
                        <span className="-mr-2 flex shrink-0 items-center opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                          <button
                            type="button"
                            className="btn-ghost h-8 w-8"
                            aria-label="Editar registro"
                            onClick={() => {
                              setEditing(entry);
                              setModalOpen(true);
                            }}
                          >
                            <HiOutlinePencilSquare className="h-4 w-4" />
                          </button>
                          <button type="button" className="btn-ghost h-8 w-8 hover:text-burgundy" aria-label="Excluir registro" onClick={() => void remove(entry)}>
                            <HiOutlineTrash className="h-4 w-4" />
                          </button>
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          <div className="flex justify-center pt-2">
            <button type="button" className="btn-secondary" onClick={() => setDays((value) => value + 30)}>
              Ver registros mais antigos
            </button>
          </div>
        </div>
      )}

      {starter.modal}
      <TimeEntryModal
        open={modalOpen}
        entry={editing}
        projects={projects}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          timer.notifyChange();
          void timer.refresh();
        }}
      />
    </>
  );
}
