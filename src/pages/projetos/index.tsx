import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  HiOutlineUserGroup,
  HiOutlineXMark,
} from "react-icons/hi2";
import BoardStagesModal from "@/components/projects/BoardStagesModal";
import { OverflowMenu, useFillHeight } from "@/components/projects/BoardKit";
import { CoverDialog } from "@/components/projects/BoardCover";
import BoardWorkspace, { DOCK_SPACE, useBoardPanels } from "@/components/projects/BoardWorkspace";
import ProjectGallery from "@/components/projects/ProjectGallery";
import ProjectsNav from "@/components/projects/ProjectsNav";
import CardSortSelect from "@/components/projects/CardSortSelect";
import TemplateManager from "@/components/projects/TemplateManager";
import ProjectBoard from "@/components/projects/ProjectBoard";
import ProjectListView from "@/components/projects/ProjectListView";
import ProjectModal from "@/components/projects/ProjectModal";
import TeamOverview from "@/components/projects/TeamOverview";
import Modal from "@/components/ui/Modal";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import { LAST_PROJECT_KEY, boardApi, readCardSort, saveCardSort, sortCards, statusAfterMove, type BoardStage, type BoardStats, type CardSort, type MovedCard } from "@/lib/projectBoard";
import { projectsApi, type Project } from "@/lib/projects";
import { formatDuration, timeApi } from "@/lib/time";

