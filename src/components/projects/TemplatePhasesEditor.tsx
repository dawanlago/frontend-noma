import { useState } from "react";
import { HiOutlineChevronDown, HiOutlinePlus, HiOutlineTrash, HiOutlineXMark } from "react-icons/hi2";
import type { TemplatePhase } from "@/lib/projectBoard";

/**
 * Etapas e demandas que vêm do modelo: cada linha mostra a etapa e quantas demandas ela tem;
 * ao abrir, edita nome, peso e as demandas (título e prazo em dias após o início).
 */
export default function TemplatePhasesEditor({ phases, onChange }: { phases: TemplatePhase[]; onChange: (phases: TemplatePhase[]) => void }) {
  const [open, setOpen] = useState<number | null>(null);

  function set(index: number, patch: Partial<TemplatePhase>) {
    onChange(phases.map((phase, position) => (position === index ? { ...phase, ...patch } : phase)));
  }

  function setDemand(index: number, demandIndex: number, patch: Partial<TemplatePhase["demands"][number]>) {
    const phase = phases[index];
    set(index, { demands: phase.demands.map((demand, position) => (position === demandIndex ? { ...demand, ...patch } : demand)) });
  }

  return (
    <div className="space-y-2">
      {phases.map((phase, index) => {
        const expanded = open === index;
        const count = phase.demands.length;
        return (
          <div key={index} className="card-muted overflow-hidden">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
              aria-expanded={expanded}
              onClick={() => setOpen(expanded ? null : index)}
            >
              <span className={`min-w-0 truncate text-[14px] font-medium ${phase.name.trim() ? "text-charcoal" : "text-charcoal/45"}`}>
                {phase.name.trim() || "Etapa sem nome"}
              </span>
              <span className="flex shrink-0 items-center gap-2 text-[12px] text-charcoal/55">
                {count} demanda{count === 1 ? "" : "s"}
                <HiOutlineChevronDown className={`h-4 w-4 transition ${expanded ? "rotate-180" : ""}`} aria-hidden />
              </span>
            </button>
            {expanded ? (
              <div className="space-y-3 border-t border-charcoal/[0.07] px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    className="input-search min-w-0 flex-1"
                    value={phase.name}
                    placeholder="Nome da etapa"
                    aria-label="Nome da etapa"
                    onChange={(event) => set(index, { name: event.target.value })}
                  />
                  <label className="flex shrink-0 items-center gap-1.5 text-xs text-charcoal/60">
                    Peso
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      className="input-search w-20 !px-2"
                      value={phase.weight}
                      onChange={(event) => set(index, { weight: Math.max(0, Number(event.target.value) || 0) })}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn-ghost hover:!text-burgundy"
                    aria-label="Remover etapa"
                    onClick={() => {
                      setOpen(null);
                      onChange(phases.filter((_, position) => position !== index));
                    }}
                  >
                    <HiOutlineTrash className="h-4 w-4" />
                  </button>
                </div>
                <ul className="space-y-2">
                  {phase.demands.map((demand, demandIndex) => (
                    <li key={demandIndex} className="flex flex-wrap items-center gap-2">
                      <input
                        className="input-search min-w-0 flex-1"
                        value={demand.title}
                        placeholder="Demanda (ex.: Reels 1)"
                        aria-label="Demanda"
                        onChange={(event) => setDemand(index, demandIndex, { title: event.target.value })}
                      />
                      <label className="flex shrink-0 items-center gap-1.5 text-xs text-charcoal/60">
                        Prazo
                        <input
                          type="number"
                          min={0}
                          className="input-search w-20 !px-2"
                          placeholder="—"
                          aria-label="Dias após o início"
                          value={demand.offsetDays ?? ""}
                          onChange={(event) =>
                            setDemand(index, demandIndex, { offsetDays: event.target.value === "" ? null : Math.max(0, Number(event.target.value) || 0) })
                          }
                        />
                        dias
                      </label>
                      <button
                        type="button"
                        className="btn-ghost !h-8 !w-8 hover:!text-burgundy"
                        aria-label="Remover demanda"
                        onClick={() => set(index, { demands: phase.demands.filter((_, position) => position !== demandIndex) })}
                      >
                        <HiOutlineXMark className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="text-xs font-semibold text-tan hover:underline"
                  onClick={() => set(index, { demands: [...phase.demands, { title: "", offsetDays: null }] })}
                >
                  + Adicionar demanda
                </button>
                <p className="text-[11px] text-charcoal/50">Prazo em dias após o início do cartão (vazio = sem prazo).</p>
              </div>
            ) : null}
          </div>
        );
      })}
      <button
        type="button"
        className="btn-secondary !py-1.5"
        onClick={() => {
          onChange([...phases, { name: "", weight: 1, demands: [] }]);
          setOpen(phases.length);
        }}
      >
        <HiOutlinePlus className="h-4 w-4" /> Adicionar etapa
      </button>
    </div>
  );
}
