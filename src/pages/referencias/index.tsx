import { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import AddRounded from "@mui/icons-material/AddRounded";
import GridViewRounded from "@mui/icons-material/GridViewRounded";
import OpenInNewRounded from "@mui/icons-material/OpenInNewRounded";
import ViewListRounded from "@mui/icons-material/ViewListRounded";
import type { PickerItem } from "@/components/base/EntityPicker";
import ReferenceForm from "@/components/baselib/ReferenceForm";
import ReferenceThumb from "@/components/baselib/ReferenceThumb";
import FilterBar, { type FilterChip } from "@/components/ui/FilterBar";
import ListHeader from "@/components/ui/ListHeader";
import Select from "@/components/ui/Select";
import { useAsyncData } from "@/hooks/useAsyncData";
import { baseLibraryApi, hrefOf, PROVIDER_LABELS, REFERENCE_TYPE_LABELS, REFERENCE_TYPES, type Reference } from "@/lib/baseLibrary";
import { projectsApi } from "@/lib/projects";
import { resources } from "@/lib/resources";
import { formatDateOnly } from "@/utils/format";

type View = "grid" | "list";
const VIEW_KEY = "noma:referencias:view";

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

function readView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

function OpenLink({ reference, className = "" }: { reference: Reference; className?: string }) {
  const href = hrefOf(reference.url);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1 ${className}`}
      aria-label="Abrir link"
      onClick={(event) => event.stopPropagation()}
    >
      {reference.provider ? PROVIDER_LABELS[reference.provider] : "Link"}
      <OpenInNewRounded sx={{ fontSize: 13 }} />
    </a>
  );
}

/** Base de dados → Banco de referências: vídeos, imagens, roteiros, áudios e sites de inspiração. */
export default function ReferencesPage() {
  const list = useAsyncData(() => baseLibraryApi.references.list());
  const companies = useAsyncData(() => resources.companies.list());
  // Sem acesso a Projetos: o seletor de projeto só fica vazio.
  const projects = useAsyncData(() => projectsApi.list().catch(() => []));
  const [view, setViewState] = useState<View>("grid");
  // Lê a visualização salva depois de montar (evita diferença entre servidor e navegador).
  useEffect(() => setViewState(readView()), []);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [tag, setTag] = useState("");
  const [client, setClient] = useState("");
  const [project, setProject] = useState("");
  const [editing, setEditing] = useState<Reference | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  function setView(next: View) {
    setViewState(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // Sem armazenamento local: vale até recarregar.
    }
  }

  const references = useMemo(() => list.data || [], [list.data]);

  const clientItems = useMemo<PickerItem[]>(
    () =>
      (companies.data || [])
        .map((company) => ({
          id: company._id,
          label: company.name,
          image: company.logo,
          sublabel: company.kinds?.includes("client") ? "Cliente" : undefined,
        }))
        .sort((a, b) => Number(Boolean(b.sublabel)) - Number(Boolean(a.sublabel)) || a.label.localeCompare(b.label)),
    [companies.data],
  );
  const projectItems = useMemo(
    () =>
      (projects.data || []).map((item) => ({ id: item._id, label: item.name, sublabel: item.clientName || undefined, companyId: item.companyId })),
    [projects.data],
  );

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    references.forEach((reference) => reference.tags.forEach((item) => counts.set(item, (counts.get(item) || 0) + 1)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([item]) => item);
  }, [references]);

  // Filtros de cliente/projeto mostram só os que têm referência.
  const usedClients = useMemo(() => {
    const map = new Map<string, string>();
    references.forEach((reference) => reference.clientId && map.set(reference.clientId, reference.clientName || "Cliente"));
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [references]);
  const usedProjects = useMemo(() => {
    const map = new Map<string, string>();
    references.forEach((reference) => reference.projectId && map.set(reference.projectId, reference.projectName || "Projeto"));
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [references]);

  const filtered = useMemo(() => {
    const term = normalize(search.trim());
    return references.filter((reference) => {
      if (type && reference.type !== type) return false;
      if (tag && !reference.tags.includes(tag)) return false;
      if (client && reference.clientId !== client) return false;
      if (project && reference.projectId !== project) return false;
      if (term && !normalize(`${reference.title} ${reference.notes} ${reference.tags.join(" ")} ${reference.clientName} ${reference.projectName}`).includes(term)) {
        return false;
      }
      return true;
    });
  }, [references, search, type, tag, client, project]);

  const chips: FilterChip[] = [
    search ? { key: "search", label: `Busca: ${search}`, onRemove: () => setSearch("") } : null,
    type ? { key: "type", label: REFERENCE_TYPE_LABELS[type as Reference["type"]], onRemove: () => setType("") } : null,
    tag ? { key: "tag", label: `#${tag}`, onRemove: () => setTag("") } : null,
    client ? { key: "client", label: usedClients.find(([id]) => id === client)?.[1] || "Cliente", onRemove: () => setClient("") } : null,
    project ? { key: "project", label: usedProjects.find(([id]) => id === project)?.[1] || "Projeto", onRemove: () => setProject("") } : null,
  ].filter((chip): chip is FilterChip => Boolean(chip));

  function openForm(reference: Reference | null) {
    setEditing(reference);
    setFormOpen(true);
  }

  const viewToggle = (
    <div className="seg" role="tablist" aria-label="Visualização">
      <button type="button" role="tab" aria-selected={view === "grid"} aria-label="Grade" className="seg-item px-3" onClick={() => setView("grid")}>
        <GridViewRounded sx={{ fontSize: 18 }} />
      </button>
      <button type="button" role="tab" aria-selected={view === "list"} aria-label="Lista" className="seg-item px-3" onClick={() => setView("list")}>
        <ViewListRounded sx={{ fontSize: 18 }} />
      </button>
    </div>
  );
  const description = "Vídeos, imagens, roteiros, áudios e sites de inspiração, com etiquetas e vínculo a cliente e projeto.";
  const emptyText = references.length ? "Nenhuma referência encontrada." : "Nenhuma referência ainda. Cole um link do YouTube, Instagram ou Drive em \"Nova referência\".";

  const tagChips = (reference: Reference, max = 3) =>
    reference.tags.length ? (
      <div className="flex min-w-0 flex-wrap gap-1">
        {reference.tags.slice(0, max).map((item) => (
          <button
            key={item}
            type="button"
            className="chip bg-tan/10 text-tan hover:bg-tan/20"
            onClick={(event) => {
              event.stopPropagation();
              setTag(item);
            }}
          >
            #{item}
          </button>
        ))}
        {reference.tags.length > max ? <span className="text-[11px] text-charcoal/50">+{reference.tags.length - max}</span> : null}
      </div>
    ) : null;

  return (
    <>
      <Head>
        <title>Banco de referências | Noma</title>
      </Head>
      <ListHeader
        title="Banco de referências"
        description={description}
        mobile={{
          // Celular: a troca grade/lista fica ao lado da descrição (o título é longo).
          below: (
            <div className="flex items-start gap-3">
              <p className="min-w-0 flex-1 text-[13px] leading-snug text-charcoal/60">{description}</p>
              {viewToggle}
            </div>
          ),
          actions: (
            <>
              <button type="button" className="btn-primary h-10 gap-1 px-4" onClick={() => openForm(null)}>
                <AddRounded sx={{ fontSize: 18 }} />
                Criar
              </button>
            </>
          ),
        }}
        actions={
          <>
            {viewToggle}
            <button type="button" className="btn-primary gap-1" onClick={() => openForm(null)}>
              <AddRounded sx={{ fontSize: 18 }} />
              Nova referência
            </button>
          </>
        }
      />

      <FilterBar
        mobileSheet
        search={{ value: search, onChange: setSearch, placeholder: "Buscar por título, etiqueta, cliente ou observação" }}
        count={`${filtered.length} referência${filtered.length === 1 ? "" : "s"}`}
        chips={chips}
      >
        <Select value={type} onChange={setType} placeholder="Todos os tipos" options={[{ value: "", label: "Todos os tipos" }, ...REFERENCE_TYPES]} />
        <Select value={tag} onChange={setTag} placeholder="Todas as etiquetas" options={[{ value: "", label: "Todas as etiquetas" }, ...allTags.map((item) => ({ value: item, label: `#${item}` }))]} />
        <Select value={client} onChange={setClient} placeholder="Todos os clientes" options={[{ value: "", label: "Todos os clientes" }, ...usedClients.map(([value, label]) => ({ value, label }))]} />
        <Select value={project} onChange={setProject} placeholder="Todos os projetos" options={[{ value: "", label: "Todos os projetos" }, ...usedProjects.map(([value, label]) => ({ value, label }))]} />
      </FilterBar>

      {list.error ? <p className="card mb-4 p-4 text-sm text-burgundy">{list.error}</p> : null}

      {list.isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="skeleton aspect-[4/3] rounded-2xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card px-4 py-12 text-center text-sm text-charcoal/50">{emptyText}</div>
      ) : view === "grid" ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {filtered.map((reference) => (
            <li key={reference._id} className="min-w-0">
              <div
                role="button"
                tabIndex={0}
                className="card group flex h-full cursor-pointer flex-col overflow-hidden transition hover:border-tan/40"
                onClick={() => openForm(reference)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") openForm(reference);
                }}
              >
                <div className="relative">
                  <ReferenceThumb src={reference.image || reference.thumbnail} type={reference.type} className="aspect-video w-full" />
                  <span className="chip absolute left-2 top-2 bg-surface/90 text-charcoal">{REFERENCE_TYPE_LABELS[reference.type]}</span>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-3">
                  <p className="line-clamp-2 text-[14px] font-semibold leading-snug text-charcoal">{reference.title}</p>
                  {reference.clientName || reference.projectName ? (
                    <p className="truncate text-xs text-charcoal/55">{[reference.clientName, reference.projectName].filter(Boolean).join(" · ")}</p>
                  ) : null}
                  {tagChips(reference, 2)}
                  <div className="mt-auto flex items-center justify-between gap-2 pt-1 text-xs">
                    <OpenLink reference={reference} className="min-w-0 truncate font-semibold text-tan hover:underline" />
                    <span className="shrink-0 text-charcoal/40">{formatDateOnly(reference.createdAt.slice(0, 10))}</span>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="card divide-y divide-charcoal/[0.06] overflow-hidden">
          {filtered.map((reference) => (
            <li key={reference._id}>
              <div
                role="button"
                tabIndex={0}
                className="flex min-w-0 cursor-pointer items-center gap-3 px-3.5 py-3 transition hover:bg-charcoal/[0.03] sm:px-4"
                onClick={() => openForm(reference)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") openForm(reference);
                }}
              >
                <ReferenceThumb src={reference.image || reference.thumbnail} type={reference.type} className="aspect-video w-20 shrink-0 rounded-lg sm:w-28" iconSize={22} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-charcoal">{reference.title}</p>
                  <p className="truncate text-xs text-charcoal/55">
                    {[REFERENCE_TYPE_LABELS[reference.type], reference.clientName, reference.projectName].filter(Boolean).join(" · ")}
                  </p>
                  <div className="mt-1 hidden sm:block">{tagChips(reference, 5)}</div>
                </div>
                <div className="hidden shrink-0 flex-col items-end gap-1 text-xs sm:flex">
                  <OpenLink reference={reference} className="font-semibold text-tan hover:underline" />
                  <span className="text-charcoal/40">{formatDateOnly(reference.createdAt.slice(0, 10))}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ReferenceForm
        open={formOpen}
        reference={editing}
        clients={clientItems}
        projects={projectItems}
        tagSuggestions={allTags}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          void list.reload();
        }}
        onDeleted={() => {
          setFormOpen(false);
          void list.reload();
        }}
      />
    </>
  );
}
