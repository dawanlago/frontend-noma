import { useState } from "react";
import { HiOutlineChevronDown, HiOutlineTrash } from "react-icons/hi2";
import { confirmDialog } from "@/components/ui/DialogHost";
import {
  KR_COUNT_LABELS,
  KR_SOURCES,
  KR_TYPE_LABELS,
  MONTH_LABELS,
  MONTH_NAMES,
  SOURCE_KIND_LABELS,
  newId,
  type KeyResult,
  type KrCount,
  type KrResult,
  type KrType,
  type KrUnit,
  type Objective,
  type PlanResults,
  type SourceKey,
} from "@/lib/planning/calc";
import { fmtNumber, fmtUnit } from "@/lib/planning/format";
import type { TabProps } from "./types";
import { InlineText, NumberField, Pills, Sheet, StatusChip } from "./ui";

const UNIT_LABELS: Record<KrUnit, string> = { number: "Número", currency: "Reais", percent: "Percentual", score: "Nota" };
const UNIT_ORDER: KrUnit[] = ["number", "currency", "percent", "score"];
const numberKind = (unit: KrUnit) => (unit === "currency" ? "currency" : unit === "percent" ? "percent" : "number");

const blankManual = () => Array.from({ length: 12 }, () => null);

function kr(title: string, source: SourceKey | "manual", count: KrCount, type: KrType, unit: KrUnit, start: number | null, target: number | null, owner = ""): KeyResult {
  return { id: newId(), title, owner, source, count, type, unit, start, target, manual: blankManual(), override: null };
}

/** Objetivos de exemplo da planilha (a sócia edita). Os financeiros já vêm ligados ao Realizado. */
export function sampleObjectives(results: PlanResults): Objective[] {
  const s = results.summary;
  const gross = s.gross || 600000;
  const projects = s.projects || 40;
  const ticket = s.ticket || 15000;
  const money = (value: number) => (value >= 1000 ? `R$ ${fmtNumber(value / 1000, 0)} mil` : `R$ ${fmtNumber(value, 0)}`);
  return [
    {
      id: newId(),
      title: "Fazer o melhor ano financeiro da produtora",
      owner: "Sócia",
      krs: [
        kr(`Faturar ${money(gross)}`, "gross", "ytd", "advance", "currency", 0, gross),
        kr(`Margem líquida de ${fmtNumber(s.netPctNet ?? 16.9, 1)}%`, "netPctNet", "ytd", "maintain", "percent", null, Math.round((s.netPctNet ?? 16.9) * 10) / 10),
        kr(`Margem de contribuição de ${fmtNumber(s.cmPctNet ?? 65, 0)}%`, "cmPct", "ytd", "maintain", "percent", null, Math.round(s.cmPctNet ?? 65)),
      ],
    },
    {
      id: newId(),
      title: "Montar a máquina de vendas previsível por outbound",
      owner: "Comercial",
      krs: [
        kr(`Fechar ${fmtNumber(projects, 0)} projetos`, "projects", "ytd", "advance", "number", 0, projects),
        kr(`Ticket médio de R$ ${fmtNumber(ticket, 0)}`, "ticket", "ytd", "maintain", "currency", null, ticket),
        kr("Taxa de fechamento de 25% para 33%", "manual", "month", "advance", "percent", 25, 33),
        kr("Ter 4 clientes vindos do outbound", "manual", "ytd", "advance", "number", 0, 4),
      ],
    },
    {
      id: newId(),
      title: "Montar a máquina de conteúdo que gera oportunidades",
      owner: "Marketing",
      krs: [
        kr("Gerar 24 oportunidades por conteúdo", "manual", "ytd", "advance", "number", 0, 24),
        kr("Instagram de 3.000 para 3.600 seguidores", "manual", "month", "advance", "number", 3000, 3600),
        kr("LinkedIn de 500 para 600 seguidores", "manual", "month", "advance", "number", 500, 600),
        kr("YouTube de 500 para 1.000 inscritos", "manual", "month", "advance", "number", 500, 1000),
      ],
    },
    {
      id: newId(),
      title: "Entregar com padrão de excelência",
      owner: "Atendimento",
      krs: [
        kr("NPS de 9", "manual", "avg", "maintain", "score", null, 9),
        kr("100% das entregas no prazo", "manual", "avg", "maintain", "percent", null, 100),
        kr("90% de aprovação na primeira versão", "manual", "avg", "maintain", "percent", null, 90),
      ],
    },
    {
      id: newId(),
      title: "Ter um time mais forte potencializado por IA",
      owner: "Sócia",
      krs: [
        kr("100% do time-chave contratado", "manual", "month", "advance", "percent", 0, 100),
        kr("100% do time usando IA toda semana", "manual", "month", "advance", "percent", 0, 100),
      ],
    },
  ];
}

