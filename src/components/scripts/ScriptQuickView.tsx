import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/router";
import { HiOutlineArrowTopRightOnSquare, HiOutlineEye, HiOutlinePencilSquare } from "react-icons/hi2";
import Field from "@/components/tools/Field";
import SaveStatus from "@/components/tools/SaveStatus";
import { confirmDialog } from "@/components/ui/DialogHost";
import Modal from "@/components/ui/Modal";
import { useAsyncData } from "@/hooks/useAsyncData";
import { useToolDocument } from "@/hooks/useToolDocument";
import { briefingsApi } from "@/lib/briefing/api";
import { sceneTimecodes } from "@/lib/scripts/format";
import { normalize, titleOf, totalDuration, type ScriptData } from "@/lib/scripts/model";
import { scriptsApi } from "@/lib/scripts/api";
import ExportScriptModal from "./ExportScriptModal";
import SceneListEditor, { Area } from "./SceneListEditor";

interface ScriptQuickViewProps {
  /** Roteiro aberto (null = fechado). */
  id: string | null;
  onClose: () => void;
  /** "Abrir completo": sem ela, abre /roteiros?id=… */
  onOpenFull?: (id: string) => void;
  /** Chamado ao fechar quando algo foi salvo (ex.: recarregar a lista com o título novo). */
  onSaved?: () => void;
  /** Abre direto no modo de edição. */
  startEditing?: boolean;
}

/**
 * Visualização rápida do roteiro num painel lateral, sem sair da tela atual.
 * "Editar" troca para a edição ali mesmo, com salvamento automático (igual ao editor completo).
 * Use em qualquer tela que mostre um roteiro vinculado (lista, projeto, demanda, briefing).
 */
export default function ScriptQuickView({ id, onClose, onOpenFull, onSaved, startEditing }: ScriptQuickViewProps) {
  // Mantém o último roteiro montado enquanto o painel fecha (animação) — e salva o pendente.
  const [shownId, setShownId] = useState<string | null>(id);
  useEffect(() => {
    if (id) setShownId(id);
  }, [id]);
  if (!shownId) return null;
  return <QuickViewBody key={shownId} id={shownId} open={Boolean(id)} onClose={onClose} onOpenFull={onOpenFull} onSaved={onSaved} startEditing={startEditing} />;
}

function QuickViewBody({ id, open, onClose, onOpenFull, onSaved, startEditing }: Omit<ScriptQuickViewProps, "id"> & { id: string; open: boolean }) {
  const { data, setData, isLoading, error, saveState, ownerName, access, flush, discard } = useToolDocument<ScriptData>({ api: scriptsApi, id, normalize, titleOf });
  const readOnly = access === "view";
  const [wantsEdit, setEditing] = useState(Boolean(startEditing));
  const editing = wantsEdit && !readOnly;
  const [exportOpen, setExportOpen] = useState(false);
  const router = useRouter();
  const saved = useRef(false);
  useEffect(() => {
    if (saveState === "saved") saved.current = true;
  }, [saveState]);
  const briefingId = data?.briefingId || "";
  const { data: briefing } = useAsyncData(() => (briefingId ? briefingsApi.get(briefingId).catch(() => null) : Promise.resolve(null)), [briefingId]);

  /** Salva antes de sair. Sem salvar, a pessoa decide se continua aqui. */
  async function saveOrStay() {
    if (await flush()) return true;
    const leave = await confirmDialog({
      title: "A última alteração não foi salva",
      message: "Continue aqui para o sistema tentar de novo, ou saia sem salvar.",
      confirmLabel: "Sair sem salvar",
      cancelLabel: "Continuar aqui",
    });
    if (leave) discard();
    return leave;
  }

  async function close() {
    if (!(await saveOrStay())) return;
    onClose();
    if (saved.current) {
      saved.current = false;
      onSaved?.();
    }
  }

  async function openFull() {
    if (!(await saveOrStay())) return;
    if (onOpenFull) onOpenFull(id);
    else void router.push({ pathname: "/roteiros", query: { id } });
  }

  const title = data ? titleOf(data) : "Roteiro";

  return (
    <>
      <Modal
        open={open}
        onClose={() => void close()}
        variant="drawer"
        size="xl"
        title={title}
        description={ownerName ? `Visualização rápida · de ${ownerName}` : "Visualização rápida"}
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="min-h-[24px]">{data && (editing || saveState !== "idle") ? <SaveStatus state={saveState} /> : null}</div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn-secondary" disabled={!data} onClick={() => setExportOpen(true)}>
                Exportar
              </button>
              <button type="button" className="btn-primary" onClick={() => void openFull()}>
                <HiOutlineArrowTopRightOnSquare className="h-4 w-4" />
                Abrir completo
              </button>
            </div>
          </div>
        }
      >
        {isLoading ? (
          <div className="space-y-3">
            <div className="skeleton h-10" />
            <div className="skeleton h-40" />
            <div className="skeleton h-40" />
          </div>
        ) : error || !data ? (
          <p className="text-sm text-burgundy">{error || "Roteiro não encontrado."}</p>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {readOnly ? <span className="chip bg-charcoal/[0.06] text-charcoal/65">Só leitura</span> : null}
              <div className={readOnly ? "hidden" : "seg"} role="radiogroup" aria-label="Modo">
                <button type="button" role="radio" aria-checked={!editing} className="seg-item inline-flex items-center gap-1.5" onClick={() => setEditing(false)}>
                  <HiOutlineEye className="h-4 w-4" />
                  Visualizar
                </button>
                <button type="button" role="radio" aria-checked={editing} className="seg-item inline-flex items-center gap-1.5" onClick={() => setEditing(true)}>
                  <HiOutlinePencilSquare className="h-4 w-4" />
                  Editar
                </button>
              </div>
              {editing ? <p className="text-xs text-charcoal/50">As alterações salvam sozinhas.</p> : null}
            </div>
            {editing ? <QuickEdit data={data} setData={setData} /> : <QuickRead data={data} briefingTitle={briefing?.title || ""} />}
          </div>
        )}
      </Modal>
      {data ? <ExportScriptModal open={exportOpen} data={data} briefingTitle={briefing?.title || ""} onClose={() => setExportOpen(false)} /> : null}
    </>
  );
}

