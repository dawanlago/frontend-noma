import { boundsOf, dashArray, linkGeometry, tipPaths } from "./geometry";
import { hiddenIds } from "./ops";
import { cornerRadius, fontFamily, inkFor, LINK_COLOR, type BoardData, type BoardItem } from "./types";

/* Desenho do quadro num <canvas>: medida dos textos e exportação em PNG e PDF. */

export const PADDING = 12;
const LINE = 1.28;
/** Nos cartões, as linhas depois da primeira são o subtítulo: menores e mais claras. */
export const SUB_SCALE = 0.82;

let measuring: CanvasRenderingContext2D | null = null;
const measurer = () => (measuring ??= document.createElement("canvas").getContext("2d")!);

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/(\s+)/)) {
    if (ctx.measureText(line + word).width <= width || !line.trim()) {
      line += word;
      // Palavra maior que a linha: quebra por letra.
      while (ctx.measureText(line).width > width && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > width) cut -= 1;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    } else {
      lines.push(line.trimEnd());
      line = word.trimStart();
    }
  }
  lines.push(line.trimEnd());
  return lines;
}

interface TextLine {
  text: string;
  size: number;
  bold: boolean;
  sub: boolean;
}

function layout(ctx: CanvasRenderingContext2D, item: BoardItem, names: string[]): TextLine[] {
  const width = Math.max(10, (item.type === "circle" ? item.w * 0.78 : item.w) - PADDING * 2);
  const lines: TextLine[] = [];
  const push = (text: string, sub: boolean) => {
    const size = sub ? item.size * SUB_SCALE : item.size;
    const bold = item.bold && !sub;
    ctx.font = `${bold ? 600 : 400} ${size}px ${fontFamily(item.font)}`;
    wrap(ctx, text, width).forEach((line) => lines.push({ text: line, size, bold, sub }));
  };
  if (item.text) item.text.split("\n").forEach((text, index) => push(text, index > 0 && hasSubtitle(item)));
  names.forEach((name) => push(`@ ${name}`, true));
  return lines;
}

/** Cartão e círculo: primeira linha é título. */
export const hasSubtitle = (item: Pick<BoardItem, "type">) => item.type === "card" || item.type === "circle";

/** Altura que o texto pede (com as margens). */
export function neededHeight(item: BoardItem) {
  const lines = layout(measurer(), item, (item.refs || []).map(() => "menção"));
  return Math.ceil(lines.reduce((sum, line) => sum + line.size * LINE, 0) + (item.type === "text" ? 8 : PADDING * 2));
}

