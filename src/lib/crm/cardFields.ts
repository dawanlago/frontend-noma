import { useSyncExternalStore } from "react";

/** Informações a mais do cartão do CRM. Por padrão ele mostra só nome, contato, valor e próxima ação. */
export type CardField = "labels" | "service" | "owner" | "time" | "comments";

export const CARD_FIELDS: { key: CardField; label: string }[] = [
  { key: "labels", label: "Etiquetas" },
  { key: "service", label: "Serviço" },
  { key: "owner", label: "Responsável" },
  { key: "time", label: "Tempo na etapa e no funil" },
  { key: "comments", label: "Pareceres e microetapa" },
];

const KEY = "noma:crm:card-fields";
const NONE: CardField[] = [];
const listeners = new Set<() => void>();
let cache: CardField[] | null = null;

function current(): CardField[] {
  if (cache) return cache;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
    cache = Array.isArray(saved) ? CARD_FIELDS.map((item) => item.key).filter((key) => saved.includes(key)) : NONE;
  } catch {
    cache = NONE;
  }
  return cache;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function toggle(key: CardField) {
  const fields = current();
  cache = fields.includes(key) ? fields.filter((item) => item !== key) : [...fields, key];
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // Sem armazenamento local: vale só até recarregar.
  }
  listeners.forEach((listener) => listener());
}

/** Escolha de cada pessoa, salva neste navegador. */
export function useCardFields(): [CardField[], (key: CardField) => void] {
  return [useSyncExternalStore(subscribe, current, () => NONE), toggle];
}
