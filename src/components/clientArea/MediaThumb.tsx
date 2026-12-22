import { useEffect, useState } from "react";
import { HiOutlineDocumentText, HiOutlinePaperClip, HiOutlinePhoto, HiOutlineVideoCamera, HiPlay } from "react-icons/hi2";
import { coverGradient } from "@/lib/boards";

export type MediaKind = "video" | "imagem" | "material" | "roteiro";

const KINDS: Record<MediaKind, { label: string; icon: typeof HiPlay }> = {
  video: { label: "Vídeo", icon: HiOutlineVideoCamera },
  imagem: { label: "Imagem", icon: HiOutlinePhoto },
  material: { label: "Material", icon: HiOutlinePaperClip },
  roteiro: { label: "Roteiro", icon: HiOutlineDocumentText },
};

/** Miniatura de um material: a imagem (se houver) ou um fundo próprio, com o tipo no canto e o play nos vídeos. */
export default function MediaThumb({ id, kind, src = "", className = "" }: { id: string; kind: MediaKind; src?: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const { label, icon: Icon } = KINDS[kind];
  const image = Boolean(src) && !failed;
  return (
    <span className={`relative block aspect-video w-full overflow-hidden bg-charcoal/[0.06] ${className}`} style={image ? undefined : { backgroundImage: coverGradient(id) }}>
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" onError={() => setFailed(true)} />
      ) : null}
      <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-[11px] font-semibold text-white">
        <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
      </span>
      {kind === "video" ? (
        <span className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white transition group-hover:bg-tan group-hover:text-on-accent" aria-hidden>
          <HiPlay className="ml-0.5 h-5 w-5" />
        </span>
      ) : null}
    </span>
  );
}
