import { useEffect, useRef } from "react";

const EVERY_MS = 30_000;

/** A pessoa está digitando em algum campo? (atualizar agora poderia apagar o que ela escreve). */
function isTyping() {
  const element = document.activeElement as HTMLElement | null;
  return Boolean(element && (/^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName) || element.isContentEditable));
}

/**
 * Mantém uma janela aberta em dia com o que outras pessoas mudam: atualiza ao voltar para a aba e a
 * cada 30 s, nunca enquanto a pessoa digita. `refresh` recebe `stillFree()`: confira antes de aplicar a resposta.
 */
export function useLiveRefresh(active: boolean, refresh: (stillFree: () => boolean) => void) {
  const callback = useRef(refresh);
  callback.current = refresh;
  useEffect(() => {
    if (!active) return;
    let alive = true;
    const free = () => alive && !isTyping();
    const run = () => {
      if (document.visibilityState === "visible" && navigator.onLine && free()) callback.current(free);
    };
    const timer = window.setInterval(run, EVERY_MS);
    window.addEventListener("focus", run);
    document.addEventListener("visibilitychange", run);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", run);
      document.removeEventListener("visibilitychange", run);
    };
  }, [active]);
}
