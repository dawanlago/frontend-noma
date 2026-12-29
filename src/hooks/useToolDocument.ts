import { useCallback, useEffect, useRef, useState } from "react";
import type { ToolDocument } from "@/types";

export type SaveState = "idle" | "saving" | "saved" | "error";

const RETRY_MS = 10_000;

/** Alterações que ainda não chegaram ao servidor, por documento. Quem reabre o documento continua delas. */
const unsaved = new Map<string, { data: unknown; release: () => void }>();

if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", (event) => {
    if (unsaved.size) event.preventDefault();
  });
}

interface ToolDocumentApi<T> {
  get: (id: string) => Promise<ToolDocument<T>>;
  update: (id: string, payload: { title?: string; data?: T }) => Promise<ToolDocument<T>>;
}

interface Options<T> {
  api: ToolDocumentApi<T>;
  id: string | null;
  /** Preenche campos novos em documentos salvos antes deles existirem. */
  normalize: (data: Partial<T>) => T;
  titleOf: (data: T) => string;
  delay?: number;
}

/**
 * Carrega um documento de ferramenta e salva automaticamente cada alteração
 * (com debounce), sem botão de salvar: não existe botão "salvar" obrigatório.
 */
export function useToolDocument<T>({ api, id, normalize, titleOf, delay = 700 }: Options<T>) {
  const [data, setDataState] = useState<T | null>(null);
  const [ownerName, setOwnerName] = useState("");
  const [access, setAccess] = useState<ToolDocument["access"]>("owner");
  const [meta, setMeta] = useState({ title: "", isTemplate: false });
  const [isLoading, setIsLoading] = useState(Boolean(id));
  const [error, setError] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const timer = useRef<number>();
  const pending = useRef<T | null>(null);
  const sending = useRef<Promise<void> | null>(null);
  const flushRef = useRef<() => Promise<boolean>>(async () => true);
  const refs = useRef({ api, titleOf, normalize });
  refs.current = { api, titleOf, normalize };

  useEffect(() => {
    if (!id) {
      setDataState(null);
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setError("");
    refs.current.api
      .get(id)
      .then((doc) => {
        if (cancelled) return;
        const kept = unsaved.get(id);
        if (kept) {
          kept.release();
          pending.current = kept.data as T;
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => void flushRef.current(), 0);
        }
        setDataState(kept ? (kept.data as T) : refs.current.normalize(doc.data || {}));
        setMeta({ title: doc.title || "", isTemplate: Boolean(doc.isTemplate) });
        setOwnerName(doc.ownerName || "");
        setAccess(doc.access || "owner");
        setSaveState("idle");
      })
      .catch(() => !cancelled && setError("Não foi possível abrir este documento."))
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id]);

  /** Salva o pendente. `false` = não salvou (a alteração fica guardada e o sistema tenta de novo). */
  const flush = useCallback(async (): Promise<boolean> => {
    window.clearTimeout(timer.current);
    if (sending.current) await sending.current;
    const next = pending.current;
    if (!id || !next) return true;
    pending.current = null;
    let finish: () => void = () => undefined;
    sending.current = new Promise<void>((resolve) => (finish = resolve));
    setSaveState("saving");
    try {
      await refs.current.api.update(id, { title: refs.current.titleOf(next), data: next });
      unsaved.delete(id);
      setSaveState(pending.current ? "saving" : "saved");
      return true;
    } catch (failure) {
      if (!pending.current) pending.current = next;
      unsaved.set(id, {
        data: pending.current,
        release: () => {
          window.clearTimeout(timer.current);
          pending.current = null;
        },
      });
      setSaveState("error");
      const status = (failure as { response?: { status?: number } }).response?.status;
      if (!status || status >= 500) {
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => void flushRef.current(), RETRY_MS);
      }
      return false;
    } finally {
      sending.current = null;
      finish();
    }
  }, [id]);
  flushRef.current = flush;

  /** Desiste do que não foi salvo (a pessoa escolheu sair sem salvar). */
  const discard = useCallback(() => {
    window.clearTimeout(timer.current);
    pending.current = null;
    if (id) unsaved.delete(id);
  }, [id]);

  const setData = useCallback(
    (updater: T | ((current: T) => T)) => {
      setDataState((current) => {
        if (current === null) return current;
        const next = typeof updater === "function" ? (updater as (c: T) => T)(current) : updater;
        pending.current = next;
        setSaveState("saving");
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => void flush(), delay);
        return next;
      });
    },
    [delay, flush],
  );

  // Salva o que estiver pendente ao sair da página.
  useEffect(() => () => void flush(), [flush]);

  return { data, setData, isLoading, error, saveState, ownerName, access, meta, flush, discard };
}
