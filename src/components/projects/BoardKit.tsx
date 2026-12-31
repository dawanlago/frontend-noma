import { forwardRef, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type HTMLAttributes, type ReactNode, type RefObject } from "react";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { HiOutlineCheck, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlineEllipsisHorizontal } from "react-icons/hi2";

/**
 * Peças do quadro estilo Trello usadas no CRM de quadros, na página do projeto e na visão geral:
 * colunas do mesmo tamanho que crescem com os cartões até o fim da tela (e rolam por dentro),
 * cartões iguais e arrastar com o mouse, o dedo (toque longo) ou o teclado (Alt + setas).
 *
 * O arrastar usa eventos de ponteiro (não o arrastar nativo do HTML), então funciona igual no Chrome,
 * Safari, Firefox e no celular, e mostra uma linha onde o cartão vai cair.
 */

export interface BoardDrop {
  id: string;
  /** Coluna de origem. */
  from: string;
  /** Coluna de destino. */
  to: string;
  /** Posição na coluna de destino, contando os cartões dela sem o arrastado. */
  index: number;
}

interface DragStart {
  id: string;
  col: string;
  el: HTMLElement;
  x: number;
  y: number;
  pointerId: number;
  touch: boolean;
  timer?: number;
}

interface Over {
  col: string;
  index: number;
}

/**
 * Estado do arrastar fora do React: a página não redesenha a cada movimento, só a coluna que muda
 * (as colunas e listas assinam o que precisam). Um quadro e a caixa de entrada dividem o mesmo estado.
 */
export interface DragStore {
  get: () => DragState;
  set: (next: Partial<DragState>) => void;
  subscribe: (listener: () => void) => () => void;
}

interface DragState {
  dragId: string;
  over: Over | null;
}

