import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { HiOutlineCheckCircle, HiOutlineChevronDown, HiOutlineClipboardDocumentList, HiOutlineSparkles, HiOutlineXMark } from "react-icons/hi2";
import Select from "@/components/ui/Select";
import { confirmDialog } from "@/components/ui/DialogHost";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import type { DemandExtractMode, DemandLevel, Note, NoteDemand, NoteDemandInput, User } from "@/types";
import { formatDateTime } from "@/utils/format";

const PRIORITY_OPTIONS: { value: DemandLevel; label: string }[] = [
  { value: "alta", label: "Prioridade alta" },
  { value: "media", label: "Prioridade média" },
  { value: "baixa", label: "Prioridade baixa" },
];

const PRIORITY_CHIP: Record<DemandLevel, string> = {
  alta: "bg-burgundy/10 text-burgundy",
  media: "bg-tan/10 text-tan",
  baixa: "bg-charcoal/[0.06] text-charcoal/55",
};

const LEVEL_LABEL: Record<DemandLevel, string> = { alta: "alta", media: "média", baixa: "baixa" };

const formatDay = (value: string) => (value ? value.split("-").reverse().join("/") : "");

interface Props {
  note: Note;
  users: User[];
  currentUserId: string;
  /** Salva o que estiver pendente no editor antes de ler o texto. */
  beforeExtract: () => Promise<void>;
  onNoteChange: (note: Note) => void;
}

/** Se a chave da Anthropic está configurada (uma consulta por carregamento da página). */
let aiAvailableCache: Promise<boolean> | null = null;

/**
 * "Demandas da ata": a leitura local (grátis, sem IA) separa o que é tarefa na anotação; quem tem
 * o Claude configurado pode refinar com ele. A pessoa ajusta cada item e cadastra como atividade
 * (um por um ou todos de uma vez).
 */
