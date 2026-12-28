import type { ReactNode } from "react";
import { HiOutlineClock, HiOutlineEye, HiOutlineFilm } from "react-icons/hi2";
import type { ScriptPreview } from "@/lib/scripts/api";

const EMPTY: ScriptPreview = { cover: "", format: "", scenes: 0, seconds: 0, opening: [] };

export function durationText(seconds: number) {
  if (!seconds) return "";
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Miniatura do roteiro: a primeira foto de referência ou, sem foto, a página com as primeiras cenas. */
export function ScriptThumb({ preview = EMPTY, title }: { preview?: ScriptPreview; title: string }) {
  const first = preview.opening[0];
  if (preview.cover) {
    return (
      <span className="relative block aspect-[4/3] w-full overflow-hidden bg-charcoal/[0.06]" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={preview.cover} alt="" loading="lazy" className="h-full w-full object-cover" />
        {first ? (
          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-4 pb-3 pt-10 text-left">
            <span className="line-clamp-2 text-[12px] leading-snug text-white">{first.audio || first.description}</span>
          </span>
        ) : null}
      </span>
    );
  }
  return (
    <span className="relative block aspect-[4/3] w-full overflow-hidden bg-charcoal/[0.05] px-5 pt-4 text-left" aria-hidden>
      {/* Folha do roteiro: sempre clara, como sai na impressão. */}
      <span className="block h-full rounded-t-md bg-[#FBFAF7] px-4 pt-3.5 text-[#1C1A17] shadow-[0_2px_14px_rgba(0,0,0,.16)]">
        <span className="block truncate text-[11.5px] font-bold">{title}</span>
        <span className="mt-1 block h-px bg-[#1C1A17]/15" />
        {preview.opening.length ? (
          preview.opening.map((scene) => (
            <span key={scene.n} className="mt-2 block">
              <span className="block text-[8.5px] font-bold uppercase tracking-[.1em] text-[#1C1A17]/50">Cena {scene.n}</span>
              {scene.description ? <span className="line-clamp-2 text-[10.5px] leading-snug text-[#1C1A17]/80">{scene.description}</span> : null}
              {scene.audio ? <span className="line-clamp-2 text-[10.5px] font-semibold leading-snug">“{scene.audio}”</span> : null}
            </span>
          ))
        ) : (
          <span className="mt-3 block text-[11px] text-[#1C1A17]/50">Roteiro em branco</span>
        )}
      </span>
    </span>
  );
}

/** Cartão da galeria de roteiros. Clicar abre a prévia. */
export default function ScriptCard({
  title,
  preview = EMPTY,
  selected,
  onToggle,
  onPreview,
  meta,
  badges,
  menu,
  footer,
}: {
  title: string;
  preview?: ScriptPreview;
  selected: boolean;
  onToggle: () => void;
  onPreview: () => void;
  meta?: ReactNode;
  badges?: ReactNode;
  menu?: ReactNode;
  footer?: ReactNode;
}) {
  const duration = durationText(preview.seconds);
  return (
    <li className={`card group relative flex min-w-0 flex-col overflow-hidden transition ${selected ? "!border-tan" : "hover:border-charcoal/[0.16]"}`}>
      <button
        type="button"
        className="relative block w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-tan"
        onClick={onPreview}
        aria-label={`Ver prévia de ${title}`}
      >
        <ScriptThumb preview={preview} title={title} />
        <span className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition group-hover:bg-black/25 group-hover:opacity-100" aria-hidden>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-[#1C1A17] shadow">
            <HiOutlineEye className="h-4 w-4" /> Ver prévia
          </span>
        </span>
      </button>
      <label
        className={`absolute left-3 top-3 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-white/95 shadow transition focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100 ${selected ? "opacity-100" : "opacity-0"}`}
      >
        <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--c-tan))]" checked={selected} onChange={onToggle} aria-label={`Selecionar ${title}`} />
      </label>
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <div className="flex min-w-0 items-start gap-2">
          <button type="button" className="min-w-0 flex-1 text-left" onClick={onPreview} title={title}>
            <span className="line-clamp-2 break-words text-[14px] font-semibold leading-snug text-charcoal">{title}</span>
          </button>
          {menu ? <span className="-mr-1.5 -mt-1.5">{menu}</span> : null}
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-charcoal/60">
          <span className="inline-flex items-center gap-1">
            <HiOutlineFilm className="h-3.5 w-3.5" /> {preview.scenes} {preview.scenes === 1 ? "cena" : "cenas"}
          </span>
          {duration ? (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <HiOutlineClock className="h-3.5 w-3.5" /> {duration}
            </span>
          ) : null}
          {preview.format ? <span className="min-w-0 truncate">{preview.format}</span> : null}
        </p>
        {badges ? <div className="mt-2 flex flex-wrap gap-1.5 empty:hidden">{badges}</div> : null}
        {meta ? <p className="mt-2 text-xs text-charcoal/50">{meta}</p> : null}
        {footer ? <div className="mt-auto flex flex-wrap gap-2 pt-3">{footer}</div> : null}
      </div>
    </li>
  );
}
