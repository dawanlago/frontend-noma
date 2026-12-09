import { useEffect, useRef } from "react";

/**
 * Cadastro feito pelo "Criar" do topo, sem sair da página: a página aberta (se mostra essa lista)
 * recebe o item novo e atualiza na hora.
 */
export type CreatedKind = "task" | "lead" | "contact" | "company";

const EVENT = "noma:created";

export function emitCreated(kind: CreatedKind, item: unknown) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { kind, item } }));
}

export function useOnCreated<T>(kind: CreatedKind, handler: (item: T) => void) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ kind: CreatedKind; item: T }>).detail;
      if (detail?.kind === kind) ref.current(detail.item);
    };
    window.addEventListener(EVENT, listener);
    return () => window.removeEventListener(EVENT, listener);
  }, [kind]);
}
