import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  HiOutlineAdjustmentsHorizontal,
  HiOutlineArchiveBox,
  HiOutlineDocumentDuplicate,
  HiOutlineEye,
  HiOutlineEyeSlash,
  HiOutlineMagnifyingGlass,
  HiOutlinePlus,
  HiOutlineSquares2X2,
  HiOutlineXMark,
} from "react-icons/hi2";
import BoardStagesModal from "@/components/projects/BoardStagesModal";
import CardSortSelect from "@/components/projects/CardSortSelect";
import TemplateManager from "@/components/projects/TemplateManager";
import ProjectBoard from "@/components/projects/ProjectBoard";
import ProjectListView from "@/components/projects/ProjectListView";
import ProjectModal from "@/components/projects/ProjectModal";
import TeamOverview from "@/components/projects/TeamOverview";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import { LAST_PROJECT_KEY, boardApi, readCardSort, saveCardSort, sortCards, statusAfterMove, type BoardStage, type BoardStats, type CardSort, type MovedCard } from "@/lib/projectBoard";
import { projectsApi, type Project } from "@/lib/projects";
import { formatDuration, timeApi } from "@/lib/time";

type View = "quadro" | "lista";
const VIEW_KEY = "noma:projetos:view";
const SORT_KEY = "noma:projetos:ordem";
const COLLAPSED_KEY = "noma:projetos:recolhidas";
/** Atualiza o quadro sozinho (outras pessoas movendo cartões). */
const REFRESH_MS = 20_000;

/** Indicador compacto ao lado do título (deixa mais altura para as etapas). */
function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex min-w-0 items-baseline gap-1.5 rounded-full bg-charcoal/[0.05] px-3 py-1" title={hint ? `${label} (${hint})` : label}>
      <span className="text-[15px] font-semibold tabular-nums text-charcoal">{value}</span>
      <span className="truncate text-[12px] text-charcoal/55">{label}</span>
    </div>
  );
}

function fold(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

function readStored(key: string) {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* sem armazenamento local */
  }
}

