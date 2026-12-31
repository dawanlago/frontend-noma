import { boundsOf, centerOf, contains, DIRECTION, isVertical, OPPOSITE, overlaps, sideTo, type Box } from "./geometry";
import { makeLink, MAX_FONT, newId, type BoardData, type BoardItem, type BoardLink, type LinkStyle, type Side } from "./types";

/* Regras do quadro, sem tela: cada função recebe os dados e devolve os novos. */

const GAP_X = 70;
const GAP_Y = 60;
const GAP_SIBLING = 24;

export const itemById = (data: BoardData, id: string) => data.items.find((item) => item.id === id);
export const parentLinkOf = (data: BoardData, id: string) => data.links.find((link) => link.to === id);
export const childIds = (data: BoardData, id: string) => data.links.filter((link) => link.from === id).map((link) => link.to);

/** Tudo que vem depois do cartão, seguindo as ligações (sem repetir, mesmo com ciclos). */
export function branchOf(data: BoardData, id: string): Set<string> {
  const byFrom = new Map<string, string[]>();
  for (const link of data.links) byFrom.set(link.from, [...(byFrom.get(link.from) || []), link.to]);
  const seen = new Set<string>();
  const queue = [...(byFrom.get(id) || [])];
  while (queue.length) {
    const next = queue.pop()!;
    if (next === id || seen.has(next)) continue;
    seen.add(next);
    queue.push(...(byFrom.get(next) || []));
  }
  return seen;
}

/** Ramo recolhido: títulos e subtítulos continuam; somem só os itens finais (quem não tem mais nada abaixo). */
export function hiddenIds(data: BoardData): Set<string> {
  const hidden = new Set<string>();
  const parents = new Set(data.links.map((link) => link.from));
  for (const item of data.items) {
    if (!item.collapsed) continue;
    branchOf(data, item.id).forEach((id) => {
      if (!parents.has(id)) hidden.add(id);
    });
  }
  return hidden;
}

/** Itens finais que o cartão esconde (ou esconderia) ao recolher. */
export function leafCount(data: BoardData, id: string) {
  const parents = new Set(data.links.map((link) => link.from));
  return [...branchOf(data, id)].filter((item) => !parents.has(item)).length;
}

export function patchItems(data: BoardData, ids: Iterable<string>, changes: Partial<BoardItem> | ((item: BoardItem) => Partial<BoardItem>)): BoardData {
  const set = new Set(ids);
  return { ...data, items: data.items.map((item) => (set.has(item.id) ? { ...item, ...(typeof changes === "function" ? changes(item) : changes) } : item)) };
}

export function patchLink(data: BoardData, id: string, changes: Partial<BoardLink>): BoardData {
  return { ...data, links: data.links.map((link) => (link.id === id ? { ...link, ...changes } : link)) };
}

export function removeAll(data: BoardData, itemIds: Set<string>, linkId?: string): BoardData {
  return {
    ...data,
    items: data.items.filter((item) => !itemIds.has(item.id)),
    links: data.links.filter((link) => link.id !== linkId && !itemIds.has(link.from) && !itemIds.has(link.to)),
  };
}

/** Primeira posição livre andando de `step` em `step` (os destaques ficam atrás e não contam). */
export function freeSpot(data: BoardData, box: Box, step: { x: number; y: number }, ignore: Set<string> = new Set()): Box {
  const others = data.items.filter((item) => item.type !== "highlight" && !ignore.has(item.id));
  const spot = { ...box };
  for (let tries = 0; tries < 400 && others.some((item) => overlaps(spot, item, 8)); tries += 1) {
    spot.x += step.x;
    spot.y += step.y;
  }
  return spot;
}

