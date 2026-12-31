import { useEffect, useRef, useState } from "react";
import { mentions, type MentionTarget } from "@/lib/whiteboard/api";

/** Busca de nota ou quadro para mencionar (o tipo aparece à direita). */
export default function RefPicker({ onPick, onClose, exclude = [] }: { onPick: (target: MentionTarget) => void; onClose: () => void; exclude?: string[] }) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<MentionTarget[] | null>(null);
  const [active, setActive] = useState(0);
  const request = useRef(0);

  useEffect(() => {
    const id = ++request.current;
    const timer = window.setTimeout(() => {
      mentions
        .search(query)
        .then((list) => {
          if (id !== request.current) return;
          setItems(list);
          setActive(0);
        })
        .catch(() => id === request.current && setItems([]));
    }, query ? 180 : 0);
    return () => window.clearTimeout(timer);
  }, [query]);

  const visible = (items || []).filter((item) => !exclude.includes(item.id));

  return (
    <div className="w-[min(300px,80vw)] rounded-2xl border border-charcoal/10 bg-surface p-2 shadow-soft" role="dialog" aria-label="Mencionar nota ou quadro">
      <input
        className="input-search !py-1.5 text-[13px]"
        autoFocus
        value={query}
        placeholder="Buscar nota ou quadro"
        aria-label="Buscar nota ou quadro"
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") onClose();
          else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setActive((current) => Math.max(0, Math.min(visible.length - 1, current + (event.key === "ArrowDown" ? 1 : -1))));
          } else if (event.key === "Enter" && visible[active]) {
            event.preventDefault();
            onPick(visible[active]);
          }
        }}
      />
      <ul className="noma-scroll mt-1.5 max-h-56 overflow-y-auto">
        {items === null ? (
          <li className="skeleton h-8" />
        ) : visible.length ? (
          visible.map((item, index) => (
            <li key={item.id}>
              <button
                type="button"
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-charcoal ${index === active ? "bg-charcoal/[0.08]" : ""}`}
                onMouseEnter={() => setActive(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onPick(item)}
              >
                <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
                <span className="shrink-0 text-[11.5px] text-charcoal/45">{item.type === "note" ? "Nota" : "Quadro"}</span>
              </button>
            </li>
          ))
        ) : (
          <li className="px-2.5 py-2 text-[12.5px] text-charcoal/50">Nada encontrado.</li>
        )}
      </ul>
    </div>
  );
}
