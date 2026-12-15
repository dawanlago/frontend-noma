import { useEffect, useState } from "react";
import ArticleOutlined from "@mui/icons-material/ArticleOutlined";
import GraphicEqOutlined from "@mui/icons-material/GraphicEqOutlined";
import ImageOutlined from "@mui/icons-material/ImageOutlined";
import LanguageOutlined from "@mui/icons-material/LanguageOutlined";
import PlayCircleOutlined from "@mui/icons-material/PlayCircleOutlined";
import type { ReferenceType } from "@/lib/baseLibrary";

const ICONS: Record<ReferenceType, typeof ImageOutlined> = {
  video: PlayCircleOutlined,
  image: ImageOutlined,
  script: ArticleOutlined,
  audio: GraphicEqOutlined,
  site: LanguageOutlined,
};

interface ReferenceThumbProps {
  /** Imagem enviada ou miniatura do link (a primeira que existir). */
  src: string;
  type: ReferenceType;
  className?: string;
  iconSize?: number;
}

/** Miniatura da referência; sem imagem (ou se ela falhar, ex.: Drive privado) mostra o ícone do tipo. */
export default function ReferenceThumb({ src, type, className = "", iconSize = 32 }: ReferenceThumbProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const Icon = ICONS[type] || LanguageOutlined;
  return (
    <div className={`relative flex items-center justify-center overflow-hidden bg-beige text-tan ${className}`}>
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <Icon sx={{ fontSize: iconSize, opacity: 0.7 }} />
      )}
    </div>
  );
}
