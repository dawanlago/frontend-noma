import { useEffect, useMemo, useRef, useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import AddRounded from "@mui/icons-material/AddRounded";
import ContentCopyRounded from "@mui/icons-material/ContentCopyRounded";
import { HiOutlineBars3, HiOutlineMagnifyingGlass, HiOutlineSquares2X2 } from "react-icons/hi2";
import { Segmented } from "@/components/hub/HubCard";
import { OverflowMenu } from "@/components/projects/BoardKit";
import ProposalCard from "@/components/proposals/ProposalCard";
import ProposalEditor from "@/components/proposals/ProposalEditor";
import SaveTemplateModal from "@/components/proposals/SaveTemplateModal";
import StartFromProposal from "@/components/proposals/StartFromProposal";
import OwnerFilter from "@/components/tools/OwnerFilter";
import SavedDocuments from "@/components/tools/SavedDocuments";
import Modal from "@/components/ui/Modal";
import PageHeader from "@/components/ui/PageHeader";
import { useAuth } from "@/contexts/AuthContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { useBrandLogo } from "@/hooks/useBrandLogo";
import { titleOf, type ProposalData } from "@/lib/proposals/model";
import { applyPrefill, newProposalData, startFromProposal, type ProposalPrefill } from "@/lib/proposals/start";
import { READY_TEMPLATES, applyReadyTemplate, type ReadyTemplate } from "@/lib/proposals/templates";
import { timeAgo } from "@/lib/proposals/views";
import { resources } from "@/lib/resources";
import { confirmDialog } from "@/components/ui/DialogHost";
import type { ToolDocument } from "@/types";
import { formatDate } from "@/utils/format";

type Tab = "propostas" | "modelos";
type View = "grade" | "lista";
const TABS: { value: Tab; label: string }[] = [
  { value: "propostas", label: "Propostas" },
  { value: "modelos", label: "Modelos" },
];
const VIEWS: { value: View; label: string; icon: typeof HiOutlineBars3 }[] = [
  { value: "grade", label: "Ver em grade", icon: HiOutlineSquares2X2 },
  { value: "lista", label: "Ver em lista", icon: HiOutlineBars3 },
];
const VIEW_KEY = "noma:propostas:visualizacao";
const GRID = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4";
const EMPTY_PREVIEW = { template: "dark", color: "#F43700", client: "", heading: "Proposta Comercial", company: "" };

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

function queryValue(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value || "").trim();
}

/** Aceita "4233.60", "4233,60" ou "4.233,60". */
function parseAmount(raw: string): number | null {
  if (!raw) return null;
  const normalized = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw;
  const value = Number(normalized.replace(/[^\d.-]/g, ""));
  return Number.isFinite(value) && value > 0 ? value : null;
}

function errorMessage(err: unknown, fallback: string) {
  return (err as { response?: { data?: { error?: string } } }).response?.data?.error || fallback;
}

/** Selos da listagem: aceite do cliente e visualização do link. */
function shareBadges(doc: Omit<ToolDocument, "data">) {
  const share = doc.share;
  if (!share) return null;
  return (
    <>
      {share.acceptedAt ? (
        <span className="chip bg-sage/15 font-semibold text-sage">Aceita em {formatDate(share.acceptedAt)}</span>
      ) : null}
      {share.lastViewedAt ? (
        <span className="chip bg-sage/10 text-sage" title={`${share.viewsCount} ${share.viewsCount === 1 ? "abertura" : "aberturas"} pelo link`}>
          Visto {timeAgo(share.lastViewedAt)}
        </span>
      ) : share.isActive ? (
        <span className="chip bg-charcoal/[0.06] text-charcoal/55">Link criado · não visto</span>
      ) : null}
    </>
  );
}

