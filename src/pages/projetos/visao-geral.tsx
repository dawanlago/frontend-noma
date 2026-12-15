import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import Popover from "@mui/material/Popover";
import {
  HiOutlineAdjustmentsHorizontal,
  HiOutlineArrowPath,
  HiOutlineCalendarDays,
  HiOutlineFunnel,
  HiOutlineMagnifyingGlass,
  HiOutlineViewColumns,
  HiOutlineXMark,
} from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import ComplexityStars from "@/components/projects/ComplexityStars";
import DemandModal from "@/components/projects/DemandModal";
import { BoardColumn, BoardScroller, DropList, EmptyColumn, OverflowMenu, boardCardClass, reorderIds, useBoardDrag, useFillHeight, type BoardDrop } from "@/components/projects/BoardKit";
import OverviewColumnsModal from "@/components/projects/OverviewColumnsModal";
import ProjectsNav from "@/components/projects/ProjectsNav";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import {
  OVERVIEW_BUILTINS,
  OVERVIEW_DUE,
  OVERVIEW_STATUS,
  boardApi,
  matchesOverviewColumn,
  type OverviewColumnDef,
  type OverviewDemand,
  type OverviewMeta,
} from "@/lib/projectBoard";
import { labelHex } from "@/lib/taskLabels";
import { formatDateOnly } from "@/utils/format";

const REFRESH_MS = 30_000;
/** Opção "todos" dos filtros (o Select trata "" como vazio). */
const ALL = "*";

/** Link do Meu painel (?status=): qual coluna padrão destacar. */
const STATUS_PARAM: Record<string, string> = {
  atrasadas: "prazo",
  semana: "prazo",
  prazo: "prazo",
  andamento: "andamento",
  alteracao: "alteracao",
  entregues: "entregues",
};

function fold(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

const BUILTIN_HINTS: Record<string, string> = {
  prazo: "Atrasadas e com prazo até domingo",
  andamento: "Em aberto, prazo mais à frente ou sem prazo",
  alteracao: "Com a etiqueta “Alteração” ou pedido de ajuste",
  entregues: "Concluídas nos últimos 14 dias",
};

/** Dica curta da regra (aparece no título da coluna). */
function ruleHint(column: OverviewColumnDef, labels: OverviewMeta["labels"]) {
  const pick = (list: { value: string; label: string }[]) => list.find((item) => item.value === column.value)?.label || "";
  switch (column.kind) {
    case "builtin":
      return BUILTIN_HINTS[column.value] || pick(OVERVIEW_BUILTINS);
    case "due":
      return `Prazo: ${pick(OVERVIEW_DUE)}`;
    case "status":
      return `Situação: ${pick(OVERVIEW_STATUS)}`;
    case "label":
      return `Etiqueta: ${labels.find((label) => label._id === column.value)?.name || "—"}`;
    case "phase":
      return `Etapa do projeto contém “${column.value}”`;
    case "project":
      return "Demandas de um projeto";
    case "person":
      return "Demandas de uma pessoa";
    case "manual":
      return "Manual: arraste demandas para cá";
    default:
      return "";
  }
}

function DemandCard({
  demand,
  labels,
  onOpen,
  dragProps,
  dragging,
  onRemove,
}: {
  demand: OverviewDemand;
  labels: OverviewMeta["labels"];
  onOpen: (demand: OverviewDemand) => void;
  dragProps: ReturnType<ReturnType<typeof useBoardDrag>["cardProps"]>;
  dragging: boolean;
  /** Coluna manual: tirar a demanda da coluna. */
  onRemove?: () => void;
}) {
  const tags = labels.filter((label) => demand.labelIds.includes(label._id));
  return (
    <Link
      {...dragProps}
      draggable={false}
      href={`/projetos/${demand.projectId}/demandas/${demand._id}`}
      onClick={(event) => {
        // Clique simples abre a demanda por cima; Ctrl/⌘/botão do meio seguem o link.
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onOpen(demand);
      }}
      className={boardCardClass({ dragging, extra: "group block" })}
    >
      <div className="flex items-start gap-1">
        <p className={`min-w-0 flex-1 break-words text-[13px] font-semibold leading-snug ${demand.done ? "text-charcoal/60" : "text-charcoal"}`}>{demand.title}</p>
        {onRemove ? (
          <button
            type="button"
            className="btn-ghost -mr-1.5 -mt-1 !h-6 !w-6 shrink-0 opacity-0 transition focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
            aria-label={`Tirar ${demand.title} da coluna`}
            title="Tirar da coluna"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onRemove();
            }}
          >
            <HiOutlineXMark className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <p className="mt-0.5 truncate text-[11.5px] text-charcoal/55">
        {demand.projectName}
        {demand.phaseName ? ` · ${demand.phaseName}` : ""}
      </p>
      {tags.length ? (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {tags.map((label) => (
            <span key={label._id} className="chip !px-2 !py-0.5 !text-[10.5px] text-on-accent" style={{ backgroundColor: labelHex(label.color) }}>
              {label.name}
            </span>
          ))}
        </div>
      ) : null}
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px]">
          {demand.dueDate ? (
            <span className={`flex items-center gap-1 ${demand.late ? "font-semibold text-burgundy" : "text-charcoal/60"}`}>
              <HiOutlineCalendarDays className="h-3.5 w-3.5" aria-hidden />
              {formatDateOnly(demand.dueDate)}
            </span>
          ) : null}
          <ComplexityStars value={demand.stars} size="xs" label="Dificuldade" />
          {demand.rounds ? (
            <span className="chip !px-2 !py-0.5 !text-[10.5px] bg-gold/10 text-gold">
              {demand.rounds} rodada{demand.rounds === 1 ? "" : "s"}
            </span>
          ) : null}
        </span>
        <span className="shrink-0" title={`Responsável: ${demand.ownerName || "—"}`}>
          <EntityAvatar name={demand.ownerName || "?"} image={demand.ownerAvatar} size={22} />
        </span>
      </div>
    </Link>
  );
}

