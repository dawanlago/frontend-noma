import { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { HiCheck, HiOutlineArchiveBox, HiOutlineArrowUturnLeft, HiOutlineCheckCircle, HiOutlinePlus } from "react-icons/hi2";
import { OverflowMenu } from "@/components/projects/BoardKit";
import OptionSelect from "@/components/options/OptionSelect";
import ActivityCalendar from "@/components/tasks/ActivityCalendar";
import ActivityBoard from "@/components/tasks/ActivityBoard";
import { AvatarStack, TaskMeta, taskPeople } from "@/components/tasks/TaskBits";
import TaskCreateModal from "@/components/tasks/TaskCreateModal";
import TaskDetailModal from "@/components/tasks/TaskDetailModal";
import FilterBar from "@/components/ui/FilterBar";
import { confirmDialog } from "@/components/ui/DialogHost";
import ListHeader from "@/components/ui/ListHeader";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { boardMove, inChanges, type BoardColumn } from "@/lib/activityBoard";
import { foldName } from "@/lib/demandFlow";
import { useTaskLabels } from "@/lib/taskLabels";
import { useOnCreated } from "@/lib/createdEvents";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import { finishTask } from "@/components/projects/FinishDialog";
import { monthLabel } from "@/lib/projectBoard";
import { archivedByHand, finishedMonth, isArchived } from "@/lib/taskArchive";
import { tasksApi } from "@/lib/tasks";
import type { Task } from "@/types";
import { todayISO } from "@/utils/format";

type StatusFilter = "pending" | "overdue" | "today" | "changes" | "done" | "all";
type GroupKey = "overdue" | "today" | "tomorrow" | "upcoming" | "nodate" | "done";

type View = "list" | "board" | "calendar";
const VIEWS: { value: View; label: string }[] = [
  { value: "list", label: "Lista" },
  { value: "board", label: "Quadro" },
  { value: "calendar", label: "Calendário" },
];
const VIEW_KEY = "noma.atividades.view";

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "pending", label: "Pendentes" },
  { value: "overdue", label: "Atrasadas" },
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

