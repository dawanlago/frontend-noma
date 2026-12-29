import { useEffect, useMemo, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import type { IconType } from "react-icons";
import {
  HiCheck,
  HiOutlineCalendarDays,
  HiOutlineCheckCircle,
  HiOutlineClipboardDocumentList,
  HiOutlineArrowPath,
  HiOutlineExclamationTriangle,
  HiOutlinePlus,
  HiOutlineSun,
} from "react-icons/hi2";
import OptionSelect from "@/components/options/OptionSelect";
import ActivityCalendar from "@/components/tasks/ActivityCalendar";
import ActivityBoard, { type ActivityBoardHandle } from "@/components/tasks/ActivityBoard";
import { AvatarStack, TaskIndicators, taskPeople } from "@/components/tasks/TaskBits";
import TaskCreateModal from "@/components/tasks/TaskCreateModal";
import TaskDetailModal from "@/components/tasks/TaskDetailModal";
import { TaskTypeBadge } from "@/components/tasks/TaskType";
import FilterBar from "@/components/ui/FilterBar";
import ListHeader from "@/components/ui/ListHeader";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { boardColumnOf, boardMove, inChanges, type BoardColumn } from "@/lib/activityBoard";
import { foldName } from "@/lib/demandFlow";
import { useTaskLabels } from "@/lib/taskLabels";
import { useOnCreated } from "@/lib/createdEvents";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import { finishTask } from "@/components/projects/FinishDialog";
import { taskBoardHref, tasksApi } from "@/lib/tasks";
import type { Task } from "@/types";
import { formatDateOnly, todayISO } from "@/utils/format";

type StatusFilter = "pending" | "overdue" | "today" | "changes" | "done" | "all";
type GroupKey = "overdue" | "today" | "tomorrow" | "upcoming" | "nodate" | "done";

type View = "list" | "board" | "calendar";
const VIEW_KEY = "noma.atividades.view";

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "overdue", label: "Atrasadas" },
  { value: "pending", label: "Pendentes" },
  { value: "today", label: "Para hoje" },
  { value: "changes", label: "Alterações" },
  { value: "done", label: "Concluídas" },
  { value: "all", label: "Todas" },
];

const GROUPS: { key: GroupKey; label: string; tone: string }[] = [
  { key: "overdue", label: "Atrasadas", tone: "text-burgundy" },
  { key: "today", label: "Hoje", tone: "text-gold" },
  { key: "tomorrow", label: "Amanhã", tone: "text-charcoal" },
  { key: "upcoming", label: "Próximos dias", tone: "text-charcoal" },
  { key: "nodate", label: "Sem data", tone: "text-charcoal/60" },
  { key: "done", label: "Concluídas", tone: "text-sage" },
];

function addDays(iso: string, days: number) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function groupOf(task: Task, today: string, tomorrow: string): GroupKey {
  if (task.done) return "done";
  if (!task.dueDate) return "nodate";
  if (task.dueDate < today) return "overdue";
  if (task.dueDate === today) return "today";
  if (task.dueDate === tomorrow) return "tomorrow";
  return "upcoming";
}

function matchesStatus(task: Task, status: StatusFilter, today: string, changeLabelId?: string) {
  switch (status) {
    case "changes":
      return inChanges(task, changeLabelId);
    case "pending":
      return !task.done;
    case "overdue":
      return !task.done && Boolean(task.dueDate) && task.dueDate < today;
    case "today":
      return !task.done && task.dueDate === today;
    case "done":
      return task.done;
    default:
      return true;
  }
}

function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

function weekday(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day))).replace(".", "");
}

