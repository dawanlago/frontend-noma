import { useEffect, useRef } from "react";
import { api } from "@/lib/api";

/** Intervalo da leitura enquanto a Agenda está aberta (os avisos do Google costumam chegar antes). */
const POLL_MS = 3 * 60_000;

/**
 * Traz para o Noma o que foi alterado no Google Agenda (horário, título, descrição) ao abrir a tela,
 * ao voltar para a aba e a cada poucos minutos. Chama `onChange` quando alguma atividade mudou.
 * Sem Google conectado a API só responde "not_connected" (custo desprezível).
 */
export function useGoogleCalendarSync(onChange: () => unknown) {
  const callback = useRef(onChange);
  callback.current = onChange;

  useEffect(() => {
    let stopped = false;
    let running = false;
    const run = async () => {
      if (running || stopped || document.visibilityState !== "visible" || !navigator.onLine) return;
      running = true;
      try {
        const { data } = await api.post<{ data: { status: string; updated?: number; detached?: number } }>("/google/sync");
        if (!stopped && ((data.data.updated || 0) > 0 || (data.data.detached || 0) > 0)) await callback.current();
      } catch {
        // Silencioso: a agenda continua funcionando com o que já tem.
      } finally {
        running = false;
      }
    };
    void run();
    const timer = window.setInterval(run, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void run();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
}
