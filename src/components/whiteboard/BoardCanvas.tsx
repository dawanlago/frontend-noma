import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/router";
import {
  LuCircle,
  LuHighlighter,
  LuImage,
  LuLayoutGrid,
  LuMinus,
  LuMousePointer2,
  LuPlus,
  LuRedo2,
  LuScan,
  LuShapes,
  LuSquare,
  LuStickyNote,
  LuType,
  LuUndo2,
} from "react-icons/lu";
import { showToast } from "@/components/ui/Toast";
import { isGone, rememberMentionName, useMentionNames } from "@/hooks/useMentionNames";
import { apiError } from "@/lib/errors";
import { uploadToCloudinary } from "@/lib/upload";
import { mentionHref } from "@/lib/whiteboard/api";
import { growToText, hasSubtitle, PADDING, SUB_SCALE } from "@/lib/whiteboard/draw";
import { boundsOf, centerOf, contains, dashArray, lineBetween, linkGeometry, OPPOSITE, overlaps, sidePoint, sideTo, tipPaths, type Point } from "@/lib/whiteboard/geometry";
import {
  addRelated,
  branchOf,
  changeBoss,
  connect,
  copyItems,
  defaultSide,
  duplicate,
  fitView,
  freeSpot,
  hiddenIds,
  itemById,
  leafCount,
  lockLine,
  movingWith,
  patchItems,
  patchLink,
  plusSides,
  reconnect,
  removeAll,
  reorder,
  resizeItem,
} from "@/lib/whiteboard/ops";
import { BUILT_IN } from "@/lib/whiteboard/templates";
import {
  cornerRadius,
  DEFAULT_LINK,
  fontFamily,
  inkFor,
  LINK_COLOR,
  makeItem,
  type BoardData,
  type BoardItem,
  type BoardLink,
  type ItemType,
  type LinkStyle,
  type Side,
} from "@/lib/whiteboard/types";
import RefPicker from "./RefPicker";
import { BarButton, ItemBar, LinkBar } from "./StyleBars";

/*
 * Quadro: a superfície de edição (usada na página do quadro e no mapa mental das notas).
 * Um dedo ou o botão do mouse no fundo arrasta a vista; roda/dois dedos movem; Ctrl/⌘+roda ou pinça dão zoom.
 * As regras (o que cada gesto faz com os dados) ficam em lib/whiteboard/ops.
 */

interface View {
  x: number;
  y: number;
  zoom: number;
}

interface Props {
  initial: BoardData;
  readOnly?: boolean;
  onChange: (data: BoardData) => void;
  /** Conteúdo vindo de fora (junção com a edição de outra pessoa, importação): aplicado quando `n` muda. */
  incoming?: { n: number; data: BoardData; undoable?: boolean };
  /** Cantos de cima (nome do quadro, menus). */
  topLeft?: ReactNode;
  topRight?: ReactNode;
  emptyHint?: string;
}

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 4;
const LINK_STYLE_KEY = "noma:quadro-ligacao";
const HISTORY = 100;
const MOVE_MIN = 4;

const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

/** Área de transferência do quadro (vale entre quadros abertos na mesma aba). */
let clipboard: { items: BoardItem[]; links: BoardLink[] } | null = null;

function readLinkStyle(): LinkStyle | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(LINK_STYLE_KEY) || "null") as LinkStyle | null;
    return saved?.shape ? { ...DEFAULT_LINK, ...saved } : null;
  } catch {
    return null;
  }
}

const PLUS_STYLE: Record<Side, (gap: number) => React.CSSProperties> = {
  top: (gap) => ({ left: "50%", top: -gap, transform: "translate(-50%,-50%)" }),
  bottom: (gap) => ({ left: "50%", bottom: -gap, transform: "translate(-50%,50%)" }),
  left: (gap) => ({ top: "50%", left: -gap, transform: "translate(-50%,-50%)" }),
  right: (gap) => ({ top: "50%", right: -gap, transform: "translate(50%,-50%)" }),
};
const SIDE_LABEL: Record<Side, string> = { top: "acima", bottom: "abaixo", left: "à esquerda", right: "à direita" };
const CORNER_KEYS = ["nw", "ne", "sw", "se"] as const;