export default function ProposalsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const brandLogo = useBrandLogo();
  const id = queryValue(router.query.id);
  const valor = queryValue(router.query.valor);
  const cliente = queryValue(router.query.cliente);
  const empresa = queryValue(router.query.empresa);
  const negociacao = queryValue(router.query.negociacao);
  const leadId = /^[a-f0-9]{24}$/.test(negociacao) ? negociacao : "";
  const hasPrefill = Boolean(valor || cliente || empresa || leadId);

  const [ownerId, setOwnerId] = useState("");
  const [creating, setCreating] = useState(false);
  const [copyingId, setCopyingId] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState("");
  const prefillRef = useRef(false);
  const tab: Tab = queryValue(router.query.aba) === "modelos" ? "modelos" : "propostas";
  const [search, setSearch] = useState("");
  const [view, setView] = useState<View>("grade");
  const [templateSource, setTemplateSource] = useState<{ id: string; title: string } | null>(null);
  useEffect(() => {
    try {
      if (localStorage.getItem(VIEW_KEY) === "lista") setView("lista");
    } catch {
      // Sem armazenamento: fica a grade.
    }
  }, []);
  function changeView(next: View) {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // Ignora.
    }
  }

  const listEnabled = router.isReady && !id && !hasPrefill;
  const { data: documents, isLoading, reload, setData: setDocuments } = useAsyncData(
    () => (listEnabled ? resources.tools.proposals.list({ ownerId }) : Promise.resolve(null)),
    [listEnabled, ownerId],
  );

  const templates = useAsyncData(() => (listEnabled || leadId ? resources.tools.proposals.list({ templates: "1" }) : Promise.resolve(null)), [listEnabled, leadId]);
  const matches = (doc: Omit<ToolDocument, "data">) => fold(`${doc.title} ${doc.preview?.heading || ""} ${doc.preview?.client || ""} ${doc.preview?.contact || ""}`).includes(fold(search.trim()));
  const shownDocuments = (documents || []).filter(matches);
  const shownTemplates = (templates.data || []).filter(matches);
  const shownReady = READY_TEMPLATES.filter((item) => fold(`${item.name} ${item.description}`).includes(fold(search.trim())));
  // Os modelos prontos aparecem com a cor e o nome da última proposta.
  const { brandColor, brandName } = useMemo(() => {
    const last = (documents || []).find((doc) => doc.ownerId === user?._id) || documents?.[0];
    return { brandColor: last?.preview?.color || "#F43700", brandName: last?.preview?.company || "" };
  }, [documents, user?._id]);

  const prefill: ProposalPrefill = { cliente, empresa, valor: parseAmount(valor), leadId };

  async function openCreated(docId: string, replace: boolean) {
    const target = { pathname: router.pathname, query: { id: docId } };
    await (replace ? router.replace(target) : router.push(target));
  }

  /** Nova proposta com os padrões da última (empresa e visual) e os dados recebidos. */
  async function createProposal(extra: ProposalPrefill = {}, replace = false, ready?: ReadyTemplate) {
    setCreating(true);
    setError("");
    try {
      const base = await newProposalData(user?._id, brandLogo);
      const data: ProposalData = applyPrefill(ready ? applyReadyTemplate(base, ready) : base, extra);
      const doc = await resources.tools.proposals.create({ title: titleOf(data), data });
      await openCreated(doc._id, replace);
    } catch (err) {
      setError(errorMessage(err, "Não foi possível criar a proposta."));
      if (replace) await router.replace({ pathname: router.pathname });
    } finally {
      setCreating(false);
    }
  }

  async function startFrom(sourceId: string, extra: ProposalPrefill = {}, replace = false) {
    setCopyingId(sourceId);
    setError("");
    try {
      const newId = await startFromProposal(sourceId, extra);
      setPickerOpen(false);
      await openCreated(newId, replace);
    } catch (err) {
      setError(errorMessage(err, "Não foi possível copiar a proposta."));
    } finally {
      setCopyingId("");
    }
  }

  // Da Calculadora de Orçamento (?valor=) ou de link antigo do CRM (?cliente=&empresa=): cria já preenchida.
  // Vindo de uma negociação (?negociacao=) a pessoa escolhe antes: em branco ou a partir de uma anterior.
  useEffect(() => {
    if (!router.isReady || id || !hasPrefill || leadId || prefillRef.current) return;
    prefillRef.current = true;
    void createProposal(prefill, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, id, hasPrefill, leadId]);

  function open(docId: string) {
    void router.push({ pathname: router.pathname, query: { id: docId } });
  }

  async function duplicate(docId: string) {
    setError("");
    try {
      await resources.tools.proposals.duplicate(docId);
      await reload();
    } catch (err) {
      setError(errorMessage(err, "Não foi possível duplicar a proposta."));
    }
  }

  async function remove(docId: string, template = false) {
    if (!(await confirmDialog({ title: template ? "Excluir este modelo?" : "Excluir esta proposta?", message: "Essa ação não pode ser desfeita.", confirmLabel: "Excluir", danger: true }))) return;
    setError("");
    try {
      await resources.tools.proposals.remove(docId);
      if (template) return void templates.reload();
      setDocuments((current) => (current || []).filter((doc) => doc._id !== docId));
    } catch (err) {
      setError(errorMessage(err, "Não foi possível excluir a proposta."));
    }
  }

  const head = (
    <Head>
      <title>Gerador de Propostas | Noma</title>
    </Head>
  );

  if (id) {
    return (
      <>
        {head}
        <ProposalEditor key={id} id={id} onBack={(modelos) => void router.push({ pathname: router.pathname, query: modelos ? { aba: "modelos" } : {} })} onOpen={open} />
      </>
    );
  }

  if (leadId) {
    const who = empresa || cliente;
    return (
      <>
        {head}
        <PageHeader
          eyebrow="Ferramenta comercial"
          title={who ? `Proposta para ${who}` : "Nova proposta"}
          description="Os dados da negociação (cliente e valor) já entram preenchidos, e o aceite do cliente aparece no histórico dela."
          actions={
            <button type="button" className="btn-secondary" onClick={() => router.back()}>
              Voltar
            </button>
          }
        />
        {error ? (
          <p className="mb-4 rounded-xl border border-burgundy/20 bg-burgundy/[0.06] px-4 py-3 text-sm text-burgundy">{error}</p>
        ) : null}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <section className="card self-start p-5 sm:p-6">
            <h2 className="text-base font-semibold text-charcoal">Começar em branco</h2>
            <p className="mt-1 text-sm text-charcoal/55">
              Sua empresa e a identidade visual vêm da sua última proposta. Só Cliente e Investimento são obrigatórios.
            </p>
            <button type="button" className="btn-primary mt-4" disabled={creating || Boolean(copyingId)} onClick={() => void createProposal(prefill, true)}>
              <AddRounded sx={{ fontSize: 18 }} />
              {creating ? "CRIANDO…" : "CRIAR PROPOSTA"}
            </button>
          </section>
          <section className="card p-5 sm:p-6">
            {templates.data?.length ? (
              <div className="mb-5">
                <h2 className="mb-3 text-base font-semibold text-charcoal">Usar um modelo</h2>
                <div className="flex flex-wrap gap-1.5">
                  {templates.data.map((doc) => (
                    <button key={doc._id} type="button" className="pill" disabled={creating || Boolean(copyingId)} onClick={() => void startFrom(doc._id, prefill, true)}>
                      {copyingId === doc._id ? "Criando…" : doc.title}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <h2 className="mb-3 text-base font-semibold text-charcoal">Ou começar de uma proposta anterior</h2>
            <StartFromProposal busyId={copyingId} onPick={(sourceId) => void startFrom(sourceId, prefill, true)} />
          </section>
        </div>
      </>
    );
  }

  if (hasPrefill && !error) {
    return (
      <>
        {head}
        <div className="card flex flex-col items-center gap-3 p-10 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-tan/20 border-t-tan" />
          <p className="text-sm font-semibold text-charcoal">Preparando sua proposta…</p>
          <p className="text-xs text-charcoal/50">Os dados recebidos já vão aparecer preenchidos.</p>
        </div>
      </>
    );
  }

  return (
    <>
      {head}
      <PageHeader
        eyebrow="Ferramenta comercial"
        title="Gerador de Propostas"
        description="Crie uma proposta profissional em poucos minutos, sem Canva e sem ajustar layout manualmente."
        actions={
          <div className="flex flex-wrap gap-2">
            {tab === "propostas" ? (
              <button type="button" className="btn-secondary" onClick={() => void router.replace({ pathname: router.pathname, query: { aba: "modelos" } }, undefined, { shallow: true })}>
                <HiOutlineSquares2X2 className="h-[17px] w-[17px]" />
                Ver modelos
              </button>
            ) : null}
            <button type="button" className="btn-secondary" disabled={creating} onClick={() => setPickerOpen(true)}>
              <ContentCopyRounded sx={{ fontSize: 17 }} />
              Começar de uma anterior
            </button>
            <button type="button" className="btn-primary" disabled={creating} onClick={() => void createProposal()}>
              <AddRounded sx={{ fontSize: 18 }} />
              {creating ? "CRIANDO…" : "CRIAR NOVA PROPOSTA"}
            </button>
          </div>
        }
      />

      {error ? (
        <p className="mb-4 rounded-xl border border-burgundy/20 bg-burgundy/[0.06] px-4 py-3 text-sm text-burgundy">{error}</p>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented label="Propostas ou modelos" value={tab} options={TABS} onChange={(value) => void router.replace({ pathname: router.pathname, query: value === "modelos" ? { aba: value } : {} }, undefined, { shallow: true })} />
        <label className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <span className="sr-only">Buscar</span>
          <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" aria-hidden />
          <input className="input-search !py-2 !pl-9" placeholder={tab === "modelos" ? "Buscar modelo" : "Buscar por cliente ou título"} value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        {tab === "propostas" ? (
          <div className="ml-auto flex items-center gap-2">
            <OwnerFilter value={ownerId} onChange={setOwnerId} />
            <div className="seg shrink-0" role="tablist" aria-label="Visualização">
              {VIEWS.map(({ value, label, icon: Icon }) => (
                <button key={value} type="button" role="tab" aria-selected={view === value} aria-label={label} title={label} className="seg-item !px-3" onClick={() => changeView(value)}>
                  <Icon className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {tab === "modelos" ? (
        <div className="space-y-7">
          <section>
            <h2 className="mb-3 text-[15px] font-semibold text-charcoal">Seus modelos</h2>
            {templates.isLoading && !templates.data ? (
              <div className={GRID}>{[0, 1, 2].map((n) => <div key={n} className="skeleton h-64" />)}</div>
            ) : shownTemplates.length ? (
              <ul className={GRID}>
                {shownTemplates.map((doc) => (
                  <ProposalCard
                    key={doc._id}
                    preview={doc.preview || EMPTY_PREVIEW}
                    title={doc.title}
                    openLabel={`Usar o modelo ${doc.title}`}
                    disabled={Boolean(copyingId) || creating}
                    onOpen={() => void startFrom(doc._id)}
                    meta={[doc.preview?.value || "Sem valor definido", doc.ownerName ? `por ${doc.ownerName}` : ""].filter(Boolean).join(" · ")}
                    menu={doc.canEdit ? <OverflowMenu plain label={`Ações do modelo ${doc.title}`} items={[{ label: "Editar modelo", onClick: () => open(doc._id) }, { label: "Excluir modelo", danger: true, onClick: () => void remove(doc._id, true) }]} /> : null}
                    footer={
                      <button type="button" className="btn-secondary w-full" disabled={Boolean(copyingId) || creating} onClick={() => void startFrom(doc._id)}>
                        {copyingId === doc._id ? "Criando…" : "Usar modelo"}
                      </button>
                    }
                  />
                ))}
              </ul>
            ) : (
              <p className="card-muted px-4 py-7 text-center text-sm text-charcoal/60">
                {templates.data?.length ? "Nenhum modelo seu com esse nome." : "Nenhum modelo seu ainda. Em qualquer proposta, abra o menu ⋯ e escolha “Salvar como modelo”."}
              </p>
            )}
          </section>
          {shownReady.length ? (
            <section>
              <h2 className="text-[15px] font-semibold text-charcoal">Modelos prontos</h2>
              <p className="mb-3 mt-0.5 text-[13px] text-charcoal/55">Textos e etapas já escritos; entram com a sua empresa e a sua cor. Falta só o cliente e o valor.</p>
              <ul className={GRID}>
                {shownReady.map((ready) => (
                  <ProposalCard
                    key={ready.key}
                    preview={{ template: ready.template, color: brandColor, client: "", heading: ready.heading, company: brandName }}
                    title={ready.name}
                    openLabel={`Usar o modelo pronto ${ready.name}`}
                    disabled={Boolean(copyingId) || creating}
                    onOpen={() => void createProposal({}, false, ready)}
                    meta={ready.description}
                    footer={
                      <button type="button" className="btn-secondary w-full" disabled={Boolean(copyingId) || creating} onClick={() => void createProposal({}, false, ready)}>
                        Usar modelo
                      </button>
                    }
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : view === "lista" ? (
        <SavedDocuments
          title="Suas propostas salvas"
          documents={shownDocuments}
          isLoading={isLoading || !router.isReady}
          emptyMessage={search ? "Nenhuma proposta encontrada." : "Nenhuma proposta ainda. Clique em “Criar nova proposta” para começar."}
          subtitle={(doc) => [doc.preview?.heading || "Proposta Comercial", doc.preview?.value].filter(Boolean).join(" · ")}
          badge={shareBadges}
          onOpen={open}
          onDuplicate={(docId) => void duplicate(docId)}
          onDelete={(docId) => void remove(docId)}
        />
      ) : isLoading || !router.isReady || !documents ? (
        <div className={GRID}>{[0, 1, 2, 3].map((n) => <div key={n} className="skeleton h-64" />)}</div>
      ) : shownDocuments.length ? (
        <ul className={GRID}>
          {shownDocuments.map((doc) => (
            <ProposalCard
              key={doc._id}
              preview={doc.preview || EMPTY_PREVIEW}
              title={doc.title || "Sem título"}
              openLabel={`Abrir a proposta ${doc.title}`}
              onOpen={() => open(doc._id)}
              meta={
                <>
                  <span className="block truncate font-medium text-charcoal/75" data-money>
                    {doc.preview?.value ? `${doc.preview.packages > 1 ? "A partir de " : ""}${doc.preview.value}` : "Sem valor definido"}
                  </span>
                  <span className="block truncate">
                    Atualizada em {formatDate(doc.updatedAt)}
                    {doc.ownerName && doc.ownerId !== user?._id ? ` · ${doc.ownerName}` : ""}
                  </span>
                </>
              }
              badges={shareBadges(doc)}
              menu={
                <OverflowMenu
                  plain
                  label={`Ações da proposta ${doc.title}`}
                  items={[
                    { label: "Abrir", onClick: () => open(doc._id) },
                    { label: "Duplicar", onClick: () => void duplicate(doc._id) },
                    { label: "Salvar como modelo", onClick: () => setTemplateSource({ id: doc._id, title: doc.preview?.heading || doc.title }) },
                    { label: "Excluir", danger: true, onClick: () => void remove(doc._id) },
                  ]}
                />
              }
            />
          ))}
        </ul>
      ) : (
        <p className="card-muted px-4 py-10 text-center text-sm text-charcoal/60">
          {search ? "Nenhuma proposta encontrada." : "Nenhuma proposta ainda. Crie do zero ou comece por um dos modelos."}
        </p>
      )}

      <SaveTemplateModal
        source={templateSource}
        onClose={() => setTemplateSource(null)}
        onSaved={() => {
          setTemplateSource(null);
          void templates.reload();
        }}
      />

      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Começar de uma proposta anterior"
        description="Escolha uma proposta para copiar. Você só troca o cliente e o que mudar."
        size="lg"
      >
        <StartFromProposal busyId={copyingId} onPick={(sourceId) => void startFrom(sourceId)} />
      </Modal>
    </>
  );
}
