import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineAdjustmentsHorizontal, HiOutlineArrowLeft, HiOutlineDocumentDuplicate, HiOutlineEye, HiOutlineEyeSlash, HiOutlinePlus } from "react-icons/hi2";
import BoardStagesModal from "@/components/projects/BoardStagesModal";
import CardSortSelect from "@/components/projects/CardSortSelect";
import TemplateManager from "@/components/projects/TemplateManager";
import ProjectBoard from "@/components/projects/ProjectBoard";
import ProjectListView from "@/components/projects/ProjectListView";
import ProjectModal from "@/components/projects/ProjectModal";
import TeamOverview from "@/components/projects/TeamOverview";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import { boardApi, readCardSort, saveCardSort, sortCards, statusAfterMove, type BoardStage, type BoardStats, type CardSort } from "@/lib/projectBoard";
import { projectsApi, type Project } from "@/lib/projects";
import { formatDuration, timeApi } from "@/lib/time";

type View = "quadro" | "lista";
const VIEW_KEY = "noma:projetos:view";
const SORT_KEY = "noma:projetos:ordem";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <p className="stat-label">{label}</p>
      <p className="stat-number whitespace-nowrap max-sm:!text-[22px]">{value}</p>
      {hint ? <p className="text-[11px] text-charcoal/50">{hint}</p> : null}
    </div>
  );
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
  // Ordem dos cartões (quadro e lista), lembrada no navegador.
  const [sort, setSort] = useState<CardSort>("manual");
  const [templatesOpen, setTemplatesOpen] = useState(false);

  useEffect(() => setSort(readCardSort(SORT_KEY)), []);

  // "/projetos?modelos=1" abre "Gerenciar modelos" (ex.: depois de criar um modelo).
  useEffect(() => {
    if (router.isReady && router.query.modelos === "1") setTemplatesOpen(true);
  }, [router.isReady, router.query.modelos]);

  function changeSort(next: CardSort) {
    setSort(next);
    saveCardSort(SORT_KEY, next);
  }

  // Link antigo "/projetos?novo=1" abre a página de novo cartão.
  useEffect(() => {
    if (router.isReady && router.query.novo === "1") void router.replace("/projetos/novo");
  }, [router]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(VIEW_KEY);
      if (saved === "lista" || saved === "quadro") setView(saved);
    } catch {
      /* sem armazenamento local */
    }
  }, []);

  function changeView(next: View) {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      /* sem armazenamento local */
    }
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

  // Tempo e nº de atualizações mudam enquanto a página está aberta.
  useEffect(() => {
    const timer = window.setInterval(loadStats, 60_000);
    return () => window.clearInterval(timer);
  }, [loadStats]);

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
    () => sortCards(projects || [], sort, (project) => ({ name: project.name, createdAt: project.createdAt, dueDate: project.dueDate })),
    [projects, sort],
  );
  const hiddenCount = useMemo(() => (projects || []).filter((project) => project.status !== "cancelado" && project.hiddenFromBoard).length, [projects]);
  const onBoard = useMemo(
    () => sorted.filter((project) => project.status !== "cancelado" && (showHidden || !project.hiddenFromBoard)),
    [sorted, showHidden],
  );
  const doneStage = stages.find((stage) => stage.done);
  const delivered = doneStage ? onBoard.filter((project) => stageOf(project) === doneStage._id).length : 0;

  // Janela do projeto aberta: ?projeto=<id> (ou o antigo ?p=<id>, usado ao criar um cartão).
  const openId =
    typeof router.query.projeto === "string" ? router.query.projeto : typeof router.query.p === "string" ? router.query.p : "";
  const openProject = useMemo(() => (openId ? (projects || []).find((project) => project._id === openId) || null : null), [projects, openId]);
  // Aberta por clique aqui: fechar volta no histórico (o botão "voltar" do navegador também fecha).
  const pushedRef = useRef(false);

  function openModal(project: Project) {
    if (project._id === openId) return;
    const query: typeof router.query = { ...router.query, projeto: project._id };
    delete query.p;
    void router.push({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false });
    pushedRef.current = true;
  }

  function closeModal() {
    loadStats();
    if (pushedRef.current) {
      pushedRef.current = false;
      router.back();
      return;
    }
    const query = { ...router.query };
    delete query.p;
    delete query.projeto;
    void router.replace({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false });
  }

  // "Voltar" do navegador fechou a janela: a próxima abertura volta a empilhar no histórico.
  useEffect(() => {
    if (!openId) pushedRef.current = false;
  }, [openId]);

  async function move(project: Project, stageId: string) {
    const target = stages.find((stage) => stage._id === stageId);
    if (!target) return;
    const previous = projects;
    setProjects((current) =>
      (current || []).map((item) => (item._id === project._id ? { ...item, boardStageId: stageId, status: statusAfterMove(item.status, target, stages) } : item)),
    );
    try {
      const result = await boardApi.move(project._id, stageId);
      setProjects((current) => (current || []).map((item) => (item._id === project._id ? { ...item, boardStageId: result.boardStageId, status: result.status } : item)));
      setError("");
    } catch (err) {
      setProjects(previous);
      setError(apiError(err, "Não foi possível mover o cartão."));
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

  const loading = projects === null;

  return (
    <>
      <Head>
        <title>Projetos | Noma</title>
      </Head>

      <header className="mb-5 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal">Projetos</h1>
          <p className="mt-0.5 text-[13px] text-charcoal/60">Quadro do espaço Produção. Clique em um card para abrir os detalhes; arraste ou use “Mover” para trocar de etapa.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/projetos/novo" className="btn-primary">
            <HiOutlinePlus className="h-4 w-4" /> Novo cartão
          </Link>
          <button type="button" className="btn-secondary" onClick={() => setTemplatesOpen(true)}>
            <HiOutlineDocumentDuplicate className="h-4 w-4" /> Modelos
          </button>
          <Link href="/" className="btn-secondary">
            <HiOutlineArrowLeft className="h-4 w-4" /> Voltar ao painel
          </Link>
        </div>
      </header>

      <div className="mb-6 grid grid-cols-3 gap-3 border-b border-charcoal/[0.08] pb-5">
        <Stat label="Projetos no quadro" value={loading ? "—" : String(onBoard.length)} />
        <Stat label="Entregues" value={loading ? "—" : String(delivered)} />
        <Stat label="Tempo total" value={monthSec === null ? "—" : formatDuration(monthSec)} hint="no mês" />
      </div>

      {error ? <p className="mb-3 text-sm text-burgundy">{error}</p> : null}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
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
        <div className="flex flex-wrap items-center gap-2">
          <CardSortSelect value={sort} onChange={changeSort} />
          {view === "quadro" && hiddenCount ? (
            <button
              type="button"
              className="btn-secondary !py-1.5"
              aria-pressed={showHidden}
              onClick={() => setShowHidden((value) => !value)}
              title="Cartões ocultos do quadro (ex.: usados só como modelo)"
            >
              {showHidden ? <HiOutlineEyeSlash className="h-4 w-4" /> : <HiOutlineEye className="h-4 w-4" />}
              {showHidden ? "Esconder ocultos" : `Mostrar ocultos (${hiddenCount})`}
            </button>
          ) : null}
          {view === "quadro" && seesAll("projetos") ? (
            <button type="button" className="btn-secondary !py-1.5" onClick={() => setStagesOpen(true)}>
              <HiOutlineAdjustmentsHorizontal className="h-4 w-4" /> Etapas do quadro
            </button>
          ) : null}
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="skeleton h-40" />
          <div className="skeleton h-40" />
          <div className="skeleton h-40" />
        </div>
      ) : view === "lista" ? (
        <ProjectListView projects={sorted} onOpen={openModal} />
      ) : !onBoard.length ? (
        <div className="panel-glass p-8 text-center">
          <p className="text-sm font-semibold text-charcoal">Nenhum cartão no quadro.</p>
          <p className="mt-1 text-sm text-charcoal/60">Crie um cartão do zero, de um modelo salvo ou de uma negociação ganha no CRM.</p>
          <Link href="/projetos/novo" className="btn-primary mt-4">
            <HiOutlinePlus className="h-4 w-4" /> Novo cartão
          </Link>
        </div>
      ) : (
        <ProjectBoard
          stages={stages}
          projects={onBoard}
          stats={stats}
          stageOf={stageOf}
          selectedId={openId}
          onSelect={openModal}
          onMove={(project, stageId) => void move(project, stageId)}
        />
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
      />

      <TemplateManager
        open={templatesOpen}
        onClose={() => {
          setTemplatesOpen(false);
          if (router.query.modelos) {
            const query = { ...router.query };
            delete query.modelos;
            void router.replace({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false });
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