function TaskRow({ task, today, onOpen, onToggle, onArchive, archived = false }: { task: Task; today: string; onOpen: () => void; onToggle: () => void; onArchive: () => void; archived?: boolean }) {
  const archiveLabel = archived ? "Desarquivar" : "Arquivar";
  return (
    <li
      className="group flex cursor-pointer items-start gap-3 rounded-xl px-2 py-2.5 transition hover:bg-charcoal/[0.04] sm:px-3"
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
        <p className={`break-words text-sm font-medium ${task.done ? "text-charcoal/45 line-through" : "text-charcoal"}`}>{task.title}</p>
        <TaskMeta task={task} today={today} />
      </div>
      {task.done ? (
        <button
          type="button"
          className="btn-ghost !h-7 !w-7 shrink-0 text-charcoal/55 sm:opacity-0 sm:focus:opacity-100 sm:group-hover:opacity-100 [@media(hover:none)]:opacity-100"
          aria-label={`${archiveLabel} ${task.title}`}
          title={archiveLabel}
          onClick={(event) => {
            event.stopPropagation();
            onArchive();
          }}
        >
          {archived ? <HiOutlineArrowUturnLeft className="h-4 w-4" /> : <HiOutlineArchiveBox className="h-4 w-4" />}
        </button>
      ) : null}
      <span className="shrink-0 pt-px">
        <AvatarStack people={taskPeople(task)} max={3} size={22} />
      </span>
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
  const [showArchived, setShowArchived] = useState(false);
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

  const today = todayISO();
  const tomorrow = addDays(today, 1);
  const all = useMemo(() => data || [], [data]);

  // Filtros de pessoa, tipo e busca (o status fica de fora para os contadores).
  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return all.filter(
      (task) =>
        (!person || task.ownerId === person || (task.assigneeIds || []).includes(person)) &&
        (!type || task.type === type) &&
        (!q || normalize(`${task.title} ${task.leadName || ""} ${task.projectName || ""} ${task.notes || ""}`).includes(q)),
    );
  }, [all, person, type, query]);

  const base = useMemo(() => filtered.filter((task) => !isArchived(task, today)), [filtered, today]);
  // Calendário: as dos meses passados continuam no próprio dia; só sai o que foi arquivado à mão.
  const calendarTasks = useMemo(() => filtered.filter((task) => !archivedByHand(task)), [filtered]);

  /** Arquivadas por mês de conclusão, do mais recente para o mais antigo. */
  const archivedMonths = useMemo(() => {
    const map = new Map<string, Task[]>();
    const list = filtered.filter((task) => isArchived(task, today));
    list.sort((a, b) => String(b.doneAt || b.updatedAt).localeCompare(String(a.doneAt || a.updatedAt)));
    for (const task of list) map.set(finishedMonth(task), [...(map.get(finishedMonth(task)) || []), task]);
    return [...map];
  }, [filtered, today]);

  const finished = useMemo(() => base.filter((task) => task.done), [base]);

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

  /** Arquiva ou traz de volta concluídas (várias de uma vez pedem confirmação). */
  async function archive(list: Task[], archived: boolean) {
    if (!list.length) return;
    if (
      list.length > 1 &&
      !(await confirmDialog({
        title: `Arquivar ${list.length} atividades concluídas?`,
        message: "Elas saem desta tela e ficam em ⋯ → Ver arquivadas, de onde dá para trazer de volta.",
        confirmLabel: "Arquivar",
      }))
    )
      return;
    setNotice("");
    try {
      const saved = new Map<string, Pick<Task, "archivedAt" | "unarchivedAt">>();
      for (let index = 0; index < list.length; index += 500) {
        const part = await tasksApi.archive(list.slice(index, index + 500).map((task) => task._id), archived);
        part.forEach((item) => saved.set(item._id, { archivedAt: item.archivedAt, unarchivedAt: item.unarchivedAt }));
      }
      setData((current) => (current || []).map((task) => (saved.has(task._id) ? { ...task, ...saved.get(task._id) } : task)));
    } catch (err) {
      setNotice(apiError(err, archived ? "Não foi possível arquivar." : "Não foi possível desarquivar."));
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
  const openTask = openId ? all.find((task) => task._id === openId) || null : null;

  const viewSwitch = (
    <div className="seg max-sm:grid max-sm:w-full max-sm:grid-cols-3" role="tablist" aria-label="Visualização">
      {VIEWS.map((option) => (
        <button key={option.value} type="button" role="tab" aria-selected={view === option.value} className="seg-item px-4 max-sm:!px-2 max-sm:!py-1 max-sm:!text-[12.5px]" onClick={() => changeView(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
  const newButton = (
    <button type="button" className="btn-primary" onClick={() => setCreating({})}>
      <HiOutlinePlus className="h-4 w-4" /> Nova atividade
    </button>
  );
  const moreMenu = (
    <OverflowMenu
      plain
      items={[
        { label: "Ver arquivadas", icon: <HiOutlineArchiveBox className="h-4 w-4" />, onClick: () => setShowArchived(true) },
        finished.length > 0 && { label: `Arquivar concluídas (${finished.length})`, icon: <HiOutlineCheckCircle className="h-4 w-4" />, onClick: () => void archive(finished, true) },
      ]}
    />
  );
  const backButton = (
    <button type="button" className="btn-secondary" onClick={() => setShowArchived(false)}>
      <span aria-hidden>←</span> Atividades
    </button>
  );
  const row = (task: Task, archived: boolean) => (
    <TaskRow key={task._id} task={task} today={today} archived={archived} onOpen={() => setOpenId(task._id)} onToggle={() => void toggle(task)} onArchive={() => void archive([task], !archived)} />
  );

  return (
    <>
      <Head>
        <title>Atividades | Noma</title>
      </Head>
      <ListHeader
        title={showArchived ? "Atividades arquivadas" : "Atividades"}
        actions={showArchived ? backButton : <>{viewSwitch}{newButton}{moreMenu}</>}
        mobile={
          showArchived
            ? { below: backButton }
            : {
                aside: <span className="flex-1" />,
                actions: (
                  <>
                    <button type="button" className="btn-secondary h-9 w-9 border-transparent bg-charcoal/[0.12] !p-0 hover:bg-charcoal/[0.18]" aria-label="Nova atividade" title="Nova atividade" onClick={() => setCreating({})}>
                      <HiOutlinePlus className="h-5 w-5" />
                    </button>
                    {moreMenu}
                  </>
                ),
                below: viewSwitch,
              }
        }
      />

      <FilterBar popover mobileSheet search={{ value: query, onChange: setQuery, placeholder: "Buscar atividade, negociação ou projeto" }} chips={chips}>
        <Select value={person} onChange={setPerson} placeholder="Todas as pessoas" options={[{ value: "", label: "Todas as pessoas" }, ...userOptions]} />
        <OptionSelect list="taskType" value={type} onChange={setType} emptyLabel="Todos os tipos" placeholder="Todos os tipos" noAdd />
      </FilterBar>

      {notice || error ? <p className="mb-3 rounded-lg border border-burgundy/20 bg-burgundy/[0.06] px-4 py-3 text-sm text-burgundy">{notice || error}</p> : null}

      {showArchived ? (
        <section className="card p-3 sm:p-5">
          {isLoading ? (
            <div className="skeleton h-40" />
          ) : archivedMonths.length ? (
            <div className="space-y-5">
              {archivedMonths.map(([month, list]) => (
                <section key={month} aria-label={monthLabel(month)}>
                  <h2 className="mb-1 px-2 text-[13px] font-semibold text-charcoal sm:px-3">
                    {monthLabel(month)} <span className="ml-1 font-normal tabular-nums text-charcoal/50">{list.length}</span>
                  </h2>
                  <ul>{list.map((task) => row(task, true))}</ul>
                </section>
              ))}
            </div>
          ) : (
            <p className="px-4 py-12 text-center text-sm text-charcoal/55">
              {chips.length || query.trim() ? "Nenhuma arquivada com esses filtros." : "Nada arquivado ainda. As concluídas vêm para cá sozinhas na virada do mês."}
            </p>
          )}
        </section>
      ) : view === "calendar" ? (
        isLoading ? <div className="skeleton h-[480px] rounded-3xl" /> : <ActivityCalendar tasks={calendarTasks} today={today} onOpen={(task) => setOpenId(task._id)} onCreate={(dueDate) => setCreating({ dueDate })} onMove={(task, dueDate) => void reschedule(task, dueDate)} />
      ) : view === "board" ? (
        isLoading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {[0, 1, 2, 3, 4].map((item) => (
              <div key={item} className="skeleton h-72 rounded-2xl" />
            ))}
          </div>
        ) : (
          <ActivityBoard
            tasks={base}
            today={today}
            changeLabelId={changeLabelId}
            onOpen={(task) => setOpenId(task._id)}
            onMove={(task, target) => void move(task, target)}
            onArchive={(list) => void archive(list, true)}
            onCreate={(dueDate) => setCreating({ dueDate })}
          />
        )
      ) : (
      <section className="card p-3 sm:p-5">
        <div role="tablist" aria-label="Situação" className="-mx-1 mb-3 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {STATUS_FILTERS.map((item) => {
            const count = base.filter((task) => matchesStatus(task, item.value, today, changeLabelId)).length;
            const active = status === item.value;
            return (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatus(item.value)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] transition ${active ? "bg-charcoal/[0.09] font-semibold text-charcoal" : "text-charcoal/60 hover:bg-charcoal/[0.05] hover:text-charcoal"}`}
              >
                {item.label}
                <span className={`tabular-nums ${item.value === "overdue" && count ? "font-semibold text-burgundy" : "opacity-60"}`}>{count}</span>
              </button>
            );
          })}
        </div>
        <form onSubmit={quickAdd} className="mb-2 flex items-center gap-1">
          <input
            id="nova-atividade"
            className="input-search min-w-0 flex-1"
            placeholder={status === "today" ? "Adicionar atividade para hoje (Enter)" : "Adicionar atividade rápida (Enter)"}
            value={quick}
            onChange={(event) => setQuick(event.target.value)}
          />
          <button type="button" className="shrink-0 rounded-full px-3 py-2 text-[13px] font-medium text-charcoal/60 transition hover:bg-charcoal/[0.05] hover:text-charcoal" onClick={() => setCreating({ title: quick.trim(), dueDate: status === "today" ? today : "" })}>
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
                <h2 className={`mb-1 px-2 text-[13px] font-semibold sm:px-3 ${group.tone}`}>
                  {group.label} <span className="ml-1 font-normal tabular-nums text-charcoal/50">{group.tasks.length}</span>
                </h2>
                <ul>{group.tasks.map((task) => row(task, false))}</ul>
              </section>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center px-4 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-beige text-tan">
              <HiOutlineCheckCircle className="h-6 w-6" />
            </span>
            <p className="mt-3 text-sm font-semibold text-charcoal">
              {all.length === 0 ? "Nenhuma atividade ainda" : status === "overdue" ? "Nada atrasado. Tudo em dia!" : status === "today" ? "Nada para hoje" : "Nenhuma atividade com esses filtros"}
            </p>
            <p className="mt-1 max-w-sm text-xs text-charcoal/55">
              {all.length === 0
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
        onArchive={(task, archived) => archive([task], archived)}
        onDeleted={(id) => setData((current) => (current || []).filter((task) => task._id !== id))}
      />
    </>
  );
}
