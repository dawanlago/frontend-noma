import { useEffect, useReducer } from "react";
import { mentions, type MentionName } from "@/lib/whiteboard/api";
import type { BoardRef } from "@/lib/whiteboard/types";

/*
 * Nome atual das notas e dos quadros mencionados. Fica guardado por um minuto e é compartilhado pela tela toda;
 * os pedidos feitos no mesmo instante vão juntos.
 */
const TTL = 60_000;
const cache = new Map<string, { value: MentionName; at: number }>();
const waiting = new Map<string, BoardRef["type"]>();
const listeners = new Set<() => void>();
let timer = 0;

function flush() {
  timer = 0;
  const batch = [...waiting];
  waiting.clear();
  const pick = (type: BoardRef["type"]) => batch.filter(([, kind]) => kind === type).map(([id]) => id);
  mentions
    .names(pick("note"), pick("board"))
    .then((names) => {
      Object.entries(names).forEach(([id, value]) => cache.set(id, { value, at: Date.now() }));
      listeners.forEach((listener) => listener());
    })
    .catch(() => undefined);
}

/** Renomeou ou apagou aqui: a próxima leitura busca de novo. */
export function forgetMentionName(id: string) {
  cache.delete(id);
}

export function rememberMentionName(id: string, name: string) {
  cache.set(id, { value: { name, status: "ok" }, at: Date.now() });
  listeners.forEach((listener) => listener());
}

/** Rótulo para exibir: nome atual, "apagado" ou "sem acesso" (vazio enquanto carrega). */
export function mentionLabel(id: string) {
  const known = cache.get(id)?.value;
  if (!known) return "";
  return known.status === "ok" ? known.name : known.status === "gone" ? "apagado" : "sem acesso";
}

export const isGone = (id: string) => cache.get(id)?.value.status === "gone";

export function useMentionNames(refs: BoardRef[]) {
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  const key = [...new Set(refs.map((ref) => `${ref.type}:${ref.id}`))].sort().join(",");
  useEffect(() => {
    listeners.add(refresh);
    return () => {
      listeners.delete(refresh);
    };
  }, []);
  useEffect(() => {
    if (!key) return;
    for (const entry of key.split(",")) {
      const [type, id] = entry.split(":") as [BoardRef["type"], string];
      const known = cache.get(id);
      if (!known || Date.now() - known.at > TTL) waiting.set(id, type);
    }
    if (waiting.size && !timer) timer = window.setTimeout(flush, 30);
  }, [key]);
  return mentionLabel;
}