type View = "quadro" | "lista" | "galeria";
const VIEW_KEY = "noma:projetos:view";
const SORT_KEY = "noma:projetos:ordem";
const COLLAPSED_KEY = "noma:projetos:recolhidas";
/** Atualiza o quadro sozinho (outras pessoas movendo cartões). */
const REFRESH_MS = 20_000;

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
  // Ordem dos cartões (quadro e lista), lembrada no navegador. Padrão: manual (arrastar).
  const [sort, setSort] = useState<CardSort>("manual");
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [teamOpen, setTeamOpen] = useState(false);
  const [coverOf, setCoverOf] = useState<Project | null>(null);
  const workspace = useBoardPanels();
  const boardRef = useRef<HTMLDivElement>(null);
  // Movimentos em andamento: a atualização automática espera para não desfazer a tela.
  const pending = useRef(0);

  useEffect(() => {
    setSort(readCardSort(SORT_KEY));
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
    if (saved === "lista" || saved === "quadro" || saved === "galeria") setView(saved);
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
  const listed = useMemo(() => sorted.filter((project) => (showArchived || !project.archivedAt) && matches(project)), [sorted, showArchived, matches]);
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
  }, [openId]);

  /** Clique no cartão: abre a página do projeto. */
  function goToProject(project: Project) {
    store(LAST_PROJECT_KEY, project._id);
    void router.push(`/projetos/${project._id}`);
  }

  /** "Prévia rápida" (menu do cartão): janela por cima do quadro. */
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
    // Arrastar dentro da coluna com outra ordem escolhida: passa para "Manual" (a ordem vista vira a manual).
    if (sort !== "manual") {
      changeSort("manual");
      setNotice("Ordem alterada para “Manual” para guardar a posição dos cartões.");
    }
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
      setNotice(archived ? `${list.length === 1 ? `“${list[0].name}” arquivado` : `${list.length} quadros arquivados`}. Para ver de novo: ⋯ → Mostrar arquivados.` : "");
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

  // Colunas crescem com os cartões até o fim da tela (como no Trello) e rolam por dentro.
  const boardHeight = useFillHeight(boardRef, [view, loading, error, notice, showArchived, showHidden, workspace.panels.board], { bottom: DOCK_SPACE });

  const canSeeAll = seesAll("projetos");

  return (
    <>
      <Head>
        <title>CRM de quadros | Noma</title>
      </Head>

      {/* Barra do CRM de quadros: abas = título, números, busca, visualização, ordem e ações. */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <ProjectsNav current="crm" />

        <p className="shrink-0 text-[12px] tabular-nums text-charcoal/55 max-[1499px]:order-last max-[1499px]:basis-full" aria-live="polite">
          <span title="No quadro, sem contar arquivados">
            <b className="font-semibold text-charcoal">{loading ? "—" : counted.length}</b> no quadro
          </span>
          {" · "}
          <span title={doneStage ? `Em ${doneStage.name}` : "Sem etapa final"}>
            <b className="font-semibold text-charcoal">{loading ? "—" : delivered}</b> {delivered === 1 ? "entregue" : "entregues"}
          </span>
          {" · "}
          <span title="Tempo total registrado no mês">
            <b className="font-semibold text-charcoal">{monthSec === null ? "—" : formatDuration(monthSec)}</b> no mês
          </span>
        </p>

        <label className="relative min-w-[140px] flex-1 sm:max-w-[220px]">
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

        <div className="flex min-w-0 items-center gap-2 max-sm:w-full max-sm:flex-wrap lg:ml-auto">
          <div className="seg shrink-0 max-sm:mr-auto" role="tablist" aria-label="Visualização">
            {(
              [
                ["quadro", "Kanban"],
                ["lista", "Lista"],
                ["galeria", "Galeria"],
              ] as const
            ).map(([value, label]) => (
              <button key={value} type="button" role="tab" aria-selected={view === value} className="seg-item" onClick={() => changeView(value)}>
                {label}
              </button>
            ))}
          </div>
          <CardSortSelect value={sort} onChange={changeSort} className="min-w-0 max-sm:order-last max-sm:basis-full [&>span]:hidden 2xl:[&>span]:flex" />
          <OverflowMenu
            plain
            items={[
              { label: "Visão da equipe", icon: <HiOutlineUserGroup className="h-4 w-4" />, onClick: () => setTeamOpen(true) },
              { label: "Modelos de cartão", icon: <HiOutlineDocumentDuplicate className="h-4 w-4" />, onClick: () => setTemplatesOpen(true) },
              view === "quadro" && canSeeAll
                ? { label: "Etapas do quadro", icon: <HiOutlineAdjustmentsHorizontal className="h-4 w-4" />, onClick: () => setStagesOpen(true) }
                : null,
              {
                label: `Mostrar arquivados${archivedCount ? ` (${archivedCount})` : ""}`,
                icon: <HiOutlineArchiveBox className="h-4 w-4" />,
                checked: showArchived,
                onClick: () => setShowArchived((value) => !value),
              },
              view !== "lista" && hiddenCount
                ? {
                    label: `Mostrar ocultos (${hiddenCount})`,
                    hint: "Cartões ocultos do quadro (ex.: usados só como modelo)",
                    icon: showHidden ? <HiOutlineEyeSlash className="h-4 w-4" /> : <HiOutlineEye className="h-4 w-4" />,
                    checked: showHidden,
                    onClick: () => setShowHidden((value) => !value),
                  }
                : null,
            ]}
          />
          <Link href="/projetos/novo" className="btn-primary shrink-0 !py-1.5" title="Novo quadro">
            <HiOutlinePlus className="h-4 w-4" /> <span className="max-sm:sr-only">Novo quadro</span>
          </Link>
        </div>
      </div>

      {notice ? (
        <p className="mb-2 flex items-center gap-2 text-[12.5px] text-charcoal/65" role="status">
          {notice}
          <button type="button" className="btn-ghost !h-6 !w-6" aria-label="Fechar aviso" onClick={() => setNotice("")}>
            <HiOutlineXMark className="h-3.5 w-3.5" />
          </button>
        </p>
      ) : null}
      {error ? <p className="mb-3 text-sm text-burgundy">{error}</p> : null}
      {showArchived || showHidden ? (
        <p className="mb-2 flex flex-wrap items-center gap-2 text-[12px] text-charcoal/55">
          {showArchived ? (
            <button type="button" className="pill !px-2.5 !py-1 !text-[11.5px]" onClick={() => setShowArchived(false)}>
              Arquivados visíveis <HiOutlineXMark className="h-3 w-3" />
            </button>
          ) : null}
          {showHidden ? (
            <button type="button" className="pill !px-2.5 !py-1 !text-[11.5px]" onClick={() => setShowHidden(false)}>
              Ocultos visíveis <HiOutlineXMark className="h-3 w-3" />
            </button>
          ) : null}
        </p>
      ) : null}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="skeleton h-40" />
          <div className="skeleton h-40" />
          <div className="skeleton h-40" />
        </div>
      ) : (
      <BoardWorkspace state={workspace}>
      {view === "lista" ? (
        // Espaço no fim para a barra flutuante não cobrir a última linha.
        <div className="pb-20">
          <ProjectListView projects={listed} onOpen={goToProject} />
        </div>
      ) : view === "galeria" ? (
        <div className="pb-20">
          <ProjectGallery projects={onBoard} stageName={(project) => stages.find((stage) => stage._id === stageOf(project))?.name || ""} onOpen={goToProject} onCover={setCoverOf} onArchive={(project) => void archive([project], !project.archivedAt)} />
        </div>
      ) : !active.length ? (
        <div className="panel-glass p-8 text-center">
          <HiOutlineSquares2X2 className="mx-auto h-7 w-7 text-charcoal/40" aria-hidden />
          <p className="mt-2 text-sm font-semibold text-charcoal">Nenhum quadro ainda.</p>
          <p className="mt-1 text-sm text-charcoal/60">Crie um quadro do zero, de um modelo salvo ou de uma negociação ganha no CRM.</p>
          <Link href="/projetos/novo" className="btn-primary mt-4">
            <HiOutlinePlus className="h-4 w-4" /> Novo quadro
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
            onSelect={goToProject}
            onPreview={openModal}
            onMove={(project, stageId, orderedIds) => void move(project, stageId, orderedIds)}
            onReorder={(stageId, orderedIds) => void reorder(stageId, orderedIds)}
            onArchive={(list, archived) => void archive(list, archived)}
            onCover={setCoverOf}
          />
        </div>
      )}
      </BoardWorkspace>
      )}

      {/* Visão da equipe na lateral (menu ⋯): embaixo fica só o quadro. */}
      <Modal open={teamOpen} variant="drawer" size="lg" title="Visão da equipe" description="Quem está fazendo o quê, carga e atrasos." onClose={() => setTeamOpen(false)}>
        <TeamOverview />
      </Modal>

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

      <CoverDialog
        project={coverOf}
        onClose={() => setCoverOf(null)}
        onSaved={(id, cover) => setProjects((current) => (current || []).map((item) => (item._id === id ? { ...item, cover } : item)))}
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
