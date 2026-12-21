import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/router";
import Popover from "@mui/material/Popover";
import { HiOutlineCheck, HiOutlineChevronDown, HiOutlineMagnifyingGlass } from "react-icons/hi2";
import { projectsApi, type Project } from "@/lib/projects";

function fold(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/**
 * Nome do projeto com seta: abre uma lista com busca para ir a outro projeto sem voltar ao quadro.
 * Teclado: ↑/↓ escolhem, Enter abre, Esc fecha.
 */
export default function ProjectSwitcher({ projectId, name }: { projectId: string; name: string }) {
  const router = useRouter();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const open = Boolean(anchor);

  useEffect(() => {
    if (!open || projects) return;
    projectsApi
      .list()
      .then(setProjects)
      .catch(() => setProjects([]));
  }, [open, projects]);

  const options = useMemo(() => {
    const needle = fold(query.trim());
    const list = (projects || []).filter((project) => project.status !== "cancelado" && !project.hiddenFromBoard && (Boolean(needle) || !project.archivedAt));
    // Em andamento primeiro; concluídos e arquivados no fim.
    const rank = (project: Project) => (project.status === "concluido" || project.archivedAt ? 1 : 0);
    return list
      .filter((project) => !needle || fold(`${project.name} ${project.clientName || ""}`).includes(needle))
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }))
      .slice(0, 80);
  }, [projects, query]);

  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function close() {
    setAnchor(null);
    setQuery("");
  }

  function go(project?: Project) {
    if (!project) return;
    close();
    if (project._id !== projectId) void router.push(`/projetos/${project._id}`);
  }

  return (
    <>
      <button
        type="button"
        className="group flex min-w-0 max-w-full items-center gap-1 rounded-lg px-1.5 py-1 text-left transition hover:bg-charcoal/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40"
        aria-haspopup="listbox"
        aria-expanded={open}
        title="Mudar de quadro"
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        <span className="min-w-0 truncate text-[15px] font-semibold tracking-tight text-charcoal">{name}</span>
        <HiOutlineChevronDown className={`h-4 w-4 shrink-0 text-charcoal/50 transition group-hover:text-charcoal ${open ? "rotate-180" : ""}`} aria-hidden />
        <span className="sr-only">Mudar de quadro</span>
      </button>
      <Popover
        open={open}
        anchorEl={anchor}
        onClose={close}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{ paper: { className: "!rounded-2xl", style: { width: 340, maxWidth: "calc(100vw - 24px)" } } }}
      >
        <div className="p-2">
          <label className="relative block">
            <span className="sr-only">Buscar quadro</span>
            <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" aria-hidden />
            <input
              autoFocus
              type="search"
              role="combobox"
              aria-expanded="true"
              aria-controls="project-switcher-list"
              aria-activedescendant={options[active] ? `project-option-${options[active]._id}` : undefined}
              className="input-search !py-1.5 !pl-9"
              placeholder="Buscar quadro ou cliente"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setActive((index) => Math.min(options.length - 1, index + 1));
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setActive((index) => Math.max(0, index - 1));
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  go(options[active]);
                }
              }}
            />
          </label>
          <ul id="project-switcher-list" ref={listRef} role="listbox" aria-label="Projetos" className="mt-1.5 max-h-[50vh] overflow-y-auto overscroll-contain [scrollbar-width:thin]">
            {projects === null ? (
              <li className="px-3 py-3 text-[12.5px] text-charcoal/50">Carregando…</li>
            ) : !options.length ? (
              <li className="px-3 py-3 text-[12.5px] text-charcoal/50">Nenhum quadro encontrado.</li>
            ) : (
              options.map((project, index) => {
                const current = project._id === projectId;
                return (
                  <li
                    key={project._id}
                    id={`project-option-${project._id}`}
                    data-index={index}
                    role="option"
                    aria-selected={index === active}
                    className={`flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 ${index === active ? "bg-charcoal/[0.07]" : "hover:bg-charcoal/[0.04]"}`}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => go(project)}
                  >
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-[13px] ${current ? "font-semibold text-charcoal" : "text-charcoal"}`}>{project.name}</span>
                      {project.clientName ? <span className="block truncate text-[11.5px] text-charcoal/50">{project.clientName}</span> : null}
                    </span>
                    {current ? <HiOutlineCheck className="h-4 w-4 shrink-0 text-tan" aria-label="quadro atual" /> : null}
                    {project.status === "concluido" ? <span className="shrink-0 text-[10.5px] text-charcoal/45">concluído</span> : null}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      </Popover>
    </>
  );
}
