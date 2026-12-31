import axios, { AxiosError, type AxiosAdapter, type AxiosInstance, type AxiosRequestConfig, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import { showToast } from "@/components/ui/Toast";
import { idbAll, idbAvailable, idbClear, idbDelete, idbEntries, idbGet, idbPut } from "./idb";
import { getOfflineStatus, setOfflineStatus } from "./status";

/*
 * Modo offline do cliente da API (envolve o adapter do axios; nada muda para quem chama `api`).
 *
 * Leitura: as respostas GET das telas principais (atividades, agenda, projetos, anotações/espaços,
 * CRM) ficam salvas no IndexedDB, separadas por usuário + empresa. Sem conexão (ou com o servidor
 * fora do ar) a mesma chamada devolve a última resposta salva, e o aviso "Você está offline" aparece.
 *
 * Escrita: só um conjunto pequeno de ações entra na fila quando não há conexão — criar atividade,
 * editar/concluir/reabrir atividade ou demanda, criar e editar anotação, editar roteiro e mandar
 * mensagem no espaço. Várias edições do mesmo registro viram um envio só. A tela recebe uma resposta provisória (com `offlinePending: true`) e a ação é reenviada, em ordem, quando a
 * conexão volta. Se o servidor recusar, a ação fica na fila marcada com erro para revisão. Anotação que
 * outra pessoa mudou nesse meio tempo não é sobrescrita: o texto escrito offline vira uma cópia.
 */

const AUTH_TOKEN_KEY = "noma_token";
const ORG_KEY = "noma:org";

/** GETs guardados para leitura offline (caminho relativo à API, sem a query). */
const CACHEABLE: RegExp[] = [
  /^\/auth\/me$/,
  /^\/orgs$/,
  /^\/users$/,
  /^\/options$/,
  /^\/settings$/,
  /^\/tasks(\/[^/]+)?$/,
  /^\/agenda$/,
  /^\/task-labels$/,
  /^\/projects(\/.*)?$/,
  /^\/notes(\/[^/]+)?$/,
  /^\/tools\/script\/documents(\/[a-f0-9]{24})?$/,
  /^\/note-spaces(\/[^/]+(\/messages)?)?$/,
  /^\/leads(\/[^/]+)?$/,
  /^\/funnels$/,
  /^\/labels$/,
  /^\/contacts$/,
  /^\/google\/status$/,
];

/** Id provisório no formato de ObjectId (24 hex), reconhecível pelo prefixo. */
const TEMP_PREFIX = "0ff1";
const TEMP_ID = /0ff1[0-9a-f]{20}/g;
const HAS_TEMP_ID = /0ff1[0-9a-f]{20}/;

export interface OutboxItem {
  id?: number;
  scope: string;
  method: "post" | "patch";
  url: string;
  data: Record<string, unknown>;
  label: string;
  status: "pending" | "error";
  error?: string;
  createdAt: number;
  /** Id provisório do registro criado (trocado pelo real depois do envio). */
  tempId?: string;
}

interface CacheEntry {
  data: unknown;
  savedAt: number;
}

type ReplayConfig = AxiosRequestConfig & { offlineReplay?: boolean };

// ---------- identificação ----------

function userIdFromToken(token: string): string {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), "=")));
    return typeof payload.userId === "string" ? payload.userId : "";
  } catch {
    return "";
  }
}

function header(config: InternalAxiosRequestConfig, name: string): string {
  const headers = config.headers as unknown as { get?: (key: string) => unknown } & Record<string, unknown>;
  const value = typeof headers?.get === "function" ? headers.get(name) : headers?.[name];
  return value ? String(value) : "";
}

/** "usuário|empresa" da requisição: tudo no cache e na fila é separado por isso. */
function scopeOf(config: InternalAxiosRequestConfig): string | null {
  const userId = userIdFromToken(header(config, "Authorization").replace(/^Bearer\s+/i, ""));
  return userId ? `${userId}|${header(config, "X-Org-Id")}` : null;
}

export function currentScope(): string | null {
  if (typeof window === "undefined") return null;
  const userId = userIdFromToken(localStorage.getItem(AUTH_TOKEN_KEY) || "");
  return userId ? `${userId}|${localStorage.getItem(ORG_KEY) || ""}` : null;
}

