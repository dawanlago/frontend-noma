import { useEffect, useMemo, useState, type ReactNode } from "react";
import { apiError } from "@/lib/errors";
import { ChannelHints, ChannelPills } from "./AlertPrefsForm";
import { AREA_EVENTS, alertsApi, isStageEvent, type AlertArea, type AlertOptions, type AlertRule, type DemandOption, type RuleDraft, type RuleScope } from "./api";

/*
 * Montador de aviso personalizado, em passos: área → o que aconteceu → onde → etapa (só em
 * "Entrou em uma etapa") → por onde avisar. Antes de criar, mostra a regra em uma frase.
 */

interface Props {
  spaceId: string;
  channels: { email: boolean; whatsapp: boolean };
  /** WhatsApp da pessoa (vazio = falta cadastrar). */
  phone: string;
  onWhatsapp: (on: boolean) => void;
  onCreated: (rule: AlertRule) => void;
  onCancel: () => void;
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section>
      <p className="mb-2 flex items-center gap-2 text-[12.5px] font-semibold text-charcoal">
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-tan text-[11px] text-on-accent">{n}</span>
        {title}
      </p>
      {children}
    </section>
  );
}

function Pills<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value?: T; onChange: (value: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button key={option.value} type="button" className="pill" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

const emptyDraft = (): RuleDraft => ({ scope: "all", channels: ["system"] });

export default function RuleBuilder({ spaceId, channels, phone, onWhatsapp, onCreated, onCancel }: Props) {
  const [options, setOptions] = useState<AlertOptions | null>(null);
  const [draft, setDraft] = useState<RuleDraft>(emptyDraft);
  const [sentence, setSentence] = useState("");
  const [missing, setMissing] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [demands, setDemands] = useState<DemandOption[]>([]);
  const [demandName, setDemandName] = useState("");

  useEffect(() => {
    alertsApi
      .options()
      .then((data) => {
        setOptions(data);
        if (data.operational !== data.commercial) setDraft((current) => ({ ...current, area: data.operational ? "operacional" : "comercial" }));
      })
      .catch((err) => setError(apiError(err, "Não foi possível carregar as opções.")));
  }, []);

  const patch = (next: Partial<RuleDraft>) => setDraft((current) => ({ ...current, ...next }));

  // Frase da regra (o servidor monta com os nomes certos).
  useEffect(() => {
    if (!draft.area || !draft.event) {
      setSentence("");
      setMissing(!draft.area ? "Escolha a área." : "Escolha o que aconteceu.");
      return;
    }
    let alive = true;
    const timer = window.setTimeout(() => {
      alertsApi
        .preview(spaceId, draft)
        .then((data) => {
          if (!alive) return;
          setSentence(data.sentence);
          setMissing(data.missing);
        })
        .catch(() => undefined);
    }, 200);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [draft, spaceId]);

  // Busca de demanda específica.
  useEffect(() => {
    if (draft.area !== "operacional" || draft.scope !== "task") return;
    let alive = true;
    const timer = window.setTimeout(() => {
      alertsApi
        .demands({ q: query, projectId: draft.projectId })
        .then((list) => alive && setDemands(list))
        .catch(() => undefined);
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query, draft.area, draft.scope, draft.projectId]);

  const stages = useMemo((): { _id?: string; name: string }[] => {
    if (!options) return [];
    if (draft.area === "operacional") {
      const project = options.projects.find((item) => item._id === draft.projectId);
      return project ? project.phases : options.phaseNames.map((name) => ({ name, _id: undefined }));
    }
    const funnel = options.funnels.find((item) => item._id === draft.funnelId);
    return funnel ? funnel.stages : options.stageNames.map((name) => ({ name, _id: undefined }));
  }, [options, draft.area, draft.projectId, draft.funnelId]);

  const areas: { value: AlertArea; label: string }[] = [
    ...(options?.operational ? [{ value: "operacional" as const, label: "Operacional" }] : []),
    ...(options?.commercial ? [{ value: "comercial" as const, label: "Comercial" }] : []),
  ];

  const scopes: { value: RuleScope; label: string }[] =
    draft.area === "comercial"
      ? [
          { value: "all", label: "Todos os funis" },
          { value: "funnel", label: "Um funil" },
        ]
      : [
          { value: "all", label: "Todas as demandas" },
          { value: "project", label: "Um projeto" },
          ...(draft.event === "demand_created" ? [] : [{ value: "task" as const, label: "Uma demanda específica" }]),
        ];

  async function create() {
    setSaving(true);
    setError("");
    try {
      onCreated(await alertsApi.createRule(spaceId, draft));
      setDraft(emptyDraft());
    } catch (err) {
      setError(apiError(err, "Não foi possível criar o aviso."));
    } finally {
      setSaving(false);
    }
  }

  if (!options) return <div className="card-muted p-4 text-[13px] text-charcoal/60">{error || "Carregando opções…"}</div>;
  if (!areas.length) return <div className="card-muted p-4 text-[13px] text-charcoal/60">Você não tem acesso a projetos nem ao CRM para criar avisos personalizados.</div>;

  let n = 0;
  return (
    <div className="card space-y-4 p-3.5">
      <Step n={++n} title="Área">
        <Pills options={areas} value={draft.area} onChange={(area) => setDraft({ ...emptyDraft(), channels: draft.channels, area })} />
      </Step>

      {draft.area && (
        <Step n={++n} title="O que aconteceu">
          <Pills
            options={AREA_EVENTS[draft.area]}
            value={draft.event}
            onChange={(event) => patch({ event, stageId: undefined, stageName: undefined, ...(event === "demand_created" && draft.scope === "task" ? { scope: "all", taskId: undefined } : {}) })}
          />
        </Step>
      )}

      {draft.area && draft.event && (
        <Step n={++n} title="Onde">
          <Pills options={scopes} value={draft.scope} onChange={(scope) => patch({ scope, taskId: undefined, stageId: undefined, ...(scope === "all" ? { projectId: undefined, funnelId: undefined } : {}) })} />
          {draft.area === "operacional" && (draft.scope === "project" || draft.scope === "task") && (
            <select
              className="input-search mt-2"
              value={draft.projectId || ""}
              onChange={(event) => patch({ projectId: event.target.value || undefined, taskId: undefined, stageId: undefined, stageName: undefined })}
              aria-label="Projeto"
            >
              <option value="">{draft.scope === "task" ? "Todos os projetos (filtrar a busca)" : "Escolha o projeto"}</option>
              {options.projects.map((project) => (
                <option key={project._id} value={project._id}>
                  {project.name}
                </option>
              ))}
            </select>
          )}
          {draft.area === "operacional" && draft.scope === "task" && (
            <div className="mt-2">
              {draft.taskId ? (
                <div className="card-muted flex items-center justify-between gap-2 px-3 py-2 text-[13px]">
                  <span className="truncate text-charcoal">{demandName}</span>
                  <button type="button" className="text-[12px] font-semibold text-tan" onClick={() => patch({ taskId: undefined })}>
                    Trocar
                  </button>
                </div>
              ) : (
                <>
                  <input className="input-search" placeholder="Buscar demanda…" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Buscar demanda" />
                  <div className="mt-1.5 max-h-44 overflow-y-auto">
                    {demands.map((demand) => (
                      <button
                        key={demand._id}
                        type="button"
                        className="block w-full rounded-xl px-3 py-1.5 text-left text-[13px] text-charcoal hover:bg-charcoal/[0.06]"
                        onClick={() => {
                          setDemandName(demand.title);
                          patch({ taskId: demand._id, projectId: demand.projectId });
                        }}
                      >
                        <span className={demand.done ? "line-through opacity-60" : ""}>{demand.title}</span>
                        <span className="block text-[11.5px] text-charcoal/50">{demand.projectName}</span>
                      </button>
                    ))}
                    {!demands.length && <p className="px-3 py-1.5 text-[12px] text-charcoal/50">Nenhuma demanda encontrada.</p>}
                  </div>
                </>
              )}
            </div>
          )}
          {draft.area === "comercial" && draft.scope === "funnel" && (
            <select className="input-search mt-2" value={draft.funnelId || ""} onChange={(event) => patch({ funnelId: event.target.value || undefined, stageId: undefined, stageName: undefined })} aria-label="Funil">
              <option value="">Escolha o funil</option>
              {options.funnels.map((funnel) => (
                <option key={funnel._id} value={funnel._id}>
                  {funnel.name}
                </option>
              ))}
            </select>
          )}
          {draft.event === "lead_stale" && (
            <label className="mt-2 flex items-center gap-2 text-[13px] text-charcoal">
              Parada há pelo menos
              <input
                type="number"
                min={1}
                max={365}
                className="input-search !w-20"
                value={draft.days ?? 7}
                onChange={(event) => patch({ days: Math.max(1, Math.min(365, Number(event.target.value) || 1)) })}
              />
              dias
            </label>
          )}
        </Step>
      )}

      {draft.area && isStageEvent(draft.event) && (
        <Step n={++n} title="Etapa">
          {stages.length ? (
            <div className="flex flex-wrap gap-1.5">
              {stages.map((stage) => (
                <button
                  key={stage._id || stage.name}
                  type="button"
                  className="pill"
                  aria-pressed={stage._id ? draft.stageId === stage._id : draft.stageName === stage.name && !draft.stageId}
                  onClick={() => patch({ stageId: stage._id, stageName: stage.name })}
                >
                  {stage.name}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[12px] text-charcoal/55">Nenhuma etapa cadastrada.</p>
          )}
        </Step>
      )}

      {draft.area && draft.event && (
        <Step n={++n} title="Por onde avisar">
          <ChannelPills value={draft.channels} onChange={(next) => {
              patch({ channels: next });
              onWhatsapp(next.includes("whatsapp"));
            }} available={channels} />
          <ChannelHints value={draft.channels} available={channels} />
          {draft.channels.includes("whatsapp") && channels.whatsapp && !phone ? <p className="mt-1.5 text-[11.5px] text-tan">Preencha “Seu WhatsApp” em Como receber, acima. Sem o número, a mensagem não chega.</p> : null}
        </Step>
      )}

      <div className="card-muted px-3.5 py-3">
        <p className="label-caps mb-1">A regra</p>
        <p className={`text-[13.5px] leading-snug ${sentence ? "text-charcoal" : "text-charcoal/50"}`}>{sentence || missing || "…"}</p>
      </div>

      {error && <p className="text-[12.5px] text-burgundy">{error}</p>}

      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Cancelar
        </button>
        <button type="button" className="btn-primary" disabled={!sentence || saving} onClick={() => void create()}>
          {saving ? "Criando…" : "Criar aviso"}
        </button>
      </div>
    </div>
  );
}
