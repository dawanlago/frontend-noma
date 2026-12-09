import { HiOutlineArrowsUpDown } from "react-icons/hi2";
import Select from "@/components/ui/Select";
import { CARD_SORTS, type CardSort } from "@/lib/projectBoard";

/** "Ordenar por": padrão, data de criação, prazo de entrega ou ordem alfabética. */
export default function CardSortSelect({ value, onChange, className = "" }: { value: CardSort; onChange: (sort: CardSort) => void; className?: string }) {
  return (
    <div className={`flex min-w-0 items-center gap-2 ${className}`}>
      <span className="flex shrink-0 items-center gap-1 text-[12px] text-charcoal/55">
        <HiOutlineArrowsUpDown className="h-3.5 w-3.5" aria-hidden /> Ordenar por
      </span>
      <div className="w-44 min-w-0" aria-label="Ordenar por">
        <Select value={value} onChange={(next) => onChange(next as CardSort)} options={CARD_SORTS} />
      </div>
    </div>
  );
}
