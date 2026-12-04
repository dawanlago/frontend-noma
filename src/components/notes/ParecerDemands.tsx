import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { HiOutlineArrowTopRightOnSquare, HiOutlineMagnifyingGlass, HiOutlineXMark } from "react-icons/hi2";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import { tasksApi } from "@/lib/tasks";
import { Toggle } from "@/components/notes/noteUi";
import type { NoteMention, Task } from "@/types";

/*
 * "Demandas em aberto" do parecer: buscar demandas pendentes (do projeto vinculado, quando houver)
 * e mencioná-las. Cada demanda mencionada mostra as etapas como caixas de seleção: marcar aqui
 * marca a etapa na demanda (e "Marcar demanda como concluída" conclui a demanda).
 */

const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const taskHref = (mention: Pick<NoteMention, "_id" | "projectId">) =>
  mention.projectId ? `/projetos/${mention.projectId}?demanda=${mention._id}` : `/atividades?tarefa=${mention._id}`;

function toMention(task: Task): NoteMention {
  const steps = (task.steps || []).map((step) => ({ _id: step._id, text: step.text, done: Boolean(step.done) }));
  return { _id: task._id, title: task.title, done: task.done, dueDate: task.dueDate || "", projectId: task.projectId, accessible: true, steps };
}

interface Props {
  mentions: NoteMention[];
  /** Projeto vinculado ao parecer: a busca começa pelas demandas dele. */
  projectId?: string;
  projectName?: string;
  canEdit: boolean;
  onAdd: (mention: NoteMention) => void;
  onRemove: (taskId: string) => void;
  /** Marcar/desmarcar uma etapa (stepId) ou a demanda inteira (sem stepId). */
  onTick: (taskId: string, stepId: string | undefined, done: boolean) => Promise<void>;
  /** Interruptor "Marcar etapas nas demandas" (checklist do parecer → etapas). Sem `onSyncStepsChange`, não aparece. */
  syncSteps?: boolean;
  onSyncStepsChange?: (value: boolean) => void;
  /** Resultado da última sincronização (ex.: demandas sem permissão). */
  syncNotice?: string;
}