/** Cria um cartão ligado pelo "+" de um lado: irmão quando o lado é paralelo a quem lidera; senão, um novo abaixo dele. */
export function addRelated(data: BoardData, id: string, side: Side, lastLink: LinkStyle): { data: BoardData; id: string } {
  const item = itemById(data, id);
  if (!item) return { data, id };
  const parentLink = parentLinkOf(data, id);
  const parent = parentLink && itemById(data, parentLink.from);
  const siblingSide = parent && isVertical(sideTo(item, parent)) !== isVertical(side);
  const dir = DIRECTION[side];
  const build = (model: BoardItem): BoardItem => {
    const type = model.type === "image" || model.type === "highlight" ? "card" : model.type;
    return { ...model, collapsed: undefined, src: undefined, refs: undefined, id: newId(), type, text: "", ...(type !== model.type ? { w: 180, h: 72 } : {}) };
  };

  if (parent && parentLink && siblingSide) {
    const created = build(item);
    const step = { x: dir.x * (created.w + GAP_SIBLING), y: dir.y * (created.h + GAP_SIBLING) };
    const spot = freeSpot(data, { ...created, x: item.x + step.x, y: item.y + step.y }, step);
    const next = { ...created, x: spot.x, y: spot.y };
    return { id: next.id, data: { ...data, items: [...data.items, next], links: [...data.links, makeLink(parent.id, next.id, parentLink)] } };
  }

  // Segue o visual dos vizinhos: um filho já ligado; senão, os filhos dos irmãos; senão, o próprio cartão.
  const kids = data.links.filter((link) => link.from === id).map((link) => ({ link, item: itemById(data, link.to) })).filter((kid): kid is { link: BoardLink; item: BoardItem } => Boolean(kid.item));
  const cousins = parent
    ? childIds(data, parent.id).flatMap((sibling) => data.links.filter((link) => link.from === sibling)).map((link) => ({ link, item: itemById(data, link.to) })).filter((kid): kid is { link: BoardLink; item: BoardItem } => Boolean(kid.item))
    : [];
  const sameSide = kids.filter((kid) => sideTo(item, kid.item) === side);
  const model = sameSide[sameSide.length - 1] || kids[kids.length - 1] || cousins[0];
  const created = build(model?.item || item);
  const vertical = isVertical(side);
  const center = centerOf(item);
  const step = vertical ? { x: created.w + GAP_SIBLING, y: 0 } : { x: 0, y: created.h + GAP_SIBLING };
  let box: Box;
  if (sameSide.length) {
    const last = sameSide.map((kid) => kid.item).sort((a, b) => (vertical ? a.x - b.x : a.y - b.y)).pop()!;
    box = vertical ? { ...created, x: last.x + last.w + GAP_SIBLING, y: last.y } : { ...created, x: side === "left" ? last.x + last.w - created.w : last.x, y: last.y + last.h + GAP_SIBLING };
  } else {
    box = {
      w: created.w,
      h: created.h,
      x: vertical ? center.x - created.w / 2 : side === "right" ? item.x + item.w + GAP_X : item.x - GAP_X - created.w,
      y: vertical ? (side === "bottom" ? item.y + item.h + GAP_Y : item.y - GAP_Y - created.h) : center.y - created.h / 2,
    };
  }
  const spot = freeSpot(data, box, step);
  const next = { ...created, x: spot.x, y: spot.y };
  return { id: next.id, data: { ...data, items: [...data.items, next], links: [...data.links, makeLink(id, next.id, model?.link || (parentLink ?? lastLink))] } };
}

/** Liga dois cartões (não repete uma ligação que já existe). */
export function connect(data: BoardData, from: string, to: string, style: LinkStyle): BoardData {
  if (from === to || data.links.some((link) => (link.from === from && link.to === to) || (link.from === to && link.to === from))) return data;
  return { ...data, links: [...data.links, makeLink(from, to, style)] };
}

/** Puxar a ponta de uma ligação até outro cartão. Fora de um cartão, ou repetindo outra, fica como estava. */
export function reconnect(data: BoardData, linkId: string, end: "from" | "to", itemId: string | null): BoardData {
  const link = data.links.find((entry) => entry.id === linkId);
  if (!link || !itemId) return data;
  const next = { ...link, [end]: itemId };
  if (next.from === next.to || next[end] === link[end]) return data;
  if (data.links.some((entry) => entry.id !== linkId && entry.from === next.from && entry.to === next.to)) return data;
  return patchLink(data, linkId, { [end]: itemId });
}