function pathOf(config: InternalAxiosRequestConfig): { path: string; query: string } | null {
  let url = config.url || "";
  if (/^https?:\/\//i.test(url)) {
    try {
      const target = new URL(url);
      const base = new URL(config.baseURL || "", window.location.href);
      const basePath = base.pathname.replace(/\/+$/, "");
      if (target.origin !== base.origin || !target.pathname.startsWith(basePath)) return null;
      url = target.pathname.slice(basePath.length) + target.search;
    } catch {
      return null;
    }
  }
  const [path, query = ""] = url.split("?");
  return { path: path.startsWith("/") ? path : `/${path}`, query };
}

function stableParams(params: unknown): string {
  if (!params || typeof params !== "object") return "";
  return Object.entries(params as Record<string, unknown>)
    .filter(([, value]) => value !== undefined && value !== null)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join("&");
}

const cacheKey = (scope: string, path: string, query = "", params?: unknown) => `${scope}|${path}?${[query, stableParams(params)].filter(Boolean).join("&")}`;

function bodyOf(config: InternalAxiosRequestConfig): Record<string, unknown> {
  if (!config.data) return {};
  if (typeof config.data === "string") {
    try {
      const parsed = JSON.parse(config.data);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof config.data === "object" ? (config.data as Record<string, unknown>) : {};
}

export function isNetworkError(error: unknown) {
  return axios.isAxiosError(error) && !error.response && error.code !== AxiosError.ERR_CANCELED;
}

/** O adapter recebe o corpo ainda em texto (o axios converte depois): guarda já convertido. */
function parseJson(data: unknown): unknown {
  if (typeof data !== "string") return data;
  try {
    return JSON.parse(data);
  } catch {
    return undefined;
  }
}

function respond(config: InternalAxiosRequestConfig, data: unknown, status = 200): AxiosResponse {
  return { data, status, statusText: "Offline", headers: {}, config, request: {} } as AxiosResponse;
}

// ---------- ids provisórios ----------

let idMap: Record<string, string> = {};

function makeTempId() {
  const random = Array.from(crypto.getRandomValues(new Uint8Array(10)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${TEMP_PREFIX}${random}`;
}

function rewriteIds<T>(value: T): T {
  if (!Object.keys(idMap).length) return value;
  const text = JSON.stringify(value);
  if (text === undefined || !HAS_TEMP_ID.test(text)) return value;
  return JSON.parse(text.replace(TEMP_ID, (id) => idMap[id] || id));
}

function rewriteUrl(url: string | undefined) {
  return url ? url.replace(TEMP_ID, (id) => idMap[id] || id) : url;
}

// ---------- cache ----------

function walk(value: unknown, id: string, visit: (item: Record<string, unknown>) => void, depth = 0) {
  if (!value || typeof value !== "object" || depth > 5) return;
  if (Array.isArray(value)) {
    value.forEach((item) => walk(item, id, visit, depth + 1));
    return;
  }
  const record = value as Record<string, unknown>;
  if (record._id === id) visit(record);
  Object.values(record).forEach((child) => {
    if (child && typeof child === "object") walk(child, id, visit, depth + 1);
  });
}

async function scopeEntries(scope: string) {
  return (await idbEntries<CacheEntry>("cache")).filter(([key]) => key.startsWith(`${scope}|`));
}

async function findCachedEntity(scope: string, id: string): Promise<Record<string, unknown> | null> {
  let found: Record<string, unknown> | null = null;
  for (const [, entry] of await scopeEntries(scope)) {
    walk(entry.data, id, (item) => {
      // Prefere a versão mais completa (detalhe tem mais campos que a lista).
      if (!found || Object.keys(item).length > Object.keys(found).length) found = item;
    });
  }
  return found;
}

async function patchCachedEntity(scope: string, id: string, patch: Record<string, unknown>) {
  for (const [key, entry] of await scopeEntries(scope)) {
    let changed = false;
    walk(entry.data, id, (item) => {
      Object.assign(item, patch);
      changed = true;
    });
    if (changed) await idbPut("cache", entry, key);
  }
}

async function addToCachedLists(scope: string, path: string, entity: Record<string, unknown>, append: boolean) {
  for (const [key, entry] of await scopeEntries(scope)) {
    if (!key.startsWith(`${scope}|${path}?`)) continue;
    const list = (entry.data as { data?: unknown })?.data;
    if (!Array.isArray(list)) continue;
    if (append) list.push(entity);
    else list.unshift(entity);
    await idbPut("cache", entry, key);
  }
}

/** Apaga as respostas salvas (sair da conta / sessão expirada). A fila de envio fica: é da pessoa e só volta a ser enviada para ela. */
export async function clearOfflineCache() {
  if (!idbAvailable()) return;
  try {
    await idbClear("cache");
  } catch {
    // Sem IndexedDB (navegação privada): nada salvo.
  }
  setOfflineStatus({ servingCache: false, outbox: [] });
}

// ---------- fila de envio ----------

interface QueueRule {
  kind: "create" | "toggle" | "edit";
  label: string;
  append?: boolean;
  defaults?: (userId: string, body: Record<string, unknown>) => Record<string, unknown>;
}

const NOTE_PATH = /^\/notes\/[a-f0-9]{24}$/;

/** Revisão de uma anotação antes e depois do envio da fila: o editor aberto ainda manda a antiga. */
const syncedRevs = new Map<string, { from: number; to: number }>();

async function queuedPatch(scope: string, url: string) {
  return (await idbAll<OutboxItem>("outbox")).find((item) => item.scope === scope && item.status === "pending" && item.method === "patch" && rewriteUrl(item.url) === url);
}

const onlyDoneFields = (body: Record<string, unknown>) => {
  const keys = Object.keys(body);
  return keys.length > 0 && keys.every((key) => key === "done" || key === "status");
};

function queueRule(method: string, path: string, body: Record<string, unknown>): QueueRule | null {
  const title = typeof body.title === "string" ? body.title : "";
  if (method === "post" && path === "/tasks") {
    return {
      kind: "create",
      label: `Nova atividade: ${title || "sem título"}`,
      defaults: (userId) => ({
        ownerId: userId,
        title: "",
        type: "",
        dueDate: "",
        time: "",
        status: "todo",
        done: false,
        notes: "",
        duration: 60,
        assigneeIds: [],
        assignees: [],
        comments: [],
        commentsCount: 0,
        steps: [],
        files: [],
        attachments: [],
        customFields: [],
        labelIds: [],
      }),
    };
  }
  if (method === "post" && path === "/notes") {
    return {
      kind: "create",
      label: `Nova anotação: ${title || "sem título"}`,
      defaults: (userId) => ({ ownerId: userId, ownerName: "Você", kind: "nota", shared: false, title: "", content: "", order: 0, shares: [], attachments: [], checklist: [] }),
    };
  }
  const message = path.match(/^\/note-spaces\/([^/]+)\/messages$/);
  if (method === "post" && message) {
    const text = typeof body.text === "string" ? body.text : "";
    return {
      kind: "create",
      append: true,
      label: `Mensagem: ${text.length > 40 ? `${text.slice(0, 40)}…` : text}`,
      defaults: (userId) => ({ spaceId: message[1], authorId: userId, authorName: "Você", kind: "message", text: "" }),
    };
  }
  if (method === "patch" && (/^\/tasks\/[^/]+$/.test(path) || /^\/projects\/[^/]+\/tasks\/[^/]+$/.test(path)) && onlyDoneFields(body)) {
    const done = "status" in body ? body.status === "done" : Boolean(body.done);
    return { kind: "toggle", label: done ? "Concluir atividade" : "Reabrir atividade" };
  }
  if (method === "patch" && Object.keys(body).length) {
    if (/^\/tasks\/[^/]+$/.test(path) || /^\/projects\/[^/]+\/tasks\/[^/]+$/.test(path)) return { kind: "edit", label: "Editar atividade" };
    if (NOTE_PATH.test(path)) return { kind: "edit", label: "Editar anotação" };
    if (/^\/tools\/script\/documents\/[a-f0-9]{24}$/.test(path)) return { kind: "edit", label: "Editar roteiro" };
  }
  return null;
}

export async function refreshOutboxStatus() {
  const scope = currentScope();
  if (!scope || !idbAvailable()) return;
  try {
    const items = (await idbAll<OutboxItem>("outbox")).filter((item) => item.scope === scope);
    setOfflineStatus({
      outbox: items.map((item) => ({ id: item.id!, label: item.label, status: item.status, error: item.error, createdAt: item.createdAt })),
    });
  } catch {
    // Sem IndexedDB.
  }
}

async function enqueue(config: InternalAxiosRequestConfig, scope: string, path: string, query: string, body: Record<string, unknown>, rule: QueueRule, offline = true) {
  const now = new Date();
  const userId = scope.split("|")[0];
  const url = query ? `${path}?${query}` : path;
  let data: unknown;
  const item: OutboxItem = { scope, method: config.method as "post" | "patch", url, data: body, label: rule.label, status: "pending", createdAt: now.getTime() };

  if (rule.kind === "create") {
    const tempId = makeTempId();
    const entity = { ...rule.defaults?.(userId, body), ...body, _id: tempId, createdAt: now.toISOString(), updatedAt: now.toISOString(), offlinePending: true };
    item.tempId = tempId;
    await idbPut("cache", { data: { data: entity }, savedAt: now.getTime() } satisfies CacheEntry, cacheKey(scope, `${path}/${tempId}`));
    await addToCachedLists(scope, path, entity, Boolean(rule.append));
    data = { data: entity };
  } else {
    const id = path.split("/").pop() || "";
    const patch: Record<string, unknown> = { ...body, offlinePending: true };
    // A revisão é a que o servidor conhece: só muda quando o envio acontece.
    delete patch.rev;
    if ("status" in body || "done" in body) {
      const done = "status" in body ? body.status === "done" : Boolean(body.done);
      patch.done = done;
      patch.status = "status" in body ? body.status : done ? "done" : "todo";
    }
    const current = await findCachedEntity(scope, id);
    await patchCachedEntity(scope, id, patch);
    if (current?.title) item.label = `${rule.label}: ${String(current.title)}`;
    data = { data: { ...(current || { _id: id }), ...patch } };
    // Outra mudança do mesmo registro na fila: junta as duas (vale o último valor de cada campo).
    const queued = await queuedPatch(scope, url);
    if (queued) {
      item.id = queued.id;
      item.createdAt = queued.createdAt;
      const firstRev = "rev" in queued.data ? { rev: queued.data.rev } : {};
      item.data = { ...queued.data, ...body, ...firstRev };
      if ("status" in body && !("done" in body)) delete item.data.done;
      if ("done" in body && !("status" in body)) delete item.data.status;
    }
  }

  await idbPut("outbox", item);
  if (offline) setOfflineStatus({ offline: true });
  await refreshOutboxStatus();
  return respond(config, data, rule.kind === "create" ? 201 : 200);
}

let instanceRef: AxiosInstance | null = null;
let replaying = false;

/** Reenvia a fila desta pessoa/empresa, em ordem. Para no primeiro erro de rede ou do servidor (5xx). */
export async function replayOutbox() {
  const scope = currentScope();
  if (!instanceRef || replaying || !scope || !idbAvailable()) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  replaying = true;
  let sent = 0;
  let again = false;
  try {
    const items = (await idbAll<OutboxItem>("outbox")).filter((item) => item.scope === scope && item.status === "pending").sort((a, b) => (a.id || 0) - (b.id || 0));
    if (!items.length) return;
    setOfflineStatus({ syncing: true });
    for (const item of items) {
      try {
        const response = await instanceRef.request({ method: item.method, url: rewriteUrl(item.url), data: rewriteIds(item.data), offlineReplay: true } as ReplayConfig);
        const realId = (response.data as { data?: { _id?: string } })?.data?._id;
        if (item.tempId && realId) {
          idMap = { ...idMap, [item.tempId]: realId };
          await idbPut("meta", idMap, "idMap");
        }
        const noteId = NOTE_PATH.test(rewriteUrl(item.url) || "") ? realId : "";
        const newRev = (response.data as { data?: { rev?: number } })?.data?.rev;
        if (noteId && item.method === "patch" && typeof item.data.rev === "number" && typeof newRev === "number") syncedRevs.set(noteId, { from: item.data.rev, to: newRev });
        // Mudou de novo enquanto enviava: a versão mais nova continua na fila.
        const latest = await idbGet<OutboxItem>("outbox", item.id!);
        if (latest && JSON.stringify(latest.data) !== JSON.stringify(item.data)) {
          await idbPut("outbox", { ...latest, data: typeof newRev === "number" && "rev" in latest.data ? { ...latest.data, rev: newRev } : latest.data });
          again = true;
        } else {
          await idbDelete("outbox", item.id!);
        }
        sent += 1;
      } catch (error) {
        if (isNetworkError(error)) {
          setOfflineStatus({ offline: true });
          break;
        }
        const response = (error as AxiosError<{ error?: string }>).response;
        if (!response || response.status >= 500) break;
        // Outra pessoa mudou a anotação enquanto isso: o texto daqui vira uma cópia, sem apagar o dela.
        if (response.status === 409 && item.method === "patch" && NOTE_PATH.test(rewriteUrl(item.url) || "")) {
          const saved = (await idbGet<OutboxItem>("outbox", item.id!)) || item;
          // O envio anterior chegou e só a resposta se perdeu: o servidor já tem este texto.
          const server = (response.data as { data?: Record<string, unknown> | null })?.data;
          if (server && ["title", "content"].every((field) => !(field in saved.data) || saved.data[field] === server[field])) {
            await idbDelete("outbox", item.id!);
            sent += 1;
            continue;
          }
          const cached = await findCachedEntity(scope, item.url.split("/").pop() || "");
          const title = String(saved.data.title || cached?.title || "Anotação");
          await idbPut("outbox", {
            ...saved,
            method: "post",
            url: "/notes",
            data: { kind: cached?.kind || "nota", title: `${title} (cópia offline)`, content: String(saved.data.content ?? cached?.content ?? "") },
            label: `Cópia offline: ${title}`,
          } satisfies OutboxItem);
          again = true;
          showToast({ message: `"${title}" foi alterada por outra pessoa. O que você escreveu sem internet foi salvo em uma cópia.`, duration: 9000 });
          continue;
        }
        // Recusado (validação, sem acesso, registro apagado...): fica para revisão.
        const message = response.data?.error || `Erro ${response.status}`;
        await idbPut("outbox", { ...item, status: "error", error: message } satisfies OutboxItem);
        showToast({ message: `Não foi possível sincronizar "${item.label}": ${message}`, duration: 9000 });
      }
    }
  } catch {
    // IndexedDB indisponível.
  } finally {
    replaying = false;
    setOfflineStatus({ syncing: false, ...(sent ? { lastSynced: getOfflineStatus().lastSynced + sent } : {}) });
    await refreshOutboxStatus();
    if (sent && typeof window !== "undefined") window.dispatchEvent(new CustomEvent("noma:offline-synced", { detail: { sent } }));
    if (again) void replayOutbox();
  }
}

/** Ação recusada: tentar de novo (volta a pendente) ou descartar. */
export async function retryOutboxItem(id: number) {
  const item = await idbGet<OutboxItem>("outbox", id);
  if (!item) return;
  await idbPut("outbox", { ...item, status: "pending", error: undefined });
  await refreshOutboxStatus();
  await replayOutbox();
}

export async function discardOutboxItem(id: number) {
  await idbDelete("outbox", id);
  await refreshOutboxStatus();
}

// ---------- adapter ----------

function markOnline() {
  const status = getOfflineStatus();
  if (status.offline || status.servingCache) {
    setOfflineStatus({ offline: false, servingCache: false });
    if (status.outbox.some((item) => item.status === "pending")) void replayOutbox();
  }
}

function offlineAdapter(base: AxiosAdapter): AxiosAdapter {
  return async (config) => {
    if (typeof window === "undefined" || !idbAvailable()) return base(config);
    if ((config as ReplayConfig).offlineReplay) return base(config);
    config.url = rewriteUrl(config.url);
    const method = (config.method || "get").toLowerCase();
    const scope = scopeOf(config);
    const target = pathOf(config);
    const browserOffline = !navigator.onLine;

    if (method === "get" && scope && target && CACHEABLE.some((pattern) => pattern.test(target.path))) {
      const key = cacheKey(scope, target.path, target.query, config.params);
      const fromCache = async () => {
        const entry = await idbGet<CacheEntry>("cache", key).catch(() => undefined);
        if (!entry) return null;
        setOfflineStatus({ offline: true, servingCache: true });
        return respond(config, JSON.parse(JSON.stringify(entry.data)));
      };
      if (browserOffline) {
        const cached = await fromCache();
        if (cached) return cached;
        setOfflineStatus({ offline: true });
        throw new AxiosError("Network Error", AxiosError.ERR_NETWORK, config);
      }
      try {
        const response = await base(config);
        markOnline();
        // Buscas por texto variam demais: não vale guardar.
        const params = (config.params || {}) as Record<string, unknown>;
        if (!params.q && !params.search) {
          // Fora do caminho da resposta: a tela recebe os dados antes de converter e gravar a cópia offline.
          const raw = response.data;
          window.setTimeout(() => {
            const data = parseJson(raw);
            if (data !== undefined) void idbPut("cache", { data, savedAt: Date.now() } satisfies CacheEntry, key).catch(() => undefined);
          }, 0);
        }
        return response;
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        const cached = await fromCache();
        if (cached) return cached;
        setOfflineStatus({ offline: true });
        throw error;
      }
    }

    const body = method === "post" || method === "patch" ? bodyOf(config) : {};
    const rule = scope && target ? queueRule(method, target.path, body) : null;
    if (rule && scope && target && browserOffline) return enqueue(config, scope, target.path, target.query, body, rule);
    if (rule && scope && target && rule.kind !== "create") {
      // Ainda há mudança deste registro para enviar: entra depois dela, para não chegar fora de ordem.
      const waiting = await queuedPatch(scope, target.query ? `${target.path}?${target.query}` : target.path).catch(() => undefined);
      if (waiting) {
        const response = await enqueue(config, scope, target.path, target.query, body, rule, false);
        void replayOutbox();
        return response;
      }
      const synced = syncedRevs.get(target.path.split("/").pop() || "");
      if (synced && NOTE_PATH.test(target.path) && body.rev === synced.from) config.data = JSON.stringify({ ...body, rev: synced.to });
    }
    try {
      const response = await base(config);
      markOnline();
      return response;
    } catch (error) {
      if (isNetworkError(error)) {
        setOfflineStatus({ offline: true });
        if (rule && scope && target) return enqueue(config, scope, target.path, target.query, body, rule);
      } else if (axios.isAxiosError(error) && error.response) {
        markOnline();
      }
      throw error;
    }
  };
}

/** Liga o modo offline no cliente da API (chamado uma vez em lib/api.ts). */
export function installOffline(instance: AxiosInstance) {
  if (typeof window === "undefined" || instanceRef) return;
  instanceRef = instance;
  instance.defaults.adapter = offlineAdapter(axios.getAdapter(instance.defaults.adapter));
  if (!idbAvailable()) return;
  void idbGet<Record<string, string>>("meta", "idMap")
    .then((saved) => {
      if (saved) idMap = { ...saved, ...idMap };
    })
    .catch(() => undefined);
  setOfflineStatus({ offline: !navigator.onLine });
  window.addEventListener("online", () => {
    setOfflineStatus({ offline: false });
    void replayOutbox();
  });
  window.addEventListener("offline", () => setOfflineStatus({ offline: true }));
  // Servidor fora do ar com o navegador "online": tenta reenviar de tempos em tempos.
  window.setInterval(() => {
    const status = getOfflineStatus();
    if (navigator.onLine && status.outbox.some((item) => item.status === "pending")) void replayOutbox();
  }, 30_000);
  window.setTimeout(() => {
    void refreshOutboxStatus().then(() => replayOutbox());
  }, 1500);
}
