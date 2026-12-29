import { useEffect, useState } from "react";
import type { PortalLook } from "@/lib/clientArea";

/** A logo tem fundo transparente? (só assim dá para pintar de branco ou preto sem virar um bloco). */
function hasTransparency(src: string): Promise<boolean> {
  if (/\.jpe?g(\?|$)/i.test(src)) return Promise.resolve(false);
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onerror = () => resolve(false);
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 24;
        canvas.height = 24;
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0, 24, 24);
        const { data } = context.getImageData(0, 0, 24, 24);
        let clear = 0;
        for (let index = 3; index < data.length; index += 4) if (data[index] < 40) clear += 1;
        resolve(clear > 40);
      } catch {
        resolve(false);
      }
    };
    image.src = src;
  });
}

/** Logo do portal na versão escolhida; "automática" fica branca no tema escuro. */
export default function PortalLogo({ look, brand, className = "h-7 max-w-[150px]" }: { look: PortalLook; brand: { name: string; logo: string }; className?: string }) {
  const src = look.logo === "propria" ? look.logoUrl || brand.logo : brand.logo;
  const [clear, setClear] = useState(false);
  useEffect(() => {
    let alive = true;
    setClear(false);
    if (src) void hasTransparency(src).then((value) => alive && setClear(value));
    return () => {
      alive = false;
    };
  }, [src]);

  if (look.logo === "nenhuma") return null;
  if (!src) return brand.name ? <span className="text-[13px] font-semibold text-charcoal/80">{brand.name}</span> : null;
  const white = clear && (look.logo === "branca" || (look.logo === "auto" && look.theme === "escuro"));
  const filter = white ? "brightness(0) invert(1)" : clear && look.logo === "preta" ? "brightness(0)" : undefined;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={brand.name || "Logo"} className={`object-contain ${className}`} style={{ filter }} />;
}
