import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineArrowPath, HiOutlineCalendarDays, HiOutlineMagnifyingGlass } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import ComplexityStars from "@/components/projects/ComplexityStars";
import DemandModal from "@/components/projects/DemandModal";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import { LAST_PROJECT_KEY, boardApi, type OverviewColumn, type OverviewDemand, type OverviewMeta } from "@/lib/projectBoard";
import { labelHex } from "@/lib/taskLabels";
import { formatDateOnly } from "@/utils/format";

const REFRESH_MS = 30_000;
/** Opção "todos" dos filtros (o Select trata "" como vazio). */
const ALL = "*";

const COLUMNS: { key: OverviewColumn; title: string; hint: string }[] = [
  { key: "prazo", title: "Por prazo", hint: "Atrasadas e com prazo até domingo" },
  { key: "andamento", title: "Em andamento", hint: "Em aberto, prazo mais à frente ou sem prazo" },
  { key: "alteracao", title: "Em alteração", hint: "Com a etiqueta “Alteração” ou pedido de ajuste" },
  { key: "entregues", title: "Entregues", hint: "Concluídas nos últimos 14 dias" },
];

function fold(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

function DemandCard({ demand, labels, onOpen }: { demand: OverviewDemand; labels: OverviewMeta["labels"]; onOpen: (demand: OverviewDemand) => void }) {
  const tags = labels.filter((label) => demand.labelIds.includes(label._id));
  return (
    <Link
      href={`/projetos/${demand.projectId}/demandas/${demand._id}`}
      onClick={(event) => {
        // Clique simples abre a demanda por cima; Ctrl/⌘/botão do meio seguem o link.
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onOpen(demand);
      }}
      className="card-muted block shrink-0 border border-transparent p-3 transition hover:border-charcoal/[0.12] focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40"
    >
      <p className={`break-words text-[13px] font-semibold leading-snug ${demand.done ? "text-charcoal/60" : "text-charcoal"}`}>{demand.title}</p>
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
 * Visão geral (admins e quem vê todos os projetos): todas as demandas em andamento dos projetos,
 * num quadro fixo por prazo, andamento, alteração e entregues. Filtros por projeto, pessoa e etiqueta.
 */
export default function DemandOverviewPage() {
  const router = useRouter();
  const { seesAll, isLoading } = useAuth();
  const allowed = seesAll("projetos");
  const [demands, setDemands] = useState<OverviewDemand[] | null>(null);
  const [meta, setMeta] = useState<OverviewMeta>({ today: "", weekEnd: "", labels: [] });
  const [error, setError] = useState("");
  const [project, setProject] = useState("");
  const [person, setPerson] = useState("");
  const [label, setLabel] = useState("");
  const [query, setQuery] = useState("");
  const [height, setHeight] = useState<number | undefined>(undefined);
  const [lastProject, setLastProject] = useState("");
  const [opened, setOpened] = useState<OverviewDemand | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      setLastProject(localStorage.getItem(LAST_PROJECT_KEY) || "");
    } catch {
      /* sem armazenamento local */
    }
  }, []);

  const load = useCallback(async (quiet = false) => {
    try {
      const result = await boardApi.overview();
      setDemands(result.data);
      setMeta(result.meta);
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

  // Filtros vindos da URL (?projeto=&pessoa=&etiqueta=).
  useEffect(() => {
    if (!router.isReady) return;
    const read = (key: string) => (typeof router.query[key] === "string" ? (router.query[key] as string) : "");
    setProject(read("projeto"));
    setPerson(read("pessoa"));
    setLabel(read("etiqueta"));
    // Só na primeira leitura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);

  const projectOptions = useMemo(() => {
    const map = new Map<string, string>();
    (demands || []).forEach((demand) => map.set(demand.projectId, demand.projectName || "Projeto"));
    return [{ value: ALL, label: "Todos os projetos" }, ...[...map].sort((a, b) => a[1].localeCompare(b[1], "pt-BR")).map(([value, name]) => ({ value, label: name }))];
  }, [demands]);

  const personOptions = useMemo(() => {
    const map = new Map<string, string>();
    (demands || []).forEach((demand) => {
      if (demand.ownerId) map.set(demand.ownerId, demand.ownerName || "Sem nome");
      demand.assignees.forEach((member) => map.set(member._id, member.name));
    });
    return [{ value: ALL, label: "Todas as pessoas" }, ...[...map].sort((a, b) => a[1].localeCompare(b[1], "pt-BR")).map(([value, name]) => ({ value, label: name }))];
  }, [demands]);

  const labelOptions = useMemo(
    () => [{ value: ALL, label: "Todas as etiquetas" }, ...meta.labels.map((item) => ({ value: item._id, label: item.name }))],
    [meta.labels],
  );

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
      COLUMNS.map((column) => {
        let items = filtered.filter((demand) => demand.column === column.key);
        // Entregues: mais recentes primeiro.
        if (column.key === "entregues") items = [...items].sort((a, b) => String(b.doneAt || "").localeCompare(String(a.doneAt || "")));
        return { ...column, items };
      }),
    [filtered],
  );

  useLayoutEffect(() => {
    const measure = () => {
      const board = boardRef.current;
      if (!board) return;
      const wide = window.innerWidth >= 1024;
      const top = board.getBoundingClientRect().top + window.scrollY;
      const navHeight = navRef.current?.offsetHeight || 56;
      const available = wide ? window.innerHeight - top - 40 : window.innerHeight - navHeight - 24;
      setHeight(Math.max(wide ? 460 : 420, Math.round(available)));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [demands, error]);

  const open = (demands || []).filter((demand) => !demand.done);
  const late = open.filter((demand) => demand.late).length;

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

  return (
    <>
      <Head>
        <title>Visão geral | Noma</title>
      </Head>

      <header className="mb-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal">Visão geral</h1>
          <p className="mt-0.5 text-[13px] text-charcoal/60">Todas as demandas em andamento nos projetos. Clique numa demanda para abri-la.</p>
        </div>
        <button type="button" className="btn-secondary self-start" onClick={() => void load()}>
          <HiOutlineArrowPath className="h-4 w-4" /> Atualizar
        </button>
      </header>

      <div className="mb-4 grid grid-cols-3 gap-3">
        <div className="min-w-0">
          <p className="stat-label">Em aberto</p>
          <p className="stat-number max-sm:!text-[22px]">{demands ? open.length : "—"}</p>
        </div>
        <div className="min-w-0">
          <p className="stat-label">Atrasadas</p>
          <p className={`stat-number max-sm:!text-[22px] ${late ? "text-burgundy" : ""}`}>{demands ? late : "—"}</p>
        </div>
        <div className="min-w-0">
          <p className="stat-label">Entregues</p>
          <p className="stat-number max-sm:!text-[22px]">{demands ? demands.length - open.length : "—"}</p>
          <p className="text-[11px] text-charcoal/50">últimos 14 dias</p>
        </div>
      </div>

      <div
        ref={navRef}
        className="sticky top-0 z-20 -mx-3 mb-3 flex flex-wrap items-center gap-2 border-b border-charcoal/[0.08] bg-canvas/95 px-3 py-2.5 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-7 lg:px-7"
      >
        <nav className="seg max-w-full overflow-x-auto" aria-label="Projetos">
          <Link href="/projetos" className="seg-item" role="tab" aria-selected="false">
            CRM de projetos
          </Link>
          {lastProject ? (
            <Link href={`/projetos/${lastProject}`} className="seg-item" role="tab" aria-selected="false">
              Página do projeto
            </Link>
          ) : null}
          <span className="seg-item" role="tab" aria-selected="true" aria-current="page">
            Visão geral
          </span>
        </nav>
        <label className="relative min-w-[160px] flex-1 sm:max-w-[240px]">
          <span className="sr-only">Buscar demanda</span>
          <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" aria-hidden />
          <input type="search" className="input-search !py-1.5 !pl-9" placeholder="Buscar demanda" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <div className="grid w-full grid-cols-1 gap-2 sm:w-auto sm:grid-cols-3 lg:ml-auto">
          <div className="min-w-0 sm:w-44" aria-label="Projeto">
            <Select value={project || ALL} onChange={(value) => setFilter("projeto", value, setProject)} options={projectOptions} />
          </div>
          <div className="min-w-0 sm:w-44" aria-label="Pessoa">
            <Select value={person || ALL} onChange={(value) => setFilter("pessoa", value, setPerson)} options={personOptions} />
          </div>
          <div className="min-w-0 sm:w-44" aria-label="Etiqueta">
            <Select value={label || ALL} onChange={(value) => setFilter("etiqueta", value, setLabel)} options={labelOptions} />
          </div>
        </div>
      </div>

      {error ? <p className="mb-3 text-sm text-burgundy">{error}</p> : null}

      {demands === null ? (
        <div className="grid gap-4 md:grid-cols-4">
          <div className="skeleton h-40" />
          <div className="skeleton h-40" />
          <div className="skeleton h-40" />
          <div className="skeleton h-40" />
        </div>
      ) : (
        <div ref={boardRef}>
          <div className="-mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 pb-2 [scrollbar-width:thin] sm:mx-0 sm:snap-none sm:px-0" style={height ? { height } : undefined}>
            {columns.map((column) => {
              const overdue = column.key === "prazo" ? column.items.filter((demand) => demand.late) : [];
              const thisWeek = column.key === "prazo" ? column.items.filter((demand) => !demand.late) : [];
              return (
                <section
                  key={column.key}
                  aria-label={column.title}
                  className="flex w-[85vw] shrink-0 snap-start flex-col rounded-2xl border border-charcoal/[0.08] bg-charcoal/[0.03] sm:w-[300px] lg:w-auto lg:min-w-[260px] lg:flex-1"
                >
                  <header className="shrink-0 px-3 pb-2 pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="truncate text-[13px] font-semibold text-charcoal">{column.title}</h3>
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-charcoal/[0.08] px-1.5 text-[11px] font-semibold tabular-nums text-charcoal/70">
                        {column.items.length}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-charcoal/50">{column.hint}</p>
                  </header>
                  <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-2 pb-2 [scrollbar-width:thin]">
                    {column.key === "prazo" ? (
                      <>
                        {overdue.length ? <p className="label-caps px-1 pt-1 !text-burgundy">Atrasadas · {overdue.length}</p> : null}
                        {overdue.map((demand) => (
                          <DemandCard key={demand._id} demand={demand} labels={meta.labels} onOpen={setOpened} />
                        ))}
                        {thisWeek.length ? <p className="label-caps px-1 pt-1">Esta semana · {thisWeek.length}</p> : null}
                        {thisWeek.map((demand) => (
                          <DemandCard key={demand._id} demand={demand} labels={meta.labels} onOpen={setOpened} />
                        ))}
                      </>
                    ) : (
                      column.items.map((demand) => <DemandCard key={demand._id} demand={demand} labels={meta.labels} onOpen={setOpened} />)
                    )}
                    {!column.items.length ? (
                      <p className="rounded-xl border border-dashed border-charcoal/[0.12] px-3 py-5 text-center text-[12px] text-charcoal/45">Nenhuma demanda</p>
                    ) : null}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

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