export default function ParecerDemands({ mentions, projectId, projectName, canEdit, onAdd, onRemove, onTick, syncSteps, onSyncStepsChange, syncNotice }: Props) {
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [onlyProject, setOnlyProject] = useState(Boolean(projectId));
  const [options, setOptions] = useState<Task[] | null>(null);
  const [adding, setAdding] = useState("");
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [busy, setBusy] = useState<string>("");
  const [error, setError] = useState("");

  useEffect(() => setOnlyProject(Boolean(projectId)), [projectId]);
  // Troca do filtro (projeto ↔ todas): recarrega na próxima busca.
  useEffect(() => setOptions(null), [onlyProject, projectId]);

  function load() {
    if (options) return;
    setOptions([]);
    setLoadingOptions(true);
    resources.tasks
      .list({ status: "pending", ...(onlyProject && projectId ? { projectId } : {}) })
      .then((tasks) => setOptions(tasks.filter((task) => !task.done && !task.orgName)))
      .catch(() => setOptions([]))
      .finally(() => setLoadingOptions(false));
  }

  const results = useMemo(() => {
    if (!options) return [];
    const text = normalize(query.trim());
    const taken = new Set(mentions.map((mention) => mention._id));
    return options
      .filter((task) => !taken.has(task._id))
      .filter((task) => !text || normalize(`${task.title} ${task.projectName || ""} ${task.leadName || ""}`).includes(text))
      .slice(0, 8);
  }, [options, query, mentions]);

  async function add(task: Task) {
    setAdding(task._id);
    setError("");
    try {
      // O detalhe traz as etapas da demanda.
      const full = await tasksApi.get(task._id).catch(() => task);
      onAdd({ ...toMention(full), projectId: full.projectId || task.projectId });
      setQuery("");
    } finally {
      setAdding("");
    }
  }

  async function tick(taskId: string, stepId: string | undefined, done: boolean) {
    const key = `${taskId}:${stepId || ""}`;
    setBusy(key);
    setError("");
    try {
      await onTick(taskId, stepId, done);
    } catch (err) {
      setError(apiError(err, "Não foi possível atualizar a demanda."));
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="mt-5 rounded-2xl bg-charcoal/[0.04] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="label-caps">Demandas em aberto</p>
        <span className="text-[11.5px] text-charcoal/45">Marque as etapas aqui e elas são marcadas na demanda.</span>
      </div>
      {onSyncStepsChange ? (
        <div className="mt-2.5 flex items-start justify-between gap-3 rounded-xl bg-tan/10 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-[12.5px] font-semibold text-charcoal">Marcar etapas nas demandas</p>
            <p className="text-[11.5px] leading-snug text-charcoal/55">
              {syncSteps
                ? "As etapas marcadas no checklist são marcadas também nas demandas mencionadas (a etapa que faltar é criada)."
                : "Desligado: o checklist fica só neste parecer."}
            </p>
          </div>
          <Toggle checked={Boolean(syncSteps)} disabled={!canEdit} label="Marcar etapas nas demandas" onChange={onSyncStepsChange} />
        </div>
      ) : null}
      {syncNotice ? <p className="mt-2 text-[11.5px] text-charcoal/55">{syncNotice}</p> : null}

      {mentions.length ? (
        <div className="mt-3 space-y-2.5">
          {mentions.map((mention) => {
            const doneSteps = mention.steps.filter((step) => step.done).length;
            const tickable = canEdit && mention.accessible;
            return (
              <div key={mention._id} className="rounded-xl border border-charcoal/[0.08] bg-surface/40 p-3.5">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className={`text-[14px] font-semibold ${mention.done ? "text-charcoal/45 line-through" : "text-charcoal"}`}>{mention.title}</p>
                    <p className="text-[11.5px] text-charcoal/45">
                      {mention.accessible
                        ? mention.steps.length
                          ? `${doneSteps} de ${mention.steps.length} etapas`
                          : "Sem etapas cadastradas"
                        : "Você não tem acesso a esta demanda"}
                      {mention.done ? " · concluída" : ""}
                    </p>
                  </div>
                  {mention.accessible ? (
                    <Link href={taskHref(mention)} className="shrink-0 rounded-md p-1 text-charcoal/40 transition hover:text-tan" aria-label={`Abrir ${mention.title}`}>
                      <HiOutlineArrowTopRightOnSquare className="h-4 w-4" />
                    </Link>
                  ) : null}
                  {canEdit ? (
                    <button type="button" className="shrink-0 rounded-md p-1 text-charcoal/40 transition hover:text-burgundy" aria-label={`Remover menção a ${mention.title}`} onClick={() => onRemove(mention._id)}>
                      <HiOutlineXMark className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
                {mention.steps.length ? (
                  <div className="mt-2.5 space-y-1.5">
                    {mention.steps.map((step) => (
                      <label key={step._id} className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13.5px] ${tickable ? "cursor-pointer hover:bg-charcoal/[0.04]" : ""}`}>
                        <input
                          type="checkbox"
                          className="h-4 w-4 shrink-0 accent-tan"
                          checked={step.done}
                          disabled={!tickable || busy === `${mention._id}:${step._id}`}
                          onChange={() => void tick(mention._id, step._id, !step.done)}
                        />
                        <span className={`min-w-0 flex-1 ${step.done ? "text-charcoal/45 line-through" : "text-charcoal"}`}>{step.text}</span>
                      </label>
                    ))}
                  </div>
                ) : null}
                {mention.accessible ? (
                  <label className={`mt-2 flex items-center gap-2.5 border-t border-charcoal/[0.06] px-2 pt-2.5 text-[12.5px] font-semibold ${tickable ? "cursor-pointer" : ""} text-charcoal/70`}>
                    <input
                      type="checkbox"
                      className="h-4 w-4 shrink-0 accent-tan"
                      checked={mention.done}
                      disabled={!tickable || busy === `${mention._id}:`}
                      onChange={() => void tick(mention._id, undefined, !mention.done)}
                    />
                    Marcar demanda como concluída
                  </label>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-2 text-[12.5px] text-charcoal/45">Nenhuma demanda mencionada.{canEdit ? " Busque abaixo uma demanda em aberto." : ""}</p>
      )}

      {canEdit ? (
        <div className="relative mt-3">
          <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/35" />
          <input
            className="input-search rounded-xl pl-9"
            value={query}
            placeholder={onlyProject && projectName ? `Mencionar demanda de ${projectName}` : "Mencionar demanda em aberto"}
            onFocus={() => {
              setFocused(true);
              load();
            }}
            onBlur={() => window.setTimeout(() => setFocused(false), 150)}
            onChange={(event) => setQuery(event.target.value)}
          />
          {focused ? (
            <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-xl border border-charcoal/10 bg-surface p-1 shadow-soft">
              {projectId ? (
                <div className="flex gap-1 px-2 pb-1.5 pt-1">
                  {[true, false].map((value) => (
                    <button
                      key={String(value)}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => setOnlyProject(value)}
                      className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition ${onlyProject === value ? "bg-charcoal text-surface" : "bg-charcoal/[0.06] text-charcoal/60 hover:text-charcoal"}`}
                    >
                      {value ? `Do projeto${projectName ? ` ${projectName}` : ""}` : "Todas"}
                    </button>
                  ))}
                </div>
              ) : null}
              {loadingOptions ? <p className="px-3 py-2 text-[12.5px] text-charcoal/45">Carregando...</p> : null}
              {!loadingOptions && options && options.length === 0 ? <p className="px-3 py-2 text-[12.5px] text-charcoal/45">Nenhuma demanda em aberto.</p> : null}
              {options && options.length > 0 && results.length === 0 ? <p className="px-3 py-2 text-[12.5px] text-charcoal/45">Nada encontrado.</p> : null}
              {results.map((task) => (
                <button
                  key={task._id}
                  type="button"
                  disabled={adding === task._id}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => void add(task)}
                  className="flex w-full flex-col items-start rounded-lg px-3 py-2 text-left hover:bg-charcoal/[0.05] disabled:opacity-60"
                >
                  <span className="w-full truncate text-[13px] font-medium text-charcoal">{task.title}</span>
                  <span className="w-full truncate text-[11.5px] text-charcoal/45">
                    {[task.projectName, task.leadName, task.dueDate ? `prazo ${task.dueDate.split("-").reverse().slice(0, 2).join("/")}` : ""].filter(Boolean).join(" · ") || "Atividade"}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {error ? <p className="mt-2 text-[12px] text-burgundy">{error}</p> : null}
    </div>
  );
}
