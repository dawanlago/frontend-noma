import { HiOutlineArrowDown, HiOutlineArrowUp, HiOutlinePlus, HiOutlineTrash } from "react-icons/hi2";
import type { ProjectPhase } from "@/lib/projects";

interface PhasesEditorProps {
  phases: ProjectPhase[];
  onChange: (phases: ProjectPhase[]) => void;
}

/** Lista ordenada de etapas com nome e peso (o peso define quanto a etapa conta no % do projeto). */
export default function PhasesEditor({ phases, onChange }: PhasesEditorProps) {
  const totalWeight = phases.reduce((sum, phase) => sum + (Number(phase.weight) || 0), 0);

  function set(index: number, patch: Partial<ProjectPhase>) {
    onChange(phases.map((phase, position) => (position === index ? { ...phase, ...patch } : phase)));
  }

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= phases.length) return;
    const next = [...phases];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  return (
    <div className="space-y-2">
      {phases.map((phase, index) => (
        <div key={phase._id || `new-${index}`} className="card-muted flex items-center gap-2 p-2">
          <span className="w-5 shrink-0 text-center text-xs font-semibold text-charcoal/40">{index + 1}</span>
          <input
            className="input-search min-w-0 flex-1"
            value={phase.name}
            placeholder="Nome da etapa"
            aria-label="Nome da etapa"
            onChange={(event) => set(index, { name: event.target.value })}
          />
          <label className="flex shrink-0 items-center gap-1 text-xs text-charcoal/55">
            Peso
            <input
              type="number"
              min={0}
              max={1000}
              className="input-search w-16 !px-2"
              value={phase.weight}
              onChange={(event) => set(index, { weight: Math.max(0, Number(event.target.value) || 0) })}
            />
          </label>
          <span className="hidden w-10 shrink-0 text-right text-xs text-charcoal/45 sm:block">
            {totalWeight ? `${Math.round(((Number(phase.weight) || 0) / totalWeight) * 100)}%` : "—"}
          </span>
          <div className="flex shrink-0">
            <button type="button" className="btn-ghost !h-8 !w-8" aria-label="Subir" onClick={() => move(index, -1)} disabled={index === 0}>
              <HiOutlineArrowUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              className="btn-ghost !h-8 !w-8"
              aria-label="Descer"
              onClick={() => move(index, 1)}
              disabled={index === phases.length - 1}
            >
              <HiOutlineArrowDown className="h-4 w-4" />
            </button>
            <button
              type="button"
              className="btn-ghost !h-8 !w-8 hover:!text-burgundy"
              aria-label="Remover etapa"
              onClick={() => onChange(phases.filter((_, position) => position !== index))}
            >
              <HiOutlineTrash className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        className="btn-secondary !py-1.5"
        onClick={() => onChange([...phases, { name: "", weight: 1, manualProgress: 0 }])}
      >
        <HiOutlinePlus className="h-4 w-4" /> Adicionar etapa
      </button>
      <p className="text-xs text-charcoal/50">
        O % do projeto é a média das etapas ponderada pelo peso. Etapa sem demandas usa o % informado nela.
      </p>
    </div>
  );
}
