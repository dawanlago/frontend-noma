import { SCENARIO_LABELS, type PlanResults } from "@/lib/planning/calc";
import { fmtMoney, fmtNumber, fmtProjects } from "@/lib/planning/format";

/** Cartão "Resumo" acima de todas as abas: o cenário está acima do ponto de equilíbrio? */
export default function SummaryCard({ results }: { results: PlanResults }) {
  const s = results.summary;
  const breakeven = s.breakevenExact;
  const be = s.breakevenProjects;
  const has = typeof breakeven === "number" && typeof be === "number";
  const slack = has ? s.projects - be! : 0;
  const ok = has && slack >= 0;
  const max = Math.max(s.projects, be || 0, 1) * 1.3;
  const pos = (value: number) => `${Math.min(100, (value / max) * 100)}%`;
  const low = Math.min(s.projects, be || 0);
  const high = Math.max(s.projects, be || 0);
  return (
    <section className="card mb-4 p-4 sm:p-5" aria-label="Resumo do cenário">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="label-caps">Resumo · cenário {SCENARIO_LABELS[s.scenario]}</p>
        {has ? (
          <span className={`chip ${ok ? "bg-sage/15 text-sage" : "bg-burgundy/15 text-burgundy"}`}>{ok ? "Folga" : "Abaixo"}</span>
        ) : null}
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <p className="stat-label">Receita bruta no ano</p>
          <p data-money className="text-[28px] font-bold leading-tight tracking-tight text-tan [font-variant-numeric:tabular-nums] sm:text-[34px]">
            {fmtMoney(s.gross)}
          </p>
        </div>
        <div>
          <p className="stat-label">Projetos fechados no ano</p>
          <p className="text-[22px] font-semibold text-charcoal [font-variant-numeric:tabular-nums] sm:text-[24px]">{fmtProjects(s.projects)}</p>
        </div>
        <div>
          <p className="stat-label">Ticket médio</p>
          <p data-money className="text-[22px] font-semibold text-charcoal [font-variant-numeric:tabular-nums] sm:text-[24px]">
            {fmtMoney(s.ticket)}
          </p>
        </div>
      </div>
      {has ? (
        <>
          <div className="relative mb-6 mt-8 h-3.5 rounded-full bg-charcoal/[0.08]" role="img" aria-label={`Equilíbrio em ${be} projetos; cenário com ${fmtProjects(s.projects)}`}>
            <div className="absolute inset-y-0 left-0 rounded-full bg-charcoal/30" style={{ width: pos(low) }} />
            <div
              className={`absolute inset-y-0 rounded-full ${ok ? "bg-tan" : "bg-burgundy/70"}`}
              style={{ left: pos(low), width: `calc(${pos(high)} - ${pos(low)})` }}
            />
            <div className="absolute -top-1 h-5.5 w-0.5 bg-charcoal" style={{ left: pos(breakeven!), height: 22 }} />
            <span className="absolute -top-6 -translate-x-1/2 whitespace-nowrap text-[11.5px] text-charcoal/65" style={{ left: pos(breakeven!) }}>
              Equilíbrio · {be} projetos
            </span>
            <div className="absolute -top-1 w-0.5 bg-charcoal" style={{ left: pos(s.projects), height: 22 }} />
            <span className="absolute top-5 -translate-x-1/2 whitespace-nowrap text-[11.5px] font-bold text-charcoal" style={{ left: pos(s.projects) }}>
              Cenário · {fmtProjects(s.projects)} projetos
            </span>
          </div>
          <p className="text-[13px] text-charcoal/70">
            Equilíbrio em {be} projetos ({fmtNumber(breakeven, 1)} exato{s.breakevenWithDebt ? ", com dívidas" : ", sem dívidas"}). Você está com{" "}
            {fmtProjects(s.projects)}, {ok ? `folga de ${fmtProjects(slack)}` : `faltam ${fmtProjects(-slack)}`}.
          </p>
        </>
      ) : (
        <p className="mt-3 text-[13px] text-charcoal/60">Preencha projetos, ticket, custos e despesas na Projeção para ver o ponto de equilíbrio.</p>
      )}
    </section>
  );
}
