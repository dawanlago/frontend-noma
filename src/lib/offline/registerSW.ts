/** Telas pré-carregadas para abrir sem conexão (as demais ficam disponíveis depois de abertas uma vez). */
export const WARM_ROUTES = ["/", "/atividades", "/agenda", "/projetos", "/espacos", "/anotacoes", "/roteiros", "/crm"];
const WARMED_KEY = "noma:sw-warmed";

/**
 * Registra o service worker (public/sw.js). Em produção sempre; em desenvolvimento só com
 * localStorage "noma:sw" = "on" (para não atrapalhar o hot reload) — sem isso, remove um registro antigo.
 */
export function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  let enabled = process.env.NODE_ENV === "production";
  try {
    if (!enabled) enabled = localStorage.getItem("noma:sw") === "on";
  } catch {
    // Sem localStorage.
  }
  if (!enabled) {
    void navigator.serviceWorker.getRegistrations().then((registrations) => registrations.forEach((registration) => void registration.unregister()));
    return;
  }
  void navigator.serviceWorker
    .register("/sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then((registration) => {
      // Uma vez por sessão, com o sistema já carregado.
      try {
        if (sessionStorage.getItem(WARMED_KEY)) return;
        sessionStorage.setItem(WARMED_KEY, "1");
      } catch {
        // segue
      }
      window.setTimeout(() => registration.active?.postMessage({ type: "warm", routes: WARM_ROUTES }), 5000);
    })
    .catch(() => undefined);
}
