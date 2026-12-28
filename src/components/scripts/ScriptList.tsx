import { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import {
  HiOutlineAdjustmentsHorizontal,
  HiOutlineBars3,
  HiOutlineBuildingOffice2,
  HiOutlineDocumentDuplicate,
  HiOutlineEye,
  HiOutlineFolder,
  HiOutlineLink,
  HiOutlineMagnifyingGlass,
  HiOutlineRectangleStack,
  HiOutlineSquares2X2,
  HiOutlineTrash,
  HiOutlineUser,
} from "react-icons/hi2";
import OwnerFilter from "@/components/tools/OwnerFilter";
import PageHeader from "@/components/ui/PageHeader";
import Select from "@/components/ui/Select";
import { confirmDialog } from "@/components/ui/DialogHost";
import { useAuth } from "@/contexts/AuthContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { apiError } from "@/lib/errors";
import { scriptsApi, type ScriptListItem } from "@/lib/scripts/api";
import { defaultData, titleOf } from "@/lib/scripts/model";
import { formatDateTime } from "@/utils/format";
import { OverflowMenu } from "@/components/projects/BoardKit";
import BulkExportScriptsModal from "./BulkExportScriptsModal";
import ScriptCard from "./ScriptCard";
import ScriptQuickView from "./ScriptQuickView";

const NONE = "__none__";

type View = "galeria" | "lista";
const VIEW_KEY = "noma:roteiros:visualizacao";
const VIEWS: { value: View; label: string; icon: typeof HiOutlineBars3 }[] = [
  { value: "galeria", label: "Ver em galeria", icon: HiOutlineSquares2X2 },
  { value: "lista", label: "Ver em lista", icon: HiOutlineBars3 },
];

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/** Chave do cliente para o filtro: da base (contato/empresa) ou o nome digitado. */
function clientKey(doc: ScriptListItem) {
  const links = doc.links;
  if (links?.client) return `${links.client.kind}:${links.client.id}`;
  if (links?.clientText) return `text:${fold(links.clientText)}`;
  return NONE;
}

function clientLabel(doc: ScriptListItem) {
  return doc.links?.client?.name || doc.links?.clientText || "";
}

/** Lista de roteiros: busca, filtros por cliente/projeto, seleção múltipla e exportação conjunta. */
export default function ScriptList({ onOpen }: { onOpen: (id: string) => void }) {
  const { user } = useAuth();
  const [ownerId, setOwnerId] = useState("");
  const [search, setSearch] = useState("");
  const [clientFilter, setClientFilter] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [exportOpen, setExportOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [actionError, setActionError] = useState("");
  const [view, setView] = useState<View>("galeria");
  useEffect(() => {
    try {
      if (localStorage.getItem(VIEW_KEY) === "lista") setView("lista");
    } catch {
      // Sem armazenamento local.
    }
  }, []);
  function changeView(next: View) {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // Sem armazenamento local.
    }
  }
  const { data, isLoading, error, reload } = useAsyncData(() => scriptsApi.list({ ownerId }), [ownerId]);

  const clientOptions = useMemo(() => {
    const map = new Map<string, string>();
    (data || []).forEach((doc) => {
      const key = clientKey(doc);
      if (key !== NONE && !map.has(key)) map.set(key, `${clientLabel(doc)}${doc.links?.client ? "" : " (digitado)"}`);
    });
    return [
      { value: "", label: "Todos os clientes" },
      ...[...map.entries()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR")).map(([value, label]) => ({ value, label })),
      { value: NONE, label: "Sem cliente" },
    ];
  }, [data]);

  const projectOptions = useMemo(() => {
    const map = new Map<string, string>();
    (data || []).forEach((doc) => {
      const project = doc.links?.project;
      if (project && !map.has(project.id)) map.set(project.id, project.name);
    });
    return [
      { value: "", label: "Todos os projetos" },
      ...[...map.entries()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR")).map(([value, label]) => ({ value, label })),
      { value: NONE, label: "Sem projeto" },
    ];
  }, [data]);

  const visible = useMemo(() => {
    const term = fold(search);
    return (data || []).filter((doc) => {
      if (clientFilter && clientKey(doc) !== clientFilter) return false;
      if (projectFilter && (doc.links?.project?.id || NONE) !== projectFilter) return false;
      if (!term) return true;
      const haystack = fold([doc.title, clientLabel(doc), doc.links?.project?.name || "", doc.links?.task?.title || ""].join(" "));
      return haystack.includes(term);
    });
  }, [data, search, clientFilter, projectFilter]);

  // A seleção vale para o que está visível (filtrar não exporta escondido).
  const selectedVisible = visible.filter((doc) => selected.has(doc._id));
  const allSelected = visible.length > 0 && selectedVisible.length === visible.length;
  const someSelected = selectedVisible.length > 0 && !allSelected;
  const filtered = Boolean(search || clientFilter || projectFilter);
  const activeFilters = [clientFilter, projectFilter, ownerId].filter(Boolean).length;

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected((current) => {
      const next = new Set(current);
      if (allSelected) visible.forEach((doc) => next.delete(doc._id));
      else visible.forEach((doc) => next.add(doc._id));
      return next;
    });
  }

  async function handleCreate() {
    setIsCreating(true);
    setActionError("");
    try {
      const initial = defaultData();
      const doc = await scriptsApi.create({ title: titleOf(initial), data: initial });
      onOpen(doc._id);
    } catch (err) {
      setActionError(apiError(err, "Não foi possível criar o roteiro."));
      setIsCreating(false);
    }
  }

  async function handleDuplicate(id: string) {
    setActionError("");
    try {
      await scriptsApi.duplicate(id);
      await reload();
    } catch (err) {
      setActionError(apiError(err, "Não foi possível duplicar o roteiro."));
    }
  }

  async function handleDelete(id: string) {
    if (!(await confirmDialog({ title: "Excluir este roteiro?", message: "Essa ação não pode ser desfeita. O link público, se houver, deixa de funcionar.", confirmLabel: "Excluir", danger: true }))) return;
    setActionError("");
    try {
      await scriptsApi.remove(id);
      setSelected((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
      await reload();
    } catch (err) {
      setActionError(apiError(err, "Não foi possível excluir o roteiro."));
    }
  }

  /** Vínculos do roteiro (cliente e projeto filtram a lista ao clicar). */
  function badges(doc: ScriptListItem) {
    const links = doc.links;
    return (
      <>
        {links?.client ? (
          <button
            type="button"
            className="chip bg-charcoal/[0.05] text-charcoal/75 hover:bg-charcoal/10"
            title="Filtrar por este cliente"
            onClick={() => setClientFilter(clientKey(doc))}
          >
            {links.client.kind === "company" ? <HiOutlineBuildingOffice2 className="h-3.5 w-3.5" /> : <HiOutlineUser className="h-3.5 w-3.5" />}
            {links.client.name}
          </button>
        ) : links?.clientText ? (
          <button
            type="button"
            className="chip border border-dashed border-charcoal/20 text-charcoal/60 hover:bg-charcoal/[0.05]"
            title="Cliente digitado (sem vínculo com a base) — filtrar por ele"
            onClick={() => setClientFilter(clientKey(doc))}
          >
            <HiOutlineUser className="h-3.5 w-3.5" />
            {links.clientText}
          </button>
        ) : null}
        {links?.project ? (
          <button
            type="button"
            className="chip bg-tan/10 text-tan hover:bg-tan/15"
            title="Filtrar por este projeto"
            onClick={() => setProjectFilter(links.project!.id)}
          >
            <HiOutlineFolder className="h-3.5 w-3.5" />
            {links.project.name}
          </button>
        ) : null}
        {links?.task ? (
          <span className="chip bg-charcoal/[0.05] text-charcoal/65" title="Demanda vinculada">
            <HiOutlineRectangleStack className="h-3.5 w-3.5" />
            {links.task.title}
          </span>
        ) : null}
        {links?.shareActive ? (
          <span className="chip bg-sage/10 text-sage" title="Tem link público ativo">
            <HiOutlineLink className="h-3.5 w-3.5" />
            Link ativo
          </span>
        ) : null}
        {doc.ownerId !== user?._id && doc.sharedWith?.some((person) => person.userId === user?._id) ? (
          <span className="chip bg-gold/10 text-gold">Compartilhado com você{doc.access === "view" ? " · só leitura" : ""}</span>
        ) : doc.sharedWith?.length ? (
          <span className="chip bg-charcoal/[0.05] text-charcoal/65">
            {doc.sharedWith.length} {doc.sharedWith.length === 1 ? "pessoa" : "pessoas"} com acesso
          </span>
        ) : null}
      </>
    );
  }

  return (
    <>
      <Head>
        <title>Roteiros | Noma</title>
      </Head>
      <PageHeader
        eyebrow="Ferramenta de pré-produção"
        title="Roteiros"
        description="Cenas, falas e durações de cada vídeo — ligados ao cliente, ao projeto e ao briefing, prontos para imprimir ou compartilhar."
        actions={
          <button type="button" className="btn-primary" disabled={isCreating} onClick={() => void handleCreate()}>
            {isCreating ? "Criando…" : "Criar novo roteiro"}
          </button>
        }
      />

      {/*
        Busca cresce e ocupa a sobra; filtros com largura fixa à direita (desktop), lado a lado (tablet)
        ou recolhidos em "Filtros" (celular). Mesma largura do cartão da lista.
      */}
      <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="flex min-w-0 gap-2 lg:flex-1">
          <div className="relative min-w-0 flex-1">
            <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/40" aria-hidden />
            <input
              className="input-search !pl-9"
              type="search"
              value={search}
              placeholder="Buscar por título, cliente, projeto…"
              aria-label="Buscar roteiros"
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn-secondary relative shrink-0 !px-3 sm:hidden"
            aria-expanded={filtersOpen}
            aria-controls="roteiros-filtros"
            onClick={() => setFiltersOpen((value) => !value)}
          >
            <HiOutlineAdjustmentsHorizontal className="h-4 w-4" />
            Filtros
            {activeFilters ? <span className="chip !px-1.5 !py-0 bg-tan text-on-accent">{activeFilters}</span> : null}
          </button>
        </div>
        <div
          id="roteiros-filtros"
          className={`${filtersOpen ? "flex" : "hidden"} flex-col gap-2 sm:flex sm:flex-row sm:[&>*]:min-w-0 sm:[&>*]:flex-1 lg:[&>*]:w-52 lg:[&>*]:flex-none`}
        >
          <div>
            <Select value={clientFilter} onChange={setClientFilter} options={clientOptions} placeholder="Todos os clientes" />
          </div>
          <div>
            <Select value={projectFilter} onChange={setProjectFilter} options={projectOptions} placeholder="Todos os projetos" />
          </div>
          <OwnerFilter value={ownerId} onChange={setOwnerId} />
        </div>
        {activeFilters ? (
          <button
            type="button"
            className="self-start text-xs font-semibold text-charcoal/55 hover:text-charcoal lg:self-center"
            onClick={() => {
              setClientFilter("");
              setProjectFilter("");
              setOwnerId("");
            }}
          >
            Limpar filtros
          </button>
        ) : null}
      </div>
      {error || actionError ? <p className="mb-4 text-sm text-burgundy">{actionError || error}</p> : null}

      <section className="card p-4 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-charcoal">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[hsl(var(--c-tan))]"
              checked={allSelected}
              ref={(el) => {
                if (el) el.indeterminate = someSelected;
              }}
              disabled={!visible.length}
              onChange={toggleAll}
              aria-label="Selecionar todos"
            />
            {selectedVisible.length ? `${selectedVisible.length} selecionado${selectedVisible.length === 1 ? "" : "s"}` : filtered ? `${visible.length} de ${data?.length || 0} roteiros` : "Meus roteiros"}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {selectedVisible.length ? (
              <button type="button" className="text-sm text-charcoal/55 hover:text-charcoal" onClick={() => setSelected(new Set())}>
                Limpar seleção
              </button>
            ) : null}
            <div className="seg shrink-0" role="tablist" aria-label="Visualização">
              {VIEWS.map(({ value, label, icon: Icon }) => (
                <button key={value} type="button" role="tab" aria-selected={view === value} aria-label={label} title={label} className="seg-item !px-3" onClick={() => changeView(value)}>
                  <Icon className="h-4 w-4" />
                </button>
              ))}
            </div>
            <button type="button" className="btn-secondary !py-1.5" disabled={!selectedVisible.length} onClick={() => setExportOpen(true)}>
              Exportar selecionados{selectedVisible.length ? ` (${selectedVisible.length})` : ""}
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            <div className="skeleton h-14" />
            <div className="skeleton h-14" />
          </div>
        ) : !data?.length ? (
          <p className="text-sm text-charcoal/55">Nenhum roteiro salvo ainda. Clique em “Criar novo roteiro” ou crie a partir de um briefing.</p>
        ) : !visible.length ? (
          <p className="text-sm text-charcoal/55">Nenhum roteiro com esses filtros.</p>
        ) : (
          view === "galeria" ? (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {visible.map((doc) => (
              <ScriptCard
                key={doc._id}
                title={doc.title || "Sem título"}
                preview={doc.preview}
                selected={selected.has(doc._id)}
                onToggle={() => toggle(doc._id)}
                onPreview={() => setPreviewId(doc._id)}
                badges={badges(doc)}
                meta={`atualizado ${formatDateTime(doc.updatedAt)}${doc.ownerName && doc.ownerId !== user?._id ? ` • ${doc.ownerName}` : ""}`}
                menu={
                  <OverflowMenu
                    plain
                    label={`Mais ações de ${doc.title || "roteiro"}`}
                    items={[
                      { label: "Duplicar", icon: <HiOutlineDocumentDuplicate className="h-4 w-4" />, onClick: () => void handleDuplicate(doc._id) },
                      !doc.access || doc.access === "owner" ? { label: "Excluir", icon: <HiOutlineTrash className="h-4 w-4" />, onClick: () => void handleDelete(doc._id) } : null,
                    ]}
                  />
                }
                footer={
                  <button type="button" className="btn-secondary !py-1.5" onClick={() => onOpen(doc._id)}>
                    {doc.access === "view" ? "Abrir" : "Continuar editando"}
                  </button>
                }
              />
            ))}
          </ul>
          ) : (
          <ul className="divide-y divide-charcoal/[0.08]">
            {visible.map((doc) => {
              const isSelected = selected.has(doc._id);
              return (
                <li key={doc._id} className={`-mx-2 flex items-start gap-3 rounded-lg px-2 py-3 ${isSelected ? "bg-tan/[0.05]" : ""}`}>
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 shrink-0 accent-[hsl(var(--c-tan))]"
                    checked={isSelected}
                    onChange={() => toggle(doc._id)}
                    aria-label={`Selecionar ${doc.title || "roteiro"}`}
                  />
                  <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        className="max-w-full truncate text-left font-medium text-charcoal hover:text-tan"
                        title="Visualização rápida"
                        onClick={() => setPreviewId(doc._id)}
                      >
                        {doc.title || "Sem título"}
                      </button>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {badges(doc)}
                      </div>
                      <p className="mt-1 text-xs text-charcoal/50">
                        atualizado {formatDateTime(doc.updatedAt)}
                        {doc.ownerName && doc.ownerId !== user?._id ? ` • ${doc.ownerName}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" className="btn-secondary !py-1.5" onClick={() => setPreviewId(doc._id)} aria-label={`Visualizar ${doc.title || "roteiro"}`}>
                        <HiOutlineEye className="h-4 w-4" />
                        Visualizar
                      </button>
                      <button type="button" className="btn-secondary !py-1.5" onClick={() => onOpen(doc._id)}>
                        {doc.access === "view" ? "Abrir" : "Continuar editando"}
                      </button>
                      <button type="button" className="text-sm text-tan" onClick={() => void handleDuplicate(doc._id)}>
                        Duplicar
                      </button>
                      {!doc.access || doc.access === "owner" ? (
                        <button type="button" className="text-sm text-burgundy" onClick={() => void handleDelete(doc._id)}>
                          Excluir
                        </button>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          )
        )}
      </section>
      <BulkExportScriptsModal open={exportOpen} items={selectedVisible} onClose={() => setExportOpen(false)} />
      <ScriptQuickView id={previewId} onClose={() => setPreviewId(null)} onOpenFull={onOpen} onSaved={() => void reload()} />
    </>
  );
}
