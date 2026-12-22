import type { CSSProperties, ReactNode } from "react";
import type { ProposalCardPreview } from "@/types";

type Look = { bg: string; ink: string; muted: string };

/** Cores da capa de cada layout, iguais às da proposta (o destaque é a cor escolhida). */
function lookOf(template: string, color: string): Look {
  if (template === "light") return { bg: "#FFFFFF", ink: "#161616", muted: "rgba(22,22,22,.55)" };
  if (template === "editorial") return { bg: "#F4F0E8", ink: "#1C1A17", muted: "rgba(28,26,23,.55)" };
  if (template === "studio") return { bg: "#ECEEF0", ink: "#15181B", muted: "rgba(21,24,27,.55)" };
  if (template === "bold") {
    const hex = color.length === 4 ? color.slice(1).split("").map((c) => c + c).join("") : color.slice(1, 7);
    const [r, g, b] = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16) || 0);
    const light = (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
    return light ? { bg: color, ink: "#111111", muted: "rgba(17,17,17,.66)" } : { bg: color, ink: "#FFFFFF", muted: "rgba(255,255,255,.76)" };
  }
  return { bg: "#101010", ink: "#FFFFFF", muted: "rgba(255,255,255,.6)" };
}

/** Miniatura da capa, desenhada com o layout e a cor da proposta (sem baixar as imagens dela). */
export function ProposalThumb({ preview }: { preview: Pick<ProposalCardPreview, "template" | "color" | "client" | "heading" | "company"> }) {
  const look = lookOf(preview.template, preview.color);
  const accent = preview.template === "bold" ? look.ink : preview.color;
  const serif = preview.template === "editorial";
  return (
    <span className="relative flex aspect-[16/10] w-full flex-col justify-between overflow-hidden p-4 text-left" style={{ background: look.bg, color: look.ink } as CSSProperties} aria-hidden>
      {preview.template === "studio" ? (
        <span className="absolute inset-0 opacity-[.09]" style={{ backgroundImage: "linear-gradient(currentColor 1px,transparent 1px),linear-gradient(90deg,currentColor 1px,transparent 1px)", backgroundSize: "26px 26px" }} />
      ) : null}
      <span className="relative flex items-center justify-between gap-2 text-[9.5px] font-semibold uppercase tracking-[.12em]" style={{ color: look.muted }}>
        <span className="truncate">{preview.company || "Proposta"}</span>
        <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent }} />
      </span>
      <span className="relative block min-w-0">
        <span className="mb-2 block h-[3px] w-8 rounded-full" style={{ background: accent }} />
        <span className={`line-clamp-2 text-[17px] leading-[1.15] ${serif ? "font-normal" : "font-bold tracking-tight"}`} style={serif ? { fontFamily: "Georgia, serif" } : undefined}>
          {preview.heading}
        </span>
        {preview.client ? (
          <span className="mt-1 block truncate text-[11px]" style={{ color: look.muted }}>
            para {preview.client}
          </span>
        ) : null}
      </span>
    </span>
  );
}

/** Cartão da grade: capa, nome, informações e ações. */
export default function ProposalCard({
  preview,
  title,
  meta,
  badges,
  menu,
  footer,
  onOpen,
  openLabel,
  disabled,
}: {
  preview: Pick<ProposalCardPreview, "template" | "color" | "client" | "heading" | "company">;
  title: string;
  meta?: ReactNode;
  badges?: ReactNode;
  menu?: ReactNode;
  footer?: ReactNode;
  onOpen: () => void;
  openLabel: string;
  disabled?: boolean;
}) {
  return (
    <li className="card group flex min-w-0 flex-col overflow-hidden transition hover:border-charcoal/[0.16]">
      <button type="button" className="block w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-tan" disabled={disabled} onClick={onOpen} aria-label={openLabel}>
        <ProposalThumb preview={preview} />
      </button>
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <div className="flex min-w-0 items-start gap-2">
          <button type="button" className="min-w-0 flex-1 text-left" disabled={disabled} onClick={onOpen}>
            <span className="block truncate text-[14px] font-semibold text-charcoal">{title}</span>
          </button>
          {menu ? <span className="-mr-1.5 -mt-1.5">{menu}</span> : null}
        </div>
        {meta ? <div className="mt-0.5 text-xs leading-[1.15rem] text-charcoal/55">{meta}</div> : null}
        {badges ? <div className="mt-2 flex flex-wrap gap-1.5 empty:hidden">{badges}</div> : null}
        {footer ? <div className="mt-auto pt-3">{footer}</div> : null}
      </div>
    </li>
  );
}
