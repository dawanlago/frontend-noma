import type { AxiosAdapter, AxiosInstance, AxiosResponse, InternalAxiosRequestConfig } from "axios";

/*
 * Cache em memória (stale-while-revalidate) das listas de apoio que quase toda tela pede de novo:
 * opções, configurações, etiquetas, funis, campos personalizados, usuários, empresas.
 *
 * - Até FRESH_MS: devolve da memória, sem ir ao servidor.
 * - De FRESH_MS a STALE_MS: devolve da memória na hora e atualiza em segundo plano.
 * - Pedidos iguais ao mesmo tempo viram um só.
 * - Qualquer escrita (POST/PUT/PATCH/DELETE) limpa tudo: escritas são raras e assim nenhuma
 *   tela mostra dado velho depois de salvar algo.
 * Fica separado por usuário + empresa (token e X-Org-Id) e some ao recarregar a página.
 */

export const FRESH_MS = 60_000;
export const STALE_MS = 10 * 60_000;

/** GETs cacheáveis (caminho relativo à API, sem query). */
const LOOKUPS: RegExp[] = [
  /^\/options$/,
  /^\/settings$/,
  /^\/labels$/,
  /^\/funnels$/,
  /^\/custom-fields$/,
  /^\/users$/,
  /^\/task-labels$/,
  /^\/orgs$/,
];

interface Entry {
  response: AxiosResponse;
  at: number;
}

const entries = new Map<string, Entry>();
const inflight = new Map<string, Promise<AxiosResponse>>();

export function clearApiCache() {
  entries.clear();
}

function headerOf(config: InternalAxiosRequestConfig, name: string): string {
  const headers = config.headers as unknown as { get?: (key: string) => unknown } & Record<string, unknown>;
  const value = typeof headers?.get === "function" ? headers.get(name) : headers?.[name];
  return value ? String(value) : "";
}

export function lookupPath(url: string | undefined): string | null {
  let path = (url || "").split("?")[0];
  if (/^https?:\/\//i.test(path)) return null;
  if (!path.startsWith("/")) path = `/${path}`;
  return LOOKUPS.some((pattern) => pattern.test(path)) ? path : null;
}

function keyOf(config: InternalAxiosRequestConfig): string {
  const params = Object.entries((config.params || {}) as Record<string, unknown>)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${String(value)}`)
    .join("&");
  return [headerOf(config, "Authorization"), headerOf(config, "X-Org-Id"), config.url, params].join("|");
}

/** Cópia da resposta guardada (o corpo ainda é texto: cada tela recebe seu próprio objeto). */
function replay(entry: Entry, config: InternalAxiosRequestConfig): AxiosResponse {
  return { ...entry.response, headers: { ...entry.response.headers }, config };
}

export function cacheAdapter(base: AxiosAdapter, now: () => number = Date.now): AxiosAdapter {
  const fetchAndStore = (config: InternalAxiosRequestConfig, key: string) => {
    const running = inflight.get(key);
    if (running) return running;
    const request = base(config)
      .then((original) => {
        // Cópia: o axios troca `data` (texto → objeto) no objeto que o adapter devolve.
        const response = { ...original, headers: { ...original.headers } } as AxiosResponse;
        // Só guarda respostas reais do servidor (texto JSON); as do modo offline já vêm prontas.
        if (response.status === 200 && typeof response.data === "string") entries.set(key, { response, at: now() });
        return response;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, request);
    return request;
  };

  return async (config) => {
    const method = (config.method || "get").toLowerCase();
    if (method !== "get") {
      try {
        return await base(config);
      } finally {
        entries.clear();
      }
    }
    if (!lookupPath(config.url) || (typeof navigator !== "undefined" && !navigator.onLine)) return base(config);

    const key = keyOf(config);
    const entry = entries.get(key);
    const age = entry ? now() - entry.at : Infinity;
    if (entry && age < FRESH_MS) return replay(entry, config);
    if (entry && age < STALE_MS) {
      void fetchAndStore(config, key).catch(() => undefined);
      return replay(entry, config);
    }
    const response = await fetchAndStore(config, key);
    return { ...response, config };
  };
}

/** Liga o cache no cliente da API (depois do modo offline, por fora dele). */
export function installApiCache(instance: AxiosInstance) {
  if (typeof window === "undefined" || typeof instance.defaults.adapter !== "function") return;
  instance.defaults.adapter = cacheAdapter(instance.defaults.adapter as AxiosAdapter);
}
