import { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineArrowLeft, HiOutlineLink, HiOutlineMagnifyingGlass, HiOutlinePlus } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import { PillOption } from "@/components/notes/noteUi";
import Select from "@/components/ui/Select";
import { useAsyncData } from "@/hooks/useAsyncData";
import { apiError } from "@/lib/errors";
import { projectsApi } from "@/lib/projects";
import { resources } from "@/lib/resources";
import type { Note, NoteListParams, NoteSpace } from "@/types";
import { formatDateTime } from "@/utils/format";

/*
 * Histórico de pareceres: todos os pareceres que a pessoa vê (os dela, os compartilhados nos
 * espaços dela; admins: os compartilhados de todos os espaços), com filtros por autor, espaço,
 * período, vínculo (projeto, cliente, demanda) e situação do checklist.
 * Aceita ?demanda=<taskId>, ?projeto=<projectId> e ?negociacao=<leadId> (links a partir da demanda/projeto/negociação).
 */

type ChecklistFilter = "" | "completo" | "incompleto";

interface Filters {
  q: string;
  authorId: string;
  spaceId: string;
  from: string;
  to: string;
  projectId: string;
  contactId: string;
  leadId: string;
  taskId: string;
  checklist: ChecklistFilter;
}

const EMPTY: Filters = { q: "", authorId: "", spaceId: "", from: "", to: "", projectId: "", contactId: "", leadId: "", taskId: "", checklist: "" };