/**
 * Visão geral (admins e quem vê todos os projetos): todas as demandas em andamento dos projetos num
 * quadro de colunas personalizáveis (regras ou manuais). Filtros por projeto, pessoa e etiqueta.
 */
export default function DemandOverviewPage() {
  const router = useRouter();
  const { seesAll, isLoading } = useAuth();
  const allowed = seesAll("projetos");
  const [demands, setDemands] = useState<OverviewDemand[] | null>(null);
  const [meta, setMeta] = useState<OverviewMeta>({ today: "", weekEnd: "", labels: [] });
  const [columnDefs, setColumnDefs] = useState<OverviewColumnDef[]>([]);
  const [custom, setCustom] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [project, setProject] = useState("");
  const [person, setPerson] = useState("");
  const [label, setLabel] = useState("");
  const [focus, setFocus] = useState("");
  const [query, setQuery] = useState("");
  const [filtersAnchor, setFiltersAnchor] = useState<HTMLElement | null>(null);
  const [opened, setOpened] = useState<OverviewDemand | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (quiet = false) => {
    try {
      const [result, columns] = await Promise.all([boardApi.overview(), boardApi.overviewColumns()]);
      setDemands(result.data);
      setMeta(result.meta);
      setColumnDefs(columns.columns);
      setCustom(columns.custom);
      setError("");
    } catch (err) {
      if (!quiet) {
        setDemands([]);
        setError(apiError(err, "Não foi possível carregar as demandas."));
      }
    }
  }, []);

  useEffect(() => {
    if (!isLoading && allowed) void load();
  }, [isLoading, allowed, load]);

  // Atualiza sozinho com a aba visível e ao voltar para ela.
  useEffect(() => {
    if (!allowed) return;
    const tick = () => {
      if (document.visibilityState === "visible") void load(true);
    };
    const timer = window.setInterval(tick, REFRESH_MS);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [allowed, load]);

  // Filtros vindos da URL (?projeto=&pessoa=&etiqueta=&status=).
  useEffect(() => {
    if (!router.isReady) return;
    const read = (key: string) => (typeof router.query[key] === "string" ? (router.query[key] as string) : "");
    setProject(read("projeto"));
    setPerson(read("pessoa"));
    setLabel(read("etiqueta"));
    setFocus(STATUS_PARAM[read("status")] || "");
    // Só na primeira leitura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);

  const projectOptions = useMemo(() => {
    const map = new Map<string, string>();
    (demands || []).forEach((demand) => map.set(demand.projectId, demand.projectName || "Projeto"));
    return [...map].sort((a, b) => a[1].localeCompare(b[1], "pt-BR")).map(([value, name]) => ({ value, label: name }));
  }, [demands]);

  const personOptions = useMemo(() => {
    const map = new Map<string, string>();
    (demands || []).forEach((demand) => {
      if (demand.ownerId) map.set(demand.ownerId, demand.ownerName || "Sem nome");
      demand.assignees.forEach((member) => map.set(member._id, member.name));
    });
    return [...map].sort((a, b) => a[1].localeCompare(b[1], "pt-BR")).map(([value, name]) => ({ value, label: name }));
  }, [demands]);

  const labelOptions = useMemo(() => meta.labels.map((item) => ({ value: item._id, label: item.name })), [meta.labels]);

  const needle = fold(query.trim());
  const filtered = useMemo(
    () =>
      (demands || []).filter(
        (demand) =>
          (!project || demand.projectId === project) &&
          (!person || demand.ownerId === person || demand.assignees.some((member) => member._id === person)) &&
          (!label || demand.labelIds.includes(label)) &&
          (!needle || fold(`${demand.title} ${demand.projectName} ${demand.clientName} ${demand.ownerName}`).includes(needle)),
      ),
    [demands, project, person, label, needle],
  );

  const columns = useMemo(
    () =>
      columnDefs.map((column) => {
        let items = filtered.filter((demand) => matchesOverviewColumn(column, demand, meta));
        if (column.kind === "manual") items = [...items].sort((a, b) => column.taskIds.indexOf(a._id) - column.taskIds.indexOf(b._id));
        // Entregues: mais recentes primeiro.
        else if ((column.kind === "builtin" && column.value === "entregues") || (column.kind === "status" && column.value === "done"))
          items = [...items].sort((a, b) => String(b.doneAt || "").localeCompare(String(a.doneAt || "")));
        return { column, items };
      }),
    [columnDefs, filtered, meta],
  );

  /** Coluna manual: grava as demandas (na ordem). */
  async function saveManual(columnId: string, ids: string[]) {
    const before = columnDefs;
    setColumnDefs((current) => current.map((column) => (column._id === columnId ? { ...column, taskIds: ids } : column)));
    try {
      const result = await boardApi.setOverviewCards(columnId, ids);
      setColumnDefs(result.columns);
      setError("");
    } catch (err) {
      setColumnDefs(before);
      setError(apiError(err, "Não foi possível salvar a coluna."));
    }
  }

  /** Arrastar só leva para colunas manuais (as de regra se preenchem sozinhas). */
  function drop({ id, from, to, index }: BoardDrop) {
    const target = columnDefs.find((column) => column._id === to);
    if (!target || target.kind !== "manual") return;
    const visible = columns.find((entry) => entry.column._id === to)?.items.map((item) => item._id) || [];
    const ordered = reorderIds(visible, id, index);
    // Mantém as demandas escondidas pelos filtros no fim.
    const hidden = target.taskIds.filter((taskId) => !ordered.includes(taskId));
    void (async () => {
      await saveManual(to, [...ordered, ...hidden]);
      const source = columnDefs.find((column) => column._id === from);
      if (source && source.kind === "manual" && from !== to) await saveManual(from, source.taskIds.filter((taskId) => taskId !== id));
    })();
  }

  const { dragId, over, cardProps, dragging } = useBoardDrag({
    rootRef: boardRef,
    onDrop: drop,
    canDrop: (_id, _from, to) => columnDefs.some((column) => column._id === to && column.kind === "manual"),
  });

  const height = useFillHeight(wrapRef, [demands === null, error, focus]);

  // ?status= (Meu painel): rola até a coluna e destaca.
  useEffect(() => {
    if (!focus || !columnDefs.length) return;
    const target = columnDefs.find((column) => column.kind === "builtin" && column.value === focus);
    if (!target) return;
    const board = boardRef.current;
    const el = board?.querySelector<HTMLElement>(`[data-drop-col="${CSS.escape(target._id)}"]`);
    // Rola só o quadro (scrollIntoView rolaria a página inteira para o lado).
    if (board && el) board.scrollBy({ left: el.getBoundingClientRect().left - board.getBoundingClientRect().left - 12, behavior: "smooth" });
    const timer = window.setTimeout(() => setFocus(""), 2500);
    return () => window.clearTimeout(timer);
  }, [focus, columnDefs]);

  const open = (demands || []).filter((demand) => !demand.done);
  const late = open.filter((demand) => demand.late).length;
  const activeFilters = [project, person, label].filter(Boolean).length;

  if (!isLoading && !allowed) {
    return (
      <>
        <Head>
          <title>Visão geral | Noma</title>
        </Head>
        <div className="panel-glass p-8 text-center">
          <p className="text-sm font-semibold text-charcoal">Visão geral restrita.</p>
          <p className="mt-1 text-sm text-charcoal/60">Só administradores e quem vê todos os projetos acessam esta página.</p>
          <Link href="/projetos" className="btn-secondary mt-4">
            Voltar para projetos
          </Link>
        </div>
      </>
    );
  }

  function setFilter(key: "projeto" | "pessoa" | "etiqueta", picked: string, apply: (value: string) => void) {
    const value = picked === ALL ? "" : picked;
    apply(value);
    const next = { ...router.query };
    if (value) next[key] = value;
    else delete next[key];
    void router.replace({ pathname: router.pathname, query: next }, undefined, { shallow: true, scroll: false });
  }

  const chips = [
    project ? { key: "projeto" as const, text: projectOptions.find((item) => item.value === project)?.label || "Projeto", clear: () => setFilter("projeto", ALL, setProject) } : null,
    person ? { key: "pessoa" as const, text: personOptions.find((item) => item.value === person)?.label || "Pessoa", clear: () => setFilter("pessoa", ALL, setPerson) } : null,
    label ? { key: "etiqueta" as const, text: labelOptions.find((item) => item.value === label)?.label || "Etiqueta", clear: () => setFilter("etiqueta", ALL, setLabel) } : null,
  ].filter(Boolean) as { key: string; text: string; clear: () => void }[];

  return (
    <>
      <Head>
        <title>Visão geral | Noma</title>
      </Head>

      {/* Cabeçalho numa linha (fixo ao rolar): abas, números, busca, filtros e ações. */}
      <div className="sticky top-0 z-20 -mx-3 mb-2 flex flex-wrap items-center gap-2 border-b border-charcoal/[0.08] bg-canvas/95 px-3 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-7 lg:top-[var(--app-top)] lg:px-7">
        <ProjectsNav current="visao" />
        <p className="hidden shrink-0 text-[12px] tabular-nums text-charcoal/55 md:block">
          <b className="font-semibold text-charcoal">{demands ? open.length : "—"}</b> em aberto ·{" "}
          <b className={`font-semibold ${late ? "text-burgundy" : "text-charcoal"}`}>{demands ? late : "—"}</b> atrasadas ·{" "}
          <span title="Concluídas nos últimos 14 dias">
            <b className="font-semibold text-charcoal">{demands ? demands.length - open.length : "—"}</b> entregues
          </span>
        </p>
        <label className="relative min-w-[140px] flex-1 sm:max-w-[240px] lg:ml-auto">
          <span className="sr-only">Buscar demanda</span>
          <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" aria-hidden />
          <input type="search" className="input-search !py-1.5 !pl-9" placeholder="Buscar demanda" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <button
          type="button"
          className="btn-secondary shrink-0 !py-1.5"
          aria-haspopup="dialog"
          aria-expanded={Boolean(filtersAnchor)}
          onClick={(event) => setFiltersAnchor(event.currentTarget)}
        >
          <HiOutlineFunnel className="h-4 w-4" /> <span className="max-sm:sr-only">Filtros</span>
          {activeFilters ? <span className="tabular-nums">({activeFilters})</span> : null}
        </button>
        <OverflowMenu
          items={[
            { label: "Editar colunas", icon: <HiOutlineViewColumns className="h-4 w-4" />, onClick: () => setEditing(true) },
            { label: "Atualizar", icon: <HiOutlineArrowPath className="h-4 w-4" />, onClick: () => void load() },
          ]}
        />
      </div>

      <Popover
        open={Boolean(filtersAnchor)}
        anchorEl={filtersAnchor}
        onClose={() => setFiltersAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { className: "!rounded-2xl", style: { width: 280, maxWidth: "calc(100vw - 24px)" } } }}
      >
        <div className="flex flex-col gap-2 p-3">
          <p className="label-caps">Filtros</p>
          <div aria-label="Projeto">
            <Select value={project || ALL} onChange={(value) => setFilter("projeto", value, setProject)} options={[{ value: ALL, label: "Todos os projetos" }, ...projectOptions]} />
          </div>
          <div aria-label="Pessoa">
            <Select value={person || ALL} onChange={(value) => setFilter("pessoa", value, setPerson)} options={[{ value: ALL, label: "Todas as pessoas" }, ...personOptions]} />
          </div>
          <div aria-label="Etiqueta">
            <Select value={label || ALL} onChange={(value) => setFilter("etiqueta", value, setLabel)} options={[{ value: ALL, label: "Todas as etiquetas" }, ...labelOptions]} />
          </div>
        </div>
      </Popover>

      {chips.length ? (
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => (
            <button key={chip.key} type="button" className="pill !px-2.5 !py-1 !text-[11.5px]" onClick={chip.clear} aria-label={`Remover filtro ${chip.text}`}>
              {chip.text} <HiOutlineXMark className="h-3 w-3" />
            </button>
          ))}
        </div>
      ) : null}

      {error ? <p className="mb-3 text-sm text-burgundy">{error}</p> : null}

      {demands === null ? (
        <div className="grid gap-4 md:grid-cols-4">
          <div className="skeleton h-40" />
          <div className="skeleton h-40" />
          <div className="skeleton h-40" />
          <div className="skeleton h-40" />
        </div>
      ) : (
        <div ref={wrapRef}>
          <BoardScroller ref={boardRef} dragging={dragging}>
            {columns.map(({ column, items }) => {
              const manual = column.kind === "manual";
              const prazo = column.kind === "builtin" && column.value === "prazo";
              const overdue = prazo ? items.filter((demand) => demand.late) : [];
              const thisWeek = prazo ? items.filter((demand) => !demand.late) : [];
              const renderCard = (demand: OverviewDemand) => (
                <DemandCard
                  key={demand._id}
                  demand={demand}
                  labels={meta.labels}
                  onOpen={setOpened}
                  dragging={dragId === demand._id}
                  dragProps={cardProps(demand._id, column._id)}
                  onRemove={
                    manual
                      ? () =>
                          void saveManual(
                            column._id,
                            column.taskIds.filter((taskId) => taskId !== demand._id),
                          )
                      : undefined
                  }
                />
              );
              const focused = focus && column.kind === "builtin" && column.value === focus;
              return (
                <BoardColumn
                  key={column._id}
                  id={column._id}
                  label={column.name}
                  title={column.name}
                  count={items.length}
                  maxHeight={height}
                  fluid={columns.length <= 4}
                  highlight={over?.col === column._id || Boolean(focused)}
                  subheader={<p className="mt-0.5 truncate text-[11px] text-charcoal/50">{ruleHint(column, meta.labels)}</p>}
                >
                  {prazo && !dragging ? (
                    <>
                      {overdue.length ? <p className="label-caps px-1 pt-1 !text-burgundy">Atrasadas · {overdue.length}</p> : null}
                      {overdue.map(renderCard)}
                      {thisWeek.length ? <p className="label-caps px-1 pt-1">Esta semana · {thisWeek.length}</p> : null}
                      {thisWeek.map(renderCard)}
                      {!items.length ? <EmptyColumn>Nenhuma demanda</EmptyColumn> : null}
                    </>
                  ) : (
                    <DropList
                      items={items}
                      colId={column._id}
                      over={over}
                      dragId={dragId}
                      getId={(demand) => demand._id}
                      render={renderCard}
                      empty={<EmptyColumn>{manual ? "Arraste demandas para cá" : "Nenhuma demanda"}</EmptyColumn>}
                    />
                  )}
                </BoardColumn>
              );
            })}
            <button
              type="button"
              onClick={() => setEditing(true)}
              title="Criar, renomear e ordenar colunas"
              aria-label="Editar colunas"
              className="flex w-11 shrink-0 snap-start flex-col items-center justify-center gap-2 self-start rounded-2xl border border-dashed border-charcoal/[0.15] px-2 py-3 text-[12px] font-semibold text-charcoal/55 transition hover:border-tan/50 hover:text-tan"
            >
              <HiOutlineAdjustmentsHorizontal className="h-4 w-4" />
              <span className="[writing-mode:vertical-rl]">Colunas</span>
            </button>
          </BoardScroller>
        </div>
      )}

      <OverviewColumnsModal
        open={editing}
        columns={columnDefs}
        custom={custom}
        labels={labelOptions}
        projects={projectOptions}
        people={personOptions}
        onClose={() => setEditing(false)}
        onSaved={(result) => {
          setColumnDefs(result.columns);
          setCustom(result.custom);
          setEditing(false);
        }}
      />

      {opened ? (
        <DemandModal
          key={opened._id}
          projectId={opened.projectId}
          taskId={opened._id}
          onClose={() => {
            setOpened(null);
            void load(true);
          }}
          onDeleted={() => {
            setOpened(null);
            void load(true);
          }}
        />
      ) : null}
    </>
  );
}
