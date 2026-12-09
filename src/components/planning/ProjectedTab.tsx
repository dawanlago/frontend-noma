import { useState } from "react";
import MonthGrid, { ROW_ORIGIN } from "./MonthGrid";
import type { TabProps } from "./types";
import { Pills } from "./ui";

/** Projetado: espelho mês a mês da Projeção no cenário ativo. Somente leitura. */
export default function ProjectedTab({ results, year, goTo }: TabProps) {
  const [quarters, setQuarters] = useState(false);
  const now = new Date();
  const currentMonth = now.getFullYear() === year ? now.getMonth() : -1;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] text-charcoal/55">Somente leitura: tudo vem da Projeção. Toque num valor para ver de onde vem.</p>
        <Pills
          label="Período"
          size="sm"
          value={quarters ? "q" : "m"}
          onChange={(value) => setQuarters(value === "q")}
          options={[
            { value: "m", label: "Meses" },
            { value: "q", label: "Ver em trimestres" },
          ]}
        />
      </div>
      <MonthGrid
        label="Projetado mês a mês"
        rows={results.projection.months}
        yearRow={results.projection.year}
        quarters={quarters}
        currentMonth={currentMonth}
        launched={results.launched}
        onOrigin={(key) => goTo("projecao", ROW_ORIGIN[key]?.anchor)}
      />
    </div>
  );
}