export default function NoteDemandsPanel({ note, users, currentUserId, beforeExtract, onNoteChange }: Props) {
  const demands = useMemo(() => note.demands || [], [note.demands]);
  const [open, setOpen] = useState(true);
  const [extracting, setExtracting] = useState<DemandExtractMode | null>(null);
  const [aiAvailable, setAiAvailable] = useState(false);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [registeringAll, setRegisteringAll] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, NoteDemandInput>>({});
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    aiAvailableCache ??= resources.notes.demandsAiAvailable().catch(() => {
      aiAvailableCache = null;
      return false;
    });
    void aiAvailableCache.then((available) => {
      if (alive) setAiAvailable(available);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Outra anotação aberta: limpa rascunhos e erros.
  useEffect(() => {
    setDrafts({});
    setError("");
    setBusy({});
  }, [note._id]);

  const pending = demands.filter((demand) => !demand.taskId);
  const registered = demands.length - pending.length;
  const stale = Boolean(note.demandsExtractedAt) && (note.rev ?? 0) !== (note.demandsRev ?? 0);
  const ownerOptions = useMemo(
    () =>
      users
        .filter((item) => item.isActive !== false)
        .map((item) => ({ value: item._id, label: item._id === currentUserId ? `${item.name} (eu)` : item.name })),
    [users, currentUserId],
  );

  const draftOf = (demand: NoteDemand): NoteDemandInput =>
    drafts[demand._id] || {
      title: demand.title,
      context: demand.context,
      responsible: demand.responsible,
      dueDate: demand.dueDate,
      priority: demand.priority,
      ownerId: demand.ownerId && users.some((item) => item._id === demand.ownerId) ? demand.ownerId : currentUserId,
    };

  function edit(demand: NoteDemand, changes: Partial<NoteDemandInput>) {
    setDrafts((current) => ({ ...current, [demand._id]: { ...draftOf(demand), ...changes } }));
  }

  async function extract(mode: DemandExtractMode) {
    if (
      pending.length &&
      !(await confirmDialog({
        title: mode === "ai" ? "Refinar as demandas com o Claude?" : "Extrair as demandas de novo?",
        message:
          mode === "ai"
            ? "As demandas ainda não cadastradas serão substituídas pela leitura do Claude (usa créditos da Anthropic). As já cadastradas continuam na lista."
            : "As demandas ainda não cadastradas serão substituídas pela nova leitura. As já cadastradas continuam na lista.",
        confirmLabel: mode === "ai" ? "Refinar com Claude" : "Extrair de novo",
      }))
    )
      return;
    setError("");
    setExtracting(mode);
    setOpen(true);
    try {
      await beforeExtract();
      onNoteChange(await resources.notes.extractDemands(note._id, mode));
      setDrafts({});
    } catch (err) {
      setError(apiError(err, "Não foi possível extrair as demandas agora."));
    } finally {
      setExtracting(null);
    }
  }

  /** Cadastra uma demanda; devolve a anotação atualizada (ou null se falhou). */
  async function register(demand: NoteDemand): Promise<Note | null> {
    const draft = draftOf(demand);
    setError("");
    if (!draft.title.trim()) {
      setError("Informe o título da demanda antes de cadastrar.");
      return null;
    }
    setBusy((current) => ({ ...current, [demand._id]: true }));
    try {
      const { note: saved } = await resources.notes.registerDemand(note._id, demand._id, { ...draft, title: draft.title.trim() });
      onNoteChange(saved);
      return saved;
    } catch (err) {
      const response = (err as { response?: { status?: number; data?: { data?: Note } } }).response;
      if (response?.status === 409 && response.data?.data) onNoteChange(response.data.data);
      setError(apiError(err, "Não foi possível cadastrar a demanda."));
      return null;
    } finally {
      setBusy((current) => ({ ...current, [demand._id]: false }));
    }
  }

  async function registerAll() {
    setError("");
    setRegisteringAll(true);
    try {
      for (const demand of pending) {
        if (!(await register(demand))) break;
      }
    } finally {
      setRegisteringAll(false);
    }
  }

  async function dismiss(demand: NoteDemand) {
    setError("");
    setBusy((current) => ({ ...current, [demand._id]: true }));
    try {
      onNoteChange(await resources.notes.dismissDemand(note._id, demand._id));
    } catch (err) {
      setError(apiError(err, "Não foi possível tirar a demanda da lista."));
      setBusy((current) => ({ ...current, [demand._id]: false }));
    }
  }

  const hasList = Boolean(note.demandsExtractedAt);
  const byAi = note.demandsMode === "ai";

  return (
    <div className="mb-5 rounded-2xl border border-charcoal/[0.07]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <button
          type="button"
          className="flex min-w-0 items-center gap-2 text-left disabled:cursor-default"
          onClick={() => setOpen((current) => !current)}
          disabled={!hasList}
          aria-expanded={hasList ? open : undefined}
        >
          <span className="icon-well h-8 w-8 shrink-0">
            <HiOutlineSparkles className="h-4 w-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-charcoal">Demandas da ata</span>
            <span className="block truncate text-xs text-charcoal/45">
              {extracting === "ai"
                ? "O Claude está lendo a anotação..."
                : extracting
                  ? "Lendo a anotação..."
                  : hasList
                    ? `${demands.length} ${demands.length === 1 ? "demanda" : "demandas"}${registered ? ` · ${registered} cadastrada${registered === 1 ? "" : "s"}` : ""} · lida${byAi ? " pelo Claude" : ""} em ${formatDateTime(note.demandsExtractedAt!)}`
                    : "Separa o que é tarefa na ata para você cadastrar como atividade."}
            </span>
          </span>
          {hasList ? <HiOutlineChevronDown className={`h-4 w-4 shrink-0 text-charcoal/40 transition ${open ? "rotate-180" : ""}`} /> : null}
        </button>
        <div className="flex flex-col items-end gap-1">
          <div className="flex flex-wrap justify-end gap-2">
            {open && pending.length > 1 ? (
              <button type="button" className="btn-secondary" disabled={registeringAll || Boolean(extracting)} onClick={() => void registerAll()}>
                {registeringAll ? "Cadastrando..." : `Cadastrar todas (${pending.length})`}
              </button>
            ) : null}
            {aiAvailable ? (
              <button
                type="button"
                className="btn-secondary"
                title="Lê a anotação com o Claude (usa créditos da Anthropic)"
                disabled={Boolean(extracting) || registeringAll}
                onClick={() => void extract("ai")}
              >
                <HiOutlineSparkles className="h-4 w-4" />
                {extracting === "ai" ? "Refinando..." : "Refinar com Claude"}
              </button>
            ) : null}
            <button type="button" className="btn-primary" disabled={Boolean(extracting) || registeringAll} onClick={() => void extract("local")}>
              <HiOutlineClipboardDocumentList className="h-4 w-4" />
              {extracting === "local" ? "Extraindo..." : hasList ? "Extrair de novo" : "Extrair demandas"}
            </button>
          </div>
          {aiAvailable ? <span className="text-xs text-charcoal/40">Refinar com Claude usa créditos da Anthropic.</span> : null}
        </div>
      </div>

      {error ? <p className="border-t border-charcoal/[0.06] px-4 py-3 text-sm text-burgundy">{error}</p> : null}

      {extracting ? (
        <div className="space-y-2 border-t border-charcoal/[0.06] p-4">
          <div className="skeleton h-20" />
          <div className="skeleton h-20" />
        </div>
      ) : hasList && open ? (
        <div className="space-y-3 border-t border-charcoal/[0.06] p-4">
          {stale ? <p className="text-xs text-charcoal/50">O texto mudou desde a última leitura. Use &quot;Extrair de novo&quot; para atualizar a lista.</p> : null}
          {demands.length === 0 ? (
            <p className="card-muted px-4 py-3 text-sm text-charcoal/60">
              {byAi
                ? "O Claude não encontrou demandas nesta anotação."
                : "Nenhuma demanda encontrada. A leitura automática procura checklists ([ ]), tópicos que começam com verbo (“Enviar…”, “Revisar…”), marcadores como “Ação:” e itens sob “Próximos passos”."}
            </p>
          ) : null}
          {demands.map((demand) => {
            const done = Boolean(demand.taskId);
            const draft = draftOf(demand);
            const owner = users.find((item) => item._id === (done ? demand.ownerId : draft.ownerId));
            const isBusy = Boolean(busy[demand._id]);
            return (
              <div key={demand._id} className={`card-muted p-4 ${done ? "opacity-80" : ""}`}>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  {done ? (
                    <span className="chip bg-surface text-charcoal">
                      <HiOutlineCheckCircle className="h-3.5 w-3.5 text-tan" />
                      Cadastrada
                    </span>
                  ) : null}
                  <span className={`chip ${PRIORITY_CHIP[done ? demand.priority : draft.priority]}`}>
                    Prioridade {LEVEL_LABEL[done ? demand.priority : draft.priority]}
                  </span>
                  {!done && demand.confidence !== "alta" ? (
                    <span className="chip bg-surface text-charcoal/55" title="Quão claro é, pelo texto da ata, que isso é uma tarefa combinada">
                      Confiança {LEVEL_LABEL[demand.confidence]}
                    </span>
                  ) : null}
                  {!done ? (
                    <button
                      type="button"
                      className="ml-auto rounded p-1 text-charcoal/35 hover:text-burgundy"
                      aria-label="Não é demanda: tirar da lista"
                      title="Não é demanda: tirar da lista"
                      disabled={isBusy || registeringAll}
                      onClick={() => void dismiss(demand)}
                    >
                      <HiOutlineXMark className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>

                {done ? (
                  <p className="text-sm font-semibold text-charcoal">{demand.title}</p>
                ) : (
                  <input
                    className="input-search font-semibold"
                    value={draft.title}
                    aria-label="Título da demanda"
                    onChange={(event) => edit(demand, { title: event.target.value })}
                  />
                )}
                {demand.context ? <p className="mt-2 border-l-2 border-tan/30 pl-3 text-xs leading-5 text-charcoal/55">&ldquo;{demand.context}&rdquo;</p> : null}

                {done ? (
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-charcoal/55">
                    <span>Responsável: {owner?.name || demand.responsible || "—"}</span>
                    <span>Prazo: {demand.dueDate ? formatDay(demand.dueDate) : "sem prazo"}</span>
                    <Link href="/atividades" className="font-semibold text-tan hover:underline">
                      Ver em Atividades
                    </Link>
                  </div>
                ) : (
                  <>
                    <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_11rem]">
                      <div>
                        <p className="label-caps mb-1">Responsável{demand.responsible ? ` · citado: ${demand.responsible}` : ""}</p>
                        <Select value={draft.ownerId} onChange={(ownerId) => edit(demand, { ownerId })} options={ownerOptions} placeholder="Escolher" />
                      </div>
                      <div>
                        <p className="label-caps mb-1">Prazo</p>
                        <input
                          type="date"
                          className="input-search !px-2"
                          aria-label="Prazo"
                          value={draft.dueDate}
                          onChange={(event) => edit(demand, { dueDate: event.target.value })}
                        />
                      </div>
                      <div>
                        <p className="label-caps mb-1">Prioridade</p>
                        <Select value={draft.priority} onChange={(priority) => edit(demand, { priority: priority as DemandLevel })} options={PRIORITY_OPTIONS} />
                      </div>
                    </div>
                    <div className="mt-3 flex justify-end">
                      <button type="button" className="btn-primary" disabled={isBusy || registeringAll} onClick={() => void register(demand)}>
                        {isBusy ? "Cadastrando..." : "Cadastrar"}
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
