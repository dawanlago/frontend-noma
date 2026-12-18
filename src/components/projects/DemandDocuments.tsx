import { useEffect, useState } from "react";
import Link from "next/link";
import { HiOutlineArrowTopRightOnSquare, HiOutlineDocumentDuplicate, HiOutlineEye, HiOutlineXMark } from "react-icons/hi2";
import ScriptQuickView from "@/components/scripts/ScriptQuickView";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import { projectsApi, type LinkableDoc, type LinkedDoc, type ProjectDetail, type ProjectTask } from "@/lib/projects";

/**
 * Lateral da demanda: "Documentos" (roteiro da demanda + proposta/briefing/roteiro do projeto)
 * e "Modelo de demanda" (aparece em "Usar modelo" ao criar demandas). Salvam na hora.
 */
export default function DemandDocuments({ project, taskId }: { project: ProjectDetail; taskId: string }) {
  const { can } = useAuth();
  const initial = project.tasks.find((task) => task._id === taskId) as ProjectTask | undefined;
  const [script, setScript] = useState<LinkedDoc | null>(initial?.script || null);
  const [isTemplate, setIsTemplate] = useState(Boolean(initial?.isTemplate));
  const [scripts, setScripts] = useState<LinkableDoc[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState("");
  const [previewId, setPreviewId] = useState<string | null>(null);

  // Outra demanda na mesma página (navegação sem remontar): o estado acompanha a demanda certa.
  // Sem isso o interruptor "Salvar como modelo" mostrava o valor da demanda anterior.
  useEffect(() => {
    setScript(initial?.script || null);
    setIsTemplate(Boolean(initial?.isTemplate));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  useEffect(() => {
    projectsApi
      .documents("script")
      .then(setScripts)
      .catch(() => setScripts([]));
  }, []);

  async function save(payload: { scriptId?: string; isTemplate?: boolean }) {
    setError("");
    try {
      const saved = await projectsApi.updateTask(project._id, taskId, payload);
      if (payload.isTemplate !== undefined) setIsTemplate(Boolean(saved.isTemplate));
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar."));
      throw err;
    }
  }

  async function link(id: string) {
    const previous = script;
    const doc = scripts?.find((item) => item._id === id);
    setScript(id && doc ? { _id: doc._id, title: doc.title, updatedAt: doc.updatedAt } : null);
    setPicking(false);
    try {
      await save({ scriptId: id });
    } catch {
      setScript(previous);
    }
  }

  // Quem tem "Roteiro" liberado no projeto lê o roteiro mesmo sem a ferramenta Roteiros.
  const canOpenScripts = true;
  const projectDocs = [
    { label: "Proposta", doc: project.proposal, href: (id: string) => `/propostas?id=${id}`, canOpen: can("propostas") },
    { label: "Briefing", doc: project.briefing, href: (id: string) => `/briefing?id=${id}`, canOpen: can("briefing") },
    { label: "Roteiro", doc: project.script || null, href: (id: string) => `/roteiros?id=${id}`, canOpen: canOpenScripts },
  ].filter((item) => item.doc);

  return (
    <>
      <section className="panel-glass p-5" aria-label="Documentos da demanda">
        <p className="label-caps mb-3">Documentos</p>
        {script && !picking ? (
          <div className="card-muted flex items-center gap-2 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] text-charcoal/50">Roteiro</p>
              <p className="truncate text-[13px] font-medium text-charcoal">{script.title}</p>
            </div>
            {canOpenScripts ? (
              <button type="button" className="btn-ghost !h-7 !w-7" aria-label="Visualizar roteiro" title="Visualização rápida" onClick={() => setPreviewId(script._id)}>
                <HiOutlineEye className="h-4 w-4" />
              </button>
            ) : null}
            {canOpenScripts ? (
              <Link href={`/roteiros?id=${script._id}`} className="btn-ghost !h-7 !w-7" aria-label="Abrir roteiro">
                <HiOutlineArrowTopRightOnSquare className="h-4 w-4" />
              </Link>
            ) : null}
            <button type="button" className="text-xs font-semibold text-tan hover:underline" onClick={() => setPicking(true)}>
              Trocar
            </button>
            <button type="button" className="btn-ghost !h-7 !w-7" aria-label="Desvincular roteiro" onClick={() => void link("")}>
              <HiOutlineXMark className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : scripts === null ? (
          <div className="skeleton h-11" />
        ) : !scripts.length ? (
          <p className="card-muted px-3 py-3 text-xs text-charcoal/50">
            Roteiro · nenhum roteiro disponível.{" "}
            {canOpenScripts ? (
              <Link href="/roteiros" className="font-semibold text-tan hover:underline">
                Criar em Roteiros →
              </Link>
            ) : null}
          </p>
        ) : (
          <div>
            <Select
              value=""
              placeholder="Roteiro · vincular existente"
              onChange={(id) => void link(id)}
              options={scripts.map((item) => ({ value: item._id, label: item.title }))}
            />
            {picking ? (
              <button type="button" className="mt-1 text-xs text-charcoal/55 hover:underline" onClick={() => setPicking(false)}>
                Cancelar
              </button>
            ) : null}
          </div>
        )}
        {projectDocs.length ? (
          <ul className="mt-3 space-y-1.5">
            {projectDocs.map((item) => (
              <li key={item.label} className="flex items-center gap-2 text-[12.5px]">
                <span className="shrink-0 text-charcoal/50">{item.label} (projeto):</span>
                {item.canOpen ? (
                  <Link href={item.href(item.doc!._id)} className="min-w-0 truncate font-medium text-tan hover:underline">
                    {item.doc!.title}
                  </Link>
                ) : (
                  <span className="min-w-0 truncate font-medium text-charcoal">{item.doc!.title}</span>
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="panel-glass p-5" aria-label="Modelo de demanda">
        <button
          type="button"
          role="switch"
          aria-checked={isTemplate}
          onClick={() => void save({ isTemplate: !isTemplate }).catch(() => undefined)}
          className="flex w-full items-center justify-between gap-4 text-left"
        >
          <span>
            <span className="flex items-center gap-1.5 text-sm font-semibold text-charcoal">
              <HiOutlineDocumentDuplicate className="h-4 w-4 text-tan" /> Salvar como modelo
            </span>
            <span className="mt-0.5 block text-[12px] text-charcoal/55">
              Aparece em “Usar modelo” ao criar demandas em qualquer projeto (copia descrição, cartão e etapas).
            </span>
          </span>
          <span className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ${isTemplate ? "bg-tan" : "bg-charcoal/20"}`}>
            <span className={`absolute h-5 w-5 rounded-full bg-surface shadow transition ${isTemplate ? "left-6" : "left-1"}`} />
          </span>
        </button>
      </section>
      {error ? <p className="text-sm text-burgundy">{error}</p> : null}
      <ScriptQuickView id={previewId} onClose={() => setPreviewId(null)} />
    </>
  );
}
