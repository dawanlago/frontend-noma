import { HiOutlineStar, HiStar } from "react-icons/hi2";

interface ComplexityStarsProps {
  value?: number;
  onChange?: (value: number) => void;
  size?: "xs" | "sm" | "md";
  /** Nome lido pelo leitor de tela ("Complexidade", "Dificuldade"...). */
  label?: string;
}

/** Complexidade de 1 a 5 estrelas (0 = não informada). Clicar na estrela marcada zera. */
export default function ComplexityStars({ value = 0, onChange, size = "sm", label = "Complexidade" }: ComplexityStarsProps) {
  const icon = size === "xs" ? "h-3 w-3" : size === "sm" ? "h-3.5 w-3.5" : "h-5 w-5";
  if (!onChange) {
    if (!value) return null;
    return (
      <span className="inline-flex items-center gap-px" role="img" aria-label={`${label}: ${value} de 5`} title={`${label}: ${value} de 5`}>
        {[1, 2, 3, 4, 5].map((star) => {
          const Icon = star <= value ? HiStar : HiOutlineStar;
          return <Icon key={star} aria-hidden className={`${icon} ${star <= value ? "text-gold" : "text-charcoal/20"}`} />;
        })}
      </span>
    );
  }
  return (
    <div className="inline-flex items-center gap-0.5" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= value;
        const Icon = filled ? HiStar : HiOutlineStar;
        return (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={star === value}
            aria-label={`${star} estrela${star > 1 ? "s" : ""}`}
            className="rounded p-0.5 transition hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40"
            onClick={(event) => {
              event.stopPropagation();
              onChange(star === value ? 0 : star);
            }}
          >
            <Icon className={`${icon} ${filled ? "text-gold" : "text-charcoal/25"}`} />
          </button>
        );
      })}
    </div>
  );
}