function createDragStore(): DragStore {
  let state: DragState = { dragId: "", over: null };
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set: (next) => {
      state = { ...state, ...next };
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function useDragStore(): DragStore {
  const [store] = useState(createDragStore);
  return store;
}

/** Só redesenha quando o valor escolhido (texto, número ou booleano) muda. */
function useDragValue<T extends string | number | boolean>(store: DragStore, pick: (state: DragState) => T): T {
  return useSyncExternalStore(
    store.subscribe,
    () => pick(store.get()),
    () => pick(store.get()),
  );
}

/** Trecho de uma coluna que muda enquanto se arrasta (ex.: grupos viram uma lista só). */
export function DragAware({ store, col, children }: { store: DragStore; col: string; children: (state: { dragging: boolean; isOver: boolean }) => ReactNode }) {
  const dragging = useDragValue(store, (state) => Boolean(state.dragId));
  const isOver = useDragValue(store, (state) => state.over?.col === col);
  return <>{children({ dragging, isOver })}</>;
}

const NO_DRAG = "button, a, input, textarea, select, label, [contenteditable='true'], [data-no-drag]";
const EDGE = 48;

/** Nova ordem dos ids da coluna de destino depois de soltar (sem o arrastado, inserido em `index`). */
export function reorderIds(ids: string[], id: string, index: number) {
  const without = ids.filter((item) => item !== id);
  const at = Math.max(0, Math.min(index, without.length));
  return [...without.slice(0, at), id, ...without.slice(at)];
}

/**
 * Arrastar cartões entre colunas e dentro da coluna. `rootRef` = área do quadro (colunas com
 * `data-drop-col`, cartões com `data-drag-id`). `canDrop` decide se a coluna aceita o cartão.
 */
export function useBoardDrag({
  rootRef,
  onDrop,
  canDrop,
  disabled = false,
  store: shared,
}: {
  rootRef: RefObject<HTMLElement>;
  onDrop: (drop: BoardDrop) => void;
  canDrop?: (id: string, from: string, to: string) => boolean;
  disabled?: boolean;
  /** Estado dividido com outro painel (ex.: caixa de entrada e quadro). */
  store?: DragStore;
}) {
  const own = useDragStore();
  const store = shared || own;
  const start = useRef<DragStart | null>(null);
  const active = useRef(false);
  const overRef = useRef<Over | null>(null);
  const ghost = useRef<HTMLElement | null>(null);
  /** Regra que apaga o cartão de origem enquanto ele é arrastado. */
  const fade = useRef<HTMLStyleElement | null>(null);
  const seen = useRef({ x: -1, y: -1 });
  const offset = useRef({ x: 0, y: 0 });
  const pointer = useRef({ x: 0, y: 0 });
  const frame = useRef(0);
  // Callbacks sempre atuais sem recriar os ouvintes.
  const dropRef = useRef(onDrop);
  const canRef = useRef(canDrop);
  dropRef.current = onDrop;
  canRef.current = canDrop;

  const setOverIfChanged = useCallback((next: Over | null) => {
    const current = overRef.current;
    if (current?.col === next?.col && current?.index === next?.index) return;
    overRef.current = next;
    store.set({ over: next });
  }, [store]);

  /** Coluna e posição sob o ponteiro. */
  const locate = useCallback((): Over | null => {
    const root = rootRef.current;
    const drag = start.current;
    if (!root || !drag) return null;
    const { x, y } = pointer.current;
    const hit = document.elementFromPoint(x, y);
    const column = hit?.closest<HTMLElement>("[data-drop-col]");
    if (!column || !root.contains(column)) return null;
    const col = column.dataset.dropCol || "";
    if (canRef.current && !canRef.current(drag.id, drag.col, col)) return null;
    const cards = [...column.querySelectorAll<HTMLElement>("[data-drag-id]")].filter((card) => card.dataset.dragId !== drag.id);
    let index = 0;
    for (const card of cards) {
      const rect = card.getBoundingClientRect();
      if (y > rect.top + rect.height / 2) index += 1;
    }
    return { col, index };
  }, [rootRef]);

  /** Rolagem automática perto das bordas (coluna e quadro) enquanto arrasta. */
  const tick = useCallback(() => {
    if (!active.current) return;
    const { x, y } = pointer.current;
    const root = rootRef.current;
    let scrolled = false;
    if (root) {
      const rect = root.getBoundingClientRect();
      // Arrastando de fora das colunas (caixa de entrada), quem rola é o quadro dentro da área.
      const scroller = root.querySelector<HTMLElement>("[data-board-scroll]") || root;
      const left = scroller.getBoundingClientRect().left;
      const before = scroller.scrollLeft;
      if (x > rect.right - EDGE) scroller.scrollLeft += 14;
      else if (x < left + EDGE && x > left - EDGE) scroller.scrollLeft -= 14;
      if (scroller.scrollLeft !== before) scrolled = true;
      const column = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop-col]");
      const list = column?.querySelector<HTMLElement>("[data-col-scroll]");
      if (list) {
        const box = list.getBoundingClientRect();
        const top = list.scrollTop;
        if (y < box.top + EDGE) list.scrollTop -= 12;
        else if (y > box.bottom - EDGE) list.scrollTop += 12;
        if (list.scrollTop !== top) scrolled = true;
      }
    }
    const page = window.scrollY;
    if (y < EDGE) window.scrollBy(0, -12);
    else if (y > window.innerHeight - EDGE) window.scrollBy(0, 12);
    if (window.scrollY !== page) scrolled = true;
    // Ponteiro parado e nada rolou: não precisa medir os cartões de novo.
    if (scrolled || seen.current.x !== x || seen.current.y !== y) {
      seen.current = { x, y };
      setOverIfChanged(locate());
    }
    frame.current = window.requestAnimationFrame(tick);
  }, [locate, rootRef, setOverIfChanged]);

  const preventTouchScroll = useCallback((event: TouchEvent) => {
    if (active.current) event.preventDefault();
  }, []);

  const cleanup = useCallback(() => {
    const drag = start.current;
    if (drag?.timer) window.clearTimeout(drag.timer);
    start.current = null;
    active.current = false;
    window.cancelAnimationFrame(frame.current);
    ghost.current?.remove();
    ghost.current = null;
    fade.current?.remove();
    fade.current = null;
    document.body.style.removeProperty("user-select");
    document.body.style.removeProperty("cursor");
    document.removeEventListener("touchmove", preventTouchScroll);
    overRef.current = null;
    if (store.get().dragId || store.get().over) store.set({ dragId: "", over: null });
  }, [preventTouchScroll, store]);

  const begin = useCallback(() => {
    const drag = start.current;
    if (!drag || active.current) return;
    active.current = true;
    const rect = drag.el.getBoundingClientRect();
    offset.current = { x: drag.x - rect.left, y: drag.y - rect.top };
    const clone = drag.el.cloneNode(true) as HTMLElement;
    clone.removeAttribute("data-drag-id");
    clone.querySelectorAll("[data-drag-id]").forEach((node) => node.removeAttribute("data-drag-id"));
    clone.setAttribute("aria-hidden", "true");
    Object.assign(clone.style, {
      position: "fixed",
      left: "0px",
      top: "0px",
      width: `${rect.width}px`,
      margin: "0",
      zIndex: "9999",
      pointerEvents: "none",
      opacity: "0.95",
      // Os cartões têm transição de 150ms: no clone ela faria o cartão correr atrás do ponteiro.
      transition: "none",
      willChange: "transform",
      transform: `translate(${rect.left}px, ${rect.top}px) rotate(2deg)`,
      boxShadow: "0 12px 32px rgba(0,0,0,.28)",
    } satisfies Partial<CSSStyleDeclaration>);
    document.body.appendChild(clone);
    ghost.current = clone;
    const style = document.createElement("style");
    style.textContent = `[data-drag-id="${CSS.escape(drag.id)}"]{opacity:.4}`;
    document.head.appendChild(style);
    fade.current = style;
    seen.current = { x: -1, y: -1 };
    document.body.style.userSelect = "none";
    document.body.style.cursor = "grabbing";
    if (drag.touch) {
      document.addEventListener("touchmove", preventTouchScroll, { passive: false });
      navigator.vibrate?.(15);
    }
    store.set({ dragId: drag.id });
    frame.current = window.requestAnimationFrame(tick);
  }, [preventTouchScroll, store, tick]);

  // Ouvintes da janela enquanto há um toque/clique em andamento.
  useEffect(() => {
    function move(event: PointerEvent) {
      const drag = start.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      pointer.current = { x: event.clientX, y: event.clientY };
      const distance = Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
      if (!active.current) {
        if (drag.touch) {
          // Mexeu o dedo antes do toque longo: é rolagem, não arrastar.
          if (distance > 8) cleanup();
          return;
        }
        if (distance < 5) return;
        begin();
      }
      if (ghost.current) ghost.current.style.transform = `translate(${event.clientX - offset.current.x}px, ${event.clientY - offset.current.y}px) rotate(2deg)`;
    }
    function up(event: PointerEvent) {
      const drag = start.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      if (!active.current) {
        cleanup();
        return;
      }
      pointer.current = { x: event.clientX, y: event.clientY };
      const target = locate();
      const result = target ? { id: drag.id, from: drag.col, to: target.col, index: target.index } : null;
      // O clique que vem depois de soltar não abre o cartão.
      const swallow = (click: MouseEvent) => {
        click.preventDefault();
        click.stopPropagation();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 50);
      cleanup();
      if (result) dropRef.current(result);
    }
    function cancel(event: PointerEvent) {
      if (start.current && event.pointerId === start.current.pointerId) cleanup();
    }
    function key(event: KeyboardEvent) {
      if (event.key === "Escape" && active.current) cleanup();
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
    };
  }, [begin, cleanup, locate]);

  useEffect(() => cleanup, [cleanup]);

  /** Alt + ↑/↓ muda a ordem; Alt + ←/→ leva para a coluna vizinha. */
  const keyMove = useCallback(
    (event: React.KeyboardEvent<HTMLElement>, id: string, col: string) => {
      if (!event.altKey || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
      const root = rootRef.current;
      if (!root) return;
      event.preventDefault();
      event.stopPropagation();
      const columns = [...root.querySelectorAll<HTMLElement>("[data-drop-col]")];
      const current = columns.findIndex((column) => column.dataset.dropCol === col);
      const idsIn = (column?: HTMLElement) => [...(column?.querySelectorAll<HTMLElement>("[data-drag-id]") || [])].map((card) => card.dataset.dragId || "");
      const own = idsIn(columns[current]);
      const position = own.indexOf(id);
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        const index = position + (event.key === "ArrowUp" ? -1 : 1);
        if (position < 0 || index < 0 || index > own.length - 1) return;
        dropRef.current({ id, from: col, to: col, index });
      } else {
        const step = event.key === "ArrowLeft" ? -1 : 1;
        for (let next = current + step; next >= 0 && next < columns.length; next += step) {
          const to = columns[next].dataset.dropCol || "";
          if (canRef.current && !canRef.current(id, col, to)) continue;
          dropRef.current({ id, from: col, to, index: idsIn(columns[next]).length });
          break;
        }
      }
      // O cartão muda de lugar: devolve o foco a ele.
      window.setTimeout(() => root.querySelector<HTMLElement>(`[data-drag-id="${CSS.escape(id)}"]`)?.focus(), 60);
    },
    [rootRef],
  );

  /** Atributos de cada cartão arrastável. */
  const cardProps = useCallback(
    (id: string, col: string) => ({
      "data-drag-id": id,
      "data-drag-col": col,
      onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
        if (disabled || event.button !== 0 || start.current) return;
        const blocker = (event.target as HTMLElement).closest(NO_DRAG);
        if (blocker && blocker !== event.currentTarget && event.currentTarget.contains(blocker)) return;
        const touch = event.pointerType === "touch";
        pointer.current = { x: event.clientX, y: event.clientY };
        start.current = { id, col, el: event.currentTarget, x: event.clientX, y: event.clientY, pointerId: event.pointerId, touch };
        // No toque: segurar um instante para arrastar (deslizar logo rola a tela).
        if (touch) start.current.timer = window.setTimeout(begin, 280);
      },
      onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => keyMove(event, id, col),
      // Sem o arrastar nativo (links e imagens), que cancelaria o arrastar do cartão.
      onDragStart: (event: React.DragEvent<HTMLElement>) => event.preventDefault(),
      onContextMenu: (event: React.MouseEvent<HTMLElement>) => {
        if (active.current || start.current?.touch) event.preventDefault();
      },
    }),
    [begin, disabled, keyMove],
  );

  return { store, cardProps };
}

