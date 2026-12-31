import { useMemo, useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import BudgetPanel from "@/components/budget/BudgetPanel";
import BudgetStages from "@/components/budget/BudgetStages";
import TemplatesMenu from "@/components/budget/TemplatesMenu";
import { useCustomFieldDisplay } from "@/components/options/CustomFieldsInputs";
import OwnerFilter from "@/components/tools/OwnerFilter";
import SavedDocuments from "@/components/tools/SavedDocuments";
import SaveStatus from "@/components/tools/SaveStatus";
import PageHeader from "@/components/ui/PageHeader";
import { useAuth } from "@/contexts/AuthContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { useToolDocument } from "@/hooks/useToolDocument";
import { budgetsApi } from "@/lib/budget/api";
import { calculateBudget } from "@/lib/budget/calc";
import { defaultData, normalize, titleOf, type BudgetData } from "@/lib/budget/model";
import { showToast } from "@/components/ui/Toast";
import { budgetSummaryText } from "@/lib/budget/summary";
import { copyText } from "@/utils/document";
import { confirmDialog } from "@/components/ui/DialogHost";

const api = budgetsApi;

function apiError(err: unknown, fallback: string) {
  return (err as { response?: { data?: { error?: string } } }).response?.data?.error || fallback;
}

export default function BudgetPage() {
  const router = useRouter();
  const id = typeof router.query.id === "string" ? router.query.id : null;

  return (
    <>
      <Head>
        <title>Calculadora de Orçamento | Noma</title>
      </Head>
      {!router.isReady ? null : id ? <BudgetEditor key={id} id={id} /> : <BudgetList />}
    </>
  );
}

function BudgetList() {
  const router = useRouter();
  const [ownerId, setOwnerId] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState("");
  const { data, isLoading, error: loadError, reload } = useAsyncData(() => api.list({ ownerId }), [ownerId]);

  async function handleCreate() {
    setIsCreating(true);
    setError("");
    try {
      const initial = defaultData();
      const doc = await api.create({ title: titleOf(initial), data: initial });
      await router.push({ pathname: router.pathname, query: { id: doc._id } });
    } catch (err) {
      setError(apiError(err, "Não foi possível criar o orçamento."));
      setIsCreating(false);
    }
  }

  async function handleDuplicate(docId: string) {
    setError("");
    try {
      await api.duplicate(docId);
      await reload();
    } catch (err) {
      setError(apiError(err, "Não foi possível duplicar o orçamento."));
    }
  }

  async function handleDelete(docId: string) {
    if (!(await confirmDialog({ title: "Excluir este orçamento?", message: "Essa ação não pode ser desfeita.", confirmLabel: "Excluir", danger: true }))) return;
    setError("");
    try {
      await api.remove(docId);
      await reload();
    } catch (err) {
      setError(apiError(err, "Não foi possível excluir o orçamento."));
    }
  }

  return (
    <div>
      <PageHeader
        title="Calculadora de Orçamento"
        actions={
          <button type="button" className="btn-primary" onClick={() => void handleCreate()} disabled={isCreating}>
            {isCreating ? "Criando…" : "Criar novo orçamento"}
          </button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-end gap-3">
        <OwnerFilter value={ownerId} onChange={setOwnerId} />
      </div>

      {error || loadError ? (
        <p className="mb-4 rounded-lg bg-burgundy/10 px-4 py-3 text-sm text-burgundy">{error || loadError}</p>
      ) : null}

      <SavedDocuments
        title="Orçamentos salvos"
        documents={data}
        isLoading={isLoading}
        emptyMessage="Você ainda não tem orçamentos. Clique em “Criar novo orçamento” para começar com valores de exemplo."
        onOpen={(docId) => void router.push({ pathname: router.pathname, query: { id: docId } })}
        onDuplicate={(docId) => void handleDuplicate(docId)}
        onDelete={(docId) => void handleDelete(docId)}
      />
    </div>
  );
}

function BudgetEditor({ id }: { id: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const [actionError, setActionError] = useState("");
  const { data, setData, isLoading, error, saveState, ownerName, flush } = useToolDocument<BudgetData>({
    api,
    id,
    normalize,
    titleOf,
  });

  const customDisplay = useCustomFieldDisplay("budget", data?.custom || {});
  const result = useMemo(() => (data ? calculateBudget(data) : null), [data]);

  function update(changes: Partial<BudgetData>) {
    setData((current) => ({ ...current, ...changes }));
  }

  async function goBack() {
    await flush();
    await router.push(router.pathname);
  }

  async function handleDuplicate() {
    setActionError("");
    try {
      await flush();
      const copy = await api.duplicate(id);
      await router.push({ pathname: router.pathname, query: { id: copy._id } });
    } catch (err) {
      setActionError(apiError(err, "Não foi possível duplicar o orçamento."));
    }
  }

  async function handleDelete() {
    if (!(await confirmDialog({ title: "Excluir este orçamento?", message: "Essa ação não pode ser desfeita.", confirmLabel: "Excluir", danger: true }))) return;
    setActionError("");
    try {
      await api.remove(id);
      await router.push(router.pathname);
    } catch (err) {
      setActionError(apiError(err, "Não foi possível excluir o orçamento."));
    }
  }

  async function sendToProposal() {
    if (!result) return;
    await flush();
    await router.push("/propostas?valor=" + result.suggestedPrice.toFixed(2));
  }

  async function copySummary() {
    if (!data || !result) return;
    await copyText(budgetSummaryText(data, result, customDisplay));
    showToast({ message: "Resumo copiado" });
  }

  const isOtherOwner = Boolean(ownerName && user?.name && ownerName !== user.name && user.role === "admin");

  return (
    <div className="mx-auto max-w-[1480px]">
      <header className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <button type="button" className="shrink-0 text-[12.5px] font-semibold text-tan hover:underline" onClick={() => void goBack()}>
          ‹ Meus orçamentos
        </button>
        {data ? (
          <>
            <input
              className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-1 text-[17px] font-semibold tracking-tight text-charcoal placeholder:text-charcoal/70 hover:bg-charcoal/[0.05] focus:bg-charcoal/[0.07] focus:outline-none max-sm:order-3 max-sm:basis-full"
              value={data.projectName}
              placeholder={data.projectType}
              aria-label="Nome do orçamento"
              onChange={(event) => update({ projectName: event.target.value })}
            />
            <SaveStatus state={saveState} />
            <div className="seg max-sm:order-4 max-sm:w-full">
              <TemplatesMenu data={data} onApply={(next) => setData(next)} />
              <button type="button" className="seg-item text-[12.5px]" onClick={() => void handleDuplicate()}>
                Duplicar
              </button>
              <button type="button" className="seg-item text-[12.5px]" onClick={() => void copySummary()}>
                Copiar resumo
              </button>
              <button type="button" className="seg-item text-[12.5px] !text-burgundy" onClick={() => void handleDelete()}>
                Excluir
              </button>
            </div>
          </>
        ) : null}
      </header>

      {isOtherOwner ? <p className="mb-3 inline-flex rounded-lg bg-gold/10 px-3 py-2 text-sm font-medium text-gold">Documento de {ownerName}</p> : null}
      {actionError ? <p className="mb-3 rounded-lg bg-burgundy/10 px-4 py-3 text-sm text-burgundy">{actionError}</p> : null}

      {isLoading ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-3">
            <div className="skeleton h-40" />
            <div className="skeleton h-40" />
          </div>
          <div className="skeleton h-96" />
        </div>
      ) : error || !data || !result ? (
        <div className="card p-6">
          <p className="text-sm text-burgundy">{error || "Orçamento não encontrado."}</p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <BudgetStages stages={data.stages} result={result} onChange={(stages) => update({ stages })} />
          <div>
            <BudgetPanel data={data} result={result} onChange={update} onUse={() => void sendToProposal()} />
          </div>
        </div>
      )}
    </div>
  );
}
