import { useState } from "react";
import useMediaQuery from "@mui/material/useMediaQuery";
import {
  ADJUSTMENT_LABELS,
  COMMISSION_LABELS,
  MONTH_LABELS,
  MONTH_NAMES,
  SCENARIOS,
  SCENARIO_LABELS,
  allMonths,
  collaboratorMonths,
  newId,
  plannedFixed,
  type AdjustmentKind,
  type Collaborator,
  type CommissionKind,
  type Projection,
} from "@/lib/planning/calc";
import { fmtMoney } from "@/lib/planning/format";
import { MonthsPicker, monthsSummary } from "./CostItems";
import type { TabProps } from "./types";
import { InlineText, NumberField, Sheet } from "./ui";

export function blankCollaborator(): Collaborator {
  return {
    id: newId(),
    name: "",
    role: "",
    currentFixed: null,
    adjustment: "mantido",
    adjustmentPct: null,
    plannedFixed: null,
    commission: "none",
    commissionPct: null,
    dailyRate: null,
    dailies: { pessimista: null, realista: null, otimista: null },
    months: allMonths(),
    fields: [],
    notes: "",
  };
}

function Tile({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`rounded-xl p-3 ${accent ? "bg-tan/10" : "bg-charcoal/[0.04]"}`}>
      <p className="text-[11.5px] text-charcoal/60">{label}</p>
      <p data-money className="mt-0.5 text-[16px] font-semibold tabular-nums text-charcoal">
        {value}
      </p>
    </div>
  );
}