/** Organograma: solta o cargo sobre outro e ele passa a responder a esse; a equipe vai junto, sem mudar o visual. */
export function changeBoss(data: BoardData, id: string, bossId: string): BoardData {
  const item = itemById(data, id);
  const boss = itemById(data, bossId);
  const team = branchOf(data, id);
  if (!item || !boss || id === bossId || team.has(bossId)) return data;
  const current = parentLinkOf(data, id);
  const moving = new Set([id, ...team]);
  const kids = childIds(data, bossId).filter((kid) => kid !== id).map((kid) => itemById(data, kid)).filter((kid): kid is BoardItem => Boolean(kid));
  const last = [...kids].sort((a, b) => a.x + a.w - (b.x + b.w)).pop();
  const target = last ? { x: last.x + last.w + GAP_SIBLING, y: last.y } : { x: centerOf(boss).x - item.w / 2, y: boss.y + boss.h + GAP_Y };
  // O ramo inteiro procura um lugar livre, andando para a direita.
  const group = data.items.filter((entry) => moving.has(entry.id));
  const others = data.items.filter((entry) => !moving.has(entry.id) && entry.type !== "highlight");
  let dx = target.x - item.x;
  const dy = target.y - item.y;
  for (let tries = 0; tries < 400 && group.some((entry) => others.some((other) => overlaps({ ...entry, x: entry.x + dx, y: entry.y + dy }, other, 8))); tries += 1) dx += 30;
  const moved = patchItems(data, moving, (entry) => ({ x: entry.x + dx, y: entry.y + dy }));
  if (current?.from === bossId) return moved;
  const sample = data.links.find((link) => link.from === bossId) || data.links[0];
  return current
    ? { ...moved, links: moved.links.map((link) => (link.id === current.id ? { ...link, from: bossId } : link)) }
    : { ...moved, links: [...moved.links, makeLink(bossId, id, sample)] };
}

/** O que anda junto ao arrastar: o ramo (organograma e mapa mental) e o que está dentro de um destaque. */
export function movingWith(data: BoardData, ids: string[]): Set<string> {
  const moving = new Set(ids);
  for (const id of ids) {
    const item = itemById(data, id);
    if (item?.type === "highlight") {
      data.items.forEach((other) => {
        if (other.id !== id && contains(item, centerOf(other))) moving.add(other.id);
      });
    } else if (data.mode !== "free" && ids.length === 1) {
      branchOf(data, id).forEach((other) => moving.add(other));
    }
  }
  return moving;
}

/** Cópia dos itens (com as ligações entre eles), deslocada. */
export function copyItems(items: BoardItem[], links: BoardLink[], offset: { x: number; y: number }) {
  const ids = new Map(items.map((item) => [item.id, newId()]));
  return {
    items: items.map((item) => ({ ...item, id: ids.get(item.id)!, x: item.x + offset.x, y: item.y + offset.y })),
    links: links.filter((link) => ids.has(link.from) && ids.has(link.to)).map((link) => ({ ...link, id: newId(), from: ids.get(link.from)!, to: ids.get(link.to)! })),
  };
}

export function duplicate(data: BoardData, ids: Set<string>, offset = { x: 24, y: 24 }): { data: BoardData; ids: string[] } {
  const copy = copyItems(data.items.filter((item) => ids.has(item.id)), data.links, offset);
  return { data: { ...data, items: [...data.items, ...copy.items], links: [...data.links, ...copy.links] }, ids: copy.items.map((item) => item.id) };
}

/** Frente e fundo: a ordem da lista é a ordem do desenho. */
export function reorder(data: BoardData, ids: Set<string>, to: "front" | "back"): BoardData {
  const picked = data.items.filter((item) => ids.has(item.id));
  const rest = data.items.filter((item) => !ids.has(item.id));
  return { ...data, items: to === "front" ? [...rest, ...picked] : [...picked, ...rest] };
}

/**
 * Redimensiona pelo canto. Post-it e círculo crescem por igual e a letra acompanha; imagem mantém a proporção;
 * os demais são livres, e Shift mantém a proporção.
 */
