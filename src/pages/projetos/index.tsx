import { useCallback, useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineAdjustmentsHorizontal, HiOutlineArrowLeft, HiOutlinePlus } from "react-icons/hi2";
import BoardStagesModal from "@/components/projects/BoardStagesModal";
import ProjectBoard from "@/components/projects/ProjectBoard";
import ProjectListView from "@/components/projects/ProjectListView";
import SelectedProjectPanel from "@/components/projects/SelectedProjectPanel";
import TeamOverview from "@/components/projects/TeamOverview";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import { boardApi, statusAfterMove, type BoardStage, type BoardStats } from "@/lib/projectBoard";
import { projectsApi, type Project } from "@/lib/projects";
import { formatDuration, timeApi } from "@/lib/time";

type View = "quadro" | "lista";
const VIEW_KEY = "noma:projetos:view";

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
  const [selectedId, setSelectedId] = useState("");
  const [view, setView] = useState<View>("quadro");
  const [stagesOpen, setStagesOpen] = useState(false);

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

  const onBoard = useMemo(() => (projects || []).filter((project) => project.status !== "cancelado"), [projects]);
  const doneStage = stages.find((stage) => stage.done);
  const delivered = doneStage ? onBoard.filter((project) => stageOf(project) === doneStage._id).length : 0;

  // Selecionado: ?p=<id>, o clicado, ou o primeiro cartão em andamento.
  const queryId = typeof router.query.p === "string" ? router.query.p : "";
  const selected = useMemo(() => {
    const byId = onBoard.find((project) => project._id === (selectedId || queryId));
    if (byId) return byId;
    for (const stage of stages) {
      if (stage.done) continue;
      const first = onBoard.find((project) => stageOf(project) === stage._id);
      if (first) return first;
    }
    return onBoard[0] || null;
  }, [onBoard, selectedId, queryId, stages, stageOf]);

  async function move(project: Project, stageId: string) {
    const target = stages.find((stage) => stage._id === stageId);
    if (!target) return;
    const previous = projects;
    // O cartão movido passa a ser o selecionado (o painel acompanha).
    setSelectedId(project._id);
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

  const loading = projects === null;

  return (
    <>
      <Head>
        <title>Projetos | Noma</title>
      </Head>

      <header className="mb-5 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal">Projetos</h1>
          <p className="mt-0.5 text-[13px] text-charcoal/60">Quadro do espaço Produção. Clique em um card para mover de etapa.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/projetos/novo" className="btn-primary">
            <HiOutlinePlus className="h-4 w-4" /> Novo cartão
          </Link>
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

      <TeamOverview />

      {error ? <p className="mb-3 text-sm text-burgundy">{error}</p> : null}

      {selected && view === "quadro" ? (
        <SelectedProjectPanel project={selected} stage={stages.find((stage) => stage._id === stageOf(selected))} totalSec={stats[selected._id]?.sec || 0} />
      ) : null}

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
        {view === "quadro" && seesAll("projetos") ? (
          <button type="button" className="btn-secondary !py-1.5" onClick={() => setStagesOpen(true)}>
            <HiOutlineAdjustmentsHorizontal className="h-4 w-4" /> Etapas do quadro
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="skeleton h-40" />
          <div className="skeleton h-40" />
          <div className="skeleton h-40" />
        </div>
      ) : view === "lista" ? (
        <ProjectListView projects={projects || []} />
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
          selectedId={selected?._id || ""}
          onSelect={(project) => {
            setSelectedId(project._id);
            // O painel fica acima do quadro: leva até ele quando estiver fora da tela.
            const panel = document.getElementById("projeto-selecionado");
            if (panel && panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
          onMove={(project, stageId) => void move(project, stageId)}
        />
      )}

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