function StatTile({
  icon: Icon,
  label,
  hint,
  value,
  tone,
  active,
  onClick,
}: {
  icon: IconType;
  label: string;
  hint?: string;
  value: number;
  tone: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`card flex items-center gap-3 p-3.5 text-left transition hover:border-tan/30 sm:p-4 ${active ? "!border-tan/50 ring-1 ring-tan/30" : ""}`}
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-beige ${tone}`}>
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-xl font-semibold leading-none text-charcoal [font-variant-numeric:tabular-nums]">{value}</span>
        <span className="mt-1 block truncate text-xs text-charcoal/55">
          {label}
          {hint ? <span className="hidden text-charcoal/45 xl:inline"> · {hint}</span> : null}
        </span>
      </span>
    </button>
  );
}

function TaskRow({ task, today, onOpen, onToggle }: { task: Task; today: string; onOpen: () => void; onToggle: () => void }) {
  const late = !task.done && task.dueDate && task.dueDate < today;
  const people = taskPeople(task);
  return (
    <li
      className="group flex cursor-pointer items-start gap-3 rounded-xl px-2 py-2.5 transition hover:bg-beige sm:px-3"
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget) onOpen();
      }}
    >
      <button
        type="button"
        aria-label={task.done ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
        className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border transition ${task.done ? "border-sage bg-sage text-white" : "border-charcoal/25 bg-surface hover:border-tan"}`}
      >
        {task.done ? <HiCheck className="h-3 w-3" /> : null}
      </button>
      <div className="min-w-0 flex-1">
        <p className={`break-words text-sm font-medium ${task.done ? "text-charcoal/40 line-through" : "text-charcoal"}`}>{task.title}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
          {task.dueDate ? (
            <span className={`inline-flex items-center gap-1 ${task.done ? "text-charcoal/45" : late ? "font-semibold text-burgundy" : task.dueDate === today ? "font-semibold text-gold" : "text-charcoal/55"}`}>
              <HiOutlineCalendarDays className="h-3.5 w-3.5" />
              {formatDateOnly(task.dueDate)}
              {task.time ? ` · ${task.time}` : ""}
            </span>
          ) : task.time ? (
            <span className="text-charcoal/55">{task.time}</span>
          ) : null}
          <TaskTypeBadge type={task.type} />
          {task.projectId ? (
            <Link href={taskBoardHref(task)} onClick={(event) => event.stopPropagation()} className="font-medium text-tan hover:underline">
              {task.projectName || "Projeto"}
            </Link>
          ) : null}
          {task.leadId && !task.projectId ? (
            <Link href={`/crm/${task.leadId}`} onClick={(event) => event.stopPropagation()} className="font-medium text-tan hover:underline">
              {task.leadName || "Negociação"}
            </Link>
          ) : null}
          <TaskIndicators task={task} />
          {task.adjustmentRounds ? (
            <span className={`text-[11.5px] font-semibold tabular-nums ${task.changeRequestOpen && !task.done ? "text-burgundy" : "text-charcoal/55"}`} title="Rodadas de ajuste">
              {task.adjustmentRounds} {task.adjustmentRounds === 1 ? "rodada" : "rodadas"}
            </span>
          ) : null}
        </p>
      </div>
      <div className="hidden shrink-0 items-center gap-2 sm:flex">
        <span className="max-w-[9rem] truncate text-xs text-charcoal/50">{task.ownerName}</span>
        <AvatarStack people={people} />
      </div>
      <div className="shrink-0 sm:hidden">
        <AvatarStack people={people} max={2} size={20} />
      </div>
    </li>
  );
}

