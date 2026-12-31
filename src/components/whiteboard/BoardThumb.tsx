import { memo } from "react";
import { boundsOf, linkGeometry } from "@/lib/whiteboard/geometry";
import { hiddenIds } from "@/lib/whiteboard/ops";
import { cornerRadius, inkFor, LINK_COLOR, type BoardData } from "@/lib/whiteboard/types";

/** Miniatura do quadro (galeria e modelos). */
function BoardThumb({ board, className = "" }: { board: Pick<BoardData, "items" | "links">; className?: string }) {
  const hidden = hiddenIds({ mode: "free", ...board });
  const items = board.items.filter((item) => !hidden.has(item.id));
  const bounds = boundsOf(items);
  if (!bounds) return <div className={`flex items-center justify-center text-[12px] text-charcoal/40 ${className}`}>Quadro vazio</div>;
  const byId = new Map(items.map((item) => [item.id, item]));
  const pad = Math.max(bounds.w, bounds.h) * 0.05 + 10;
  const ordered = [...items.filter((item) => item.type === "highlight"), ...items.filter((item) => item.type !== "highlight")];
  return (
    <svg className={className} viewBox={`${bounds.x - pad} ${bounds.y - pad} ${bounds.w + pad * 2} ${bounds.h + pad * 2}`} preserveAspectRatio="xMidYMid meet" aria-hidden>
      {board.links.map((link) => {
        const [from, to] = [byId.get(link.from), byId.get(link.to)];
        return from && to ? <path key={link.id} d={linkGeometry(from, to, link.shape).path} fill="none" stroke={link.color || LINK_COLOR} strokeWidth={link.width + 1} /> : null;
      })}
      {ordered.map((item) => {
        const label = item.text.split("\n")[0];
        const top = item.type === "note" || item.type === "highlight" || item.type === "text";
        const fill = item.type === "text" ? "transparent" : item.color || "#DAD5C8";
        return (
          <g key={item.id}>
            {item.type === "image" && item.src ? (
              <image href={item.src} x={item.x} y={item.y} width={item.w} height={item.h} preserveAspectRatio="xMidYMid slice" />
            ) : (
              <rect x={item.x} y={item.y} width={item.w} height={item.h} rx={cornerRadius(item)} fill={fill} fillOpacity={item.type === "highlight" ? 0.18 : 1} />
            )}
            {label ? (
              <text
                x={item.align === "left" ? item.x + 12 : item.x + item.w / 2}
                y={top ? item.y + item.size + 10 : item.y + item.h / 2}
                textAnchor={item.align === "left" ? "start" : "middle"}
                dominantBaseline={top ? undefined : "middle"}
                fontSize={item.size}
                fontWeight={item.bold ? 600 : 400}
                fill={item.type === "text" || item.type === "highlight" ? "currentColor" : inkFor(fill)}
              >
                {label.slice(0, Math.max(3, Math.floor(item.w / (item.size * 0.58))))}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

export default memo(BoardThumb);