function Detail({ person, projection, onChange, onRemove, year }: { person: Collaborator; projection: Projection; onChange: (patch: Partial<Collaborator>) => void; onRemove: () => void; year: number }) {
  const [picking, setPicking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const months = collaboratorMonths(person, projection);
  const total = months.reduce((acc, item) => ({ fixed: acc.fixed + item.fixed, commission: acc.commission + item.commission, dailies: acc.dailies + item.dailies, total: acc.total + item.total }), { fixed: 0, commission: 0, dailies: 0, total: 0 });
  const planned = plannedFixed(person);
  const activeMonths = person.months.filter((flag) => flag !== false).length;
  const entryMonth = person.months.findIndex((flag) => flag !== false) + 1 || 1;
  const sc = projection.scenario;

  return (
    <div className="space-y-4">
      <div>
        <InlineText value={person.name} placeholder="Nome do colaborador" onChange={(name) => onChange({ name })} className="text-[20px] font-bold" />
        <InlineText value={person.role} placeholder="Cargo (liga com a linha da Equipe fixa)" onChange={(role) => onChange({ role })} className="text-[13.5px] text-charcoal/70" />
      </div>

      <section>
        <h3 className="label-caps mb-2">De onde partimos</h3>
        <div className="grid grid-cols-3 gap-2">
          <Tile label={`Fixo ${year - 1} por mês`} value={fmtMoney(person.currentFixed)} />
          <Tile label={`Fixo ${year} por mês`} value={fmtMoney(planned)} accent />
          <Tile label="Custo fixo no ano" value={fmtMoney(planned * activeMonths)} />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <NumberField kind="currency" label={`Fixo ${year - 1} (por mês)`} value={person.currentFixed} onChange={(currentFixed) => onChange({ currentFixed })} />
          <label className="block text-[12px] font-medium text-charcoal/60">
            Reajuste
            <select className="input-search mt-1 h-11" value={person.adjustment} onChange={(event) => onChange({ adjustment: event.target.value as AdjustmentKind })}>
              {(Object.keys(ADJUSTMENT_LABELS) as AdjustmentKind[]).map((key) => (
                <option key={key} value={key}>
                  {ADJUSTMENT_LABELS[key]}
                </option>
              ))}
            </select>
          </label>
          {person.adjustment === "percentual" ? <NumberField kind="percent" allowNegative label="Reajuste (%)" value={person.adjustmentPct} onChange={(adjustmentPct) => onChange({ adjustmentPct })} /> : null}
          {person.adjustment === "valor" || person.adjustment === "novo" ? (
            <NumberField
              kind="currency"
              label={`Fixo ${year} (por mês)`}
              value={person.plannedFixed}
              placeholder="valor a definir"
              onChange={(plannedFixed) => onChange({ plannedFixed })}
            />
          ) : null}
          {person.adjustment === "novo" ? (
            <label className="block text-[12px] font-medium text-charcoal/60">
              Mês de entrada
              <select
                className="input-search mt-1 h-11"
                value={entryMonth}
                onChange={(event) => onChange({ months: allMonths().map((_, index) => index >= Number(event.target.value) - 1) })}
              >
                {MONTH_NAMES.map((name, index) => (
                  <option key={name} value={index + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div>
              <span className="mb-1 block text-[12px] font-medium text-charcoal/60">Meses de atuação</span>
              <button type="button" className="btn-secondary min-h-[44px] w-full justify-start" onClick={() => setPicking(true)}>
                {monthsSummary(person.months)}
              </button>
            </div>
          )}
        </div>
      </section>

      <section>
        <h3 className="label-caps mb-2">Comissão, diárias e cachês</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-[12px] font-medium text-charcoal/60">
            Comissão
            <select className="input-search mt-1 h-11" value={person.commission} onChange={(event) => onChange({ commission: event.target.value as CommissionKind })}>
              {(Object.keys(COMMISSION_LABELS) as CommissionKind[]).map((key) => (
                <option key={key} value={key}>
                  {COMMISSION_LABELS[key]}
                </option>
              ))}
            </select>
          </label>
          {person.commission !== "none" ? <NumberField kind="percent" label="Comissão (%)" value={person.commissionPct} onChange={(commissionPct) => onChange({ commissionPct })} /> : <div />}
          <NumberField kind="currency" label="Cachê por diária" value={person.dailyRate} onChange={(dailyRate) => onChange({ dailyRate })} />
          <div className="grid grid-cols-3 gap-2">
            {SCENARIOS.map((key) => (
              <NumberField
                key={key}
                compact
                kind="int"
                label={`Diárias/mês · ${SCENARIO_LABELS[key].slice(0, 4)}.`}
                ariaLabel={`Diárias por mês no cenário ${SCENARIO_LABELS[key]}`}
                value={person.dailies[key]}
                onChange={(value) => onChange({ dailies: { ...person.dailies, [key]: value } })}
              />
            ))}
          </div>
        </div>
        <p className="mt-2 rounded-xl bg-gold/10 px-3 py-2 text-[12.5px] text-charcoal/80">
          Comissões, diárias e cachês já estão dentro do custo variável dos projetos; não somam de novo na despesa fixa.
        </p>
      </section>

      <section>
        <h3 className="label-caps mb-2">Cenário {SCENARIO_LABELS[sc]}</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Tile label={`Fixo (${activeMonths} × ${fmtMoney(planned)})`} value={fmtMoney(total.fixed)} />
          <Tile label="Comissão (estimada)" value={fmtMoney(total.commission)} />
          <Tile label="Diárias e cachês" value={fmtMoney(total.dailies)} />
          <Tile label={`Total no ano · ${fmtMoney(total.total / 12)}/mês`} value={fmtMoney(total.total)} accent />
        </div>
        <div className="plan-scroll mt-3 overflow-x-auto rounded-xl border border-charcoal/[0.07]">
          <table className="w-full min-w-[420px] border-separate border-spacing-0 text-[12.5px]">
            <thead>
              <tr className="bg-beige text-charcoal/65">
                <th className="sticky left-0 bg-beige px-3 py-2 text-left font-semibold">Mês</th>
                <th className="px-3 py-2 text-right font-semibold">Fixo</th>
                <th className="px-3 py-2 text-right font-semibold">Comissões</th>
                <th className="px-3 py-2 text-right font-semibold">Cachês e diárias</th>
                <th className="px-3 py-2 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody>
              {months.map((item, index) => (
                <tr key={index}>
                  <th scope="row" className="sticky left-0 border-t border-charcoal/[0.05] bg-surface px-3 py-1.5 text-left font-medium">
                    {MONTH_LABELS[index]}
                  </th>
                  <td data-money className="border-t border-charcoal/[0.05] px-3 py-1.5 text-right tabular-nums">{fmtMoney(item.fixed)}</td>
                  <td data-money className="border-t border-charcoal/[0.05] px-3 py-1.5 text-right tabular-nums">{fmtMoney(item.commission)}</td>
                  <td data-money className="border-t border-charcoal/[0.05] px-3 py-1.5 text-right tabular-nums">{fmtMoney(item.dailies)}</td>
                  <td data-money className="border-t border-charcoal/[0.05] px-3 py-1.5 text-right font-semibold tabular-nums">{fmtMoney(item.total)}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <th scope="row" className="sticky left-0 border-t border-charcoal/20 bg-beige px-3 py-2 text-left">Ano</th>
                <td data-money className="border-t border-charcoal/20 bg-beige px-3 py-2 text-right tabular-nums">{fmtMoney(total.fixed)}</td>
                <td data-money className="border-t border-charcoal/20 bg-beige px-3 py-2 text-right tabular-nums">{fmtMoney(total.commission)}</td>
                <td data-money className="border-t border-charcoal/20 bg-beige px-3 py-2 text-right tabular-nums">{fmtMoney(total.dailies)}</td>
                <td data-money className="border-t border-charcoal/20 bg-beige px-3 py-2 text-right tabular-nums">{fmtMoney(total.total)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h3 className="label-caps mb-2">Campos do cartão</h3>
        <ul className="space-y-2">
          {person.fields.map((field, index) => (
            <li key={index} className="grid grid-cols-[1fr_1.4fr_auto] gap-2">
              <input className="input-search h-10" placeholder="Campo" value={field.label} onChange={(event) => onChange({ fields: person.fields.map((f, i) => (i === index ? { ...f, label: event.target.value } : f)) })} />
              <input className="input-search h-10" placeholder="Valor" value={field.value} onChange={(event) => onChange({ fields: person.fields.map((f, i) => (i === index ? { ...f, value: event.target.value } : f)) })} />
              <button type="button" aria-label={`Remover campo ${field.label}`} className="btn-ghost h-10 w-10" onClick={() => onChange({ fields: person.fields.filter((_, i) => i !== index) })}>
                ×
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex flex-wrap gap-2">
          {["", "Telefone", "Chave Pix", "Início do contrato", "Link do contrato"].map((label) => (
            <button key={label || "blank"} type="button" className="pill min-h-[36px] border-dashed" onClick={() => onChange({ fields: [...person.fields, { label, value: "" }] })}>
              + {label || "Adicionar campo"}
            </button>
          ))}
        </div>
        <label className="mt-3 block text-[12px] font-medium text-charcoal/60">
          Anotações
          <textarea className="input-search mt-1 min-h-[80px]" value={person.notes} onChange={(event) => onChange({ notes: event.target.value })} />
        </label>
      </section>

      <div className="flex flex-wrap justify-end gap-2 border-t border-charcoal/[0.06] pt-3">
        {confirming ? (
          <>
            <button type="button" className="btn-secondary min-h-[44px]" onClick={() => setConfirming(false)}>
              Cancelar
            </button>
            <button type="button" className="btn-danger min-h-[44px]" onClick={onRemove}>
              Confirmar remoção
            </button>
          </>
        ) : (
          <button type="button" className="min-h-[44px] px-3 text-[13px] font-semibold text-burgundy hover:underline" onClick={() => setConfirming(true)}>
            Remover colaborador
          </button>
        )}
      </div>
      <MonthsPicker open={picking} title="Meses de atuação" value={person.months} onClose={() => setPicking(false)} onChange={(months) => onChange({ months })} />
    </div>
  );
}

/** Colaboradores: remuneração por pessoa; o fixo alimenta a “Equipe fixa” da Projeção (vínculo real). */
export default function CollaboratorsTab({ inputs, results, update, year }: TabProps) {
  const people = inputs.collaborators;
  const [selected, setSelected] = useState<string | null>(people[0]?.id || null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const desktop = useMediaQuery("(min-width:1024px)");
  const projection = results.projection;
  const current = people.find((person) => person.id === selected) || (desktop ? people[0] : undefined);
  const setPerson = (id: string, patch: Partial<Collaborator>) => update((plan) => ({ ...plan, collaborators: plan.collaborators.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
  const remove = (id: string) => {
    update((plan) => ({ ...plan, collaborators: plan.collaborators.filter((p) => p.id !== id) }));
    setSelected(null);
    setSheetOpen(false);
  };
  const add = () => {
    const person = blankCollaborator();
    update((plan) => ({ ...plan, collaborators: [...plan.collaborators, person] }));
    setSelected(person.id);
    if (!desktop) setSheetOpen(true);
  };
  const open = (id: string) => {
    setSelected(id);
    if (!desktop) setSheetOpen(true);
  };
  const payroll = people.reduce((acc, person) => acc + plannedFixed(person), 0);
  const dailies = people.reduce((acc, person) => acc + (person.dailies[projection.scenario] || 0) * (person.dailyRate || 0), 0);

  const list = (
    <div className="space-y-2">
      <div className="card p-4">
        <p className="label-caps">Folha mensal planejada · cenário {SCENARIO_LABELS[projection.scenario]}</p>
        <p data-money className="mt-1 text-[24px] font-semibold tabular-nums text-charcoal">
          {fmtMoney(payroll)}
        </p>
        <p className="text-[12px] text-charcoal/55">
          Fixos (entram na Equipe fixa). Diárias e cachês por mês: <span data-money>{fmtMoney(dailies)}</span> (no custo variável).
        </p>
      </div>
      <ul className="space-y-2">
        {people.map((person) => (
          <li key={person.id}>
            <button
              type="button"
              onClick={() => open(person.id)}
              aria-current={current?.id === person.id || undefined}
              className={`card flex w-full items-center gap-3 p-3 text-left transition hover:border-tan/40 ${current?.id === person.id && desktop ? "border-tan/60" : ""}`}
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-tan/15 text-[16px] font-bold text-tan">{(person.name || person.role || "?").charAt(0).toUpperCase()}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold text-charcoal">{person.name || "Sem nome"}</span>
                <span className="block truncate text-[12px] text-charcoal/55">
                  {person.role || "Sem cargo"} · {ADJUSTMENT_LABELS[person.adjustment].replace("X%", `${person.adjustmentPct ?? 0}%`)}
                  {person.adjustment === "novo" ? ` · ${monthsSummary(person.months)}` : ""}
                </span>
              </span>
              <span data-money className="shrink-0 text-right text-[13.5px] font-semibold tabular-nums text-charcoal">
                {person.adjustment === "novo" && person.plannedFixed === null ? <span className="text-[12px] font-normal text-charcoal/50">valor a definir</span> : fmtMoney(plannedFixed(person))}
                <span className="block text-[11px] font-normal text-charcoal/50">por mês</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={add} className="flex min-h-[56px] w-full items-center justify-center rounded-2xl border border-dashed border-charcoal/20 text-[14px] font-semibold text-charcoal/70 hover:border-tan hover:text-tan">
        + Novo colaborador
      </button>
    </div>
  );

  if (!people.length)
    return (
      <div className="card p-6 text-center">
        <p className="text-[15px] font-semibold text-charcoal">Nenhum colaborador ainda</p>
        <p className="mx-auto mt-1 max-w-md text-[13px] text-charcoal/60">Cadastre a equipe fixa: o fixo de cada pessoa entra sozinho na “Equipe fixa” da Projeção.</p>
        <button type="button" className="btn-primary mt-4 min-h-[44px]" onClick={add}>
          + Novo colaborador
        </button>
      </div>
    );

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        {list}
        {desktop && current ? (
          <div className="card p-5">
            <Detail key={current.id} person={current} projection={projection} year={year} onChange={(patch) => setPerson(current.id, patch)} onRemove={() => remove(current.id)} />
          </div>
        ) : null}
      </div>
      {!desktop ? (
        <Sheet
          open={sheetOpen && !!current}
          onClose={() => setSheetOpen(false)}
          title={current?.name || "Colaborador"}
          footer={
            <button type="button" className="btn-primary min-h-[48px] w-full" onClick={() => setSheetOpen(false)}>
              Concluir
            </button>
          }
        >
          {current ? <Detail key={current.id} person={current} projection={projection} year={year} onChange={(patch) => setPerson(current.id, patch)} onRemove={() => remove(current.id)} /> : null}
        </Sheet>
      ) : null}
    </>
  );
}