/** Cresce o item quando o texto não cabe (post-it e círculo, por igual). */
export function growToText(item: BoardItem): BoardItem {
  if (item.type === "image" || item.type === "highlight") return item;
  let next = item;
  for (let tries = 0; tries < 30 && neededHeight(next) > next.h; tries += 1) {
    if (item.type === "note" || item.type === "circle") next = { ...next, w: next.w * 1.08, h: next.h * 1.08 };
    else next = { ...next, h: neededHeight(next) };
  }
  return next;
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function drawItem(ctx: CanvasRenderingContext2D, item: BoardItem, image: HTMLImageElement | null, names: string[], ink: string) {
  ctx.save();
  if (item.type !== "text") {
    ctx.beginPath();
    ctx.roundRect(item.x, item.y, item.w, item.h, cornerRadius(item));
    if (item.type === "image") {
      ctx.clip();
      if (image) {
        const scale = Math.max(item.w / image.naturalWidth, item.h / image.naturalHeight);
        const [w, h] = [image.naturalWidth * scale, image.naturalHeight * scale];
        ctx.drawImage(image, item.x + (item.w - w) / 2, item.y + (item.h - h) / 2, w, h);
      } else {
        ctx.fillStyle = "#8886";
        ctx.fill();
      }
    } else if (item.type === "highlight") {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = item.color || "#E0AC47";
      ctx.fill();
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = item.color || "#E0AC47";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = item.color || "#DAD5C8";
      ctx.fill();
    }
  }
  if (item.type !== "image") {
    const lines = layout(ctx, item, names);
    const total = lines.reduce((sum, line) => sum + line.size * LINE, 0);
    const top = item.type === "note" || item.type === "highlight" || item.type === "text";
    let y = top ? item.y + (item.type === "text" ? 4 : PADDING) : item.y + (item.h - total) / 2;
    ctx.fillStyle = item.type === "text" ? item.color || ink : item.type === "highlight" ? ink : inkFor(item.color || "#DAD5C8");
    ctx.textAlign = item.align;
    ctx.textBaseline = "middle";
    const x = item.align === "left" ? item.x + PADDING : item.align === "right" ? item.x + item.w - PADDING : item.x + item.w / 2;
    for (const line of lines) {
      ctx.globalAlpha = line.sub ? 0.72 : 1;
      ctx.font = `${line.bold ? 600 : 400} ${line.size}px ${fontFamily(item.font)}`;
      ctx.fillText(line.text, x, y + (line.size * LINE) / 2);
      y += line.size * LINE;
    }
  }
  ctx.restore();
}

/** Quadro inteiro num canvas (o que está recolhido fica de fora). */
export async function renderBoard(data: BoardData, nameOf: (id: string) => string, options: { background: string; ink: string }): Promise<HTMLCanvasElement> {
  const hidden = hiddenIds(data);
  const items = data.items.filter((item) => !hidden.has(item.id));
  const bounds = boundsOf(items);
  if (!bounds) throw new Error("O quadro está vazio.");
  const margin = 40;
  const [w, h] = [bounds.w + margin * 2, bounds.h + margin * 2];
  const scale = Math.min(2, 8000 / w, 8000 / h);
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = options.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.translate(margin - bounds.x, margin - bounds.y);
  const images = new Map(await Promise.all(items.filter((item) => item.src).map(async (item) => [item.id, await loadImage(item.src!)] as const)));
  const paint = (item: BoardItem) => drawItem(ctx, item, images.get(item.id) || null, (item.refs || []).map((ref) => nameOf(ref.id) || "apagado"), options.ink);
  items.filter((item) => item.type === "highlight").forEach(paint);
  const byId = new Map(items.map((item) => [item.id, item]));
  for (const link of data.links) {
    const [from, to] = [byId.get(link.from), byId.get(link.to)];
    if (!from || !to) continue;
    const geometry = linkGeometry(from, to, link.shape);
    ctx.strokeStyle = link.color || LINK_COLOR;
    ctx.fillStyle = link.color || LINK_COLOR;
    ctx.lineWidth = link.width;
    ctx.lineCap = link.dash === "dotted" ? "round" : "butt";
    ctx.setLineDash(dashArray(link.dash, link.width));
    ctx.stroke(new Path2D(geometry.path));
    ctx.setLineDash([]);
    tipPaths(geometry, link.tip, link.width).forEach((path) => ctx.fill(new Path2D(path)));
  }
  items.filter((item) => item.type !== "highlight").forEach(paint);
  return canvas;
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const fileNameOf = (name: string, extension: string) => `${name.replace(/[\\/:*?"<>|#^[\]]+/g, " ").replace(/\s+/g, " ").trim() || "quadro"}.${extension}`;

export async function exportPng(canvas: HTMLCanvasElement, name: string) {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Não foi possível gerar a imagem.");
  downloadBlob(blob, fileNameOf(name, "png"));
}

export async function exportPdf(canvas: HTMLCanvasElement, name: string) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: canvas.width >= canvas.height ? "landscape" : "portrait", unit: "px", format: [canvas.width / 2, canvas.height / 2], hotfixes: ["px_scaling"] });
  pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, canvas.width / 2, canvas.height / 2);
  pdf.save(fileNameOf(name, "pdf"));
}
