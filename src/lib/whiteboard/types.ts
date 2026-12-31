/* Quadro: itens e ligações. O mesmo formato é validado no servidor (lib/whiteboards.ts). */

export type ItemType = "note" | "card" | "circle" | "highlight" | "text" | "image";
export type Corner = "square" | "soft" | "round" | "pill";
export type BoardFont = "default" | "serif" | "hand" | "round" | "mono";
export type Align = "left" | "center" | "right";
export type LinkShape = "curve" | "straight" | "elbow" | "tree";
export type LinkTip = "arrow" | "both" | "dot" | "none";
export type LinkDash = "solid" | "dashed" | "dotted";
/** "org" (organograma) e "mind" (mapa mental): mover um cartão leva o ramo; no organograma, soltar sobre outro troca a chefia. */
export type BoardMode = "free" | "org" | "mind";
export type Side = "top" | "right" | "bottom" | "left";

export interface BoardRef {
  type: "note" | "board";
  id: string;
}

export interface BoardItem {
  id: string;
  type: ItemType;
  x: number;
  y: number;
  w: number;
  h: number;
  /** A primeira linha é o título; as demais, o subtítulo (nos cartões). */
  text: string;
  /** "#rrggbb"; vazio = cor padrão do tipo. */
  color: string;
  corner: Corner;
  font: BoardFont;
  size: number;
  bold: boolean;
  align: Align;
  collapsed?: true;
  src?: string;
  refs?: BoardRef[];
}

export interface LinkStyle {
  shape: LinkShape;
  tip: LinkTip;
  dash: LinkDash;
  width: number;
  color: string;
}

export interface BoardLink extends LinkStyle {
  id: string;
  from: string;
  to: string;
}

export interface BoardData {
  mode: BoardMode;
  items: BoardItem[];
  links: BoardLink[];
}

export interface Whiteboard extends BoardData {
  _id: string;
  name: string;
  team: boolean;
  noteId?: string;
  rev: number;
  ownerId: string;
  ownerName: string;
  canEdit: boolean;
  canManage: boolean;
  updatedAt: string;
}

export interface WhiteboardCard {
  _id: string;
  name: string;
  team: boolean;
  noteId?: string;
  mode: BoardMode;
  ownerId: string;
  ownerName: string;
  updatedAt: string;
  canManage: boolean;
  preview: Pick<BoardData, "items" | "links">;
}

export const COLORS = [
  { value: "#F3D673", label: "Amarelo" },
  { value: "#E0AC47", label: "Dourado" },
  { value: "#93B2DE", label: "Azul" },
  { value: "#93C79A", label: "Verde" },
  { value: "#E88573", label: "Coral" },
  { value: "#B9A0DE", label: "Lilás" },
  { value: "#7CC7C0", label: "Turquesa" },
  { value: "#DAD5C8", label: "Areia" },
] as const;

export const CORNERS: { value: Corner; label: string }[] = [
  { value: "square", label: "Retos" },
  { value: "soft", label: "Suaves" },
  { value: "round", label: "Redondos" },
  { value: "pill", label: "Pílula" },
];

export const FONTS: { value: BoardFont; label: string; family: string }[] = [
  { value: "default", label: "Padrão", family: "Inter, ui-sans-serif, system-ui, sans-serif" },
  { value: "serif", label: "Serifada", family: "Georgia, 'Times New Roman', serif" },
  { value: "hand", label: "Manuscrita", family: "'Bradley Hand', 'Segoe Print', 'Comic Sans MS', cursive" },
  { value: "round", label: "Redonda", family: "ui-rounded, 'SF Pro Rounded', 'Arial Rounded MT Bold', Nunito, sans-serif" },
  { value: "mono", label: "Máquina", family: "'Courier New', ui-monospace, monospace" },
];

export const LINK_SHAPES: { value: LinkShape; label: string }[] = [
  { value: "curve", label: "Curva" },
  { value: "straight", label: "Reta" },
  { value: "elbow", label: "Em ângulo" },
  { value: "tree", label: "Árvore" },
];

export const LINK_TIPS: { value: LinkTip; label: string }[] = [
  { value: "arrow", label: "Seta" },
  { value: "both", label: "Seta dupla" },
  { value: "dot", label: "Bolinha" },
  { value: "none", label: "Sem ponta" },
];

export const LINK_DASHES: { value: LinkDash; label: string }[] = [
  { value: "solid", label: "Contínuo" },
  { value: "dashed", label: "Tracejado" },
  { value: "dotted", label: "Pontilhado" },
];

export const DEFAULT_LINK: LinkStyle = { shape: "curve", tip: "arrow", dash: "solid", width: 2, color: "" };
/** Cor das ligações sem cor própria (lê bem no claro e no escuro). */
export const LINK_COLOR = "#9A948A";
export const MIN_FONT = 12;
export const MAX_FONT = 200;

let counter = 0;
export function newId() {
  counter += 1;
  return `${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

const BASE: Record<ItemType, Partial<BoardItem>> = {
  note: { w: 160, h: 160, color: "#F3D673", corner: "square", size: 16, align: "left" },
  card: { w: 180, h: 72, color: "#DAD5C8", corner: "soft", size: 15, bold: true },
  circle: { w: 130, h: 130, color: "#93B2DE", size: 15, bold: true },
  highlight: { w: 360, h: 260, color: "#E0AC47", corner: "round", size: 16, bold: true, align: "left" },
  text: { w: 220, h: 40, size: 20, align: "left" },
  image: { w: 280, h: 200, corner: "soft", size: 14 },
};

export function makeItem(type: ItemType, changes: Partial<BoardItem> = {}): BoardItem {
  return { id: newId(), type, x: 0, y: 0, w: 160, h: 80, text: "", color: "", corner: "soft", font: "default", size: 15, bold: false, align: "center", ...BASE[type], ...changes };
}

export function makeLink(from: string, to: string, style: LinkStyle = DEFAULT_LINK): BoardLink {
  return { id: newId(), from, to, shape: style.shape, tip: style.tip, dash: style.dash, width: style.width, color: style.color };
}

/** Texto escuro ou claro, conforme o fundo. */
export function inkFor(color: string) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return "";
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? "#1F1C18" : "#F4F1EA";
}

export const fontFamily = (font: BoardFont) => (FONTS.find((item) => item.value === font) || FONTS[0]).family;

export function cornerRadius(item: Pick<BoardItem, "type" | "corner" | "w" | "h">) {
  if (item.type === "circle") return Math.min(item.w, item.h) / 2;
  if (item.corner === "square") return item.type === "note" ? 2 : 0;
  if (item.corner === "soft") return 10;
  if (item.corner === "round") return Math.min(24, item.w / 2, item.h / 2);
  return Math.min(item.w, item.h) / 2;
}
