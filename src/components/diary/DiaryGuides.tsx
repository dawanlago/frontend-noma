import { useState } from "react";
import Link from "next/link";
import { apiError } from "@/lib/errors";
import type { DiaryGuide } from "@/lib/diary";
import { resources } from "@/lib/resources";

/** Guias fixados nos espaços com etapas para esta pessoa. */
export default function DiaryGuides({ guides, reload }: { guides: DiaryGuide[]; reload: () => Promise<void> }) {
  const [open, setOpen] = useState("");
  const [error, setError] = useState("");
  if (!guides.length) return null;

  async function toggle(guide: DiaryGuide, index: number) {
    setError("");
    try {
      await resources.notes.update(guide._id, { checklist: guide.checklist.map((item, i) => (i === index ? { ...item, done: !item.done } : item)) });
      await reload();
    } catch (err) {
      setError(apiError(err, "Não foi possível marcar a etapa."));
    }
  }

  return (
    <section className="mb-3" aria-label="Guias fixados">
      <div className="flex flex-wrap gap-2">
        {guides.map((guide) => (
          <button key={guide._id} type="button" aria-expanded={open === guide._id} className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition ${open === guide._id ? "bg-tan text-on-accent" : "bg-tan/10 text-charcoal hover:bg-tan/20"}`} onClick={() => setOpen(open === guide._id ? "" : guide._id)}>
            {guide.title}
            {guide.checklist.length ? ` · ${guide.checklist.filter((item) => item.done).length} de ${guide.checklist.length}` : ""}
          </button>
        ))}
      </div>
      {guides
        .filter((guide) => guide._id === open)
        .map((guide) => (
          <div key={guide._id} className="mt-2 rounded-2xl bg-charcoal/[0.04] p-4">
            {guide.checklist.map((item, index) => (
              <label key={item._id || index} className="flex items-center gap-2.5 py-1 text-[13.5px] text-charcoal">
                <input type="checkbox" className="h-4 w-4 accent-tan" checked={item.done} onChange={() => void toggle(guide, index)} />
                <span className={item.done ? "text-charcoal/45 line-through" : ""}>{item.text}</span>
              </label>
            ))}
            {error ? <p className="mt-1 text-[12.5px] text-burgundy">{error}</p> : null}
            <Link href={`/anotacoes?pagina=${guide._id}`} className="mt-1 inline-block text-[12.5px] font-semibold text-tan hover:underline">
              Abrir o guia
            </Link>
          </div>
        ))}
    </section>
  );
}
