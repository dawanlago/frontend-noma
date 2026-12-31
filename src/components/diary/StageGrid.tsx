import type { ReactNode } from "react";

/* Grade do histórico: uma linha por entrega (ou negociação), uma coluna por etapa. */

export interface GridCell {
  text: string;
  tone: "done" | "current" | "late" | "lost" | "empty";
}
export interface GridRow {
  id: string;
  title: string;
  subtitle: string;
  columns: string[];
  cells: GridCell[];
  due: string;
  dueTone: "late" | "today" | "done" | "plain";
}

const CELL: Record<GridCell["tone"], string> = {
  done: "bg-sage/25 text-charcoal/75",
  current: "bg-tan text-on-accent",
  late: "bg-burgundy text-white",
  lost: "bg-charcoal/25 text-charcoal",
  empty: "bg-charcoal/[0.05] text-transparent",
};
const DUE: Record<GridRow["dueTone"], string> = { late: "text-burgundy", today: "text-tan", done: "text-sage", plain: "text-charcoal/65" };

export default function StageGrid({ title, rows, selectedId, onSelect }: { title: ReactNode; rows: GridRow[]; selectedId: string; onSelect: (id: string) => void }) {
  if (!rows.length) return null;
  // Entregas com as mesmas etapas dividem o cabeçalho.
  const groups = new Map<string, GridRow[]>();
  for (const row of rows) {
    const key = row.columns.join("\u0000");
    groups.set(key, [...(groups.get(key) || []), row]);
  }
  return (
    <section className="rounded-3xl bg-charcoal/[0.04] p-3 sm:p-4">
      <h2 className="label-caps !text-tan">{title}</h2>
      <div className="overflow-x-auto">
        {[...groups.values()].map((list) => (
          <div key={list[0].id} className="mt-2" style={{ minWidth: 250 + list[0].columns.length * 84 }}>
            <div className="flex items-end gap-1 px-2 pb-1 text-[11px] font-medium text-charcoal/50">
              <span className="w-[150px] shrink-0" />
              {list[0].columns.map((name, index) => (
                <span key={index} className="min-w-0 flex-1 truncate text-center" title={name}>
                  {name}
                </span>
              ))}
              {list[0].columns.length ? null : <span className="flex-1" />}
              <span className="w-[72px] shrink-0 text-right">Prazo</span>
            </div>
            {list.map((row) => (
              <button key={row.id} type="button" aria-pressed={row.id === selectedId} className={`flex w-full items-center gap-1 rounded-2xl px-2 py-2.5 text-left transition ${row.id === selectedId ? "bg-tan/15" : "hover:bg-charcoal/[0.04]"}`} onClick={() => onSelect(row.id)}>
                <span className="w-[150px] shrink-0 pr-2">
                  <span className="block truncate text-[13.5px] font-semibold text-charcoal">{row.title}</span>
                  <span className="block truncate text-[11.5px] text-charcoal/50">{row.subtitle}</span>
                </span>
                {row.cells.map((cell, index) => (
                  <span key={index} title={`${row.columns[index]}${cell.text ? `: ${cell.text}` : ""}`} className={`flex h-8 min-w-0 flex-1 items-center justify-center rounded-full px-1 text-[11.5px] font-medium tabular-nums ${CELL[cell.tone]}`}>
                    <span className="truncate">{cell.text}</span>
                  </span>
                ))}
                {row.cells.length ? null : <span className="flex-1 text-[12px] text-charcoal/40">Sem etapas</span>}
                <span className={`w-[72px] shrink-0 text-right text-[12px] font-medium ${DUE[row.dueTone]}`}>{row.due}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

export interface DetailEvent {
  key: string;
  when: string;
  title: string;
  text?: string;
}

/** Painel do item escolhido: etapa atual, dia a dia e o atalho para abrir. */
export function HistoryDetail({ title, subtitle, stage, tone, events, all, onToggleAll, action }: { title: string; subtitle: string; stage?: { kicker: string; name: string; hint: string }; tone: "late" | "current" | "done"; events: DetailEvent[]; all: boolean; onToggleAll: () => void; action: ReactNode }) {
  const shown = all ? events : events.slice(0, 5);
  return (
    <>
      <h2 className="text-[18px] font-semibold leading-snug text-charcoal">{title}</h2>
      <p className="mt-0.5 text-[12.5px] text-charcoal/55">{subtitle}</p>
      {stage ? (
        <div className={`mt-4 rounded-2xl px-3.5 py-3 ${tone === "late" ? "bg-burgundy/15" : tone === "done" ? "bg-sage/20" : "bg-tan/15"}`}>
          <p className={`label-caps ${tone === "late" ? "!text-burgundy" : tone === "current" ? "!text-tan" : ""}`}>{stage.kicker}</p>
          <p className="mt-0.5 text-[15px] font-semibold text-charcoal">{stage.name}</p>
          {stage.hint ? <p className="text-[12px] text-charcoal/60">{stage.hint}</p> : null}
        </div>
      ) : null}
      <p className="label-caps mb-2 mt-5">Dia a dia</p>
      <ol className="space-y-3">
        {shown.map((event, index) => (
          <li key={event.key} className="flex gap-3">
            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${index ? "bg-charcoal/30" : "bg-tan"}`} />
            <span className="min-w-0">
              <span className="block text-[11.5px] text-charcoal/50">{event.when}</span>
              <span className="block break-words text-[13px] font-semibold text-charcoal">{event.title}</span>
              {event.text ? <span className="block whitespace-pre-wrap break-words text-[12px] text-charcoal/60">{event.text}</span> : null}
            </span>
          </li>
        ))}
        {events.length ? null : <li className="text-[12.5px] text-charcoal/45">Nenhuma atualização ainda.</li>}
      </ol>
      {events.length > 5 ? (
        <button type="button" className="mt-4 w-full text-center text-[12.5px] font-medium text-charcoal/65 hover:text-charcoal" onClick={onToggleAll}>
          {all ? "Mostrar menos" : "Ver todas as atualizações"}
        </button>
      ) : null}
      <div className="mt-4">{action}</div>
    </>
  );
}
