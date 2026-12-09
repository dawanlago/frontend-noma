import { useState } from "react";
import {
  FIXED_GROUPS,
  FIXED_GROUP_LABELS,
  SCENARIOS,
  SCENARIO_LABELS,
  TAX_REGIMES,
  TAX_REGIME_LABELS,
  allMonths,
  newId,
  type FixedGroup,
  type Num,
  type PlanResults,
} from "@/lib/planning/calc";
import { fmtMoney, fmtNumber } from "@/lib/planning/format";
import { blankCollaborator } from "./CollaboratorsTab";
import type { TabProps } from "./types";
import { NumberField, Pills, Sheet } from "./ui";

const STEPS = ["Ano e ponto de partida", "Receita", "Impostos", "Custos e equipe", "Revisão"];

/** Passo a passo da primeira vez (5 telas curtas, dá para pular e voltar). Preenche a Projeção. */
export default function SetupWizard({
  open,
  year,
  inputs,
  results,
  update,
  onFinish,
}: Pick<TabProps, "year" | "inputs" | "update"> & { open: boolean; results: PlanResults; onFinish: () => void }) {
  const [step, setStep] = useState(0);
  const [cost, setCost] = useState<{ name: string; group: FixedGroup; monthly: Num }>({ name: "", group: "structure", monthly: null });
  const [member, setMember] = useState<{ name: string; role: string; fixed: Num }>({ name: "", role: "", fixed: null });
  const s = results.summary;
  const finish = () => {
    update((current) => ({ ...current, setupDone: true }));
    onFinish();
  };
  const splitTotal = results.projection.quarterSplitTotal;

  return (
    <Sheet
      open={open}
      onClose={finish}
      wide
      title={
        <span>
          <span className="block text-[12px] font-medium text-charcoal/55">
            Planejamento {year} · passo {step + 1} de {STEPS.length}
          </span>
          {STEPS[step]}
        </span>
      }
      footer={
        <>
          <button type="button" className="mr-auto min-h-[44px] px-2 text-[13px] font-semibold text-charcoal/60 hover:text-charcoal" onClick={finish}>
            Pular passo a passo
          </button>
          {step > 0 ? (
            <button type="button" className="btn-secondary min-h-[44px]" onClick={() => setStep(step - 1)}>
              Voltar
            </button>
          ) : null}
          {step < STEPS.length - 1 ? (
            <button type="button" className="btn-primary min-h-[44px]" onClick={() => setStep(step + 1)}>
              Continuar
            </button>
          ) : (
            <button type="button" className="btn-primary min-h-[44px]" onClick={finish}>
              Ver o Dashboard
            </button>
          )}
        </>
      }
    >
      <ol className="mb-4 flex gap-1" aria-hidden>
        {STEPS.map((label, index) => (
          <li key={label} className={`h-1.5 flex-1 rounded-full ${index <= step ? "bg-tan" : "bg-charcoal/10"}`} />
        ))}
      </ol>
      {step === 0 ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <NumberField kind="currency" allowNegative label="Caixa inicial (1º/jan)" value={inputs.cash.initial} onChange={(initial) => update((c) => ({ ...c, cash: { ...c.cash, initial } }))} />
          <NumberField
            kind="currency"
            label="A receber em 1º/jan"
            hint="Faturado nos dois últimos meses do ano anterior."
            value={inputs.cash.receivableJan1}
            onChange={(receivableJan1) => update((c) => ({ ...c, cash: { ...c.cash, receivableJan1 } }))}
          />
          <NumberField kind="int" label="Prazo médio de recebimento (dias)" value={inputs.cash.avgReceivableDays} onChange={(avgReceivableDays) => update((c) => ({ ...c, cash: { ...c.cash, avgReceivableDays } }))} />
        </div>
      ) : null}
      {step === 1 ? (
        <div className="space-y-3">
          <p className="text-[13px] text-charcoal/65">Para cada cenário: quantos projetos no ano e a que ticket médio. Escolha o cenário ativo.</p>
          {SCENARIOS.map((key) => (
            <div key={key} className="grid grid-cols-[100px_1fr_1fr] items-end gap-2">
              <span className="pb-3 text-[13.5px] font-semibold text-charcoal">{SCENARIO_LABELS[key]}</span>
              <NumberField compact kind="int" label="Projetos" value={inputs.scenarios[key].projects} onChange={(projects) => update((c) => ({ ...c, scenarios: { ...c.scenarios, [key]: { ...c.scenarios[key], projects } } }))} />
              <NumberField compact kind="currency" label="Ticket médio" value={inputs.scenarios[key].ticket} onChange={(ticket) => update((c) => ({ ...c, scenarios: { ...c.scenarios, [key]: { ...c.scenarios[key], ticket } } }))} />
            </div>
          ))}
          <div>
            <p className="mb-1 text-[12px] font-medium text-charcoal/60">Cenário ativo</p>
            <Pills label="Cenário ativo" value={inputs.scenario} onChange={(scenario) => update((c) => ({ ...c, scenario }))} options={SCENARIOS.map((value) => ({ value, label: SCENARIO_LABELS[value] }))} />
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[0, 1, 2, 3].map((q) => (
              <NumberField key={q} compact kind="percent" label={`${q + 1}º tri`} value={inputs.quarterSplit[q] ?? null} onChange={(value) => update((c) => ({ ...c, quarterSplit: c.quarterSplit.map((v, i) => (i === q ? value : v)) }))} />
            ))}
          </div>
          {Math.abs(splitTotal - 100) > 0.001 ? <p className="text-[12.5px] text-burgundy">A soma dos trimestres é {fmtNumber(splitTotal, 1)}%; precisa fechar 100%.</p> : null}
        </div>
      ) : null}
      {step === 2 ? (
        <div className="space-y-3">
          <label className="block text-[12px] font-medium text-charcoal/60">
            Regime tributário
            <select className="input-search mt-1 h-11 max-w-xs" value={inputs.taxes.regime} onChange={(event) => update((c) => ({ ...c, taxes: { ...c.taxes, regime: event.target.value as typeof c.taxes.regime } }))}>
              {TAX_REGIMES.map((key) => (
                <option key={key} value={key}>
                  {TAX_REGIME_LABELS[key]}
                </option>
              ))}
            </select>
          </label>
          {inputs.taxes.regime === "simples" ? (
            <NumberField className="max-w-xs" kind="percent" label="Alíquota efetiva (Anexo III)" value={inputs.taxes.simplesRate} onChange={(simplesRate) => update((c) => ({ ...c, taxes: { ...c.taxes, simplesRate } }))} />
          ) : inputs.taxes.regime === "mei" ? (
            <NumberField className="max-w-xs" kind="currency" label="DAS fixo por mês" value={inputs.taxes.meiMonthly} onChange={(meiMonthly) => update((c) => ({ ...c, taxes: { ...c.taxes, meiMonthly } }))} />
          ) : (
            <p className="text-[13px] text-charcoal/65">As alíquotas deste regime ficam na seção B da Projeção (todas editáveis).</p>
          )}
          <p className="text-[12px] text-charcoal/50">Valide as alíquotas com a contabilidade antes de usar.</p>
        </div>
      ) : null}
      {step === 3 ? (
        <div className="space-y-4">
          <NumberField className="max-w-xs" kind="percent" label="Custos variáveis (% da receita líquida)" value={inputs.variable.costPct} onChange={(costPct) => update((c) => ({ ...c, variable: { ...c.variable, costPct } }))} />
          <div>
            <p className="text-[13px] font-semibold text-charcoal">Despesas fixas (valor por mês)</p>
            <div className="mt-1 grid items-end gap-2 sm:grid-cols-[1fr_160px_150px_auto]">
              <input className="input-search h-11" placeholder="Ex.: Contabilidade" value={cost.name} onChange={(event) => setCost({ ...cost, name: event.target.value })} />
              <select aria-label="Grupo" className="input-search h-11" value={cost.group} onChange={(event) => setCost({ ...cost, group: event.target.value as FixedGroup })}>
                {FIXED_GROUPS.map((group) => (
                  <option key={group} value={group}>
                    {FIXED_GROUP_LABELS[group]}
                  </option>
                ))}
              </select>
              <NumberField kind="currency" ariaLabel="Valor por mês" value={cost.monthly} onChange={(monthly) => setCost({ ...cost, monthly })} />
              <button
                type="button"
                className="btn-secondary h-11"
                disabled={!cost.name.trim() || cost.monthly === null}
                onClick={() => {
                  update((c) => ({ ...c, fixed: { ...c.fixed, [cost.group]: [...c.fixed[cost.group], { id: newId(), name: cost.name.trim(), qty: 12, unit: cost.monthly, months: allMonths() }] } }));
                  setCost({ ...cost, name: "", monthly: null });
                }}
              >
                Adicionar
              </button>
            </div>
            <ul className="mt-2 text-[12.5px] text-charcoal/70">
              {FIXED_GROUPS.flatMap((group) => inputs.fixed[group].map((item) => (
                <li key={item.id}>
                  {FIXED_GROUP_LABELS[group]} · {item.name || "Sem nome"}: <span data-money>{fmtMoney((item.qty || 0) * (item.unit || 0))}</span> no ano
                </li>
              )))}
            </ul>
          </div>
          <div>
            <p className="text-[13px] font-semibold text-charcoal">Equipe fixa</p>
            <div className="mt-1 grid items-end gap-2 sm:grid-cols-[1fr_1fr_150px_auto]">
              <input className="input-search h-11" placeholder="Nome" value={member.name} onChange={(event) => setMember({ ...member, name: event.target.value })} />
              <input className="input-search h-11" placeholder="Cargo" value={member.role} onChange={(event) => setMember({ ...member, role: event.target.value })} />
              <NumberField kind="currency" ariaLabel="Fixo por mês" value={member.fixed} onChange={(fixed) => setMember({ ...member, fixed })} />
              <button
                type="button"
                className="btn-secondary h-11"
                disabled={!member.name.trim() && !member.role.trim()}
                onClick={() => {
                  update((c) => ({ ...c, collaborators: [...c.collaborators, { ...blankCollaborator(), name: member.name.trim(), role: member.role.trim(), currentFixed: member.fixed }] }));
                  setMember({ name: "", role: "", fixed: null });
                }}
              >
                Adicionar
              </button>
            </div>
            <ul className="mt-2 text-[12.5px] text-charcoal/70">
              {inputs.collaborators.map((person) => (
                <li key={person.id}>
                  {person.name} {person.role ? `(${person.role})` : ""}: <span data-money>{fmtMoney(person.currentFixed)}</span> por mês
                </li>
              ))}
            </ul>
          </div>
          <p className="text-[12px] text-charcoal/50">Detalhes (meses, reajustes, dívidas, investimentos) ficam na Projeção e em Colaboradores.</p>
        </div>
      ) : null}
      {step === 4 ? (
        <div className="grid grid-cols-2 gap-3">
          {[
            { label: "Receita bruta", value: s.gross },
            { label: "EBITDA", value: s.ebitda },
            { label: "Lucro líquido", value: s.netProfit },
            { label: "Caixa no fim do ano", value: s.finalCash },
          ].map((item) => (
            <div key={item.label} className="rounded-xl bg-charcoal/[0.04] p-3">
              <p className="text-[12px] text-charcoal/60">{item.label}</p>
              <p data-money className="text-[20px] font-semibold tabular-nums text-charcoal">
                {fmtMoney(item.value)}
              </p>
            </div>
          ))}
          <p className="col-span-2 text-[12.5px] text-charcoal/60">Tudo continua editável na Projeção; o Dashboard e as comparações se atualizam sozinhos.</p>
        </div>
      ) : null}
    </Sheet>
  );
}