export default function BoardCanvas({ initial, readOnly, onChange, incoming, topLeft, topRight, emptyHint }: Props) {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [data, setDataState] = useState(initial);
  const [selection, setSelection] = useState<string[]>([]);
  const [linkId, setLinkId] = useState("");
  const [editing, setEditing] = useState("");
  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: 1 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  /** Tecla A: seleção múltipla ligada (cada clique soma; arrastar no fundo seleciona a área). */
  const [multi, setMulti] = useState(false);
  /** Botão "ligar": o próximo cartão clicado recebe a ligação. */
  const [linking, setLinking] = useState(false);
  const [picking, setPicking] = useState(false);
  const [menu, setMenu] = useState<"shapes" | "templates" | "">("");
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [draft, setDraft] = useState<{ from: string; side: Side; to: Point; link?: string; end?: "from" | "to" } | null>(null);
  const [dropTarget, setDropTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const history = useRef<{ past: BoardData[]; future: BoardData[]; key: string }>({ past: [], future: [], key: "" });
  const [, bumpHistory] = useState(0);
  const live = useRef({ data, selection, linkId, editing, view, multi, linking, size });
  live.current = { data, selection, linkId, editing, view, multi, linking, size };
  const change = useRef(onChange);
  change.current = onChange;
  const linkStyle = useRef<LinkStyle | null>(null);
  const focused = useRef(false);
  const lastTap = useRef({ at: 0, x: 0, y: 0 });
  const pointers = useRef(new Map<number, Point>());
  const stopGesture = useRef<(() => void) | null>(null);

  const names = useMentionNames(useMemo(() => data.items.flatMap((item) => item.refs || []), [data.items]));

  /* ---------- dados e histórico ---------- */

  /** Muda sem registrar no histórico (durante um gesto). */
  const setLive = useCallback((next: BoardData) => {
    live.current.data = next;
    setDataState(next);
  }, []);

  const record = useCallback((before: BoardData, key = "") => {
    const stack = history.current;
    // Digitar ou arrastar uma cor vale como um passo só.
    if (!key || stack.key !== key) stack.past = [...stack.past.slice(-HISTORY + 1), before];
    stack.key = key;
    stack.future = [];
    bumpHistory((count) => count + 1);
    change.current(live.current.data);
  }, []);

  const commit = useCallback(
    (next: BoardData, key = "") => {
      const before = live.current.data;
      if (next === before) return;
      setLive(next);
      record(before, key);
    },
    [record, setLive],
  );

  const travel = useCallback(
    (back: boolean) => {
      const stack = history.current;
      const from = back ? stack.past : stack.future;
      const next = from[from.length - 1];
      if (!next) return;
      const current = live.current.data;
      if (back) {
        stack.past = stack.past.slice(0, -1);
        stack.future = [...stack.future, current];
      } else {
        stack.future = stack.future.slice(0, -1);
        stack.past = [...stack.past, current];
      }
      stack.key = "";
      setEditing("");
      setLinkId("");
      setLive(next);
      setSelection((ids) => ids.filter((id) => next.items.some((item) => item.id === id)));
      bumpHistory((count) => count + 1);
      change.current(next);
    },
    [setLive],
  );

  useEffect(() => {
    if (!incoming?.n) return;
    const before = live.current.data;
    setLive(incoming.data);
    if (incoming.undoable) record(before);
    setSelection((ids) => ids.filter((id) => incoming.data.items.some((item) => item.id === id)));
    // Só quando chega algo novo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming?.n]);

  const currentLinkStyle = () => linkStyle.current || live.current.data.links[live.current.data.links.length - 1] || DEFAULT_LINK;

  /* ---------- vista ---------- */

  const zoomAt = useCallback((factor: number, at?: Point) => {
    setView((current) => {
      const point = at || { x: live.current.size.w / 2, y: live.current.size.h / 2 };
      const zoom = clampZoom(current.zoom * factor);
      const ratio = zoom / current.zoom;
      return { zoom, x: point.x - (point.x - current.x) * ratio, y: point.y - (point.y - current.y) * ratio };
    });
  }, []);

  const showAll = useCallback((maxZoom = 1) => {
    const box = wrapRef.current?.getBoundingClientRect();
    if (box?.width) setView(fitView(live.current.data, box.width, box.height, box.width < 500 ? 28 : 80, maxZoom));
  }, []);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    linkStyle.current = readLinkStyle();
    let first = true;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width) return;
      setSize({ w: width, h: height });
      if (first) {
        first = false;
        setView(fitView(live.current.data, width, height, width < 500 ? 28 : 80));
      }
    });
    observer.observe(el);
    // Roda: precisa ser "não passivo" para segurar o zoom da página.
    const wheel = (event: WheelEvent) => {
      if ((event.target as HTMLElement).closest("[data-ui]")) return;
      event.preventDefault();
      const box = el.getBoundingClientRect();
      if (event.ctrlKey || event.metaKey) zoomAt(Math.exp(-event.deltaY * 0.01), { x: event.clientX - box.left, y: event.clientY - box.top });
      else setView((current) => ({ ...current, x: current.x - (event.shiftKey ? event.deltaY : event.deltaX), y: current.y - (event.shiftKey ? 0 : event.deltaY) }));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      observer.disconnect();
      el.removeEventListener("wheel", wheel);
      stopGesture.current?.();
    };
  }, [zoomAt]);

  const toWorld = useCallback((clientX: number, clientY: number): Point => {
    const box = wrapRef.current!.getBoundingClientRect();
    const { x, y, zoom } = live.current.view;
    return { x: (clientX - box.left - x) / zoom, y: (clientY - box.top - y) / zoom };
  }, []);

  /* ---------- ações ---------- */

  const select = useCallback((ids: string[], link = "") => {
    setSelection(ids);
    setLinkId(link);
    setPicking(false);
    if (!ids.length) setLinking(false);
  }, []);

  const startEdit = useCallback(
    (id: string) => {
      const item = itemById(live.current.data, id);
      if (readOnly || !item || item.type === "image") return;
      // Síncrono: a tecla que abriu a escrita já cai dentro do campo.
      flushSync(() => {
        select([id]);
        setEditing(id);
      });
    },
    [readOnly, select],
  );

  const finishEdit = useCallback(() => {
    const id = live.current.editing;
    if (!id) return;
    setEditing("");
    history.current.key = "";
    const item = itemById(live.current.data, id);
    // Texto solto em branco não fica no quadro.
    if (item && item.type === "text" && !item.text.trim() && !item.refs?.length) {
      commit(removeAll(live.current.data, new Set([id])));
      setSelection([]);
    }
  }, [commit]);

  const add = useCallback(
    (type: ItemType, at?: Point, changes: Partial<BoardItem> = {}, edit = true) => {
      const { view: current, size: box } = live.current;
      const center = at || { x: (box.w / 2 - current.x) / current.zoom, y: (box.h / 2 - current.y) / current.zoom };
      const item = makeItem(type, changes);
      const place = { ...item, x: center.x - item.w / 2, y: center.y - item.h / 2 };
      const spot = at || type === "highlight" ? place : freeSpot(live.current.data, place, { x: 28, y: 28 });
      const created = { ...item, x: spot.x, y: spot.y };
      commit({ ...live.current.data, items: [...live.current.data.items, created] });
      if (edit) startEdit(created.id);
      else select([created.id]);
      setMenu("");
    },
    [commit, select, startEdit],
  );

  const addFrom = useCallback(
    (id: string, side: Side) => {
      const next = addRelated(live.current.data, id, side, currentLinkStyle());
      commit(next.data);
      startEdit(next.id);
    },
    [commit, startEdit],
  );

  const removeSelected = useCallback(() => {
    const { data: current, selection: ids, linkId: link } = live.current;
    if (!ids.length && !link) return;
    commit(removeAll(current, new Set(ids), link));
    select([]);
  }, [commit, select]);

  const addImage = useCallback(
    async (file: File, at?: Point) => {
      if (!file.type.startsWith("image/")) {
        showToast({ message: "Escolha um arquivo de imagem." });
        return;
      }
      setBusy(true);
      try {
        const bitmap = await createImageBitmap(file).catch(() => null);
        const ratio = bitmap ? bitmap.height / bitmap.width : 0.7;
        const asset = await uploadToCloudinary(file, "arquivos", { fileName: file.name || "imagem.png" });
        add("image", at, { src: asset.url, w: 300, h: Math.max(40, Math.round(300 * ratio)) }, false);
      } catch (error) {
        showToast({ message: apiError(error, "Não foi possível enviar a imagem.") });
      } finally {
        setBusy(false);
      }
    },
    [add],
  );

  function addTemplate(build: () => BoardData) {
    const template = build();
    const current = live.current.data;
    const existing = boundsOf(current.items);
    const own = boundsOf(template.items)!;
    const offset = existing ? { x: existing.x + existing.w + 120 - own.x, y: existing.y - own.y } : { x: 0, y: 0 };
    const copy = copyItems(template.items, template.links, offset);
    commit({ mode: current.items.length ? current.mode : template.mode, items: [...current.items, ...copy.items], links: [...current.links, ...copy.links] });
    setMenu("");
    select([]);
    window.requestAnimationFrame(() => showAll());
  }

  function linkSelected() {
    const ids = live.current.selection;
    if (ids.length < 2) {
      setLinking(!live.current.linking);
      return;
    }
    // Vários: o primeiro selecionado liga em todos os outros.
    commit(ids.slice(1).reduce((next, id) => connect(next, ids[0], id, currentLinkStyle()), live.current.data));
  }

  function patchSelected(changes: Partial<BoardItem>, key = "") {
    const { data: current, selection: ids } = live.current;
    commit(patchItems(current, ids, (item) => ({ ...growToText({ ...item, ...changes }), ...changes })), key && `${key}:${ids.join()}`);
  }

  function patchCurrentLink(changes: Partial<BoardLink>, key = "") {
    const { data: current, linkId: id } = live.current;
    const link = current.links.find((entry) => entry.id === id);
    if (!link) return;
    commit(patchLink(current, id, changes), key && `${key}:${id}`);
    // O último visual escolhido vale para as próximas ligações.
    const { shape, tip, dash, width, color } = { ...link, ...changes };
    linkStyle.current = { shape, tip, dash, width, color };
    try {
      window.localStorage.setItem(LINK_STYLE_KEY, JSON.stringify(linkStyle.current));
    } catch {
      // Sem armazenamento: vale só nesta visita.
    }
  }

  /* ---------- gestos ---------- */

  const itemAt = useCallback((point: Point, except: Set<string> = new Set(), withHighlights = false) => {
    const hidden = hiddenIds(live.current.data);
    return [...live.current.data.items].reverse().find((item) => !except.has(item.id) && !hidden.has(item.id) && (withHighlights || item.type !== "highlight") && contains(item, point));
  }, []);

  function track(event: ReactPointerEvent, onMove: (event: PointerEvent, dx: number, dy: number) => void, onEnd: (event: PointerEvent | null, moved: boolean) => void) {
    stopGesture.current?.();
    const start = { x: event.clientX, y: event.clientY };
    const id = event.pointerId;
    let moved = false;
    const move = (next: PointerEvent) => {
      if (next.pointerId !== id) return;
      const [dx, dy] = [next.clientX - start.x, next.clientY - start.y];
      if (!moved && Math.hypot(dx, dy) < MOVE_MIN) return;
      moved = true;
      onMove(next, dx, dy);
    };
    const finish = (next: PointerEvent | null) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      stopGesture.current = null;
      onEnd(next, moved);
    };
    const up = (next: PointerEvent) => next.pointerId === id && finish(next);
    const cancel = (next: PointerEvent) => next.pointerId === id && finish(null);
    stopGesture.current = () => finish(null);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  }

  /** Dois dedos: move e dá zoom. */
  function pinch() {
    const box = wrapRef.current!.getBoundingClientRect();
    const read = () => {
      const [a, b] = [...pointers.current.values()];
      return { mid: { x: (a.x + b.x) / 2 - box.left, y: (a.y + b.y) / 2 - box.top }, distance: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
    };
    const before = { ...read(), view: live.current.view };
    const move = (event: PointerEvent) => {
      if (!pointers.current.has(event.pointerId) || pointers.current.size < 2) return;
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const now = read();
      const zoom = clampZoom((before.view.zoom * now.distance) / before.distance);
      const ratio = zoom / before.view.zoom;
      setView({ zoom, x: now.mid.x - (before.mid.x - before.view.x) * ratio, y: now.mid.y - (before.mid.y - before.view.y) * ratio });
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  function dragBackground(event: ReactPointerEvent) {
    const before = live.current.view;
    const area = !readOnly && (event.shiftKey || live.current.multi);
    const start = toWorld(event.clientX, event.clientY);
    const kept = area ? live.current.selection : [];
    track(
      event,
      (next, dx, dy) => {
        if (!area) {
          setView({ ...before, x: before.x + dx, y: before.y + dy });
          return;
        }
        const now = toWorld(next.clientX, next.clientY);
        const box = { x: Math.min(start.x, now.x), y: Math.min(start.y, now.y), w: Math.abs(now.x - start.x), h: Math.abs(now.y - start.y) };
        setMarquee(box);
        const hidden = hiddenIds(live.current.data);
        const inside = live.current.data.items.filter((item) => !hidden.has(item.id) && (item.type === "highlight" ? contains(box, item) && contains(box, { x: item.x + item.w, y: item.y + item.h }) : overlaps(box, item)));
        setSelection([...new Set([...kept, ...inside.map((item) => item.id)])]);
      },
      (last, moved) => {
        setMarquee(null);
        if (moved || !last) return;
        if (!area) select([]);
        const now = Date.now();
        const tap = lastTap.current;
        if (!readOnly && now - tap.at < 350 && Math.hypot(tap.x - last.clientX, tap.y - last.clientY) < 20) {
          lastTap.current = { at: 0, x: 0, y: 0 };
          add("note", toWorld(last.clientX, last.clientY));
        } else {
          lastTap.current = { at: now, x: last.clientX, y: last.clientY };
        }
      },
    );
  }

  function dragItem(event: ReactPointerEvent, id: string) {
    const { data: before, selection: ids, multi: adding, linking: isLinking } = live.current;
    if (isLinking && ids[0] && ids[0] !== id) {
      commit(connect(before, ids[0], id, currentLinkStyle()));
      setLinking(false);
      return;
    }
    const wasSelected = ids.includes(id);
    const add2 = event.shiftKey || adding;
    const zoom = live.current.view.zoom;
    let base = before;
    let moving = new Set<string>();
    let target = "";
    track(
      event,
      (next, dx, dy) => {
        if (readOnly) return;
        if (!moving.size) {
          let picked = wasSelected ? ids : add2 ? [...ids, id] : [id];
          // Option + arrastar: leva uma cópia e deixa o original.
          if (event.altKey) {
            const copy = duplicate(before, movingWith(before, picked), { x: 0, y: 0 });
            base = copy.data;
            picked = copy.ids;
            moving = new Set(copy.ids);
          } else {
            moving = movingWith(before, picked);
          }
          select(event.altKey ? picked : wasSelected || add2 ? picked : [id]);
        }
        let [wx, wy] = [dx / zoom, dy / zoom];
        if (next.shiftKey) ({ dx: wx, dy: wy } = lockLine(wx, wy));
        setLive(patchItems(base, moving, (item) => ({ x: Math.round(item.x + wx), y: Math.round(item.y + wy) })));
        // Organograma: sobre outro cargo, avisa que vai trocar a chefia.
        const over = base.mode === "org" && !event.altKey && ids.length <= 1 ? itemAt(toWorld(next.clientX, next.clientY), moving) : undefined;
        target = over && over.type !== "image" ? over.id : "";
        setDropTarget(target);
      },
      (_last, moved) => {
        setDropTarget("");
        if (moved && moving.size) {
          if (target) setLive(changeBoss(before, id, target));
          record(before);
          return;
        }
        if (moved) return;
        if (add2) select(wasSelected ? ids.filter((entry) => entry !== id) : [...ids, id]);
        else if (wasSelected && ids.length === 1) startEdit(id);
        else select([id]);
      },
    );
  }

  function dragCorner(event: ReactPointerEvent, id: string, corner: (typeof CORNER_KEYS)[number]) {
    const before = live.current.data;
    const { zoom } = live.current.view;
    const ids = live.current.selection.includes(id) ? live.current.selection : [id];
    track(
      event,
      (next, dx, dy) => setLive(patchItems(before, ids, (item) => resizeItem(item, corner, dx / zoom, dy / zoom, next.shiftKey))),
      (_last, moved) => moved && record(before),
    );
  }

  function dragPlus(event: ReactPointerEvent, id: string, side: Side) {
    track(
      event,
      (next) => {
        const to = toWorld(next.clientX, next.clientY);
        setDraft({ from: id, side, to });
        setDropTarget(itemAt(to, new Set([id]))?.id || "");
      },
      (last, moved) => {
        setDraft(null);
        setDropTarget("");
        if (!last) return;
        if (!moved) {
          addFrom(id, side);
          return;
        }
        const to = toWorld(last.clientX, last.clientY);
        const target = itemAt(to, new Set([id]));
        const current = live.current.data;
        if (target) {
          commit(connect(current, id, target.id, currentLinkStyle()));
          return;
        }
        // Solto no vazio: o cartão novo nasce ali, já ligado.
        const next = addRelated(current, id, side, currentLinkStyle());
        const created = itemById(next.data, next.id)!;
        commit(patchItems(next.data, [next.id], { x: to.x - created.w / 2, y: to.y - created.h / 2 }));
        startEdit(next.id);
      },
    );
  }

  function dragLinkEnd(event: ReactPointerEvent, link: BoardLink, end: "from" | "to") {
    const fixed = end === "to" ? link.from : link.to;
    track(
      event,
      (next) => {
        const to = toWorld(next.clientX, next.clientY);
        const box = itemById(live.current.data, fixed)!;
        setDraft({ from: fixed, side: sideTo(box, { x: to.x, y: to.y, w: 0, h: 0 }), to, link: link.id, end });
        setDropTarget(itemAt(to, new Set([fixed]))?.id || "");
      },
      (last, moved) => {
        setDraft(null);
        setDropTarget("");
        if (last && moved) commit(reconnect(live.current.data, link.id, end, itemAt(toWorld(last.clientX, last.clientY), new Set([fixed]))?.id || null));
      },
    );
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const el = event.target as HTMLElement;
    focused.current = true;
    if (el.closest("[data-ui]") || el.closest("textarea")) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (event.pointerType === "touch" && pointers.current.size === 2) {
      stopGesture.current?.();
      pinch();
      return;
    }
    if (event.button === 1) event.preventDefault();
    if (event.button > 1) return;
    if (live.current.editing) (document.activeElement as HTMLElement | null)?.blur?.();
    setMenu("");
    const find = (name: string) => el.closest<HTMLElement>(`[data-${name}]`)?.getAttribute(`data-${name}`) || "";
    if (event.button === 0 && !readOnly) {
      const corner = find("corner");
      const plus = find("plus");
      const end = find("end");
      const [selected] = live.current.selection;
      if (corner && selected) return dragCorner(event, find("corner-of"), corner as (typeof CORNER_KEYS)[number]);
      if (plus && selected) return dragPlus(event, selected, plus as Side);
      const link = live.current.data.links.find((entry) => entry.id === live.current.linkId);
      if (end && link) return dragLinkEnd(event, link, end as "from" | "to");
    }
    const link = find("link");
    if (event.button === 0 && link && !readOnly) {
      event.preventDefault();
      select([], link);
      return;
    }
    const item = find("item");
    if (event.button === 0 && item) {
      event.preventDefault();
      dragItem(event, item);
      return;
    }
    event.preventDefault();
    dragBackground(event);
  }

  useEffect(() => {
    const up = (event: PointerEvent) => pointers.current.delete(event.pointerId);
    const down = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) focused.current = false;
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("pointerdown", down, true);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("pointerdown", down, true);
    };
  }, []);

  /* ---------- teclado ---------- */

  const keyHandler = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keyHandler.current = (event) => {
    const el = event.target as HTMLElement;
    if (!focused.current || el.closest?.("input,textarea,select,[contenteditable=true],[role=dialog],[role=menu]")) return;
    const { data: current, selection: ids, linkId: link } = live.current;
    const command = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    const run = (action: () => void) => {
      event.preventDefault();
      action();
    };
    if (command) {
      if (key === "=" || key === "+") return run(() => zoomAt(1.2));
      if (key === "-") return run(() => zoomAt(1 / 1.2));
      if (key === "0") return run(() => showAll());
      if (key === "a") return run(() => select(current.items.map((item) => item.id)));
      if (key === "c" && ids.length) clipboard = { items: current.items.filter((item) => ids.includes(item.id)), links: current.links };
      if (readOnly) return;
      if (key === "z") return run(() => travel(!event.shiftKey));
      if (key === "y") return run(() => travel(false));
      if (key === "x" && ids.length) {
        clipboard = { items: current.items.filter((item) => ids.includes(item.id)), links: current.links };
        return run(removeSelected);
      }
      if (key === "d" && ids.length)
        return run(() => {
          const next = duplicate(current, new Set(ids));
          commit(next.data);
          select(next.ids);
        });
      return;
    }
    if (event.key === "Escape") {
      setMulti(false);
      setMenu("");
      select([]);
      return;
    }
    if (readOnly || event.altKey) return;
    if (event.key === "Delete" || event.key === "Backspace") return run(removeSelected);
    if (event.key.startsWith("Arrow") && ids.length) {
      const step = event.shiftKey ? 20 : 4;
      const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
      if (delta) return run(() => commit(patchItems(current, movingWith(current, ids), (item) => ({ x: item.x + delta[0], y: item.y + delta[1] })), `nudge:${ids.join()}`));
    }
    const single = ids.length === 1 && !link ? itemById(current, ids[0]) : undefined;
    if (event.key === "Tab" && single) return run(() => addFrom(single.id, defaultSide(current, single)));
    if (single && single.type !== "image" && !live.current.multi) {
      if (event.key === "Enter") return run(() => startEdit(single.id));
      // Qualquer letra começa a escrever: o campo abre antes de a tecla ser digitada.
      if (event.key.length === 1) return startEdit(single.id);
    }
    if (key === "a") return run(() => setMulti((on) => !on));
  };

  useEffect(() => {
    focused.current = true;
    const down = (event: KeyboardEvent) => keyHandler.current(event);
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

  const pasteHandler = useRef<(event: ClipboardEvent) => void>(() => undefined);
  pasteHandler.current = (event) => {
    const el = event.target as HTMLElement;
    if (readOnly || !focused.current || el.closest?.("input,textarea,[contenteditable=true]")) return;
    const file = [...(event.clipboardData?.files || [])].find((entry) => entry.type.startsWith("image/"));
    if (file) {
      event.preventDefault();
      void addImage(file);
      return;
    }
    if (clipboard) {
      const copy = copyItems(clipboard.items, clipboard.links, { x: 30, y: 30 });
      clipboard = { items: copy.items, links: copy.links };
      commit({ ...live.current.data, items: [...live.current.data.items, ...copy.items], links: [...live.current.data.links, ...copy.links] });
      select(copy.items.map((item) => item.id));
      return;
    }
    const text = event.clipboardData?.getData("text/plain")?.trim();
    if (text) add("card", undefined, growToText(makeItem("card", { text: text.slice(0, 5000), w: text.length > 60 ? 280 : 180, bold: false })), false);
  };
  useEffect(() => {
    const paste = (event: ClipboardEvent) => pasteHandler.current(event);
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, []);

  /* ---------- desenho ---------- */

  const hidden = useMemo(() => hiddenIds(data), [data]);
  const visible = data.items.filter((item) => !hidden.has(item.id));
  const byId = new Map(visible.map((item) => [item.id, item]));
  const selected = selection.map((id) => byId.get(id)).filter((item): item is BoardItem => Boolean(item));
  const single = selected.length === 1 ? selected[0] : null;
  const activeLink = linkId ? data.links.find((link) => link.id === linkId) : undefined;
  const inverse = 1 / view.zoom;

  const linkEnds = activeLink && byId.has(activeLink.from) && byId.has(activeLink.to) ? linkGeometry(byId.get(activeLink.from)!, byId.get(activeLink.to)!, activeLink.shape) : null;
  const draftPath = (() => {
    if (!draft) return null;
    const from = byId.get(draft.from);
    if (!from) return null;
    const side = sideTo(from, { x: draft.to.x, y: draft.to.y, w: 0, h: 0 });
    return lineBetween(sidePoint(from, side), draft.to, side, OPPOSITE[side], currentLinkStyle().shape === "straight" ? "straight" : "curve").path;
  })();

  /** Onde fica a barrinha: embaixo do que está selecionado; sem espaço, em cima. */
  const barAt = (() => {
    const bounds = selected.length ? boundsOf(selected) : linkEnds ? { ...linkEnds.mid, w: 0, h: 0 } : null;
    if (!bounds || !size.w || marquee || draft) return null;
    const left = Math.min(size.w - 8, Math.max(8, centerOf(bounds).x * view.zoom + view.x));
    const bottom = (bounds.y + bounds.h) * view.zoom + view.y;
    const room = single && !readOnly ? 40 : 18;
    const above = bounds.y * view.zoom + view.y - room - 46;
    /** A faixa da barrinha cobriria algum cartão? */
    const covers = (at: number) => {
      const strip = { x: (left - 130 - view.x) / view.zoom, y: (at - view.y) / view.zoom, w: 260 / view.zoom, h: 44 / view.zoom };
      return visible.some((item) => item.type !== "highlight" && !selection.includes(item.id) && overlaps(strip, item));
    };
    const fits = bottom + room + 50 < size.h - 64;
    const below = fits && !(covers(bottom + room) && above > 60 && !covers(above));
    const top = below ? Math.max(60, bottom + room) : Math.max(60, Math.min(above, size.h - 330));
    return { left, top };
  })();

  function renderItem(item: BoardItem) {
    const isEditing = editing === item.id;
    const isSelected = selection.includes(item.id);
    const top = item.type === "note" || item.type === "highlight" || item.type === "text";
    const color = item.type === "text" ? item.color || undefined : item.type === "highlight" ? undefined : inkFor(item.color || "#DAD5C8");
    const [title, ...rest] = item.text.split("\n");
    const leaves = item.collapsed ? leafCount(data, item.id) : 0;
    const narrow = item.type === "circle" ? item.w * 0.11 : 0;
    return (
      <div
        key={item.id}
        data-item={item.id}
        role="group"
        aria-label={item.text.split("\n")[0] || { note: "Post-it", card: "Cartão", circle: "Círculo", highlight: "Destaque", text: "Texto", image: "Imagem" }[item.type]}
        className={`absolute flex text-charcoal ${readOnly ? "" : "cursor-pointer"} ${item.type === "note" ? "shadow-[0_6px_14px_rgba(0,0,0,.18)]" : ""}`}
        style={{
          left: item.x,
          top: item.y,
          width: item.w,
          height: item.h,
          borderRadius: cornerRadius(item),
          background: item.type === "text" || item.type === "image" ? undefined : item.type === "highlight" ? `${item.color || "#E0AC47"}29` : item.color || "#DAD5C8",
          border: item.type === "highlight" ? `1.5px solid ${item.color || "#E0AC47"}99` : undefined,
          color,
          outline: isSelected || dropTarget === item.id ? `${(dropTarget === item.id ? 3 : 2) * inverse}px solid var(--tan)` : undefined,
          outlineOffset: 2 * inverse,
          alignItems: top ? "flex-start" : "center",
          padding: item.type === "image" ? 0 : `${item.type === "text" ? 4 : PADDING}px ${PADDING + narrow}px`,
          fontFamily: item.font === "default" ? undefined : fontFamily(item.font),
          fontSize: item.size,
          lineHeight: 1.28,
          fontWeight: item.bold ? 600 : 400,
          textAlign: item.align,
        }}
      >
        {item.type === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.src} alt="" draggable={false} className="h-full w-full object-cover" style={{ borderRadius: cornerRadius(item) }} />
        ) : (
          <div className="w-full min-w-0">
            {isEditing ? (
              <TextInput
                item={item}
                onText={(text) => commit(patchItems(live.current.data, [item.id], (current) => growToText({ ...current, text })), `text:${item.id}`)}
                onDone={finishEdit}
                onMention={() => {
                  finishEdit();
                  select([item.id]);
                  setPicking(true);
                }}
                onTab={() => {
                  finishEdit();
                  addFrom(item.id, defaultSide(live.current.data, itemById(live.current.data, item.id)!));
                }}
              />
            ) : (
              <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                {hasSubtitle(item) ? (
                  <>
                    {title}
                    {rest.length ? <div style={{ fontSize: `${SUB_SCALE}em`, fontWeight: 400, opacity: 0.72 }}>{rest.join("\n")}</div> : null}
                  </>
                ) : (
                  item.text || (item.type === "text" ? <span className="opacity-40">Texto</span> : "")
                )}
              </div>
            )}
            {(item.refs || []).map((ref) => (
              <div key={ref.id} className="flex items-center gap-1" style={{ fontSize: `${SUB_SCALE}em`, fontWeight: 400, justifyContent: item.align === "center" ? "center" : item.align === "right" ? "flex-end" : undefined }}>
                <button
                  type="button"
                  data-ui
                  disabled={isGone(ref.id)}
                  className={`min-w-0 truncate ${isGone(ref.id) ? "line-through opacity-50" : "underline-offset-2 opacity-80 hover:underline"}`}
                  title={isGone(ref.id) ? "Este item foi apagado" : "Abrir"}
                  onClick={() => void router.push(mentionHref(ref))}
                >
                  @ {names(ref.id) || "…"}
                </button>
                {isSelected && !readOnly ? (
                  <button type="button" data-ui aria-label="Tirar a menção" className="opacity-60 hover:opacity-100" onClick={() => commit(patchItems(live.current.data, [item.id], { refs: (item.refs || []).filter((entry) => entry.id !== ref.id) }))}>
                    ×
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
        {leaves ? (
          <button
            type="button"
            data-ui
            className="absolute -bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-tan px-2 text-[11px] font-semibold leading-5 text-on-accent"
            style={{ fontFamily: "inherit" }}
            title="Expandir ramo"
            onClick={() => commit(patchItems(live.current.data, [item.id], { collapsed: undefined }))}
          >
            +{leaves}
          </button>
        ) : null}
        {isSelected && !readOnly && !isEditing
          ? CORNER_KEYS.map((corner) => (
              <span
                key={corner}
                data-corner={corner}
                data-corner-of={item.id}
                className="absolute rounded-full border-2 border-tan bg-white"
                style={{
                  width: 12 * inverse,
                  height: 12 * inverse,
                  [corner.includes("n") ? "top" : "bottom"]: -7 * inverse,
                  [corner.includes("w") ? "left" : "right"]: -7 * inverse,
                  cursor: corner === "nw" || corner === "se" ? "nwse-resize" : "nesw-resize",
                }}
              />
            ))
          : null}
        {single?.id === item.id && !readOnly && !isEditing && !linking && item.type !== "highlight"
          ? plusSides(data, item).map((side) => (
              <button
                key={side}
                type="button"
                data-plus={side}
                aria-label={`Criar cartão ligado ${SIDE_LABEL[side]}`}
                title="Clique para criar um cartão ligado; arraste até outro para ligar"
                className="absolute flex items-center justify-center rounded-full bg-white text-[#1F1C18] shadow-soft hover:bg-tan"
                style={{ width: 22 * inverse, height: 22 * inverse, fontSize: 14 * inverse, ...PLUS_STYLE[side](22 * inverse) }}
              >
                <LuPlus />
              </button>
            ))
          : null}
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      className={`relative h-full w-full touch-none select-none overflow-hidden bg-canvas ${linking || multi ? "cursor-crosshair" : ""}`}
      style={{
        backgroundImage: "radial-gradient(rgb(128 122 112 / .28) 1px, transparent 1.2px)",
        backgroundSize: `${24 * view.zoom * (view.zoom < 0.5 ? 2 : 1)}px ${24 * view.zoom * (view.zoom < 0.5 ? 2 : 1)}px`,
        backgroundPosition: `${view.x}px ${view.y}px`,
      }}
      onPointerDown={onPointerDown}
      onDragOver={(event) => !readOnly && event.preventDefault()}
      onDrop={(event) => {
        const file = event.dataTransfer.files[0];
        if (readOnly || !file) return;
        event.preventDefault();
        void addImage(file, toWorld(event.clientX, event.clientY));
      }}
    >
      <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${view.x}px,${view.y}px) scale(${view.zoom})` }}>
        {visible.filter((item) => item.type === "highlight").map(renderItem)}
        <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width="1" height="1">
          {data.links.map((link) => {
            const [from, to] = [byId.get(link.from), byId.get(link.to)];
            if (!from || !to || draft?.link === link.id) return null;
            const geometry = linkGeometry(from, to, link.shape);
            const color = link.color || LINK_COLOR;
            return (
              <g key={link.id}>
                {linkId === link.id ? <path d={geometry.path} fill="none" stroke={color} strokeOpacity={0.3} strokeWidth={link.width + 8} strokeLinecap="round" /> : null}
                <path d={geometry.path} fill="none" stroke={color} strokeWidth={link.width} strokeDasharray={dashArray(link.dash, link.width).join(" ") || undefined} strokeLinecap={link.dash === "dotted" ? "round" : undefined} />
                {tipPaths(geometry, link.tip, link.width).map((path, index) => (
                  <path key={index} d={path} fill={color} />
                ))}
                <path data-link={link.id} d={geometry.path} fill="none" stroke="transparent" strokeWidth={Math.max(18 * inverse, link.width + 8)} style={{ pointerEvents: "stroke", cursor: "pointer" }} />
              </g>
            );
          })}
          {draftPath ? <path d={draftPath} fill="none" stroke="#E0AC47" strokeWidth={2 * inverse} strokeDasharray={`${6 * inverse} ${4 * inverse}`} /> : null}
        </svg>
        {visible.filter((item) => item.type !== "highlight").map(renderItem)}
        {linkEnds && !readOnly && !draft
          ? (["from", "to"] as const).map((end) => {
              const point = end === "from" ? linkEnds.start : linkEnds.end;
              return (
                <span
                  key={end}
                  data-end={end}
                  title="Arraste até outro cartão para mudar a ligação"
                  className="absolute cursor-grab rounded-full border-2 border-tan bg-white"
                  style={{ width: 14 * inverse, height: 14 * inverse, left: point.x - 7 * inverse, top: point.y - 7 * inverse }}
                />
              );
            })
          : null}
        {marquee ? <div className="absolute border border-tan bg-tan/10" style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h, borderWidth: inverse }} /> : null}
      </div>

      {data.items.length || readOnly ? null : (
        <p className="pointer-events-none absolute inset-x-6 top-1/2 -translate-y-1/2 text-center text-[13.5px] text-charcoal/50">{emptyHint || "Dê dois cliques no fundo para criar um post-it ou escolha um item na barra abaixo."}</p>
      )}

      {topLeft ? (
        <div data-ui className="absolute left-3 top-3 z-10 max-w-[calc(100%-7.5rem)]">
          {topLeft}
        </div>
      ) : null}
      {topRight ? (
        <div data-ui className="absolute right-3 top-3 z-10">
          {topRight}
        </div>
      ) : null}

      {barAt && !readOnly && (selected.length || activeLink) ? (
        <FloatingBar key={activeLink?.id || selection.join()} left={barAt.left} top={barAt.top} width={size.w}>
          {picking && single ? (
            <RefPicker
              exclude={(single.refs || []).map((ref) => ref.id)}
              onClose={() => setPicking(false)}
              onPick={(target) => {
                rememberMentionName(target.id, target.name);
                commit(patchItems(live.current.data, [single.id], (item) => growToText({ ...item, refs: [...(item.refs || []), { type: target.type, id: target.id }] })));
                setPicking(false);
              }}
            />
          ) : activeLink ? (
            <LinkBar
              link={activeLink}
              onPatch={patchCurrentLink}
              onInvert={() => commit(patchLink(live.current.data, activeLink.id, { from: activeLink.to, to: activeLink.from }))}
              onDelete={removeSelected}
            />
          ) : (
            <ItemBar
              items={selected}
              leaves={single ? leafCount(data, single.id) : 0}
              linking={linking}
              onPatch={patchSelected}
              onType={(type) =>
                commit(
                  patchItems(live.current.data, selection, (item) => {
                    if (item.type === "image") return {};
                    const even = type === "note" || type === "circle";
                    const side = Math.max(item.w, item.h);
                    return growToText({ ...item, type, ...(even ? { w: side, h: side } : {}), color: type === "text" ? "" : item.color || "#DAD5C8" });
                  }),
                )
              }
              onCollapse={() => single && commit(patchItems(live.current.data, [single.id], { collapsed: single.collapsed ? undefined : true }))}
              onLink={linkSelected}
              onMention={() => setPicking(true)}
              onAction={(action) => {
                const current = live.current.data;
                const ids = new Set(live.current.selection);
                if (action === "delete") removeSelected();
                else if (action === "duplicate") {
                  const next = duplicate(current, ids);
                  commit(next.data);
                  select(next.ids);
                } else if (action === "branch" && single) select([single.id, ...branchOf(current, single.id)]);
                else if (action !== "branch") commit(reorder(current, ids, action));
              }}
            />
          )}
        </FloatingBar>
      ) : null}

      {linking || multi ? (
        <p className="pointer-events-none absolute left-1/2 top-16 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-tan px-3 py-1 text-[12px] font-semibold text-on-accent">
          {linking ? "Clique no cartão que vai receber a ligação" : "Seleção múltipla ligada (A ou Esc desliga)"}
        </p>
      ) : null}

      {menu ? (
        <div data-ui className="absolute bottom-[68px] left-1/2 z-10 grid -translate-x-1/2 grid-cols-3 gap-1 rounded-2xl border border-charcoal/10 bg-surface p-2 shadow-soft">
          {menu === "shapes" ? (
            <>
              <MenuTile icon={<LuCircle />} label="Círculo" onClick={() => add("circle")} />
              <MenuTile icon={<LuHighlighter />} label="Destaque" onClick={() => add("highlight")} />
              <MenuTile icon={<LuImage />} label={busy ? "Enviando…" : "Imagem"} onClick={() => fileRef.current?.click()} />
            </>
          ) : (
            BUILT_IN.map((template) => <MenuTile key={template.key} icon={<LuLayoutGrid />} label={template.label} onClick={() => addTemplate(template.build)} />)
          )}
        </div>
      ) : null}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void addImage(file);
        }}
      />

      {readOnly ? null : (
        <div data-ui className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-charcoal/10 bg-surface p-1 shadow-soft max-sm:left-2 max-sm:translate-x-0" role="toolbar" aria-label="Ferramentas do quadro">
          <BarButton label="Post-it" onClick={() => add("note")}>
            <LuStickyNote />
          </BarButton>
          <BarButton label="Cartão" onClick={() => add("card")}>
            <LuSquare />
          </BarButton>
          <BarButton label="Texto solto" onClick={() => add("text")}>
            <LuType />
          </BarButton>
          <BarButton label="Círculo, destaque e imagem" active={menu === "shapes"} onClick={() => setMenu(menu === "shapes" ? "" : "shapes")}>
            <LuShapes />
          </BarButton>
          <BarButton label="Modelos" active={menu === "templates"} onClick={() => setMenu(menu === "templates" ? "" : "templates")}>
            <LuLayoutGrid />
          </BarButton>
          <span className="mx-0.5 h-5 w-px shrink-0 bg-charcoal/10" />
          <BarButton label="Selecionar vários (A)" active={multi} onClick={() => setMulti(!multi)}>
            <LuMousePointer2 />
          </BarButton>
          <BarButton label="Desfazer (⌘Z)" disabled={!history.current.past.length} onClick={() => travel(true)}>
            <LuUndo2 />
          </BarButton>
          <BarButton label="Refazer (⇧⌘Z)" disabled={!history.current.future.length} onClick={() => travel(false)}>
            <LuRedo2 />
          </BarButton>
        </div>
      )}
      <div data-ui className="absolute bottom-3 right-3 z-10 flex items-center rounded-full border border-charcoal/10 bg-surface p-1 shadow-soft max-sm:bottom-[64px] max-sm:right-2">
        <BarButton label="Diminuir o zoom" onClick={() => zoomAt(1 / 1.2)}>
          <LuMinus />
        </BarButton>
        <button type="button" className="min-w-12 text-center text-[12.5px] font-semibold tabular-nums text-charcoal max-sm:hidden" title="Voltar para 100%" onClick={() => zoomAt(1 / view.zoom)}>
          {Math.round(view.zoom * 100)}%
        </button>
        <BarButton label="Aumentar o zoom" onClick={() => zoomAt(1.2)}>
          <LuPlus />
        </BarButton>
        <BarButton label="Ver tudo (⌘0)" onClick={() => showAll()}>
          <LuScan />
        </BarButton>
      </div>
    </div>
  );
}

function MenuTile({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" className="flex w-[92px] flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-center text-[11.5px] leading-tight text-charcoal/75 hover:bg-charcoal/[0.07] hover:text-charcoal" onClick={onClick}>
      <span className="text-[18px]">{icon}</span>
      {label}
    </button>
  );
}

/** Prende a barrinha dentro da tela, qualquer que seja a largura dela. */
function FloatingBar({ left, top, width, children }: { left: number; top: number; width: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [own, setOwn] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setOwn(el.offsetWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const x = Math.min(width - own - 8, Math.max(8, left - own / 2));
  return (
    <div ref={ref} data-ui className="absolute z-20 max-w-[calc(100%-16px)]" style={{ left: x, top, visibility: own ? undefined : "hidden" }}>
      {children}
    </div>
  );
}

function TextInput({ item, onText, onDone, onMention, onTab }: { item: BoardItem; onText: (text: string) => void; onDone: () => void; onMention: () => void; onTab: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0";
    el.style.height = `${el.scrollHeight}px`;
  }, [item.text, item.w, item.size]);
  return (
    <textarea
      ref={ref}
      value={item.text}
      rows={1}
      maxLength={5000}
      aria-label="Texto do cartão"
      className="block w-full resize-none select-text overflow-hidden border-0 bg-transparent p-0 text-inherit focus:outline-none"
      style={{ font: "inherit", textAlign: "inherit", color: "inherit" }}
      onChange={(event) => {
        const el = event.currentTarget;
        const at = el.selectionStart;
        // "@" no começo de uma palavra abre a busca de notas e quadros.
        if (el.value.length === item.text.length + 1 && el.value[at - 1] === "@" && (at === 1 || /\s/.test(el.value[at - 2]))) {
          onMention();
          return;
        }
        onText(el.value);
      }}
      onBlur={onDone}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") event.currentTarget.blur();
        else if (event.key === "Tab") {
          event.preventDefault();
          onTab();
        }
      }}
    />
  );
}

