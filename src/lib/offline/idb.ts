/*
 * IndexedDB mínimo (sem dependências) para o modo offline:
 *  - "cache": respostas GET salvas (chave = usuário|empresa|caminho?parâmetros);
 *  - "outbox": ações feitas sem conexão, reenviadas em ordem quando a conexão volta;
 *  - "meta": ids provisórios → ids reais.
 */
const DB_NAME = "noma-offline";
const DB_VERSION = 1;
export const STORES = ["cache", "outbox", "meta"] as const;
export type StoreName = (typeof STORES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;

export function idbAvailable() {
  return typeof window !== "undefined" && typeof indexedDB !== "undefined";
}

function open(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("cache")) db.createObjectStore("cache");
        if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "id", autoIncrement: true });
        if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        reject(request.error);
      };
    });
  }
  return dbPromise;
}

function wrap<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function store(name: StoreName, mode: IDBTransactionMode) {
  const db = await open();
  return db.transaction(name, mode).objectStore(name);
}

export async function idbGet<T>(name: StoreName, key: IDBValidKey): Promise<T | undefined> {
  return wrap((await store(name, "readonly")).get(key)) as Promise<T | undefined>;
}

export async function idbPut(name: StoreName, value: unknown, key?: IDBValidKey) {
  return wrap((await store(name, "readwrite")).put(value, key));
}

export async function idbDelete(name: StoreName, key: IDBValidKey) {
  await wrap((await store(name, "readwrite")).delete(key));
}

export async function idbAll<T>(name: StoreName): Promise<T[]> {
  return wrap((await store(name, "readonly")).getAll()) as Promise<T[]>;
}

/** Pares chave/valor de um store (para varrer o cache). */
export async function idbEntries<T>(name: StoreName): Promise<[string, T][]> {
  const s = await store(name, "readonly");
  const [keys, values] = await Promise.all([wrap(s.getAllKeys()), wrap(s.getAll())]);
  return keys.map((key, index) => [String(key), values[index] as T]);
}

export async function idbClear(name: StoreName) {
  await wrap((await store(name, "readwrite")).clear());
}