export default function ProjectsPage() {
  const router = useRouter();
  const { seesAll } = useAuth();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [stages, setStages] = useState<BoardStage[]>([]);
  const [stats, setStats] = useState<BoardStats>({});
  const [monthSec, setMonthSec] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>("quadro");
  const [stagesOpen, setStagesOpen] = useState(false);
  // Cartões ocultos do quadro (ex.: usados só como modelo) aparecem só quando pedidos.
  const [showHidden, setShowHidden] = useState(false);
  // Cartões arquivados (etapa final) aparecem só com "Mostrar arquivados".
  const [showArchived, setShowArchived] = useState(false);
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [lastProject, setLastProject] = useState("");
  // Ordem dos cartões (quadro e lista), lembrada no navegador. Padrão: manual (arrastar).
  const [sort, setSort] = useState<CardSort>("manual");
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [boardHeight, setBoardHeight] = useState<number | undefined>(undefined);
  const boardRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLDivElement>(null);
  // Movimentos em andamento: a atualização automática espera para não desfazer a tela.
  const pending = useRef(0);

  useEffect(() => {
    setSort(readCardSort(SORT_KEY));
    setLastProject(readStored(LAST_PROJECT_KEY));
    try {
      const saved = JSON.parse(readStored(COLLAPSED_KEY) || "[]");
      if (Array.isArray(saved)) setCollapsed(saved.filter((item): item is string => typeof item === "string"));
    } catch {
      /* valor inválido */
    }
  }, []);

  // "/projetos?modelos=1" abre "Gerenciar modelos" (ex.: depois de criar um modelo).
  useEffect(() => {
    if (router.isReady && router.query.modelos === "1") setTemplatesOpen(true);
  }, [router.isReady, router.query.modelos]);

  function changeSort(next: CardSort) {
    setSort(next);
    saveCardSort(SORT_KEY, next);
  }

  function toggleCollapse(stageId: string) {
    setCollapsed((current) => {
      const next = current.includes(stageId) ? current.filter((id) => id !== stageId) : [...current, stageId];
      store(COLLAPSED_KEY, JSON.stringify(next));
      return next;
    });
  }

  // Link antigo "/projetos?novo=1" abre a página de novo cartão.
  useEffect(() => {
    if (router.isReady && router.query.novo === "1") void router.replace("/projetos/novo");
  }, [router]);

  useEffect(() => {
    const saved = readStored(VIEW_KEY);
    if (saved === "lista" || saved === "quadro") setView(saved);
  }, []);

  function changeView(next: View) {
    setView(next);
    store(VIEW_KEY, next);
  }

  const loadStats = useCallback(() => {
    boardApi
      .stats()
      .then(setStats)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all([projectsApi.list(), boardApi.stages(), boardApi.stats()])
      .then(([list, stageList, statMap]) => {
        if (!alive) return;
        setProjects(list);
        setStages(stageList);
        setStats(statMap);
      })
      .catch((err) => {
        if (!alive) return;
        setProjects([]);
        setError(apiError(err, "Não foi possível carregar os projetos."));
      });
    timeApi
      .summary({ range: "month" })
      .then((summary) => alive && setMonthSec(Number(summary.totalSec) || 0))
      .catch(() => alive && setMonthSec(null));
    return () => {
      alive = false;
    };
  }, []);

  /**
   * Atualização automática: a cada 20 s com a aba visível e ao voltar para a aba/janela.
   * Assim o cartão movido por outra pessoa aparece na etapa certa sem recarregar a página.
   */
  const refresh = useCallback(async () => {
    if (pending.current > 0 || document.visibilityState !== "visible") return;
    try {
      const [list, stageList, statMap] = await Promise.all([projectsApi.list(), boardApi.stages(), boardApi.stats()]);
      // Um movimento começou enquanto buscava: descarta (a próxima rodada traz o estado novo).
      if (pending.current > 0) return;
      setProjects(list);
      setStages(stageList);
      setStats(statMap);
    } catch {
      /* mantém o que está na tela */
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => void refresh(), REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const stageOf = useCallback(
    (project: Project) => {
      const id = project.boardStageId || stats[project._id]?.stageId;
      if (id && stages.some((stage) => stage._id === id)) return id;
      if (project.status === "concluido") return stages.find((stage) => stage.done)?._id || stages[0]?._id || "";
      return stages[0]?._id || "";
    },
    [stages, stats],
  );

  const sorted = useMemo(
    () =>
      sortCards(projects || [], sort, (project) => ({
        name: project.name,
        createdAt: project.createdAt,
        dueDate: project.dueDate,
        position: project.position,
      })),
    [projects, sort],
  );
  const active = useMemo(() => (projects || []).filter((project) => project.status !== "cancelado"), [projects]);
  const hiddenCount = useMemo(() => active.filter((project) => project.hiddenFromBoard).length, [active]);
  const archivedCount = useMemo(() => active.filter((project) => project.archivedAt && !project.hiddenFromBoard).length, [active]);
  const needle = fold(query.trim());
  const matches = useCallback(
    (project: Project) =>
      !needle || fold([project.name, project.clientName, project.ownerName, project.deliveryType, project.format].filter(Boolean).join(" ")).includes(needle),
    [needle],
  );
  const onBoard = useMemo(
    () =>
      sorted.filter(
        (project) => project.status !== "cancelado" && (showHidden || !project.hiddenFromBoard) && (showArchived || !project.archivedAt) && matches(project),
      ),
    [sorted, showHidden, showArchived, matches],
  );
  const listed = useMemo(() => sorted.filter(matches), [sorted, matches]);
  // Indicadores: sem ocultos nem arquivados; "Entregues" = cartões na etapa final.
  const counted = useMemo(() => active.filter((project) => !project.hiddenFromBoard && !project.archivedAt), [active]);
  const doneStage = stages.find((stage) => stage.done);
  const delivered = doneStage ? counted.filter((project) => stageOf(project) === doneStage._id).length : 0;

  // Janela do projeto aberta: ?projeto=<id> (ou o antigo ?p=<id>, usado ao criar um cartão).
  const openId =
    typeof router.query.projeto === "string" ? router.query.projeto : typeof router.query.p === "string" ? router.query.p : "";
  const openProject = useMemo(() => (openId ? (projects || []).find((project) => project._id === openId) || null : null), [projects, openId]);
  // Aberta por clique aqui: fechar volta no histórico (o botão "voltar" do navegador também fecha).
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!openId) return;
    store(LAST_PROJECT_KEY, openId);
    setLastProject(openId);
  }, [openId]);

  function openModal(project: Project) {
    if (project._id === openId) return;
    const next: typeof router.query = { ...router.query, projeto: project._id };
    delete next.p;
    void router.push({ pathname: router.pathname, query: next }, undefined, { shallow: true, scroll: false });
    pushedRef.current = true;
  }

  function closeModal() {
    loadStats();
    if (pushedRef.current) {
      pushedRef.current = false;
      router.back();
      return;
    }
    const next = { ...router.query };
    delete next.p;
    delete next.projeto;
    void router.replace({ pathname: router.pathname, query: next }, undefined, { shallow: true, scroll: false });
  }

  // "Voltar" do navegador fechou a janela: a próxima abertura volta a empilhar no histórico.
  useEffect(() => {
    if (!openId) pushedRef.current = false;
  }, [openId]);

  /** Aplica a resposta do servidor (e a nova ordem da coluna) ao cartão. */
  function applyMoved(result: MovedCard, orderedIds?: string[]) {
    setProjects((current) =>
      (current || []).map((item) => {
        if (item._id === result._id)
          return {
            ...item,
            boardStageId: result.boardStageId,
            status: result.status,
            position: result.position ?? item.position,
            deliveredAt: result.deliveredAt,
            completedAt: result.completedAt,
            archivedAt: result.archivedAt,
          };
        const index = orderedIds ? orderedIds.indexOf(item._id) : -1;
        return index >= 0 ? { ...item, position: index } : item;
      }),
    );
  }

  async function move(project: Project, stageId: string, orderedIds?: string[]) {
    const target = stages.find((stage) => stage._id === stageId);
    if (!target) return;
    const previous = projects;
    const now = new Date().toISOString();
    pending.current += 1;
    setProjects((current) =>
      (current || []).map((item) => {
        if (item._id === project._id) {
          const index = orderedIds ? orderedIds.indexOf(item._id) : -1;
          return {
            ...item,
            boardStageId: stageId,
            status: statusAfterMove(item.status, target, stages),
            deliveredAt: target.done ? item.deliveredAt || now : undefined,
            archivedAt: target.done ? item.archivedAt : undefined,
            position: index >= 0 ? index : item.position,
          };
        }
        const index = orderedIds ? orderedIds.indexOf(item._id) : -1;
        return index >= 0 ? { ...item, position: index } : item;
      }),
    );
    try {
      const result = await boardApi.move(project._id, stageId, orderedIds);
      applyMoved(result, orderedIds);
      setError("");
    } catch (err) {
      setProjects(previous);
      setError(apiError(err, "Não foi possível mover o cartão."));
    } finally {
      pending.current -= 1;
    }
  }

  async function reorder(_stageId: string, orderedIds: string[]) {
    const previous = projects;
    pending.current += 1;
    setProjects((current) =>
      (current || []).map((item) => {
        const index = orderedIds.indexOf(item._id);
        return index >= 0 ? { ...item, position: index } : item;
      }),
    );
    try {
      await boardApi.order(orderedIds);
      setError("");
    } catch (err) {
      setProjects(previous);
      setError(apiError(err, "Não foi possível mudar a ordem dos cartões."));
    } finally {
      pending.current -= 1;
    }
  }

  async function archive(list: Project[], archived: boolean) {
    const ids = list.map((project) => project._id);
    const previous = projects;
    const now = new Date().toISOString();
    pending.current += 1;
    setProjects((current) => (current || []).map((item) => (ids.includes(item._id) ? { ...item, archivedAt: archived ? now : undefined } : item)));
    try {
      await boardApi.archive(ids, archived);
      setError("");
    } catch (err) {
      setProjects(previous);
      setError(apiError(err, "Não foi possível arquivar."));
    } finally {
      pending.current -= 1;
    }
  }

  async function setHiddenFromBoard(project: Project, hidden: boolean) {
    setProjects((current) => (current || []).map((item) => (item._id === project._id ? { ...item, hiddenFromBoard: hidden } : item)));
    try {
      await projectsApi.update(project._id, { hiddenFromBoard: hidden });
      setError("");
    } catch (err) {
      setProjects((current) => (current || []).map((item) => (item._id === project._id ? { ...item, hiddenFromBoard: !hidden } : item)));
      setError(apiError(err, "Não foi possível atualizar o cartão."));
    }
  }

  async function setComplexity(project: Project, complexity: number) {
    const before = project.complexity || 0;
    setProjects((current) => (current || []).map((item) => (item._id === project._id ? { ...item, complexity } : item)));
    try {
      await projectsApi.update(project._id, { complexity });
    } catch (err) {
      setProjects((current) => (current || []).map((item) => (item._id === project._id ? { ...item, complexity: before } : item)));
      setError(apiError(err, "Não foi possível salvar a complexidade."));
    }
  }

  const loading = projects === null;

  /**
   * Quadro fixo: ocupa a altura que sobra na tela (alinhado ao fim do menu lateral) e rola dentro das colunas.
   * No celular/tablet, a altura é a da tela menos a barra fixa (a página rola até a barra grudar no topo).
   */
  useLayoutEffect(() => {
    if (view !== "quadro") return;
    const measure = () => {
      const board = boardRef.current;
      if (!board) return;
      const wide = window.innerWidth >= 1024;
      const navHeight = navRef.current?.offsetHeight || 56;
      const top = board.getBoundingClientRect().top + window.scrollY;
      const available = wide ? window.innerHeight - top - 40 : window.innerHeight - navHeight - 24;
      setBoardHeight(Math.max(wide ? 460 : 420, Math.round(available)));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [view, loading, error]);

  const canSeeAll = seesAll("projetos");
  const lastHref = lastProject && (projects || []).some((project) => project._id === lastProject) ? `/projetos/${lastProject}` : "";

  return (
    <>
      <Head>
        <title>CRM de projetos | Noma</title>
      </Head>

      <header className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1
          className="text-xl font-semibold tracking-tight text-charcoal"
          title="Clique num cartão para abrir os detalhes. Arraste para trocar de etapa ou mudar a ordem."
        >
          CRM de projetos
        </h1>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Stat label="no quadro" value={loading ? "—" : String(counted.length)} hint="sem contar arquivados" />
          <Stat label={delivered === 1 ? "entregue" : "entregues"} value={loading ? "—" : String(delivered)} hint={doneStage ? `em ${doneStage.name}` : "sem etapa final"} />
          <Stat label="no mês" value={monthSec === null ? "—" : formatDuration(monthSec)} hint="tempo total registrado" />
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Link href="/projetos/novo" className="btn-primary !py-1.5">
            <HiOutlinePlus className="h-4 w-4" /> Novo projeto
          </Link>
          <button type="button" className="btn-secondary !py-1.5" onClick={() => setTemplatesOpen(true)}>
            <HiOutlineDocumentDuplicate className="h-4 w-4" /> Modelos
          </button>
        </div>
      </header>

      {/* Barra de navegação fixa (como no CRM): continua à vista ao rolar a página. */}
      <div
        ref={navRef}
        className="sticky top-0 z-20 -mx-3 mb-3 flex flex-wrap items-center gap-2 border-b border-charcoal/[0.08] bg-canvas/95 px-3 py-2 backdrop-blur xl:flex-nowrap sm:-mx-6 sm:px-6 lg:-mx-7 lg:px-7"
      >
        <nav className="seg max-w-full overflow-x-auto" aria-label="Projetos">
          <span className="seg-item" aria-current="page" aria-selected="true" role="tab">
            CRM de projetos
          </span>
          {lastHref ? (
            <Link href={lastHref} className="seg-item" role="tab" aria-selected="false">
              Página do projeto
            </Link>
          ) : (
            <span className="seg-item cursor-not-allowed opacity-50" role="tab" aria-selected="false" aria-disabled="true" title="Abra um projeto primeiro">
              Página do projeto
            </span>
          )}
          {canSeeAll ? (
            <Link href="/projetos/visao-geral" className="seg-item" role="tab" aria-selected="false">
              Visão geral
            </Link>
          ) : null}
        </nav>

        <label className="relative min-w-[140px] flex-1 sm:max-w-[240px]">
          <span className="sr-only">Filtrar cartões</span>
          <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" aria-hidden />
          <input
            type="search"
            className="input-search !py-1.5 !pl-9 !pr-8"
            placeholder="Filtrar cartões"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query ? (
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-charcoal/50 hover:text-charcoal"
              aria-label="Limpar filtro"
              onClick={() => setQuery("")}
            >
              <HiOutlineXMark className="h-4 w-4" />
            </button>
          ) : null}
        </label>

        <div className="seg" role="tablist" aria-label="Visualização">
          {(
            [
              ["quadro", "Quadro"],
              ["lista", "Lista"],
            ] as const
          ).map(([value, label]) => (
            <button key={value} type="button" role="tab" aria-selected={view === value} className="seg-item" onClick={() => changeView(value)}>
              {label}
            </button>
          ))}
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto sm:flex-wrap lg:ml-auto xl:flex-nowrap">
          <CardSortSelect value={sort} onChange={changeSort} className="min-w-0 max-sm:flex-1 max-sm:[&>span]:hidden" />
          {view === "quadro" ? (
            <button
              type="button"
              className="btn-secondary !py-1.5"
              aria-pressed={showArchived}
              onClick={() => setShowArchived((value) => !value)}
              title="Cartões arquivados da etapa final"
            >
              <HiOutlineArchiveBox className="h-4 w-4" />
              <span className="max-sm:sr-only xl:max-2xl:sr-only">{showArchived ? "Esconder arquivados" : "Mostrar arquivados"}</span>
              {!showArchived && archivedCount ? <span className="tabular-nums">({archivedCount})</span> : null}
            </button>
          ) : null}
          {view === "quadro" && hiddenCount ? (
            <button
              type="button"
              className="btn-secondary !py-1.5"
              aria-pressed={showHidden}
              onClick={() => setShowHidden((value) => !value)}
              title="Cartões ocultos do quadro (ex.: usados só como modelo)"
            >
              {showHidden ? <HiOutlineEyeSlash className="h-4 w-4" /> : <HiOutlineEye className="h-4 w-4" />}
              <span className="max-sm:sr-only xl:max-2xl:sr-only">{showHidden ? "Esconder ocultos" : "Ocultos"}</span>
              {!showHidden ? <span className="tabular-nums">({hiddenCount})</span> : null}
            </button>
          ) : null}
          {view === "quadro" && canSeeAll ? (
            <button type="button" className="btn-secondary !py-1.5" onClick={() => setStagesOpen(true)} title="Etapas do quadro">
              <HiOutlineAdjustmentsHorizontal className="h-4 w-4" /> <span className="max-sm:sr-only xl:max-2xl:sr-only">Etapas do quadro</span>
            </button>
          ) : null}
        </div>
      </div>

      {error ? <p className="mb-3 text-sm text-burgundy">{error}</p> : null}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="skeleton h-40" />
          <div className="skeleton h-40" />
          <div className="skeleton h-40" />
        </div>
      ) : view === "lista" ? (
        <ProjectListView projects={listed} onOpen={openModal} />
      ) : !active.length ? (
        <div className="panel-glass p-8 text-center">
          <HiOutlineSquares2X2 className="mx-auto h-7 w-7 text-charcoal/40" aria-hidden />
          <p className="mt-2 text-sm font-semibold text-charcoal">Nenhum projeto no quadro.</p>
          <p className="mt-1 text-sm text-charcoal/60">Crie um projeto do zero, de um modelo salvo ou de uma negociação ganha no CRM.</p>
          <Link href="/projetos/novo" className="btn-primary mt-4">
            <HiOutlinePlus className="h-4 w-4" /> Novo projeto
          </Link>
        </div>
      ) : (
        <div ref={boardRef}>
          {needle && !onBoard.length ? <p className="mb-2 text-[13px] text-charcoal/60">Nenhum cartão encontrado para “{query.trim()}”.</p> : null}
          <ProjectBoard
            stages={stages}
            projects={onBoard}
            stats={stats}
            stageOf={stageOf}
            selectedId={openId}
            manual={sort === "manual"}
            height={boardHeight}
            collapsed={collapsed}
            onToggleCollapse={toggleCollapse}
            onSelect={openModal}
            onMove={(project, stageId, orderedIds) => void move(project, stageId, orderedIds)}
            onReorder={(stageId, orderedIds) => void reorder(stageId, orderedIds)}
            onArchive={(list, archived) => void archive(list, archived)}
          />
        </div>
      )}

      {/* Quadro primeiro; a visão da equipe fica abaixo. */}
      <div className="mt-8">
        <TeamOverview />
      </div>

      <ProjectModal
        projectId={openId}
        project={openProject}
        stages={stages}
        stageId={openProject ? stageOf(openProject) : ""}
        totalSec={stats[openId]?.sec || 0}
        onClose={closeModal}
        onMove={(project, stageId) => void move(project, stageId)}
        onHiddenChange={(project, hidden) => void setHiddenFromBoard(project, hidden)}
        onComplexityChange={(project, value) => void setComplexity(project, value)}
      />

      <TemplateManager
        open={templatesOpen}
        onClose={() => {
          setTemplatesOpen(false);
          if (router.query.modelos) {
            const next = { ...router.query };
            delete next.modelos;
            void router.replace({ pathname: router.pathname, query: next }, undefined, { shallow: true, scroll: false });
          }
        }}
      />

      <BoardStagesModal
        open={stagesOpen}
        stages={stages}
        onClose={() => setStagesOpen(false)}
        onSaved={(next) => {
          setStages(next);
          setStagesOpen(false);
          loadStats();
        }}
      />
    </>
  );
}
