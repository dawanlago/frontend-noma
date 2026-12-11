/** Estado do modo offline compartilhado entre o cliente da API e o aviso na tela. */
export interface OutboxView {
  id: number;
  label: string;
  status: "pending" | "error";
  error?: string;
  createdAt: number;
}

export interface OfflineStatus {
  /** Navegador sem rede ou servidor inalcançável na última tentativa. */
  offline: boolean;
  /** Alguma tela está mostrando dados salvos (resposta do cache). */
  servingCache: boolean;
  syncing: boolean;
  /** Ações da fila desta pessoa/empresa (pendentes e com erro). */
  outbox: OutboxView[];
  /** Quantas ações foram enviadas na última sincronização (para oferecer "Atualizar"). */
  lastSynced: number;
}

let state: OfflineStatus = { offline: false, servingCache: false, syncing: false, outbox: [], lastSynced: 0 };
const listeners = new Set<() => void>();

export function getOfflineStatus() {
  return state;
}

export const SERVER_STATUS: OfflineStatus = { offline: false, servingCache: false, syncing: false, outbox: [], lastSynced: 0 };

export function setOfflineStatus(patch: Partial<OfflineStatus>) {
  const next = { ...state, ...patch };
  if ((Object.keys(patch) as (keyof OfflineStatus)[]).every((key) => next[key] === state[key])) return;
  state = next;
  listeners.forEach((listener) => listener());
}

export function subscribeOffline(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
