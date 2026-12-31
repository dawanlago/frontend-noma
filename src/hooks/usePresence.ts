import { useEffect } from "react";
import { api } from "@/lib/api";

const EVERY_MS = 60_000;
const IDLE_MS = 5 * 60_000;

/** Presença automática: avisa que o site está aberto e se a pessoa está mexendo. Ninguém aperta botão. */
export function usePresence(userId: string | undefined) {
  useEffect(() => {
    if (!userId) return;
    let lastMove = Date.now();
    let lastPing = 0;
    const ping = () => {
      if (!navigator.onLine) return;
      lastPing = Date.now();
      void api.post("/presence", { active: !document.hidden && Date.now() - lastMove < IDLE_MS }).catch(() => undefined);
    };
    const moved = () => {
      const wasIdle = Date.now() - lastMove > IDLE_MS;
      lastMove = Date.now();
      // Voltou depois de um tempo parada: aparece online na hora.
      if (wasIdle && Date.now() - lastPing > 5_000) ping();
    };
    const shown = () => {
      if (document.hidden) return;
      lastMove = Date.now();
      if (Date.now() - lastPing > 20_000) ping();
    };
    ping();
    const timer = window.setInterval(ping, EVERY_MS);
    const events = ["pointerdown", "pointermove", "keydown", "scroll"] as const;
    events.forEach((name) => window.addEventListener(name, moved, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", shown);
    return () => {
      window.clearInterval(timer);
      events.forEach((name) => window.removeEventListener(name, moved, { capture: true }));
      document.removeEventListener("visibilitychange", shown);
    };
  }, [userId]);
}