export default function TasksPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { labelOf } = useWorkspace();
  const { data, isLoading, error, setData } = useAsyncData(() => resources.tasks.list(), []);
  const { data: users } = useAsyncData(() => resources.users.list(), []);
  const [status, setStatus] = useState<StatusFilter>("pending");
  const [person, setPerson] = useState("");
  const [type, setType] = useState("");
  const [query, setQuery] = useState("");
  const [quick, setQuick] = useState("");
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState<{ title?: string; dueDate?: string } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [view, setView] = useState<View>("list");
  const boardRef = useRef<ActivityBoardHandle>(null);
  // Etiqueta "Alteração" dos projetos: as demandas com ela (ou com pedido de alteração aberto) vão para "Alterações".
  const taskLabels = useTaskLabels();
  const changeLabelId = taskLabels.find((label) => foldName(label.name) === "alteracao")?._id;

  // Concluídas/alteradas por outras pessoas: atualiza ao voltar para a aba e a cada 30s.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      resources.tasks
        .list()
        .then((list) => setData(list))
        .catch(() => undefined);
    };
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [setData]);

  // Lista, quadro ou calendário: lembra a última escolha neste navegador.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_KEY);
      if (saved === "board" || saved === "calendar") setView(saved);
    } catch {
      // Sem acesso ao armazenamento: fica na lista.
    }
  }, []);

  function changeView(next: View) {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_KEY, next);
    } catch {
      // Ignora: a escolha vale só nesta visita.
    }
  }

  /** Cartões de resumo: na lista filtram; no quadro levam à coluna. */
  function pickStatus(next: BoardColumn) {
    if (view === "board") {
      boardRef.current?.focusColumn(next);
      return;
    }
    // No calendário, o resumo abre a lista já filtrada.
    if (view === "calendar") {
      changeView("list");
      setStatus(next);
      return;
    }
    setStatus(status === next && next !== "pending" ? "pending" : next);
  }

  const today = todayISO();
  const tomorrow = addDays(today, 1);
  const tasks = useMemo(() => data || [], [data]);

  // Filtros de pessoa, tipo e busca (o status fica de fora para os contadores).
  const base = useMemo(() => {
    const q = normalize(query.trim());
    return tasks.filter(
      (task) =>
        (!person || task.ownerId === person || (task.assigneeIds || []).includes(person)) &&
        (!type || task.type === type) &&
        (!q || normalize(`${task.title} ${task.leadName || ""} ${task.projectName || ""} ${task.notes || ""}`).includes(q)),
    );
  }, [tasks, person, type, query]);

  const counts = useMemo(() => {
    const result = { pending: 0, overdue: 0, today: 0, week: 0, done: 0, changes: 0, boardPending: 0 };
    const week = addDays(today, 7);
    for (const task of base) {
      if (inChanges(task, changeLabelId)) result.changes += 1;
      if (boardColumnOf(task, today, changeLabelId) === "pending") result.boardPending += 1;
      if (task.done) result.done += 1;
      else {
        result.pending += 1;
        if (task.dueDate && task.dueDate < today) result.overdue += 1;
        if (task.dueDate === today) result.today += 1;
        if (task.dueDate && task.dueDate > today && task.dueDate <= week) result.week += 1;
      }
    }
    return result;
  }, [base, today, changeLabelId]);

  const visible = useMemo(() => base.filter((task) => matchesStatus(task, status, today, changeLabelId)), [base, status, today, changeLabelId]);

  const groups = useMemo(() => {
    const map = new Map<GroupKey, Task[]>();
    for (const task of visible) {
      const key = groupOf(task, today, tomorrow);
      map.set(key, [...(map.get(key) || []), task]);
    }
    // Concluídas: as mais recentes primeiro.
    map.get("done")?.sort((a, b) => String(b.doneAt || b.updatedAt).localeCompare(String(a.doneAt || a.updatedAt)));
    return GROUPS.filter((group) => map.get(group.key)?.length).map((group) => ({ ...group, tasks: map.get(group.key)! }));
  }, [visible, today, tomorrow]);

  // /atividades?novo=1 abre o formulário; ?tarefa=<id> abre o painel da atividade (links dos avisos).
  useEffect(() => {
    if (!router.isReady) return;
    const { novo, tarefa } = router.query;
    if (novo === "1") setCreating({});
    if (typeof tarefa === "string" && tarefa) setOpenId(tarefa);
    if (novo || tarefa) void router.replace({ pathname: router.pathname }, undefined, { shallow: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.novo, router.query.tarefa]);

  function upsert(task: Task) {
    setData((current) => {
      const list = current || [];
      return list.some((item) => item._id === task._id) ? list.map((item) => (item._id === task._id ? { ...item, ...task } : item)) : [...list, task];
    });
  }

  // Criada pelo "Criar" do topo com esta página aberta: entra na lista na hora.
  useOnCreated<Task>("task", upsert);

  /** Quadro: soltar numa coluna conclui, reabre ou muda a data (ver boardMove). */
  async function move(task: Task, target: BoardColumn) {
    const moved = boardMove(task, target, today, changeLabelId);
    if (!moved) return;
    const finish = moved.done ? await finishTask(task) : undefined;
    if (finish === null) return;
    const payload = { ...moved, ...finish };
    setNotice("");
    upsert({ ...task, ...payload, ...(payload.done !== undefined ? { doneAt: payload.done ? new Date().toISOString() : undefined } : {}) });
    try {
      upsert(await tasksApi.update(task._id, payload));
    } catch (err) {
      upsert(task);
      setNotice(apiError(err, "Não foi possível mover a atividade."));
    }
  }

  /** Calendário: soltar em outro dia muda a data. */
  async function reschedule(task: Task, dueDate: string) {
    setNotice("");
    upsert({ ...task, dueDate });
    try {
      upsert(await tasksApi.update(task._id, { dueDate }));
    } catch (err) {
      upsert(task);
      setNotice(apiError(err, "Não foi possível mudar a data."));
    }
  }

  async function toggle(task: Task) {
    const payload = task.done ? { done: false } : await finishTask(task);
    if (!payload) return;
    upsert({ ...task, done: !task.done, doneAt: !task.done ? new Date().toISOString() : undefined });
    try {
      upsert(await tasksApi.update(task._id, payload));
    } catch (err) {
      upsert(task);
      setNotice(apiError(err, "Não foi possível atualizar a atividade."));
    }
  }

  async function quickAdd(event: React.FormEvent) {
    event.preventDefault();
    if (!quick.trim()) return;
    setNotice("");
    try {
      const created = await tasksApi.create({ title: quick.trim(), dueDate: status === "today" ? today : "", ownerId: person || user?._id });
      upsert(created);
      setQuick("");
    } catch (err) {
      setNotice(apiError(err, "Não foi possível criar a atividade."));
    }
  }

  const userOptions = (users || []).filter((item) => item.isActive !== false).map((item) => ({ value: item._id, label: item._id === user?._id ? `${item.name} (eu)` : item.name }));
  const personName = userOptions.find((item) => item.value === person)?.label || "";
  const chips = [
    ...(person ? [{ key: "person", label: personName || "Pessoa", onRemove: () => setPerson("") }] : []),
    ...(type ? [{ key: "type", label: labelOf("taskType", type), onRemove: () => setType("") }] : []),
  ];
  const openTask = openId ? tasks.find((task) => task._id === openId) || null : null;

  return (
    <>
      <Head>
        <title>Atividades | Noma</title>
      </Head>
      <ListHeader
        title="Atividades"
        description="Tudo o que precisa ser feito: suas atividades, as que você participa e as demandas dos projetos."
        actions={
          <button type="button" className="btn-primary" onClick={() => setCreating({})}>
            <HiOutlinePlus className="h-4 w-4" /> Nova atividade
          </button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <StatTile icon={HiOutlineExclamationTriangle} label="Atrasadas" value={counts.overdue} tone="text-burgundy" active={view === "list" && status === "overdue"} onClick={() => pickStatus("overdue")} />
        <StatTile
          icon={HiOutlineClipboardDocumentList}
          label="Pendentes"
          hint={`${counts.week} nos próximos 7 dias`}
          value={view === "board" ? counts.boardPending : counts.pending}
          tone="text-tan"
          active={view === "list" && status === "pending"}
          onClick={() => pickStatus("pending")}
        />
        <StatTile icon={HiOutlineSun} label="Para hoje" value={counts.today} tone="text-gold" active={view === "list" && status === "today"} onClick={() => pickStatus("today")} />
        <StatTile
          icon={HiOutlineArrowPath}
          label="Alterações"
          value={counts.changes}
          tone="text-burgundy"
          active={view === "list" && status === "changes"}
          onClick={() => pickStatus("changes")}
        />
        <StatTile icon={HiOutlineCheckCircle} label="Concluídas" value={counts.done} tone="text-sage" active={view === "list" && status === "done"} onClick={() => pickStatus("done")} />
      </div>

      <FilterBar
        search={{ value: query, onChange: setQuery, placeholder: "Buscar atividade, negociação ou projeto" }}
        chips={chips}
      >
        <div className="seg shrink-0 max-sm:col-span-2 max-sm:w-full max-sm:[&>button]:flex-1" role="tablist" aria-label="Visualização">
          {(
            [
              { value: "list", label: "Lista" },
              { value: "board", label: "Quadro" },
              { value: "calendar", label: "Calendário" },
            ] as const
          ).map((option) => (
            <button key={option.value} type="button" role="tab" aria-selected={view === option.value} className="seg-item px-3 py-1 text-[12.5px]" onClick={() => changeView(option.value)}>
              {option.label}
            </button>
          ))}
        </div>
        {view === "list" ? (
          <Select
            value={status}
            onChange={(value) => setStatus(value as StatusFilter)}
            options={STATUS_FILTERS.map((item) => ({
              value: item.value,
              label: `${item.label} (${base.filter((task) => matchesStatus(task, item.value, today, changeLabelId)).length})`,
            }))}
          />
        ) : null}
        <Select value={person} onChange={setPerson} placeholder="Todas as pessoas" options={[{ value: "", label: "Todas as pessoas" }, ...userOptions]} />
        <OptionSelect list="taskType" value={type} onChange={setType} emptyLabel="Todos os tipos" placeholder="Todos os tipos" noAdd />
      </FilterBar>

      {notice || error ? <p className="mb-3 rounded-lg border border-burgundy/20 bg-burgundy/[0.06] px-4 py-3 text-sm text-burgundy">{notice || error}</p> : null}

      {view === "calendar" ? (
        isLoading ? <div className="skeleton h-[480px] rounded-3xl" /> : <ActivityCalendar tasks={base} today={today} onOpen={(task) => setOpenId(task._id)} onCreate={(dueDate) => setCreating({ dueDate })} onMove={(task, dueDate) => void reschedule(task, dueDate)} />
      ) : view === "board" ? (
        isLoading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="skeleton h-48 rounded-3xl" />
            ))}
          </div>
        ) : (
          <ActivityBoard ref={boardRef} tasks={base} today={today} changeLabelId={changeLabelId} onOpen={(task) => setOpenId(task._id)} onMove={(task, target) => void move(task, target)} />
        )
      ) : (
      <section className="card p-3 sm:p-5">
        <form onSubmit={quickAdd} className="mb-2 flex items-center gap-2 px-1 sm:px-0">
          <input
            id="nova-atividade"
            className="input-search min-w-0 flex-1"
            placeholder={status === "today" ? "Adicionar atividade para hoje (Enter)" : "Adicionar atividade rápida (Enter)"}
            value={quick}
            onChange={(event) => setQuick(event.target.value)}
          />
          <button type="button" className="btn-secondary shrink-0" onClick={() => setCreating({ title: quick.trim(), dueDate: status === "today" ? today : "" })}>
            Mais detalhes
          </button>
        </form>

        {isLoading ? (
          <div className="space-y-2 pt-2">
            <div className="skeleton h-12" />
            <div className="skeleton h-12" />
            <div className="skeleton h-12" />
          </div>
        ) : groups.length ? (
          <div className="space-y-5 pt-2">
            {groups.map((group) => (
              <section key={group.key} aria-label={group.label}>
                <header className="mb-1 flex items-center gap-2 border-b border-charcoal/[0.06] px-2 pb-1.5 sm:px-3">
                  <h2 className={`text-[13px] font-semibold ${group.tone}`}>{group.label}</h2>
                  <span className="rounded-md bg-charcoal/[0.06] px-1.5 py-0.5 text-[11px] font-semibold text-charcoal/60">{group.tasks.length}</span>
                  {group.key === "today" || group.key === "tomorrow" ? (
                    <span className="text-xs text-charcoal/45">
                      {weekday(group.key === "today" ? today : tomorrow)}, {formatDateOnly(group.key === "today" ? today : tomorrow)}
                    </span>
                  ) : null}
                </header>
                <ul className="divide-y divide-charcoal/[0.04]">
                  {group.tasks.map((task) => (
                    <TaskRow key={task._id} task={task} today={today} onOpen={() => setOpenId(task._id)} onToggle={() => void toggle(task)} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center px-4 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-beige text-tan">
              <HiOutlineCheckCircle className="h-6 w-6" />
            </span>
            <p className="mt-3 text-sm font-semibold text-charcoal">
              {tasks.length === 0 ? "Nenhuma atividade ainda" : status === "overdue" ? "Nada atrasado. Tudo em dia!" : status === "today" ? "Nada para hoje" : "Nenhuma atividade com esses filtros"}
            </p>
            <p className="mt-1 max-w-sm text-xs text-charcoal/55">
              {tasks.length === 0
                ? "Crie tarefas, reuniões e compromissos, defina responsável e mencione quem participa."
                : "Ajuste os filtros ou crie uma nova atividade."}
            </p>
            <button type="button" className="btn-primary mt-4" onClick={() => setCreating({ dueDate: status === "today" ? today : "" })}>
              <HiOutlinePlus className="h-4 w-4" /> Nova atividade
            </button>
          </div>
        )}
      </section>
      )}

      <TaskCreateModal
        open={creating !== null}
        defaults={creating || undefined}
        onClose={() => setCreating(null)}
        onCreated={(task) => {
          upsert(task);
          setCreating(null);
          setQuick("");
        }}
      />
      <TaskDetailModal
        taskId={openId}
        initial={openTask}
        onClose={() => setOpenId(null)}
        onChanged={upsert}
        onDeleted={(id) => setData((current) => (current || []).filter((task) => task._id !== id))}
      />
    </>
  );
}
