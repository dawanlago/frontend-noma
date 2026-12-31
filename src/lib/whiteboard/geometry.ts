import type { BoardItem, BoardLink, LinkShape, LinkTip, Side } from "./types";

export interface Point {
  x: number;
  y: number;
}

export type Box = Pick<BoardItem, "x" | "y" | "w" | "h">;

export const centerOf = (box: Box): Point => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 });
export const contains = (box: Box, point: Point) => point.x >= box.x && point.x <= box.x + box.w && point.y >= box.y && point.y <= box.y + box.h;
export const overlaps = (a: Box, b: Box, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

export function boundsOf(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return { x, y, w: Math.max(...boxes.map((box) => box.x + box.w)) - x, h: Math.max(...boxes.map((box) => box.y + box.h)) - y };
}

/** Lado de `a` que olha para `b`. */
export function sideTo(a: Box, b: Box): Side {
  const gapX = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
  const gapY = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
  const [ca, cb] = [centerOf(a), centerOf(b)];
  if (gapY >= gapX) return cb.y >= ca.y ? "bottom" : "top";
  return cb.x >= ca.x ? "right" : "left";
}

export const OPPOSITE: Record<Side, Side> = { top: "bottom", bottom: "top", left: "right", right: "left" };
export const isVertical = (side: Side) => side === "top" || side === "bottom";
export const DIRECTION: Record<Side, Point> = { top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

export function sidePoint(box: Box, side: Side): Point {
  const center = centerOf(box);
  if (side === "top") return { x: center.x, y: box.y };
  if (side === "bottom") return { x: center.x, y: box.y + box.h };
  if (side === "left") return { x: box.x, y: center.y };
  return { x: box.x + box.w, y: center.y };
}

export interface LinkGeometry {
  path: string;
  start: Point;
  end: Point;
  mid: Point;
  /** Direção (unitária) em que a linha chega em cada ponta. */
  startDir: Point;
  endDir: Point;
}

const n = (value: number) => Math.round(value * 10) / 10;

/** Linha quebrada com os cantos arredondados. */
function roundedPath(points: Point[], radius: number) {
  let path = `M${n(points[0].x)} ${n(points[0].y)}`;
  for (let index = 1; index < points.length; index += 1) {
    const [prev, current, next] = [points[index - 1], points[index], points[index + 1]];
    if (!next) {
      path += `L${n(current.x)} ${n(current.y)}`;
      break;
    }
    const before = Math.hypot(current.x - prev.x, current.y - prev.y);
    const after = Math.hypot(next.x - current.x, next.y - current.y);
    const r = Math.min(radius, before / 2, after / 2);
    if (r < 1) {
      path += `L${n(current.x)} ${n(current.y)}`;
      continue;
    }
    const a = { x: current.x + ((prev.x - current.x) / before) * r, y: current.y + ((prev.y - current.y) / before) * r };
    const b = { x: current.x + ((next.x - current.x) / after) * r, y: current.y + ((next.y - current.y) / after) * r };
    path += `L${n(a.x)} ${n(a.y)}Q${n(current.x)} ${n(current.y)} ${n(b.x)} ${n(b.y)}`;
  }
  return path;
}

export function lineBetween(start: Point, end: Point, side: Side, endSide: Side, shape: LinkShape): LinkGeometry {
  const from = DIRECTION[side];
  const to = DIRECTION[endSide];
  const distance = Math.hypot(end.x - start.x, end.y - start.y) || 1;
  if (shape === "straight") {
    const dir = { x: (end.x - start.x) / distance, y: (end.y - start.y) / distance };
    return { path: `M${n(start.x)} ${n(start.y)}L${n(end.x)} ${n(end.y)}`, start, end, mid: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }, startDir: { x: -dir.x, y: -dir.y }, endDir: dir };
  }
  const endDir = { x: -to.x, y: -to.y };
  const startDir = { x: -from.x, y: -from.y };
  if (shape === "curve") {
    const reach = Math.max(24, (isVertical(side) ? Math.abs(end.y - start.y) : Math.abs(end.x - start.x)) / 2);
    const c1 = { x: start.x + from.x * reach, y: start.y + from.y * reach };
    const c2 = { x: end.x + to.x * reach, y: end.y + to.y * reach };
    return {
      path: `M${n(start.x)} ${n(start.y)}C${n(c1.x)} ${n(c1.y)} ${n(c2.x)} ${n(c2.y)} ${n(end.x)} ${n(end.y)}`,
      start,
      end,
      mid: { x: (start.x + 3 * c1.x + 3 * c2.x + end.x) / 8, y: (start.y + 3 * c1.y + 3 * c2.y + end.y) / 8 },
      startDir,
      endDir,
    };
  }
  const vertical = isVertical(side);
  const span = vertical ? end.y - start.y : end.x - start.x;
  // Árvore: o tronco dobra perto de quem lidera, então os irmãos dividem a mesma linha.
  const bend = shape === "tree" ? Math.sign(span || 1) * Math.min(Math.abs(span) / 2, 28) : span / 2;
  const points = vertical
    ? [start, { x: start.x, y: start.y + bend }, { x: end.x, y: start.y + bend }, end]
    : [start, { x: start.x + bend, y: start.y }, { x: start.x + bend, y: end.y }, end];
  return {
    path: roundedPath(points, shape === "tree" ? 12 : 0),
    start,
    end,
    mid: { x: (points[1].x + points[2].x) / 2, y: (points[1].y + points[2].y) / 2 },
    startDir,
    endDir,
  };
}

export function linkGeometry(from: Box, to: Box, shape: LinkShape): LinkGeometry {
  const side = sideTo(from, to);
  const endSide = OPPOSITE[side];
  return lineBetween(sidePoint(from, side), sidePoint(to, endSide), side, endSide, shape);
}

/** Desenho das pontas (caminhos preenchidos). */
export function tipPaths(geometry: LinkGeometry, tip: LinkTip, width: number): string[] {
  const size = 5 + width * 2;
  const arrow = (at: Point, dir: Point) => {
    const base = { x: at.x - dir.x * size, y: at.y - dir.y * size };
    const half = size * 0.55;
    return `M${n(at.x)} ${n(at.y)}L${n(base.x - dir.y * half)} ${n(base.y + dir.x * half)}L${n(base.x + dir.y * half)} ${n(base.y - dir.x * half)}Z`;
  };
  if (tip === "arrow") return [arrow(geometry.end, geometry.endDir)];
  if (tip === "both") return [arrow(geometry.end, geometry.endDir), arrow(geometry.start, geometry.startDir)];
  if (tip === "dot") {
    const r = 3 + width;
    const { x, y } = geometry.end;
    return [`M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`];
  }
  return [];
}

export function dashArray(dash: BoardLink["dash"], width: number): number[] {
  if (dash === "dashed") return [width * 4, width * 3];
  if (dash === "dotted") return [0.1, width * 2.4];
  return [];
}