export function resizeItem(item: BoardItem, corner: "nw" | "ne" | "sw" | "se", dx: number, dy: number, keepRatio: boolean): Partial<BoardItem> {
  const west = corner.includes("w");
  const north = corner.includes("n");
  let w = item.w + (west ? -dx : dx);
  let h = item.h + (north ? -dy : dy);
  const even = item.type === "note" || item.type === "circle";
  let size = item.size;
  if (even || item.type === "image" || keepRatio) {
    const scale = Math.max(w / item.w, h / item.h, 40 / Math.min(item.w, item.h));
    w = item.w * scale;
    h = item.h * scale;
    if (even) size = Math.round(Math.min(MAX_FONT, Math.max(8, item.size * scale)) * 10) / 10;
  } else {
    w = Math.max(40, w);
    h = Math.max(28, h);
  }
  return { w, h, size, x: west ? item.x + item.w - w : item.x, y: north ? item.y + item.h - h : item.y };
}

/** Shift ao mover: trava na horizontal, na vertical ou em 45°. */
export function lockLine(dx: number, dy: number) {
  const [ax, ay] = [Math.abs(dx), Math.abs(dy)];
  if (ay < ax * 0.414) return { dx, dy: 0 };
  if (ax < ay * 0.414) return { dx: 0, dy };
  const reach = Math.max(ax, ay);
  return { dx: Math.sign(dx) * reach, dy: Math.sign(dy) * reach };
}

/** Lados em que o "+" aparece (menos o que olha para quem lidera). */
export function plusSides(data: BoardData, item: BoardItem): Side[] {
  const link = parentLinkOf(data, item.id);
  const parent = link && itemById(data, link.from);
  const blocked = parent ? sideTo(item, parent) : null;
  return (["top", "right", "bottom", "left"] as Side[]).filter((side) => side !== blocked);
}

/** Lado do Tab: continua para longe de quem lidera (abaixo no organograma, à direita nos demais). */
export function defaultSide(data: BoardData, item: BoardItem): Side {
  const link = parentLinkOf(data, item.id);
  const parent = link && itemById(data, link.from);
  if (parent) return OPPOSITE[sideTo(item, parent)];
  return data.mode === "org" ? "bottom" : "right";
}

/**
 * Junta o que mudei (de `base` para `mine`) com o que outra pessoa salvou (`theirs`): item a item,
 * o que eu mexi vence; o resto fica como está no servidor.
 */
export function mergeBoards(base: BoardData, mine: BoardData, theirs: BoardData): BoardData {
  const merge = <T extends { id: string }>(before: T[], now: T[], server: T[]): T[] => {
    const old = new Map(before.map((entry) => [entry.id, JSON.stringify(entry)]));
    const current = new Map(now.map((entry) => [entry.id, entry]));
    const result = server.filter((entry) => !(old.has(entry.id) && !current.has(entry.id))).map((entry) => {
      const local = current.get(entry.id);
      return local && JSON.stringify(local) !== old.get(entry.id) ? local : entry;
    });
    const known = new Set(result.map((entry) => entry.id));
    // Meus novos e os que eu alterei e a outra pessoa apagou.
    now.forEach((entry) => {
      if (!known.has(entry.id) && old.get(entry.id) !== JSON.stringify(entry)) result.push(entry);
    });
    return result;
  };
  const items = merge(base.items, mine.items, theirs.items);
  const ids = new Set(items.map((item) => item.id));
  return { mode: mine.mode !== base.mode ? mine.mode : theirs.mode, items, links: merge(base.links, mine.links, theirs.links).filter((link) => ids.has(link.from) && ids.has(link.to)) };
}

/** Enquadramento que mostra tudo. */
export function fitView(data: Pick<BoardData, "items">, width: number, height: number, padding = 60, maxZoom = 1) {
  const bounds = boundsOf(data.items);
  if (!bounds || !width || !height) return { x: width / 2, y: height / 2, zoom: 1 };
  const zoom = Math.min(maxZoom, Math.max(0.05, Math.min((width - padding * 2) / bounds.w, (height - padding * 2) / bounds.h)));
  return { zoom, x: width / 2 - (bounds.x + bounds.w / 2) * zoom, y: height / 2 - (bounds.y + bounds.h / 2) * zoom };
}
