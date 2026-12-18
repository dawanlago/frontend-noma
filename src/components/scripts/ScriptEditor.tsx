import { useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { HiOutlineLink } from "react-icons/hi2";
import Field from "@/components/tools/Field";
import SaveStatus from "@/components/tools/SaveStatus";
import ToolSection from "@/components/tools/ToolSection";
import PageHeader from "@/components/ui/PageHeader";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { useToolDocument } from "@/hooks/useToolDocument";
import { briefingsApi } from "@/lib/briefing/api";
import { scriptsApi } from "@/lib/scripts/api";
import ExportScriptModal from "./ExportScriptModal";
import SceneListEditor, { Area } from "./SceneListEditor";
import ScriptLinkFields from "./ScriptLinkFields";
import { QuickRead } from "./ScriptQuickView";
import ShareScriptModal from "./ShareScriptModal";
import { normalize, titleOf, totalDuration, type ScriptData } from "@/lib/scripts/model";

interface ScriptEditorProps {
  id: string;
  onBack: () => void;
  onDuplicate: () => Promise<void>;
  onDelete: () => Promise<void>;
}

/** Editor de roteiro: dados gerais, briefing vinculado e a lista de cenas. */
export default function ScriptEditor({ id, onBack, onDuplicate, onDelete }: ScriptEditorProps) {
  const { user, can } = useAuth();
  const { data, setData, isLoading, error, saveState, ownerName, access, flush } = useToolDocument<ScriptData>({
    api: scriptsApi,
    id,
    normalize,
    titleOf,
  });
  const { data: briefings } = useAsyncData(() => briefingsApi.list(), []);
  const [busy, setBusy] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const total = useMemo(() => (data ? totalDuration(data.scenes) : null), [data]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-24" />
        <div className="skeleton h-[480px]" />
      </div>
    );
  }

  if (error || !data || !total) {
    return (
      <div className="card p-6">
        <p className="text-sm text-burgundy">{error || "Roteiro não encontrado."}</p>
        <button type="button" className="btn-secondary mt-4" onClick={onBack}>
          ← Meus roteiros
        </button>
      </div>
    );
  }

  const showOwner = (user?.role === "admin" || access === "edit") && ownerName && ownerName !== user?.name;
  const briefing = briefings?.find((doc) => doc._id === data.briefingId);
  const briefingTitle = briefing?.title || "";
  const briefingOptions = [
    { value: "", label: "Nenhum (roteiro avulso)" },
    ...(briefings || []).map((doc) => ({ value: doc._id, label: doc.title || "Sem título" })),
  ];
  // Briefing vinculado que o usuário não vê mais (de outra pessoa, ou excluído): mantém o vínculo.
  if (data.briefingId && briefings && !briefing) briefingOptions.push({ value: data.briefingId, label: "Briefing indisponível" });

  const patch = (value: Partial<ScriptData>) => setData((current) => ({ ...current, ...value }));

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await flush();
      await action();
    } finally {
      setBusy(false);
    }
  }

  const isOwner = access === "owner";
  const backLabel = can("roteiros") ? "← Meus roteiros" : "← Início";

  // Liberado só para leitura.
  if (access === "view") {
    return (
      <>
        <Head>
          <title>{`Roteiro — ${titleOf(data)} | Noma`}</title>
        </Head>
        <PageHeader
          eyebrow={ownerName ? `Compartilhado por ${ownerName} · só leitura` : "Só leitura"}
          title={titleOf(data)}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn-secondary" onClick={onBack}>
                {backLabel}
              </button>
              <button type="button" className="btn-primary" onClick={() => setExportOpen(true)}>
                Exportar roteiro
              </button>
            </div>
          }
        />
        <div className="card p-4 sm:p-6">
          <QuickRead data={data} briefingTitle={briefingTitle} />
        </div>
        <ExportScriptModal open={exportOpen} data={data} briefingTitle={briefingTitle} onClose={() => setExportOpen(false)} />
      </>
    );
  }

  return (
    <>
      <Head>
        <title>{`Roteiro — ${titleOf(data)} | Noma`}</title>
      </Head>
      <PageHeader
        eyebrow="Ferramenta de pré-produção"
        title="Roteiros"
        description={`Editando: ${titleOf(data)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SaveStatus state={saveState} />
            {showOwner ? <span className="chip bg-gold/10 text-gold">Documento de {ownerName}</span> : null}
            <button type="button" className="btn-secondary" onClick={() => void run(async () => onBack())}>
              {backLabel}
            </button>
            {isOwner ? (
              <button type="button" className="btn-secondary" onClick={() => setShareOpen(true)}>
                <HiOutlineLink className="h-4 w-4" />
                Compartilhar
              </button>
            ) : null}
            {can("roteiros") ? (
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(onDuplicate)}>
                Duplicar
              </button>
            ) : null}
            {isOwner ? (
              <button type="button" className="btn-secondary !text-burgundy" disabled={busy} onClick={() => void run(onDelete)}>
                Excluir
              </button>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <ToolSection step={1} title="Dados do roteiro">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Título *">
                <input className="input-search" value={data.title} placeholder="Ex.: Reels lançamento — vídeo 1" onChange={(e) => patch({ title: e.target.value })} />
              </Field>
              <Field label="Formato">
                <input className="input-search" value={data.format} placeholder="Ex.: Vertical 9:16, até 60s" onChange={(e) => patch({ format: e.target.value })} />
              </Field>
              <ScriptLinkFields scriptId={id} data={data} patch={patch} />
              <Field label="Briefing vinculado" group>
                <Select value={data.briefingId} onChange={(briefingId) => patch({ briefingId })} options={briefingOptions} placeholder="Nenhum (roteiro avulso)" />
                {briefing ? (
                  <Link href={`/briefing?id=${briefing._id}`} className="mt-1 inline-block text-xs font-semibold text-tan hover:underline">
                    Abrir briefing →
                  </Link>
                ) : null}
              </Field>
            </div>
          </ToolSection>

          <ToolSection
            step={2}
            title="Cenas"
            description="Uma linha por cena: o que aparece, o que se ouve, quanto tempo dura e as fotos de referência."
          >
            <SceneListEditor scenes={data.scenes} setData={setData} />
          </ToolSection>

          <ToolSection step={3} title="Observações gerais">
            <Area value={data.notes} onChange={(notes) => patch({ notes })} placeholder="Tom, trilha, figurino, cuidados…" rows={4} />
          </ToolSection>
        </div>

        <aside className="min-w-0 space-y-3 self-start lg:sticky lg:top-20">
          <section className="card p-5">
            <p className="eyebrow">Resumo</p>
            <p className="mt-1 truncate text-lg font-semibold text-charcoal">{titleOf(data)}</p>
            <dl className="mt-3 grid grid-cols-2 gap-2">
              <div className="card-muted p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-charcoal/45">Cenas</dt>
                <dd className="mt-1 text-base font-semibold text-charcoal">{data.scenes.length}</dd>
              </div>
              <div className="card-muted p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-charcoal/45">Duração</dt>
                <dd className="mt-1 text-base font-semibold tabular-nums text-charcoal">{total.label}</dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-charcoal/50">A duração soma as cenas escritas como “15s”, “0:15” ou “1min”.</p>
          </section>
          <button type="button" className="btn-primary w-full justify-center" onClick={() => setExportOpen(true)}>
            Exportar roteiro
          </button>
          <p className="text-xs text-charcoal/50">PDF, Word, texto ou WhatsApp — com prévia antes de gerar.</p>
          {isOwner ? (
            <>
              <button type="button" className="btn-secondary w-full justify-center" onClick={() => setShareOpen(true)}>
                <HiOutlineLink className="h-4 w-4" />
                Compartilhar
              </button>
              <p className="text-xs text-charcoal/50">Com pessoas da equipe ou por um link só de leitura.</p>
            </>
          ) : null}
        </aside>
      </div>
      <ExportScriptModal open={exportOpen} data={data} briefingTitle={briefingTitle} onClose={() => setExportOpen(false)} />
      <ShareScriptModal id={id} open={shareOpen} onClose={() => setShareOpen(false)} beforeCreate={flush} />
    </>
  );
}
