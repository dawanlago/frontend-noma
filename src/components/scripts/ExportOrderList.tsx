import { useState } from "react";
import { HiOutlineArrowDown, HiOutlineArrowUp, HiOutlineBars3 } from "react-icons/hi2";

export interface ExportOrderItem {
  id: string;
  title: string;
  /** Cliente · projeto (linha menor). */
  info?: string;
  /** Não carregou: aparece riscado e fica de fora do arquivo. */
  failed?: boolean;
}

interface ExportOrderListProps {
  items: ExportOrderItem[];
  onChange: (ids: string[]) => void;
}

function move<T>(list: T[], from: number, to: number) {
  if (from === to || to < 0 || to >= list.length) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * Ordem dos roteiros na exportação: arrastar (computador) ou subir/descer (qualquer tela, inclusive teclado).
 * O número à esquerda é a posição no PDF/Word e o prefixo dos arquivos separados.
 */
export default function ExportOrderList({ items, onChange }: ExportOrderListProps) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const ids = items.map((item) => item.id);

  function drop(index: number) {
    if (dragId === null) return;
    const from = ids.indexOf(dragId);
    if (from >= 0) onChange(move(ids, from, from < index ? index - 1 : index));
    setDragId(null);
    setOverIndex(null);
  }

  return (
    <ol className="space-y-1.5" onDragLeave={(event) => event.currentTarget === event.target && setOverIndex(null)}>
      {items.map((item, index) => (
        <li
          key={item.id}
          draggable
          onDragStart={(event) => {
            setDragId(item.id);
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", item.id);
          }}
          onDragEnd={() => {
            setDragId(null);
            setOverIndex(null);
          }}
          onDragOver={(event) => {
            if (dragId === null) return;
            event.preventDefault();
            const rect = event.currentTarget.getBoundingClientRect();
            setOverIndex(event.clientY < rect.top + rect.height / 2 ? index : index + 1);
          }}
          onDrop={(event) => {
            event.preventDefault();
            drop(overIndex ?? index);
          }}
          className={`relative flex items-center gap-2 rounded-xl border bg-surface px-2 py-2 transition ${
            dragId === item.id ? "border-tan/60 opacity-50" : "border-charcoal/10"
          } ${overIndex === index && dragId !== item.id ? "before:absolute before:-top-1 before:left-2 before:right-2 before:h-0.5 before:rounded before:bg-tan" : ""} ${
            overIndex === index + 1 && index === items.length - 1 && dragId !== item.id
              ? "after:absolute after:-bottom-1 after:left-2 after:right-2 after:h-0.5 after:rounded after:bg-tan"
              : ""
          }`}
        >
          <HiOutlineBars3 className="hidden h-4 w-4 shrink-0 cursor-grab text-charcoal/35 sm:block" aria-hidden />
          <span className="w-6 shrink-0 text-center text-xs font-bold tabular-nums text-tan">{index + 1}</span>
          <div className="min-w-0 flex-1">
            <p className={`truncate text-[13px] font-medium ${item.failed ? "text-charcoal/40 line-through" : "text-charcoal"}`} title={item.title}>
              {item.title}
            </p>
            {item.failed ? (
              <p className="truncate text-[11px] text-burgundy">Não carregou — fica de fora</p>
            ) : item.info ? (
              <p className="truncate text-[11px] text-charcoal/50">{item.info}</p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              className="btn-ghost !h-7 !w-7"
              aria-label={`Subir ${item.title}`}
              disabled={index === 0}
              onClick={() => onChange(move(ids, index, index - 1))}
            >
              <HiOutlineArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className="btn-ghost !h-7 !w-7"
              aria-label={`Descer ${item.title}`}
              disabled={index === items.length - 1}
              onClick={() => onChange(move(ids, index, index + 1))}
            >
              <HiOutlineArrowDown className="h-3.5 w-3.5" />
            </button>
          </div>
        </li>
      ))}
    </ol>
  );
}