function ChecklistBar({ note }: { note: Note }) {
  const total = note.checklist?.length || 0;
  const done = (note.checklist || []).filter((item) => item.done).length;
  if (!total) return <span className="text-[11.5px] text-charcoal/40">Sem checklist</span>;
  const pct = Math.round((done / total) * 100);
  return (
    <div className="w-full min-w-[120px] sm:w-40">
      <div className="flex items-center justify-between text-[11.5px]">
        <span className={done === total ? "font-semibold text-tan" : "text-charcoal/55"}>
          {done} de {total} conferidos
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-charcoal/[0.08]">
        <div className="h-full rounded-full bg-tan transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function linkChips(note: Note) {
  const names = note.linkNames || {};
  const chips: string[] = [];
  if (names.project) chips.push(`Projeto: ${names.project}`);
  if (names.contact) chips.push(`Cliente: ${names.contact}`);
  if (names.lead) chips.push(`Negociação: ${names.lead}`);
  for (const lead of names.leads || []) if (lead.name && lead.name !== names.lead) chips.push(`Negociação: ${lead.name}`);
  if (names.task) chips.push(`Demanda: ${names.task}`);
  for (const task of names.tasks || []) if (task.title && task.title !== names.task) chips.push(`Demanda: ${task.title}`);
  return chips;
}

export default function PareceresHistoryPage() {
  const router = useRouter();
  const { data: users } = useAsyncData(() => resources.users.list());
  const { data: projects } = useAsyncData(() => projectsApi.list().catch(() => []));
  const { data: contacts } = useAsyncData(() => resources.contacts.list().catch(() => []));
  const { data: tasks } = useAsyncData(() => resources.tasks.list().catch(() => []));
  const { data: leads } = useAsyncData(() => resources.leads.list().catch(() => []));
  const [spaces, setSpaces] = useState<NoteSpace[]>([]);
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [search, setSearch] = useState("");
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  /** Celular: filtros avançados recolhidos. */
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    resources.notes.spaces
      .list()
      .then(setSpaces)
      .catch(() => setSpaces([]));
  }, []);

  // Filtros vindos do link (?demanda= / ?projeto= / ?autor=).
  useEffect(() => {
    if (!router.isReady || ready) return;
    const read = (key: string) => (typeof router.query[key] === "string" ? String(router.query[key]) : "");
    setFilters((current) => ({ ...current, taskId: read("demanda"), projectId: read("projeto"), authorId: read("autor"), leadId: read("negociacao") }));
    setReady(true);
  }, [router.isReady, router.query, ready]);

  // Busca com uma pequena espera para não consultar a cada letra.
  useEffect(() => {
    const timer = window.setTimeout(() => setFilters((current) => (current.q === search.trim() ? current : { ...current, q: search.trim() })), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    setLoading(true);
    setError("");
    const params: NoteListParams = { kind: "parecer", sort: "recent", limit: 200 };
    if (filters.q) params.q = filters.q;
    if (filters.authorId) params.authorId = filters.authorId;
    if (filters.spaceId) params.spaceId = filters.spaceId;
    if (filters.from) params.from = filters.from;
    if (filters.to) params.to = filters.to;
    if (filters.projectId) params.projectId = filters.projectId;
    if (filters.contactId) params.contactId = filters.contactId;
    if (filters.taskId) params.taskId = filters.taskId;
    if (filters.leadId) params.leadId = filters.leadId;
    if (filters.checklist) params.checklist = filters.checklist;
    resources.notes
      .list(params)
      .then((list) => alive && setNotes(list))
      .catch((err) => alive && setError(apiError(err, "Não foi possível carregar os pareceres.")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [filters, ready]);

  const set = (changes: Partial<Filters>) => setFilters((current) => ({ ...current, ...changes }));
  const activeCount = useMemo(
    () => (Object.keys(EMPTY) as (keyof Filters)[]).filter((key) => key !== "q" && filters[key]).length,
    [filters],
  );
  const spaceName = (id?: string) => spaces.find((space) => space._id === id)?.name.replace(/^Espaço\s+/i, "") || "";
  const totals = useMemo(() => {
    const withList = notes.filter((note) => note.checklist?.length);
    return { total: notes.length, complete: withList.filter((note) => note.checklist!.every((item) => item.done)).length };
  }, [notes]);

  const authorOptions = [{ value: "", label: "Todos os autores" }, ...(users || []).map((user) => ({ value: user._id, label: user.name }))];
  const spaceOptions = [{ value: "", label: "Todos os espaços" }, { value: "none", label: "Sem espaço" }, ...spaces.map((space) => ({ value: space._id, label: space.name }))];
  const projectOptions = [{ value: "", label: "Qualquer projeto" }, ...(projects || []).map((project) => ({ value: project._id, label: project.name }))];
  const contactOptions = [{ value: "", label: "Qualquer cliente" }, ...(contacts || []).map((contact) => ({ value: contact._id, label: contact.name }))];
  const leadOptions = useMemo(() => {
    const list = (leads || []).map((lead) => ({ value: lead._id, label: lead.name }));
    if (filters.leadId && !list.some((option) => option.value === filters.leadId)) list.unshift({ value: filters.leadId, label: "Negociação do link" });
    return [{ value: "", label: "Qualquer negociação" }, ...list];
  }, [leads, filters.leadId]);
  const taskOptions = useMemo(() => {
    const list = (tasks || []).filter((task) => !task.orgName).map((task) => ({ value: task._id, label: task.projectName ? `${task.title} · ${task.projectName}` : task.title }));
    // Demanda vinda do link mas fora da minha lista: mostra assim mesmo.
    if (filters.taskId && !list.some((option) => option.value === filters.taskId)) list.unshift({ value: filters.taskId, label: "Demanda do link" });
    return [{ value: "", label: "Qualquer demanda" }, ...list];
  }, [tasks, filters.taskId]);

  return (
    <>
      <Head>
        <title>Histórico de pareceres | Noma</title>
      </Head>

      <Link href="/anotacoes" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-tan hover:underline">
        <HiOutlineArrowLeft className="h-4 w-4" /> Voltar às anotações
      </Link>
      <header className="mb-5 mt-3 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-charcoal sm:text-[30px]">Histórico de pareceres</h1>
          <p className="mt-1 text-[13.5px] text-charcoal/55">
            Todos os pareceres que você pode ver: os seus e os compartilhados nos seus espaços.
            {!loading ? ` ${totals.total} ${totals.total === 1 ? "parecer" : "pareceres"} · ${totals.complete} com checklist completo.` : ""}
          </p>
        </div>
        <Link href="/anotacoes/nova?tipo=parecer" className="btn-primary whitespace-nowrap rounded-full px-5">
          <HiOutlinePlus className="h-4 w-4" /> Novo parecer
        </Link>
      </header>

      <section className="card mb-5 rounded-3xl p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/35" />
            <input className="input-search pl-9" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar no título e no texto" />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ["", "Todos"],
                ["incompleto", "Checklist incompleto"],
                ["completo", "Checklist completo"],
              ] as [ChecklistFilter, string][]
            ).map(([value, label]) => (
              <PillOption key={value || "all"} active={filters.checklist === value} onClick={() => set({ checklist: value })}>
                {label}
              </PillOption>
            ))}
          </div>
        </div>
        <button type="button" className="btn-ghost mt-2 w-auto px-3 text-[13px] sm:hidden" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((open) => !open)}>
          {filtersOpen ? "Ocultar filtros" : `Filtrar por autor, espaço, período e vínculo${activeCount ? ` (${activeCount})` : ""}`}
        </button>
        <div className={`mt-3 grid-cols-1 gap-2.5 sm:grid sm:grid-cols-2 lg:grid-cols-4 ${filtersOpen ? "grid" : "hidden"}`}>
          <div>
            <p className="label-caps mb-1">Autor</p>
            <Select value={filters.authorId} onChange={(authorId) => set({ authorId })} options={authorOptions} placeholder="Todos os autores" />
          </div>
          <div>
            <p className="label-caps mb-1">Espaço</p>
            <Select value={filters.spaceId} onChange={(spaceId) => set({ spaceId })} options={spaceOptions} placeholder="Todos os espaços" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="label-caps mb-1 block">De</span>
              <input type="date" className="input-search" value={filters.from} max={filters.to || undefined} onChange={(event) => set({ from: event.target.value })} />
            </label>
            <label className="block">
              <span className="label-caps mb-1 block">Até</span>
              <input type="date" className="input-search" value={filters.to} min={filters.from || undefined} onChange={(event) => set({ to: event.target.value })} />
            </label>
          </div>
          <div>
            <p className="label-caps mb-1">Projeto</p>
            <Select value={filters.projectId} onChange={(projectId) => set({ projectId })} options={projectOptions} placeholder="Qualquer projeto" />
          </div>
          <div>
            <p className="label-caps mb-1">Cliente</p>
            <Select value={filters.contactId} onChange={(contactId) => set({ contactId })} options={contactOptions} placeholder="Qualquer cliente" />
          </div>
          <div>
            <p className="label-caps mb-1">Negociação</p>
            <Select value={filters.leadId} onChange={(leadId) => set({ leadId })} options={leadOptions} placeholder="Qualquer negociação" />
          </div>
          <div>
            <p className="label-caps mb-1">Demanda</p>
            <Select value={filters.taskId} onChange={(taskId) => set({ taskId })} options={taskOptions} placeholder="Qualquer demanda" />
          </div>
          {activeCount ? (
            <div className="flex items-end">
              <button
                type="button"
                className="btn-ghost w-auto whitespace-nowrap px-3 text-[13px]"
                onClick={() => {
                  setSearch("");
                  setFilters(EMPTY);
                }}
              >
                Limpar filtros ({activeCount})
              </button>
            </div>
          ) : null}
        </div>
      </section>

      {error ? <p className="mb-4 text-sm text-burgundy">{error}</p> : null}

      {loading ? (
        <div className="space-y-2.5">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="skeleton h-20 rounded-2xl" />
          ))}
        </div>
      ) : notes.length === 0 ? (
        <div className="card rounded-3xl px-6 py-12 text-center">
          <p className="text-[15px] font-semibold text-charcoal">Nenhum parecer encontrado</p>
          <p className="mt-1 text-[13px] text-charcoal/50">{activeCount || filters.q ? "Tente outros filtros." : "Os pareceres que você escrever ou que forem compartilhados nos seus espaços aparecem aqui."}</p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {notes.map((note) => {
            const chips = linkChips(note);
            const space = spaceName(note.spaceId);
            return (
              <li key={note._id}>
                <Link
                  href={`/anotacoes/${note._id}`}
                  className="card flex flex-col gap-3 rounded-2xl p-4 transition hover:bg-charcoal/[0.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/30 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <EntityAvatar name={note.ownerName || "?"} image={note.ownerAvatar} size={38} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14.5px] font-semibold text-charcoal">{note.title || "Sem título"}</p>
                      <p className="truncate text-[12px] text-charcoal/50">
                        {note.ownerName || "—"} · {note.createdAt ? formatDateTime(note.createdAt) : ""}
                        {space ? ` · ${space}${note.shared ? "" : " (privado)"}` : " · sem espaço"}
                      </p>
                      {chips.length ? (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {chips.slice(0, 4).map((chip) => (
                            <span key={chip} className="chip max-w-full bg-charcoal/[0.06] text-[11px] text-charcoal/70">
                              <HiOutlineLink className="h-3 w-3 shrink-0" />
                              <span className="truncate">{chip}</span>
                            </span>
                          ))}
                          {chips.length > 4 ? <span className="chip bg-charcoal/[0.06] text-[11px] text-charcoal/55">+{chips.length - 4}</span> : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div className="shrink-0 pl-[50px] sm:pl-0">
                    <ChecklistBar note={note} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