function ProgressBar({ result }: { result: KrResult }) {
  const progress = result.progress ?? 0;
  const expected = result.expectedProgress;
  const color = result.status === "ok" ? "bg-sage" : result.status === "warn" ? "bg-gold" : result.status === "bad" ? "bg-burgundy" : "bg-charcoal/30";
  return (
    <div className="relative mt-1 h-2.5 rounded-full bg-charcoal/[0.08]" role="img" aria-label={`Progresso ${fmtNumber(progress * 100, 0)}%; esperado ${expected === null ? "—" : fmtNumber(expected * 100, 0) + "%"}`}>
      <div className={`h-full rounded-full ${color}`} style={{ width: `${progress * 100}%` }} />
      {expected !== null ? <div className="absolute -top-1 h-[18px] w-0.5 rounded bg-charcoal" style={{ left: `calc(${expected * 100}% - 1px)` }} title="Esperado até o mês" /> : null}
    </div>
  );
}

/** Novo resultado-chave em 3 passos: fonte → como conta → partida e meta. */
function NewKrSheet({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (kr: KeyResult) => void }) {
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<KeyResult>(() => kr("", "gross", "ytd", "advance", "currency", 0, null));
  const reset = () => {
    setStep(1);
    setDraft(kr("", "gross", "ytd", "advance", "currency", 0, null));
  };
  const close = () => {
    reset();
    onClose();
  };
  const chooseSource = (source: SourceKey | "manual") => {
    const info = source === "manual" ? null : KR_SOURCES[source];
    setDraft((current) => ({
      ...current,
      source,
      unit: info ? info.unit : "number",
      count: info?.kind === "balance" ? "month" : info?.kind === "ratio" ? "ytd" : current.count,
      type: info?.kind === "ratio" ? "maintain" : current.type,
    }));
  };
  return (
    <Sheet
      open={open}
      onClose={close}
      title={`Novo resultado-chave · passo ${step} de 3`}
      footer={
        <>
          {step > 1 ? (
            <button type="button" className="btn-secondary min-h-[44px]" onClick={() => setStep(step - 1)}>
              Voltar
            </button>
          ) : null}
          {step < 3 ? (
            <button type="button" className="btn-primary min-h-[44px]" onClick={() => setStep(step + 1)}>
              Continuar
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary min-h-[44px]"
              disabled={!draft.title.trim()}
              onClick={() => {
                onCreate({ ...draft, id: newId() });
                close();
              }}
            >
              Criar resultado-chave
            </button>
          )}
        </>
      }
    >
      {step === 1 ? (
        <div>
          <p className="mb-2 text-[13px] text-charcoal/70">De onde vem o número? As fontes financeiras puxam o realizado sozinhas.</p>
          <label className="mb-1 block text-[12px] font-medium text-charcoal/60" htmlFor="kr-source">
            Fonte do número
          </label>
          <select id="kr-source" className="input-search h-11" value={draft.source} onChange={(event) => chooseSource(event.target.value as SourceKey | "manual")}>
            <option value="manual">Manual (eu lanço por mês)</option>
            {(Object.keys(KR_SOURCES) as SourceKey[]).map((key) => (
              <option key={key} value={key}>
                {KR_SOURCES[key].label} · {SOURCE_KIND_LABELS[KR_SOURCES[key].kind]}
              </option>
            ))}
          </select>
        </div>
      ) : step === 2 ? (
        <div className="space-y-3">
          <div>
            <p className="mb-1 text-[12px] font-medium text-charcoal/60">Como conta</p>
            <Pills label="Como conta" value={draft.count} onChange={(count) => setDraft({ ...draft, count })} options={(Object.keys(KR_COUNT_LABELS) as KrCount[]).map((value) => ({ value, label: KR_COUNT_LABELS[value] }))} />
          </div>
          <div>
            <p className="mb-1 text-[12px] font-medium text-charcoal/60">Tipo</p>
            <Pills label="Tipo" value={draft.type} onChange={(type) => setDraft({ ...draft, type })} options={(Object.keys(KR_TYPE_LABELS) as KrType[]).map((value) => ({ value, label: KR_TYPE_LABELS[value] }))} />
            <p className="mt-1 text-[12px] text-charcoal/50">Avanço: sai de um ponto e chega à meta. Manutenção: manter um nível o ano todo.</p>
          </div>
          {draft.source === "manual" ? (
            <div>
              <p className="mb-1 text-[12px] font-medium text-charcoal/60">Unidade</p>
              <Pills label="Unidade" value={draft.unit} onChange={(unit) => setDraft({ ...draft, unit })} options={UNIT_ORDER.map((value) => ({ value, label: UNIT_LABELS[value] }))} />
            </div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          <label className="block text-[12px] font-medium text-charcoal/60">
            Resultado-chave
            <input className="input-search mt-1 h-11" placeholder="Ex.: Faturar R$ 600 mil" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <NumberField kind={numberKind(draft.unit)} allowNegative label="De onde partimos" placeholder="X" value={draft.start} onChange={(start) => setDraft({ ...draft, start })} hint="Vazio enquanto o ano anterior não fecha." />
            <NumberField kind={numberKind(draft.unit)} allowNegative allowOver100 label="Meta do ano" value={draft.target} onChange={(target) => setDraft({ ...draft, target })} />
          </div>
          <label className="block text-[12px] font-medium text-charcoal/60">
            Dono
            <input className="input-search mt-1 h-11" placeholder="Quem responde" value={draft.owner} onChange={(event) => setDraft({ ...draft, owner: event.target.value })} />
          </label>
        </div>
      )}
    </Sheet>
  );
}

function KrRow({ kr: item, result, refMonth, onChange, onRemove, index, objectiveIndex }: { kr: KeyResult; result: KrResult; refMonth: number; onChange: (patch: Partial<KeyResult>) => void; onRemove: () => void; index: number; objectiveIndex: number }) {
  const [expanded, setExpanded] = useState(false);
  const info = item.source === "manual" ? null : KR_SOURCES[item.source];
  const kind = numberKind(item.unit);
  return (
    <li className="rounded-xl border border-charcoal/[0.07] p-3">
      <div className="flex items-start gap-2">
        <span className="mt-2 shrink-0 text-[11.5px] font-semibold text-charcoal/50">
          KR {objectiveIndex + 1}.{index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <InlineText multiline value={item.title} placeholder="Texto do resultado-chave" onChange={(title) => onChange({ title })} className="text-[14.5px] font-semibold" />
          <div className="flex flex-wrap items-center gap-2 px-2 text-[11.5px] text-charcoal/55">
            <span className="chip bg-charcoal/[0.06] px-2 py-0.5 text-[10.5px] text-charcoal/70">{SOURCE_KIND_LABELS[result.sourceKind].toUpperCase()}</span>
            <span>{info ? info.label : "Manual"}</span>
            <span>· {KR_COUNT_LABELS[item.count]}</span>
            {item.owner ? <span>· {item.owner}</span> : null}
          </div>
        </div>
        <StatusChip status={result.status} compact />
        <button type="button" aria-label={`Remover ${item.title || "resultado-chave"}`} className="btn-ghost h-10 w-10 shrink-0 hover:text-burgundy" onClick={onRemove}>
          <HiOutlineTrash className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-2 px-2">
        <ProgressBar result={result} />
        <div className="mt-1 flex flex-wrap justify-between gap-2 text-[12px] text-charcoal/60">
          <span>
            {result.progress === null ? "Sem dado" : `${fmtNumber(result.progress * 100, 0)}% da meta`} · esperado até {MONTH_LABELS[refMonth - 1].toLowerCase()}:{" "}
            <b className="text-charcoal" data-money={item.unit === "currency" || undefined}>{fmtUnit(result.expected, item.unit)}</b>
          </span>
          {result.projection !== null ? (
            <span>
              Na projeção: <b data-money={item.unit === "currency" || undefined}>{fmtUnit(result.projection, item.unit)}</b>
            </span>
          ) : null}
        </div>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 px-2">
        <NumberField compact kind={kind} allowNegative label="Partida" placeholder="X" value={item.start} onChange={(start) => onChange({ start })} />
        <NumberField compact kind={kind} allowNegative allowOver100 label="Meta" value={item.target} onChange={(target) => onChange({ target })} />
        {info && item.override === null ? (
          <div className="min-w-0">
            <span className="mb-1 block text-[12px] font-medium text-charcoal/60">Atual</span>
            <span data-money={item.unit === "currency" || undefined} className="flex h-9 items-center justify-end px-1 text-[14px] font-semibold tabular-nums text-charcoal">
              {fmtUnit(result.actual, item.unit)}
            </span>
          </div>
        ) : info ? (
          <NumberField compact kind={kind} allowNegative allowOver100 label="Atual (digitado)" value={item.override} onChange={(override) => onChange({ override })} />
        ) : (
          <div className="min-w-0">
            <span className="mb-1 block text-[12px] font-medium text-charcoal/60">Atual</span>
            <span data-money={item.unit === "currency" || undefined} className="flex h-9 items-center justify-end px-1 text-[14px] font-semibold tabular-nums text-charcoal">
              {fmtUnit(result.actual, item.unit)}
            </span>
          </div>
        )}
      </div>
      <button type="button" aria-expanded={expanded} className="mt-2 inline-flex min-h-[36px] items-center gap-1 px-2 text-[12.5px] font-semibold text-tan" onClick={() => setExpanded(!expanded)}>
        <HiOutlineChevronDown className={`h-4 w-4 transition ${expanded ? "rotate-180" : ""}`} />
        {expanded ? "Fechar detalhes" : info ? "Fonte, como conta e tipo" : "Fonte, tipo e lançamentos mensais"}
      </button>
      {expanded ? (
        <div className="mt-2 space-y-3 rounded-xl bg-charcoal/[0.03] p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-[12px] font-medium text-charcoal/60">
              Fonte do número
              <select
                className="input-search mt-1 h-10"
                value={item.source}
                onChange={(event) => {
                  const source = event.target.value as SourceKey | "manual";
                  onChange({ source, unit: source === "manual" ? item.unit : KR_SOURCES[source].unit, override: null });
                }}
              >
                <option value="manual">Manual</option>
                {(Object.keys(KR_SOURCES) as SourceKey[]).map((key) => (
                  <option key={key} value={key}>
                    {KR_SOURCES[key].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[12px] font-medium text-charcoal/60">
              Dono
              <input className="input-search mt-1 h-10" value={item.owner} onChange={(event) => onChange({ owner: event.target.value })} />
            </label>
          </div>
          <div className="flex flex-wrap gap-3">
            <Pills label="Como conta" size="sm" value={item.count} onChange={(count) => onChange({ count })} options={(Object.keys(KR_COUNT_LABELS) as KrCount[]).map((value) => ({ value, label: KR_COUNT_LABELS[value] }))} />
            <Pills label="Tipo" size="sm" value={item.type} onChange={(type) => onChange({ type })} options={(Object.keys(KR_TYPE_LABELS) as KrType[]).map((value) => ({ value, label: KR_TYPE_LABELS[value] }))} />
            {!info ? (
              <button type="button" className="pill min-h-[36px]" onClick={() => onChange({ unit: UNIT_ORDER[(UNIT_ORDER.indexOf(item.unit) + 1) % UNIT_ORDER.length] })}>
                Unidade: {UNIT_LABELS[item.unit]}
              </button>
            ) : null}
          </div>
          {info ? (
            <p className="text-[12.5px] text-charcoal/65">
              O realizado vem sozinho da aba Realizado ({fmtUnit(result.automatic, item.unit)} até {MONTH_NAMES[refMonth - 1]}).{" "}
              {item.override === null ? (
                <button type="button" className="font-semibold text-tan hover:underline" onClick={() => onChange({ override: result.automatic ?? 0 })}>
                  Digitar eu mesma
                </button>
              ) : (
                <button type="button" className="font-semibold text-tan hover:underline" onClick={() => onChange({ override: null })}>
                  Voltar ao automático
                </button>
              )}
            </p>
          ) : (
            <div>
              <p className="mb-1 text-[12px] font-medium text-charcoal/60">Lançamentos mensais</p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {MONTH_LABELS.map((label, monthIndex) => (
                  <NumberField
                    key={label}
                    compact
                    kind={kind}
                    allowNegative
                    allowOver100
                    label={label}
                    value={item.manual[monthIndex] ?? null}
                    onChange={(value) => onChange({ manual: item.manual.map((old, i) => (i === monthIndex ? value : old)) })}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </li>
  );
}

/** OKRs: objetivos com resultados-chave; status e “esperado até o mês” seguem o mês de referência da página. */
export default function OkrsTab({ inputs, results, update, refMonth }: TabProps) {
  const [adding, setAdding] = useState<string | null>(null);
  const objectives = inputs.okrs;
  const setObjectives = (change: (list: Objective[]) => Objective[]) => update((current) => ({ ...current, okrs: change(current.okrs) }));
  const patchObjective = (id: string, patch: Partial<Objective>) => setObjectives((list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const patchKr = (objectiveId: string, krId: string, patch: Partial<KeyResult>) =>
    setObjectives((list) => list.map((item) => (item.id === objectiveId ? { ...item, krs: item.krs.map((k) => (k.id === krId ? { ...k, ...patch } : k)) } : item)));

  if (!objectives.length)
    return (
      <div className="card p-6 text-center">
        <p className="text-[15px] font-semibold text-charcoal">Nenhum objetivo ainda</p>
        <p className="mx-auto mt-1 max-w-md text-[13px] text-charcoal/60">
          Até 5 objetivos, com até 4 resultados-chave cada. Os financeiros puxam o realizado sozinhos.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" className="btn-primary min-h-[44px]" onClick={() => setObjectives(() => sampleObjectives(results))}>
            Começar com os 5 objetivos de exemplo
          </button>
          <button type="button" className="btn-secondary min-h-[44px]" onClick={() => setObjectives(() => [{ id: newId(), title: "", owner: "", krs: [] }])}>
            + Novo objetivo
          </button>
        </div>
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        {objectives.map((objective, index) => {
          const result = results.objectives[index];
          return (
            <a key={objective.id} href={`#obj-${objective.id}`} className="card flex min-w-0 flex-col gap-1.5 p-3">
              <span className="text-[11.5px] font-semibold text-charcoal/50">O{index + 1}</span>
              <span className="line-clamp-2 text-[13px] font-semibold text-charcoal">{objective.title || "Sem título"}</span>
              <span className="mt-auto flex flex-wrap items-center gap-1.5">
                {result ? <StatusChip status={result.status} compact /> : null}
                <span className="text-[11.5px] text-charcoal/55">{result?.onTargetPct === null || !result ? "—" : `${fmtNumber(result.onTargetPct, 0)}% no alvo`}</span>
              </span>
            </a>
          );
        })}
      </div>

      {objectives.map((objective, index) => {
        const result = results.objectives[index];
        return (
          <section key={objective.id} id={`obj-${objective.id}`} className="card scroll-mt-24 p-4 sm:p-5">
            <div className="flex flex-wrap items-start gap-2">
              <span className="mt-2 text-[12px] font-semibold text-charcoal/50">O{index + 1}</span>
              <div className="min-w-0 flex-1">
                <InlineText multiline value={objective.title} placeholder="Título do objetivo" onChange={(title) => patchObjective(objective.id, { title })} className="text-[17px] font-bold" />
                <InlineText value={objective.owner} placeholder="Dono (área responsável)" onChange={(owner) => patchObjective(objective.id, { owner })} className="text-[12.5px] text-charcoal/65" />
              </div>
              {result ? (
                <div className="flex flex-col items-end gap-1">
                  <StatusChip status={result.status} />
                  <span className="text-[11.5px] text-charcoal/55">
                    {result.onTargetPct === null ? "—" : `${fmtNumber(result.onTargetPct, 0)}% dos KRs no alvo`} · avanço médio {result.avgProgress === null ? "—" : `${fmtNumber(result.avgProgress * 100, 0)}%`}
                  </span>
                </div>
              ) : null}
            </div>
            <ul className="mt-3 space-y-2">
              {objective.krs.map((item, krIndex) => (
                <KrRow
                  key={item.id}
                  kr={item}
                  index={krIndex}
                  objectiveIndex={index}
                  refMonth={refMonth}
                  result={result.krs[krIndex]}
                  onChange={(patch) => patchKr(objective.id, item.id, patch)}
                  onRemove={async () => {
                    if (await confirmDialog({ title: "Remover este resultado-chave?", message: item.title, danger: true, confirmLabel: "Remover" }))
                      patchObjective(objective.id, { krs: objective.krs.filter((k) => k.id !== item.id) });
                  }}
                />
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap justify-between gap-2">
              {objective.krs.length < 4 ? (
                <button type="button" className="btn-secondary min-h-[40px]" onClick={() => setAdding(objective.id)}>
                  + Resultado-chave
                </button>
              ) : (
                <span className="text-[12px] text-charcoal/50">Máximo de 4 resultados-chave.</span>
              )}
              <button
                type="button"
                className="min-h-[40px] text-[12.5px] font-semibold text-burgundy hover:underline"
                onClick={async () => {
                  if (await confirmDialog({ title: "Remover este objetivo?", message: "Os resultados-chave dele também saem.", danger: true, confirmLabel: "Remover" }))
                    setObjectives((list) => list.filter((item) => item.id !== objective.id));
                }}
              >
                Remover objetivo
              </button>
            </div>
          </section>
        );
      })}
      {objectives.length < 5 ? (
        <button type="button" className="btn-secondary min-h-[44px] w-full border-dashed" onClick={() => setObjectives((list) => [...list, { id: newId(), title: "", owner: "", krs: [] }])}>
          + Novo objetivo
        </button>
      ) : null}
      <NewKrSheet
        open={!!adding}
        onClose={() => setAdding(null)}
        onCreate={(item) => adding && setObjectives((list) => list.map((objective) => (objective.id === adding ? { ...objective, krs: [...objective.krs, item] } : objective)))}
      />
    </div>
  );
}
