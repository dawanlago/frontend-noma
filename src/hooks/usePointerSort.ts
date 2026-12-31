import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

/** Onde soltar: dentro de `list`, antes de `before` (vazio = no fim). */
export interface SortTarget {
  list: string;
  before: string;
}

/**
 * Arrastar para reordenar pela alça ⠿, com mouse ou dedo. As listas levam `data-sort-list="<tipo>:<id>"` e os
 * itens `data-sort-item="<tipo>:<id>"`. O item só muda de lugar ao soltar; enquanto isso, `target` diz onde
 * desenhar a linha de destino.
 */
export function usePointerSort(onDrop: (kind: string, id: string, target: SortTarget) => void) {
  const [drag, setDrag] = useState<{ kind: string; id: string } | null>(null);
  const [target, setTarget] = useState<SortTarget | null>(null);
  const live = useRef<{ target: SortTarget | null; stop: (() => void) | null }>({ target: null, stop: null });
  const drop = useRef(onDrop);
  drop.current = onDrop;

  useEffect(() => () => live.current.stop?.(), []);

  const start = useCallback((event: ReactPointerEvent, kind: string, id: string) => {
    if (event.button !== 0) return;
    event.preventDefault();
    live.current.stop?.();
    let frame = 0;
    const at = { x: event.clientX, y: event.clientY };
    setDrag({ kind, id });

    const locate = () => {
      const lists = Array.from(document.querySelectorAll<HTMLElement>(`[data-sort-list^="${kind}:"]`));
      const list = lists.find((el) => {
        const box = el.getBoundingClientRect();
        return at.y >= box.top - 4 && at.y <= box.bottom + 4;
      });
      let next: SortTarget | null = null;
      if (list) {
        const items = Array.from(list.querySelectorAll<HTMLElement>(`[data-sort-item^="${kind}:"]`));
        const before = items.find((el) => {
          const box = el.getBoundingClientRect();
          return at.y < box.top + box.height / 2;
        });
        next = { list: list.dataset.sortList!.slice(kind.length + 1), before: before ? before.dataset.sortItem!.slice(kind.length + 1) : "" };
      }
      if (next?.list === live.current.target?.list && next?.before === live.current.target?.before) return;
      live.current.target = next;
      setTarget(next);
    };
    // Perto da borda da janela, a página anda sozinha.
    const tick = () => {
      const speed = at.y < 90 ? -10 : at.y > window.innerHeight - 60 ? 10 : 0;
      if (speed) window.scrollBy(0, speed);
      locate();
      frame = window.requestAnimationFrame(tick);
    };
    const move = (moved: PointerEvent) => {
      at.x = moved.clientX;
      at.y = moved.clientY;
    };
    const finish = (commit: boolean) => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
      const to = live.current.target;
      live.current = { target: null, stop: null };
      setDrag(null);
      setTarget(null);
      if (commit && to) drop.current(kind, id, to);
    };
    const up = () => {
      locate();
      finish(true);
    };
    const cancel = () => finish(false);
    const key = (pressed: KeyboardEvent) => {
      if (pressed.key === "Escape") finish(false);
    };
    live.current = { target: null, stop: cancel };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    frame = window.requestAnimationFrame(tick);
  }, []);

  return { drag, target, start };
}
