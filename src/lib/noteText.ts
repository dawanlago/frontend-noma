import type { JSONContent } from "@tiptap/react";

/* Texto colado e links das notas: cola só o texto; endereços viram um nome curto, com o link completo guardado. */

const KNOWN: [RegExp, string][] = [
  [/(^|\.)docs\.google\.com$/, "Google Docs"],
  [/(^|\.)drive\.google\.com$/, "Google Drive"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/(^|\.)vimeo\.com$/, "Vimeo"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)notion\.(so|site)$/, "Notion"],
  [/(^|\.)canva\.com$/, "Canva"],
  [/(^|\.)figma\.com$/, "Figma"],
  [/(^|\.)dropbox\.com$/, "Dropbox"],
  [/(^|\.)wetransfer\.com$/, "WeTransfer"],
  [/(^|\.)loom\.com$/, "Loom"],
];

const URL_SOURCE = String.raw`(?:https?:\/\/|www\.)[^\s<>"]+[^\s<>"'.,;:!?)\]]`;
/** Endereço logo antes do cursor (ao digitar espaço ou Enter). */
export const URL_BEFORE_CURSOR = new RegExp(`(?:^|\\s)(${URL_SOURCE})$`, "i");
const ONLY_URL = new RegExp(`^${URL_SOURCE}$`, "i");

export const fullUrl = (value: string) => (/^https?:\/\//i.test(value) ? value : `https://${value}`);
export const isUrl = (value: string) => ONLY_URL.test(value.trim());

/** "https://www.youtube.com/watch?v=..." → "YouTube"; outros sites, o endereço do site. */
export function shortLinkName(value: string) {
  try {
    const host = new URL(fullUrl(value)).hostname.toLowerCase();
    return KNOWN.find(([pattern]) => pattern.test(host))?.[1] || host.replace(/^www\./, "");
  } catch {
    return value.slice(0, 40);
  }
}

export const linkNode = (url: string): JSONContent => ({ type: "text", text: shortLinkName(url), marks: [{ type: "link", attrs: { href: fullUrl(url) } }] });

function lineContent(line: string): JSONContent[] {
  const nodes: JSONContent[] = [];
  let last = 0;
  for (const match of line.matchAll(new RegExp(URL_SOURCE, "gi"))) {
    if (match.index! > last) nodes.push({ type: "text", text: line.slice(last, match.index) });
    nodes.push(linkNode(match[0]));
    last = match.index! + match[0].length;
  }
  if (last < line.length) nodes.push({ type: "text", text: line.slice(last) });
  return nodes;
}

/** Texto colado, sem estilos: uma linha entra no meio do parágrafo; várias viram parágrafos. */
export function pastedContent(text: string): JSONContent[] {
  const lines = text.replace(/\r\n?/g, "\n").replace(/ /g, " ").replace(/^\n+|\n+$/g, "").split("\n");
  if (lines.length === 1) return lineContent(lines[0]);
  return lines.filter((line, index) => line.trim() || lines[index - 1]?.trim()).map((line) => ({ type: "paragraph", content: lineContent(line) }));
}
