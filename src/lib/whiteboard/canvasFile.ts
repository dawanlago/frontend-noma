import { OPPOSITE, sideTo } from "./geometry";
import { makeItem, newId, type BoardData, type BoardItem, type BoardLink, type Side } from "./types";

/* Obsidian Canvas (.canvas, JSON Canvas 1.0): exporta e importa. */

interface CanvasNode {
  id: string;
  type: "text" | "file" | "link" | "group";
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
  text?: string;
  file?: string;
  url?: string;
  label?: string;
}

interface CanvasEdge {
  id: string;
  fromNode: string;
  toNode: string;
  fromSide?: Side;
  toSide?: Side;
  fromEnd?: "none" | "arrow";
  toEnd?: "none" | "arrow";
  color?: string;
  label?: string;
}

/** Cores numeradas do Obsidian. */
const PRESETS: Record<string, string> = { "1": "#E88573", "2": "#E0AC47", "3": "#F3D673", "4": "#93C79A", "5": "#7CC7C0", "6": "#B9A0DE" };
const colorFrom = (value: unknown, fallback: string) => {
  const text = String(value || "");
  return PRESETS[text] || (/^#[0-9a-f]{6}$/i.test(text) ? text : fallback);
};

export function toCanvas(data: BoardData, nameOf: (id: string) => string): string {
  const nodes: CanvasNode[] = data.items.map((item) => {
    const base = { id: item.id, x: Math.round(item.x), y: Math.round(item.y), width: Math.round(item.w), height: Math.round(item.h), ...(item.color ? { color: item.color } : {}) };
    if (item.type === "highlight") return { ...base, type: "group", label: item.text };
    if (item.type === "image") return { ...base, type: "link", url: item.src || "" };
    const [title, ...rest] = item.text.split("\n");
    const refs = (item.refs || []).map((ref) => nameOf(ref.id)).filter(Boolean).map((name) => `[[${name}]]`);
    return { ...base, type: "text", text: [item.bold && title ? `**${title}**` : title, ...rest, ...refs].join("\n") };
  });
  const byId = new Map(data.items.map((item) => [item.id, item]));
  const edges: CanvasEdge[] = data.links.map((link) => {
    const side = sideTo(byId.get(link.from)!, byId.get(link.to)!);
    return {
      id: link.id,
      fromNode: link.from,
      toNode: link.to,
      fromSide: side,
      toSide: OPPOSITE[side],
      fromEnd: link.tip === "both" ? "arrow" : "none",
      toEnd: link.tip === "none" || link.tip === "dot" ? "none" : "arrow",
      ...(link.color ? { color: link.color } : {}),
    };
  });
  return JSON.stringify({ nodes, edges }, null, 2);
}

/** Lê um .canvas; lança erro com mensagem clara quando o arquivo não é um. */
export function fromCanvas(text: string): BoardData {
  let raw: { nodes?: CanvasNode[]; edges?: CanvasEdge[] };
  try {
    raw = JSON.parse(text || "{}");
  } catch {
    throw new Error("Este arquivo não é um .canvas válido.");
  }
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.nodes)) throw new Error("Este arquivo não é um .canvas válido.");
  const ids = new Map<string, string>();
  const items: BoardItem[] = [];
  for (const node of raw.nodes) {
    if (!node || typeof node.id !== "string") continue;
    const id = newId();
    ids.set(node.id, id);
    const place = { id, x: Number(node.x) || 0, y: Number(node.y) || 0, w: Number(node.width) || 200, h: Number(node.height) || 80 };
    if (node.type === "group") {
      items.push(makeItem("highlight", { ...place, text: node.label || "", color: colorFrom(node.color, "#DAD5C8") }));
    } else if (node.type === "link" && /^https:\/\/\S+\.(png|jpe?g|webp|gif|avif)(\?\S*)?$/i.test(node.url || "")) {
      items.push(makeItem("image", { ...place, src: node.url }));
    } else {
      const content = node.type === "text" ? node.text || "" : node.type === "file" ? (node.file || "").split("/").pop()!.replace(/\.md$/i, "") : node.url || "";
      const bold = /^\s*(#{1,6}\s|\*\*)/.test(content);
      const clean = content.replace(/^#{1,6}\s+/gm, "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, name, alias) => alias || name);
      items.push(makeItem("card", { ...place, text: clean.trim(), bold, color: colorFrom(node.color, "#DAD5C8"), align: clean.length > 60 ? "left" : "center" }));
    }
  }
  const links: BoardLink[] = [];
  for (const edge of Array.isArray(raw.edges) ? raw.edges : []) {
    const from = ids.get(edge?.fromNode);
    const to = ids.get(edge?.toNode);
    if (!from || !to || from === to) continue;
    const tip = edge.fromEnd === "arrow" ? "both" : edge.toEnd === "none" ? "none" : "arrow";
    links.push({ id: newId(), from, to, shape: "curve", tip, dash: "solid", width: 2, color: edge.color ? colorFrom(edge.color, "") : "" });
  }
  // Grupos ficam atrás dos cartões.
  return { mode: "free", items: [...items.filter((item) => item.type === "highlight"), ...items.filter((item) => item.type !== "highlight")], links };
}