/**
 * Altura disponível para as colunas: do topo do quadro até o fim da tela.
 * As colunas usam como altura máxima (crescem com os cartões até aí e rolam por dentro).
 */
export function useFillHeight(ref: RefObject<HTMLElement>, deps: unknown[] = [], { min = 320, bottom = 24 }: { min?: number; bottom?: number } = {}) {
  const [height, setHeight] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    const measure = () => {
      const el = ref.current;
      if (!el) return;
      // Mede a partir do topo do documento (independe de quanto a página já rolou).
      const top = el.getBoundingClientRect().top + window.scrollY;
      const available = window.innerHeight - top - bottom;
      // Quadro abaixo da dobra (celular): a altura da tela menos as barras fixas.
      const fallback = window.innerHeight - (window.innerWidth < 1024 ? 64 : 0) - bottom - 56;
      setHeight(Math.max(min, Math.round(available >= min ? available : fallback)));
    };
    measure();
    const late = window.setTimeout(measure, 120);
    window.addEventListener("resize", measure);
    return () => {
      window.clearTimeout(late);
      window.removeEventListener("resize", measure);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return height;
}

/** Faixa reservada embaixo das colunas para a barra de rolagem lateral. */
const SCROLLBAR_SPACE = 14;

/** Altura máxima das colunas dentro de um BoardScroller com esta altura. */
export function columnMax(height?: number) {
  return height === undefined ? undefined : height - SCROLLBAR_SPACE;
}

/**
 * Área do quadro: colunas lado a lado, alinhadas no topo. Com `height`, ocupa a tela até embaixo mesmo com
 * poucos cartões: a barra de rolagem lateral fica sempre no rodapé, não solta logo abaixo das colunas.
 */
export const BoardScroller = forwardRef<HTMLDivElement, { children: ReactNode; store: DragStore; className?: string; height?: number }>(function BoardScroller(
  { children, store, className = "", height },
  ref,
) {
  const dragging = useDragValue(store, (state) => Boolean(state.dragId));
  const inner = useRef<HTMLDivElement | null>(null);
  const [more, setMore] = useState({ left: false, right: false });

  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      inner.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  // Setas nas laterais só quando há colunas escondidas daquele lado.
  useEffect(() => {
    const el = inner.current;
    if (!el) return;
    const measure = () => {
      const next = { left: el.scrollLeft > 8, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 8 };
      setMore((current) => (current.left === next.left && current.right === next.right ? current : next));
    };
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    [...el.children].forEach((child) => observer.observe(child));
    return () => {
      el.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [children]);

  /** Arrastar o fundo do quadro com o mouse anda para os lados. */
  function pan(event: React.PointerEvent<HTMLDivElement>) {
    const el = inner.current;
    if (!el || event.pointerType !== "mouse" || event.button !== 0) return;
    if ((event.target as HTMLElement).closest(`[data-drag-id], [role='button'], ${NO_DRAG}`)) return;
    // Clique na própria barra de rolagem continua sendo dela.
    if (event.clientY > el.getBoundingClientRect().top + el.clientHeight || el.scrollWidth <= el.clientWidth) return;
    const from = { x: event.clientX, left: el.scrollLeft };
    const move = (next: PointerEvent) => {
      if (Math.abs(next.clientX - from.x) > 3) {
        document.body.style.userSelect = "none";
        document.body.style.cursor = "grabbing";
      }
      el.scrollLeft = from.left - (next.clientX - from.x);
    };
    const end = () => {
      document.body.style.removeProperty("user-select");
      document.body.style.removeProperty("cursor");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  const arrow = (side: "left" | "right") => (
    <button
      type="button"
      aria-label={side === "left" ? "Ver colunas anteriores" : "Ver próximas colunas"}
      className={`absolute top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-charcoal/[0.12] bg-surface text-charcoal shadow-lift transition hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-tan sm:flex ${side === "left" ? "left-1" : "right-1"}`}
      onClick={() => inner.current?.scrollBy({ left: (side === "left" ? -1 : 1) * Math.max(292, inner.current.clientWidth - 292), behavior: "smooth" })}
    >
      {side === "left" ? <HiOutlineChevronLeft className="h-5 w-5" /> : <HiOutlineChevronRight className="h-5 w-5" />}
    </button>
  );

  return (
    <div className="relative min-w-0">
      <div
        ref={setRef}
        data-board-scroll
        style={{ height }}
        onPointerDown={pan}
        className={`board-scroll -mx-3 flex items-start gap-3 overflow-x-auto overflow-y-hidden overscroll-x-contain px-3 sm:mx-0 sm:px-0 ${dragging ? "" : "snap-x snap-mandatory sm:snap-none"} ${className}`}
      >
        {children}
      </div>
      {more.left && !dragging ? arrow("left") : null}
      {more.right && !dragging ? arrow("right") : null}
    </div>
  );
});

export function DropLine() {
  return <div className="h-0.5 shrink-0 rounded-full bg-gold" aria-hidden />;
}

export function CountBubble({ value }: { value: number }) {
  return (
    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-charcoal/[0.08] px-1.5 text-[11px] font-semibold tabular-nums text-charcoal/70">{value}</span>
  );
}

interface BoardColumnProps {
  id: string;
  title: ReactNode;
  /** Nome em texto (rótulos de acessibilidade). */
  label: string;
  count: number;
  /** Altura máxima (px): a coluna cresce com os cartões até ela e rola por dentro. */
  maxHeight?: number;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  /** Estado do arrastar: destaca a coluna enquanto um cartão passa por cima. */
  store: DragStore;
  /** Destaque fixo (ex.: coluna em foco). */
  highlight?: boolean;
  /** Ao lado do contador (ex.: % da etapa, menu). */
  headerExtra?: ReactNode;
  /** Linha abaixo do título (ex.: dica, barra da etapa). */
  subheader?: ReactNode;
  /** Rodapé fixo (ex.: "Adicionar cartão"). */
  footer?: ReactNode;
  /** Ocupa a largura que sobra (poucas colunas, telas largas). */
  fluid?: boolean;
  /** Retângulo fixo: ocupa sempre a altura toda (`maxHeight`) e divide a largura da tela com as outras. */
  fill?: boolean;
  children: ReactNode;
}

/** Coluna (etapa) do quadro: cabeçalho com contador e recolher, cartões com rolagem e rodapé. */
export function BoardColumn({
  id,
  title,
  label,
  count,
  maxHeight,
  collapsed = false,
  onToggleCollapse,
  store,
  highlight = false,
  headerExtra,
  subheader,
  footer,
  fluid = false,
  fill = false,
  children,
}: BoardColumnProps) {
  const isOver = useDragValue(store, (state) => state.over?.col === id);
  const ring = highlight || isOver ? "border-gold/60 bg-charcoal/[0.06]" : "border-charcoal/[0.08] bg-charcoal/[0.03]";
  if (collapsed) {
    return (
      <section
        data-drop-col={id}
        aria-label={`${label} (recolhida)`}
        className={`flex w-12 shrink-0 flex-col items-center gap-3 self-stretch rounded-2xl border py-3 transition ${ring}`}
        style={maxHeight ? { maxHeight } : undefined}
      >
        <button type="button" className="btn-ghost !h-7 !w-7" aria-label={`Expandir ${label}`} title="Expandir coluna" onClick={onToggleCollapse}>
          <HiOutlineChevronRight className="h-4 w-4" />
        </button>
        <CountBubble value={count} />
        <span className="truncate text-[12.5px] font-semibold text-charcoal [writing-mode:vertical-rl]">{label}</span>
      </section>
    );
  }
  return (
    <section
      data-drop-col={id}
      aria-label={label}
      className={`flex w-[85vw] shrink-0 snap-start flex-col rounded-2xl border transition sm:w-[280px] ${fill ? "lg:w-auto lg:min-w-[200px] lg:flex-1" : fluid ? "lg:w-auto lg:min-w-[260px] lg:flex-1" : ""} ${ring}`}
      style={maxHeight ? (fill ? { height: maxHeight } : { maxHeight }) : undefined}
    >
      <header className="shrink-0 px-3 pb-2 pt-2.5">
        <div className="flex min-h-7 items-center justify-between gap-2">
          <h3 className="min-w-0 truncate text-[13px] font-semibold text-charcoal" title={label}>
            {title}
          </h3>
          <span className="flex shrink-0 items-center gap-1">
            {headerExtra}
            <CountBubble value={count} />
            {onToggleCollapse ? (
              <button type="button" className="btn-ghost !h-7 !w-7" aria-label={`Recolher ${label}`} title="Recolher coluna" onClick={onToggleCollapse}>
                <HiOutlineChevronLeft className="h-4 w-4" />
              </button>
            ) : null}
          </span>
        </div>
        {subheader}
      </header>
      <div data-col-scroll className="flex min-h-[48px] flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2 [scrollbar-width:thin]">
        {children}
      </div>
      {footer ? <div className="shrink-0 px-2 pb-2">{footer}</div> : null}
    </section>
  );
}

/** Lista de cartões com a linha de "cai aqui" na posição certa. */
export function DropList<T>({
  items,
  colId,
  store,
  getId,
  render,
  empty,
}: {
  items: T[];
  colId: string;
  store: DragStore;
  getId: (item: T) => string;
  render: (item: T, index: number) => ReactNode;
  empty?: ReactNode;
}) {
  const here = useDragValue(store, (state) => (state.over?.col === colId ? state.over.index : -1));
  const dragId = useDragValue(store, (state) => state.dragId);
  // Os mesmos elementos entre um movimento e outro: o React só insere a linha, sem redesenhar os cartões.
  const cards = useMemo(() => items.map((item, index) => ({ id: getId(item), node: render(item, index) })), [items, getId, render]);
  // O índice conta os cartões sem o arrastado.
  let visible = 0;
  const nodes: ReactNode[] = [];
  cards.forEach(({ id, node }) => {
    if (id !== dragId) {
      if (visible === here) nodes.push(<DropLine key={`drop-${id}`} />);
      visible += 1;
    }
    nodes.push(node);
  });
  if (here >= visible && here >= 0) nodes.push(<DropLine key="drop-end" />);
  return (
    <>
      {nodes}
      {!items.length && here < 0 ? empty : null}
    </>
  );
}

/** Classe padrão do cartão do quadro (igual nas três telas). */
export function boardCardClass({ selected = false, extra = "" }: { selected?: boolean; extra?: string }) {
  return `card-muted relative shrink-0 cursor-pointer select-none border p-3 transition duration-150 [-webkit-touch-callout:none] focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40 ${
    selected ? "border-gold/70 shadow-soft" : "border-transparent hover:border-charcoal/[0.12]"
  } ${extra}`;
}

/** Cartão básico (div) com os atributos de arrastar. */
export const BoardCardShell = forwardRef<HTMLElement, HTMLAttributes<HTMLElement> & { selected?: boolean; style?: CSSProperties }>(function BoardCardShell(
  { selected, className = "", children, ...rest },
  ref,
) {
  return (
    <article ref={ref} className={boardCardClass({ selected, extra: className })} {...rest}>
      {children}
    </article>
  );
});

export function EmptyColumn({ children = "Arraste um cartão para cá" }: { children?: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-charcoal/[0.12] px-3 py-4 text-center text-[12px] text-charcoal/45">{children}</p>;
}

export interface OverflowItem {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  /** Marca de ligado/desligado (ex.: "Mostrar arquivados"). */
  checked?: boolean;
  hint?: string;
  danger?: boolean;
}

/** Botão "⋯" com as ações secundárias do cabeçalho. */
export function OverflowMenu({ items, label = "Mais ações", plain = false }: { items: (OverflowItem | null | false)[]; label?: string; plain?: boolean }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const shown = items.filter(Boolean) as OverflowItem[];
  if (!shown.length) return null;
  return (
    <>
      <button
        type="button"
        className={plain ? "btn-ghost !h-9 !w-9 shrink-0" : "btn-secondary !h-9 !w-9 shrink-0 !p-0"}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        <HiOutlineEllipsisHorizontal className="h-5 w-5" />
      </button>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        {shown.map((item) => (
          <MenuItem
            key={item.label}
            onClick={() => {
              setAnchor(null);
              item.onClick();
            }}
          >
            <span className={`flex w-full items-center gap-2.5 text-[13px] ${item.danger ? "text-burgundy" : ""}`} title={item.hint}>
              {item.icon ? <span className="flex h-4 w-4 shrink-0 items-center justify-center text-charcoal/60">{item.icon}</span> : null}
              <span className="min-w-0 flex-1">{item.label}</span>
              {item.checked ? <HiOutlineCheck className="h-4 w-4 shrink-0 text-tan" aria-label="ligado" /> : null}
            </span>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