function QuickEdit({ data, setData }: { data: ScriptData; setData: (updater: (current: ScriptData) => ScriptData) => void }) {
  const patch = (value: Partial<ScriptData>) => setData((current) => ({ ...current, ...value }));
  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Título *">
          <input className="input-search" value={data.title} placeholder="Ex.: Reels lançamento — vídeo 1" onChange={(e) => patch({ title: e.target.value })} />
        </Field>
        <Field label="Formato">
          <input className="input-search" value={data.format} placeholder="Ex.: Vertical 9:16, até 60s" onChange={(e) => patch({ format: e.target.value })} />
        </Field>
      </div>
      <div>
        <p className="label-caps mb-2">Cenas</p>
        <SceneListEditor scenes={data.scenes} setData={setData} compact />
      </div>
      <Field label="Observações gerais">
        <Area value={data.notes} onChange={(notes) => patch({ notes })} placeholder="Tom, trilha, figurino, cuidados…" rows={3} />
      </Field>
      <p className="text-xs text-charcoal/50">Cliente, projeto, demanda e briefing vinculados ficam no editor completo.</p>
    </div>
  );
}

export function QuickRead({ data, briefingTitle }: { data: ScriptData; briefingTitle: string }) {
  const total = useMemo(() => totalDuration(data.scenes), [data.scenes]);
  const times = useMemo(() => sceneTimecodes(data), [data]);
  const meta = [
    data.client.trim() ? ["Cliente", data.client.trim()] : null,
    data.format.trim() ? ["Formato", data.format.trim()] : null,
    briefingTitle ? ["Briefing", briefingTitle] : null,
    ["Cenas", String(data.scenes.length)],
    ["Duração", total.label],
  ].filter((item): item is string[] => Boolean(item));

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {meta.map(([label, value]) => (
          <div key={label} className="card-muted min-w-0 px-3 py-2">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-charcoal/45">{label}</dt>
            <dd className="mt-0.5 truncate text-sm font-semibold text-charcoal" title={value}>
              {value}
            </dd>
          </div>
        ))}
      </dl>

      {data.scenes.length ? (
        <ol className="space-y-3">
          {data.scenes.map((scene, index) => {
            const tag = [scene.duration.trim(), times[index]].filter(Boolean).join(" · ");
            const empty = !scene.description.trim() && !scene.audio.trim() && !scene.notes.trim() && !scene.images.length;
            return (
              <li key={scene.id} className="rounded-xl border border-charcoal/10 border-l-[3px] border-l-tan p-3 sm:p-4">
                <div className="mb-1.5 flex items-baseline justify-between gap-3">
                  <span className="text-sm font-semibold text-charcoal">Cena {index + 1}</span>
                  {tag ? <span className="text-xs font-semibold tabular-nums text-charcoal/55">{tag}</span> : null}
                </div>
                {empty ? <p className="text-sm text-charcoal/45">Cena em branco.</p> : null}
                {scene.description.trim() ? (
                  <div className="mt-2">
                    <p className="label-caps">Imagem</p>
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-charcoal/80">{scene.description.trim()}</p>
                  </div>
                ) : null}
                {scene.audio.trim() ? (
                  <div className="mt-2">
                    <p className="label-caps">Fala</p>
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-[15px] font-medium leading-relaxed text-charcoal">{scene.audio.trim()}</p>
                  </div>
                ) : null}
                {scene.notes.trim() ? (
                  <div className="mt-2">
                    <p className="label-caps">Obs.</p>
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-charcoal/60">{scene.notes.trim()}</p>
                  </div>
                ) : null}
                {scene.images.length ? (
                  <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {scene.images.map((image, n) => (
                      <a key={image.id} href={image.url} target="_blank" rel="noreferrer" className="group block min-w-0" title={image.caption || `Referência ${n + 1}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={image.url}
                          alt={image.caption || `Cena ${index + 1} — referência ${n + 1}`}
                          loading="lazy"
                          className="aspect-[16/10] w-full rounded-lg border border-charcoal/10 object-cover transition group-hover:opacity-85"
                        />
                        {image.caption ? <span className="mt-1 block truncate text-[11px] text-charcoal/55">{image.caption}</span> : null}
                      </a>
                    ))}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="card-muted px-4 py-6 text-center text-sm text-charcoal/55">Nenhuma cena ainda.</p>
      )}

      {data.notes.trim() ? (
        <section className="card-muted px-4 py-3">
          <p className="label-caps">Observações gerais</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm text-charcoal/75">{data.notes.trim()}</p>
        </section>
      ) : null}
    </div>
  );
}
