import { useEffect, useState, type ReactNode } from "react";
import {
  FIXED_GROUP_LABELS,
  MONTH_NAMES,
  SCENARIOS,
  SCENARIO_LABELS,
  TAX_REGIMES,
  TAX_REGIME_LABELS,
  newId,
  plannedFixed,
  type FixedGroup,
  type PlanInputs,
  type TaxSettings,
  type VariableSettings,
} from "@/lib/planning/calc";
import { fmtCompact, fmtMoney, fmtNumber, fmtPct } from "@/lib/planning/format";
import CostItems, { type PeriodView } from "./CostItems";
import type { TabProps } from "./types";
import { Accordion, Calc, Help, InlineText, NumberField, Pills } from "./ui";

function Result({ label, value, sub, formula, strong }: { label: string; value: ReactNode; sub?: ReactNode; formula?: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1.5 ${strong ? "font-semibold" : ""}`}>
      <span className="text-[13px] text-charcoal/70">{label}</span>
      <span className="text-right">
        <span data-money className={`tabular-nums ${strong ? "text-[16px] text-charcoal" : "text-[14px] text-charcoal"}`}>
          {formula ? <Calc value={value} formula={formula} /> : value}
        </span>
        {sub ? <span className="block text-[11.5px] font-normal text-charcoal/50">{sub}</span> : null}
      </span>
    </div>
  );
}

type Section = "a" | "b" | "c" | "d" | "e" | "f" | "g";

/** Projeção: a aba de entrada. Seções A a G e o resultado ao vivo ao lado (acima, no celular). */
export default function ProjectionTab({ inputs, results, update, goTo }: TabProps & { anchor?: string }) {
  const [open, setOpen] = useState<Record<Section, boolean>>({ a: true, b: false, c: false, d: false, e: false, f: false, g: false });
  const [view, setView] = useState<PeriodView>("year");
  const y = results.projection.year as Record<string, number>;
  const s = results.summary;
  const p = results.projection;
  const net = y.net;

  // Link vindo do Dashboard (#secao-x): abre a seção.
  useEffect(() => {
    const apply = () => {
      const match = window.location.hash.match(/^#secao-([a-g])$/);
      if (!match) return;
      const key = match[1] as Section;
      setOpen((current) => ({ ...current, [key]: true }));
      setTimeout(() => document.getElementById(`secao-${key}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    };
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, []);

  const toggle = (key: Section) => setOpen((current) => ({ ...current, [key]: !current[key] }));
  const set = (patch: Partial<PlanInputs>) => update((current) => ({ ...current, ...patch }));
  const setTax = (patch: Partial<TaxSettings>) => update((current) => ({ ...current, taxes: { ...current.taxes, ...patch } }));
  const setVar = (patch: Partial<VariableSettings>) => update((current) => ({ ...current, variable: { ...current.variable, ...patch } }));
  const setGroup = (group: FixedGroup) => (items: PlanInputs["fixed"][FixedGroup]) => update((current) => ({ ...current, fixed: { ...current.fixed, [group]: items } }));
  const splitTotal = p.quarterSplitTotal;
  const regime = inputs.taxes.regime;
  const pctOf = (value: number, base: number) => (base ? fmtPct((value / base) * 100) : "—");
  const d = p.detail.reduce(
    (acc, item) => ({ vcGross: acc.vcGross + item.variableCostGross, extraBudget: acc.extraBudget + item.extraBudget, media: acc.media + item.media, extras: acc.extras + item.extras }),
    { vcGross: 0, extraBudget: 0, media: 0, extras: 0 },
  );

  const panel = (
    <aside className="card p-4 lg:sticky lg:top-[calc(var(--app-top)+1rem)]" aria-label="Resultado ao vivo">
      <p className="label-caps">Resultado ao vivo · {SCENARIO_LABELS[inputs.scenario]}</p>
      <div className="mt-2 divide-y divide-charcoal/[0.06]">
        <Result label="Receita bruta" value={fmtMoney(s.gross)} />
        <Result label="Margem de contribuição" value={fmtMoney(s.cm)} sub={`${fmtPct(s.cmPctNet)} da rec. líquida`} />
        <Result label="EBITDA" value={fmtMoney(s.ebitda)} sub={`${fmtPct(s.ebitdaPctGross)} da rec. bruta`} />
        <Result label="Lucro líquido" value={fmtMoney(s.netProfit)} strong />
        <Result label="Caixa no fim do ano" value={fmtMoney(s.finalCash)} strong />
      </div>
      <p className="label-caps mt-4">Os três cenários</p>
      <table className="mt-1 w-full text-[12px]">
        <thead>
          <tr className="text-charcoal/50">
            <th className="py-1 text-left font-medium">&nbsp;</th>
            <th className="py-1 text-right font-medium">Receita</th>
            <th className="py-1 text-right font-medium">Lucro</th>
            <th className="py-1 text-right font-medium">Caixa</th>
          </tr>
        </thead>
        <tbody>
          {SCENARIOS.map((key) => (
            <tr key={key} className={key === inputs.scenario ? "font-semibold text-charcoal" : "text-charcoal/65"}>
              <td className="py-1">{SCENARIO_LABELS[key]}</td>
              <td data-money className="py-1 text-right tabular-nums">{fmtCompact(results.scenarios[key].gross, false)}</td>
              <td data-money className="py-1 text-right tabular-nums">{fmtCompact(results.scenarios[key].netProfit, false)}</td>
              <td data-money className="py-1 text-right tabular-nums">{fmtCompact(results.scenarios[key].finalCash, false)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </aside>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="order-2 space-y-3 lg:order-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12.5px] text-charcoal/55">
            Campos com borda amarela são editáveis; o resto é calculado. Salva sozinho.
          </p>
          <Pills
            label="Visão dos itens"
            size="sm"
            value={view}
            onChange={setView}
            options={[
              { value: "year", label: "Ano" },
              { value: "quarters", label: "Trimestres" },
              { value: "months", label: "Meses" },
            ]}
          />
        </div>

        <Accordion id="secao-a" title="A. Receita do ano" summary={`${fmtMoney(s.gross)} · ${SCENARIO_LABELS[inputs.scenario]}`} open={open.a} onToggle={() => toggle("a")} footer="Só o cenário ativo entra nas contas; os outros aparecem para comparação.">
          <div className="space-y-2">
            {SCENARIOS.map((key) => {
              const sc = inputs.scenarios[key];
              const active = key === inputs.scenario;
              return (
                <div key={key} className={`grid grid-cols-2 items-end gap-2 rounded-xl p-2.5 sm:grid-cols-[120px_1fr_1fr_130px] ${active ? "bg-tan/[0.07] ring-1 ring-tan/30" : "bg-charcoal/[0.025]"}`}>
                  <button type="button" aria-pressed={active} onClick={() => set({ scenario: key })} className="col-span-2 flex min-h-[40px] items-center gap-2 text-left text-[14px] font-semibold text-charcoal sm:col-span-1">
                    <span aria-hidden className={`h-3.5 w-3.5 rounded-full border-2 ${active ? "border-tan bg-tan" : "border-charcoal/30"}`} />
                    {SCENARIO_LABELS[key]}
                  </button>
                  <NumberField
                    compact
                    kind="int"
                    label="Projetos no ano"
                    value={sc.projects}
                    onChange={(projects) => update((current) => ({ ...current, scenarios: { ...current.scenarios, [key]: { ...current.scenarios[key], projects } } }))}
                  />
                  <NumberField
                    compact
                    kind="currency"
                    label="Ticket médio"
                    value={sc.ticket}
                    onChange={(ticket) => update((current) => ({ ...current, scenarios: { ...current.scenarios, [key]: { ...current.scenarios[key], ticket } } }))}
                  />
                  <div className="col-span-2 text-right sm:col-span-1">
                    <span className="block text-[11.5px] text-charcoal/50">Valor do ano</span>
                    <span data-money className={`text-[14px] font-semibold tabular-nums ${active ? "text-charcoal" : "text-charcoal/50"}`}>
                      {fmtMoney((sc.projects || 0) * (sc.ticket || 0))}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-3 grid gap-x-6 sm:grid-cols-2">
            <Result label="Receita bruta do ano" value={fmtMoney(s.gross)} formula="Projetos × ticket médio do cenário ativo." strong />
            <Result label="Média por mês" value={fmtMoney(s.gross / 12)} formula="Receita bruta do ano ÷ 12." />
          </div>
          <p className="mt-3 flex items-center gap-1 text-[13px] font-semibold text-charcoal">
            Distribuição por trimestre <Help text="Quanto da receita do ano cai em cada trimestre. Dentro do trimestre, a receita divide-se igualmente pelos 3 meses." />
          </p>
          <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[0, 1, 2, 3].map((q) => (
              <NumberField
                key={q}
                compact
                kind="percent"
                label={`${q + 1}º trimestre`}
                value={inputs.quarterSplit[q] ?? null}
                onChange={(value) => update((current) => ({ ...current, quarterSplit: current.quarterSplit.map((item, index) => (index === q ? value : item)) }))}
              />
            ))}
          </div>
          {Math.abs(splitTotal - 100) > 0.001 ? (
            <p role="alert" className="mt-2 rounded-lg bg-burgundy/10 px-3 py-2 text-[12.5px] font-medium text-burgundy">
              A soma dos trimestres é {fmtNumber(splitTotal, 1)}%; precisa fechar 100%.
            </p>
          ) : null}
        </Accordion>

        <Accordion id="secao-b" title="B. Impostos" summary={`${TAX_REGIME_LABELS[regime]} · ${fmtMoney(y.taxes)}`} open={open.b} onToggle={() => toggle("b")} footer="Alíquotas editáveis: valide com a contabilidade antes de usar.">
          <label className="mb-1 block text-[12px] font-medium text-charcoal/60" htmlFor="plan-regime">
            Regime tributário
          </label>
          <select
            id="plan-regime"
            value={regime}
            onChange={(event) => setTax({ regime: event.target.value as TaxSettings["regime"] })}
            className="input-search h-11 max-w-xs"
          >
            {TAX_REGIMES.map((key) => (
              <option key={key} value={key}>
                {TAX_REGIME_LABELS[key]}
              </option>
            ))}
          </select>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {regime === "mei" ? <NumberField kind="currency" label="DAS fixo por mês" value={inputs.taxes.meiMonthly} onChange={(meiMonthly) => setTax({ meiMonthly })} /> : null}
            {regime === "simples" ? (
              <NumberField kind="percent" label="Alíquota efetiva (Anexo III)" value={inputs.taxes.simplesRate} onChange={(simplesRate) => setTax({ simplesRate })} />
            ) : null}
            {regime === "simples_hibrido" ? (
              <>
                <NumberField kind="percent" label="DAS (%)" value={inputs.taxes.hybridDasRate} onChange={(hybridDasRate) => setTax({ hybridDasRate })} />
                <NumberField kind="percent" label="CBS por fora (%)" value={inputs.taxes.hybridCbsRate} onChange={(hybridCbsRate) => setTax({ hybridCbsRate })} />
                <NumberField kind="percent" label="Créditos de CBS (% da receita)" value={inputs.taxes.hybridCbsCreditRate} onChange={(hybridCbsCreditRate) => setTax({ hybridCbsCreditRate })} />
              </>
            ) : null}
            {regime === "presumido" || regime === "real" ? (
              <>
                <NumberField kind="percent" label="ISS / IBS (%)" value={inputs.taxes.issRate} onChange={(issRate) => setTax({ issRate })} />
                <NumberField kind="percent" label="PIS (%)" value={inputs.taxes.pisRate} onChange={(pisRate) => setTax({ pisRate })} />
                <NumberField kind="percent" label="COFINS (%)" value={inputs.taxes.cofinsRate} onChange={(cofinsRate) => setTax({ cofinsRate })} />
              </>
            ) : null}
            {regime === "presumido" ? (
              <>
                <NumberField kind="percent" label="Base de presunção (%)" value={inputs.taxes.presumptionRate} onChange={(presumptionRate) => setTax({ presumptionRate })} />
                <NumberField kind="percent" label="IRPJ (%)" value={inputs.taxes.irpjRate} onChange={(irpjRate) => setTax({ irpjRate })} />
                <NumberField kind="percent" label="Adicional de IRPJ (%)" value={inputs.taxes.irpjAdditionalRate} onChange={(irpjAdditionalRate) => setTax({ irpjAdditionalRate })} />
                <NumberField kind="currency" label="Adicional acima de (base por mês)" value={inputs.taxes.irpjAdditionalThreshold} onChange={(irpjAdditionalThreshold) => setTax({ irpjAdditionalThreshold })} />
                <NumberField kind="percent" label="CSLL (%)" value={inputs.taxes.csllRate} onChange={(csllRate) => setTax({ csllRate })} />
              </>
            ) : null}
            {regime === "real" ? (
              <NumberField kind="percent" label="IRPJ + CSLL sobre o lucro (%)" value={inputs.taxes.realIncomeRate} onChange={(realIncomeRate) => setTax({ realIncomeRate })} />
            ) : null}
          </div>
          <div className="mt-3 grid gap-x-6 sm:grid-cols-2">
            <Result label="Impostos do ano" value={fmtMoney(y.taxes)} sub={`${pctOf(y.taxes, y.gross)} da receita bruta`} formula="Conforme o regime e as alíquotas acima." />
            <Result label="Receita líquida" value={fmtMoney(net)} sub={`${pctOf(net, y.gross)} da receita bruta`} formula="Receita bruta − impostos." strong />
          </div>
        </Accordion>

        <Accordion id="secao-c" title="C. Custos dos projetos (custos variáveis)" summary={`Margem de contribuição ${fmtMoney(s.cm)}`} open={open.c} onToggle={() => toggle("c")}>
          <div className="grid gap-3 sm:grid-cols-3">
            <NumberField kind="percent" label="Custos variáveis (% da receita líquida)" value={inputs.variable.costPct} onChange={(costPct) => setVar({ costPct })} />
            <NumberField kind="percent" label="Parte do custo paga à vista (%)" value={inputs.variable.cashPortionPct} onChange={(cashPortionPct) => setVar({ cashPortionPct })} />
            <NumberField kind="percent" label="Desconto à vista conseguido (%)" value={inputs.variable.cashDiscountPct} onChange={(cashDiscountPct) => setVar({ cashDiscountPct })} />
            <NumberField kind="percent" label="Economia da produção executiva (% do custo)" value={inputs.variable.execSavingPct} onChange={(execSavingPct) => setVar({ execSavingPct })} />
            <NumberField kind="percent" label="Comissão de vendas (% da rec. líquida)" value={inputs.variable.salesCommissionPct} onChange={(salesCommissionPct) => setVar({ salesCommissionPct })} />
            <NumberField kind="percent" label="Parte vendida pela vendedora (%)" value={inputs.variable.salesSharePct} onChange={(salesSharePct) => setVar({ salesSharePct })} />
            <NumberField kind="percent" label="Comissão de tesouraria (% do desconto)" value={inputs.variable.treasuryCommissionPct} onChange={(treasuryCommissionPct) => setVar({ treasuryCommissionPct })} />
            <NumberField kind="percent" label="Comissão da produção executiva (% da economia)" value={inputs.variable.execCommissionPct} onChange={(execCommissionPct) => setVar({ execCommissionPct })} />
          </div>
          <div className="mt-3 grid gap-x-6 sm:grid-cols-2">
            <Result label="Custo variável (antes das economias)" value={fmtMoney(d.vcGross)} formula="% de custo variável × receita líquida." />
            <Result label="Economia da tesouraria" value={fmtMoney(y.treasurySaving)} formula="Custo variável × parte à vista × desconto à vista." />
            <Result label="Economia da produção executiva" value={fmtMoney(y.execSaving)} formula="Custo variável × % de economia." />
            <Result label="Custo variável (já com as economias)" value={fmtMoney(y.variableCost)} sub={`${fmtPct(p.year.vcPct)} da rec. líquida`} formula="Custo variável − economias." />
            <Result label="Comissões" value={fmtMoney(y.commissions)} formula="Vendas + tesouraria + produção executiva." />
            <Result
              label="Margem de contribuição"
              value={fmtMoney(s.cm)}
              sub={`${fmtPct(s.cmPctNet)} da rec. líquida`}
              formula="Receita líquida − custo variável (com as economias) − comissões."
              strong
            />
          </div>
          <p className="mt-1 text-[12px] italic text-charcoal/55">O que os projetos deixam para pagar a estrutura da produtora.</p>
        </Accordion>

        <Accordion
          id="secao-d"
          title="D. Despesas fixas do ano"
          summary={`${fmtMoney(s.fixedTotal)} · EBITDA ${fmtMoney(s.ebitda)}`}
          open={open.d}
          onToggle={() => toggle("d")}
          footer="O que a produtora gasta para existir, com ou sem projeto."
        >
          <div className="space-y-5">
            {(["partners", "structure"] as FixedGroup[]).map((group) => (
              <div key={group}>
                <h3 className="mb-2 text-[14px] font-semibold text-charcoal">{FIXED_GROUP_LABELS[group]}</h3>
                <CostItems groupLabel={FIXED_GROUP_LABELS[group]} items={inputs.fixed[group]} onChange={setGroup(group)} net={net} view={view} />
              </div>
            ))}
            <div>
              <h3 className="mb-2 flex items-center justify-between gap-2 text-[14px] font-semibold text-charcoal">
                Equipe fixa
                <button type="button" className="text-[12.5px] font-semibold text-tan hover:underline" onClick={() => goTo("colaboradores")}>
                  editar em Colaboradores →
                </button>
              </h3>
              {inputs.collaborators.length ? (
                <ul className="divide-y divide-charcoal/[0.06] rounded-xl border border-charcoal/[0.07]">
                  {inputs.collaborators.map((person) => {
                    const months = person.months.filter((flag) => flag !== false).length;
                    return (
                      <li key={person.id} className="flex items-center justify-between gap-3 px-3 py-2 text-[13px]">
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-charcoal">{person.role || person.name || "Sem nome"}</span>
                          <span className="block text-[11.5px] text-charcoal/50">
                            {person.name} · {months} {months === 1 ? "mês" : "meses"} × <span data-money>{fmtMoney(plannedFixed(person))}</span>
                          </span>
                        </span>
                        <span data-money className="shrink-0 font-semibold tabular-nums text-charcoal">
                          {fmtMoney(plannedFixed(person) * months)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="rounded-xl border border-dashed border-charcoal/15 px-3 py-3 text-[13px] text-charcoal/55">A equipe vem da aba Colaboradores.</p>
              )}
              <p className="mt-2 text-right text-[13px] text-charcoal/60">
                Total do grupo: <b data-money className="text-charcoal">{fmtMoney(y.team)}</b>
              </p>
            </div>
            {(["subscriptions", "media", "extras", "proLabore"] as FixedGroup[]).map((group) => (
              <div key={group}>
                <h3 className="mb-2 text-[14px] font-semibold text-charcoal">{FIXED_GROUP_LABELS[group]}</h3>
                {group === "extras" ? (
                  <div className="mb-2 grid items-end gap-3 sm:grid-cols-[220px_1fr]">
                    <NumberField
                      kind="percent"
                      label="Verba extra (% da receita líquida)"
                      value={inputs.extraBudgetPct}
                      onChange={(extraBudgetPct) => set({ extraBudgetPct })}
                    />
                    <p className="pb-3 text-[12.5px] text-charcoal/60">
                      Confraternização, brindes e imprevistos: <b data-money className="text-charcoal">{fmtMoney(d.extraBudget)}</b> no ano.
                    </p>
                  </div>
                ) : null}
                <CostItems
                  groupLabel={FIXED_GROUP_LABELS[group]}
                  items={inputs.fixed[group]}
                  onChange={setGroup(group)}
                  net={net}
                  view={view}
                  qtyLabel={group === "proLabore" ? "Meses" : "Qtd."}
                  unitLabel={group === "proLabore" ? "Valor por mês" : "Valor unitário"}
                  addLabel={group === "proLabore" ? "+ adicionar sócio(a)" : "+ adicionar item"}
                />
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-x-6 border-t border-charcoal/[0.06] pt-3 sm:grid-cols-2">
            <Result label="Total de despesas fixas" value={fmtMoney(s.fixedTotal)} sub={`${fmtMoney(s.fixedPerMonth)} por mês`} formula="Parceiros + custos fixos + equipe + assinaturas + mídia + extras + pró-labore." strong />
            <Result label="EBITDA" value={fmtMoney(s.ebitda)} sub={`${fmtPct(s.ebitdaPctGross)} da receita bruta`} formula="Margem de contribuição − despesas fixas." strong />
          </div>
          <p className="text-[12px] italic text-charcoal/55">EBITDA: resultado da operação, antes das dívidas.</p>
        </Accordion>

        <Accordion id="secao-e" title="E. Dívidas e lucro" summary={`Lucro líquido ${fmtMoney(s.netProfit)}`} open={open.e} onToggle={() => toggle("e")}>
          <CostItems groupLabel="Dívidas" items={inputs.debts} onChange={(debts) => set({ debts })} net={net} view={view} qtyLabel="Parcelas" unitLabel="Valor da parcela" addLabel="+ adicionar dívida" />
          <div className="mt-3 grid gap-x-6 sm:grid-cols-2">
            <Result label="Lucro líquido" value={fmtMoney(s.netProfit)} sub={`${fmtPct(s.netPctGross)} da receita bruta`} formula="EBITDA − dívidas." strong />
          </div>
          <p className="text-[12px] italic text-charcoal/55">O que sobra no fim, depois de pagar tudo.</p>
          <div className="mt-3 grid items-end gap-3 sm:grid-cols-[220px_1fr_1fr]">
            <NumberField kind="percent" label="Distribuição aos sócios (% do lucro)" value={inputs.profitDistributionPct} onChange={(profitDistributionPct) => set({ profitDistributionPct })} />
            <Result label="Distribuído aos sócios" value={fmtMoney(s.distribution)} formula="% de distribuição × lucro líquido (mês a mês)." />
            <Result label="Lucro retido na produtora" value={fmtMoney(s.retained)} formula="Lucro líquido − distribuição." />
          </div>
        </Accordion>

        <Accordion id="secao-f" title="F. Investimentos" summary={`${fmtMoney(p.investmentsTotal)} no ano`} open={open.f} onToggle={() => toggle("f")} footer="Compras à vista que não são custo do dia a dia: entram no caixa do mês escolhido, não no resultado.">
          {inputs.investments.length ? (
            <ul className="space-y-2">
              {inputs.investments.map((item) => (
                <li key={item.id} className="grid grid-cols-2 items-end gap-2 rounded-xl border border-charcoal/[0.07] p-2.5 sm:grid-cols-[1fr_150px_140px_auto]">
                  <div className="col-span-2 sm:col-span-1">
                    <InlineText
                      value={item.name}
                      placeholder="Ex.: câmera, lente, computador"
                      onChange={(name) => set({ investments: inputs.investments.map((other) => (other.id === item.id ? { ...other, name } : other)) })}
                      className="text-[14px] font-medium"
                    />
                  </div>
                  <NumberField compact kind="currency" ariaLabel={`Valor de ${item.name}`} value={item.value} onChange={(value) => set({ investments: inputs.investments.map((other) => (other.id === item.id ? { ...other, value } : other)) })} />
                  <select
                    aria-label={`Mês de ${item.name}`}
                    className="input-search h-9"
                    value={item.month}
                    onChange={(event) => set({ investments: inputs.investments.map((other) => (other.id === item.id ? { ...other, month: Number(event.target.value) } : other)) })}
                  >
                    {MONTH_NAMES.map((name, index) => (
                      <option key={name} value={index + 1}>
                        Pago em {name}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="btn-ghost h-10 w-10 hover:text-burgundy" aria-label={`Remover ${item.name}`} onClick={() => set({ investments: inputs.investments.filter((other) => other.id !== item.id) })}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed border-charcoal/15 px-3 py-3 text-[13px] text-charcoal/55">Nenhum investimento planejado.</p>
          )}
          <button type="button" className="btn-secondary mt-2 min-h-[40px]" onClick={() => set({ investments: [...inputs.investments, { id: newId(), name: "", value: null, month: 1 }] })}>
            + adicionar investimento
          </button>
        </Accordion>

        <Accordion id="secao-g" title="G. Caixa" summary={`Caixa no fim do ano ${fmtMoney(s.finalCash)}`} open={open.g} onToggle={() => toggle("g")}>
          <div className="grid gap-3 sm:grid-cols-3">
            <NumberField kind="currency" label="Caixa inicial (1º/jan)" value={inputs.cash.initial} allowNegative onChange={(initial) => set({ cash: { ...inputs.cash, initial } })} />
            <NumberField
              kind="currency"
              label="A receber em 1º/jan"
              value={inputs.cash.receivableJan1}
              hint="Faturado nos dois últimos meses do ano anterior."
              onChange={(receivableJan1) => set({ cash: { ...inputs.cash, receivableJan1 } })}
            />
            <NumberField kind="int" label="Prazo médio de recebimento (dias)" value={inputs.cash.avgReceivableDays} onChange={(avgReceivableDays) => set({ cash: { ...inputs.cash, avgReceivableDays } })} />
          </div>
          <div className="mt-3 rounded-xl bg-beige p-3">
            <div className="grid items-end gap-3 sm:grid-cols-[240px_1fr]">
              <NumberField
                kind="currency"
                allowNegative
                label="Efeito do prazo no caixa (ano)"
                value={inputs.cash.termEffect}
                placeholder={fmtNumber(p.termEffectEstimate, 0)}
                onChange={(termEffect) => set({ cash: { ...inputs.cash, termEffect } })}
              />
              <div className="pb-1 text-[12.5px] text-charcoal/65">
                {p.termEffectIsEstimate ? (
                  <p>
                    Usando a estimativa automática: <b data-money>{fmtMoney(p.termEffectEstimate)}</b>.
                  </p>
                ) : (
                  <p>
                    Valor digitado. Estimativa automática: <b data-money>{fmtMoney(p.termEffectEstimate)}</b>.{" "}
                    <button type="button" className="font-semibold text-tan hover:underline" onClick={() => set({ cash: { ...inputs.cash, termEffect: null } })}>
                      Usar a estimativa
                    </button>
                  </p>
                )}
                <p className="mt-1 flex items-start gap-1">
                  Estimativa = a receber em 1º/jan − receita de dezembro ÷ 30 × prazo. Dividido igualmente pelos 12 meses.
                  <Help text="A fórmula exata da planilha (linha 120) não veio com os documentos: confirme com a planilha e, se for diferente, digite o valor." />
                </p>
              </div>
            </div>
          </div>
          <div className="mt-3 grid gap-x-6 sm:grid-cols-2">
            {p.quarters.map((row, index) => (
              <Result key={index} label={`Caixa no fim do ${index + 1}º trimestre`} value={fmtMoney(row.cash)} />
            ))}
            <Result label="Caixa final do ano" value={fmtMoney(s.finalCash)} formula="Caixa inicial + lucro retido − investimentos ± efeito do prazo, mês a mês." strong />
          </div>
        </Accordion>
      </div>
      <div className="order-1 lg:order-2">{panel}</div>
    </div>
  );
}
