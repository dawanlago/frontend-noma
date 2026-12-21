import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Dialog from "@mui/material/Dialog";
import { HiOutlineMagnifyingGlass, HiOutlineXMark } from "react-icons/hi2";
import BoardCover from "@/components/projects/BoardCover";
import { recentBoards } from "@/lib/boards";
import { projectsApi, type Project } from "@/lib/projects";

function fold(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * "Mudar de quadros": todos os quadros com capa e busca, sem passar pelo CRM. Com `onPick`, serve para
 * escolher um quadro (ex.: enviar uma atividade da caixa de entrada) em vez de abrir.
 */
export default function BoardPicker({
  open,
  onClose,
  currentId = "",
  title = "Mudar de quadros",
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  currentId?: string;
  title?: string;
  onPick?: (project: Project) => void;
}) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setQuery("");
    setFailed(false);
    setRecent(recentBoards());
    projectsApi
      .list()
      .then((list) => alive && setProjects(list))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [open]);

  const { recents, others } = useMemo(() => {
    const needle = fold(query.trim());
    const rank = (project: Project) => (project.status === "concluido" || project.archivedAt ? 1 : 0);
    const list = (projects || [])
      .filter((project) => project.status !== "cancelado" && !project.hiddenFromBoard && (Boolean(needle) || !project.archivedAt))
      .filter((project) => !needle || fold(`${project.name} ${project.clientName || ""}`).includes(needle))
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }));
    if (needle) return { recents: [], others: list };
    const first = recent.map((id) => list.find((project) => project._id === id)).filter((project): project is Project => Boolean(project) && project!._id !== currentId);
    return { recents: first.slice(0, 4), others: list };
  }, [projects, query, recent, currentId]);

  const tile = (project: Project) => {
    const current = project._id === currentId;
    const content = (
      <>
        <BoardCover id={project._id} cover={project.cover} className="h-16 w-full" />
        <span className="block px-2.5 py-2">
          <span className="block truncate text-[12.5px] font-semibold text-charcoal">{project.name}</span>
          <span className="block truncate text-[11px] text-charcoal/55">{current ? "Quadro aberto" : project.clientName || "Sem cliente"}</span>
        </span>
      </>
    );
    const className = `block w-full overflow-hidden rounded-xl border bg-surface text-left transition hover:border-tan focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40 ${current ? "border-tan" : "border-charcoal/[0.1]"}`;
    return onPick ? (
      <button key={project._id} type="button" className={className} onClick={() => onPick(project)}>
        {content}
      </button>
    ) : (
      <Link key={project._id} href={`/projetos/${project._id}`} className={className} aria-current={current ? "page" : undefined} onClick={onClose}>
        {content}
      </Link>
    );
  };
  const grid = "grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4";

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth slotProps={{ paper: { sx: { borderRadius: "20px" } } }}>
      <div className="flex max-h-[80vh] flex-col">
        <div className="flex shrink-0 items-center gap-3 px-4 pb-3 pt-4 sm:px-5">
          <h2 className="shrink-0 text-[15px] font-semibold text-charcoal max-sm:sr-only">{title}</h2>
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Buscar quadro</span>
            <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" aria-hidden />
            <input autoFocus type="search" className="input-search !pl-9" placeholder="Buscar quadro ou cliente" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <button type="button" className="btn-ghost !h-9 !w-9 shrink-0" aria-label="Fechar" onClick={onClose}>
            <HiOutlineXMark className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-[180px] space-y-4 overflow-y-auto px-4 pb-5 [scrollbar-width:thin] sm:px-5">
          {failed ? (
            <p className="text-[13px] text-burgundy">Não foi possível carregar os quadros.</p>
          ) : !projects ? (
            <div className={grid}>
              {[0, 1, 2, 3].map((item) => (
                <div key={item} className="skeleton h-28" />
              ))}
            </div>
          ) : !others.length ? (
            <p className="text-[13px] text-charcoal/55">Nenhum quadro encontrado.</p>
          ) : (
            <>
              {recents.length ? (
                <section>
                  <p className="label-caps mb-2">Recentes</p>
                  <div className={grid}>{recents.map(tile)}</div>
                </section>
              ) : null}
              <section>
                <p className="label-caps mb-2">{query.trim() ? "Resultados" : "Todos os quadros"}</p>
                <div className={grid}>{others.map(tile)}</div>
              </section>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}
