import { EMPTY_LABEL, type BriefingSummary } from "@/lib/briefing/format";

/** Visualização ao vivo do briefing, organizada por blocos. */
export default function BriefingPreview({ summary, color }: { summary: BriefingSummary; color: string }) {
  const percent = summary.total ? Math.round((summary.filled / summary.total) * 100) : 0;

  return (
    <div className="card overflow-hidden">
      <div className="border-b border-charcoal/[0.08] bg-beige/60 px-6 py-5" style={{ borderTop: `4px solid ${color}` }}>
        <p className="eyebrow" style={{ color }}>
          Briefing de produção
        </p>
        <h3 className="mt-1.5 truncate text-lg font-semibold leading-snug text-charcoal">{summary.title}</h3>
        <span className="chip mt-2.5 bg-tan/10 text-tan">{summary.typeLabel}</span>
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-charcoal/60">Campos preenchidos</span>
            <span className="font-semibold text-charcoal">
              {summary.filled} / {summary.total}
            </span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-charcoal/[0.08]"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={summary.total}
            aria-valuenow={summary.filled}
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${percent === 100 ? "bg-sage" : "bg-tan"}`}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
      </div>
      <div className="max-h-[calc(100vh-19rem)] min-h-[320px] space-y-9 overflow-y-auto px-6 py-7">
        {summary.blocks.map((block) => (
          <section key={block.title}>
            <h4 className="mb-4 flex items-center gap-2 border-b border-charcoal/[0.07] pb-2.5 text-[13px] font-semibold text-charcoal">
              <span className="h-2 w-2 shrink-0 rounded-[3px]" style={{ background: color }} aria-hidden />
              {block.title}
            </h4>
            {/* Estilo documento (Notion): rótulo pequeno em cima, valor embaixo, com respiro entre os itens. */}
            <dl className="space-y-4">
              {block.items.map((entry) => (
                <div key={entry.label}>
                  <dt className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-charcoal/45">{entry.label}</dt>
                  <dd
                    className={`mt-1 whitespace-pre-line break-words text-[13.5px] leading-6 ${entry.value ? "text-charcoal" : "italic text-charcoal/35"}`}
                  >
                    {entry.value || EMPTY_LABEL}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>
  );
}
