import { useCallback, useEffect, useRef, useState } from "react";
import type { AxiosError } from "axios";
import { apiError } from "@/lib/errors";
import { whiteboards } from "@/lib/whiteboard/api";
import { mergeBoards } from "@/lib/whiteboard/ops";
import type { BoardData, Whiteboard } from "@/lib/whiteboard/types";

const DELAY = 700;
const RETRY = 5000;

const contentOf = ({ mode, items, links }: BoardData): BoardData => ({ mode, items, links });

/**
 * Salva o quadro sozinho. Se outra pessoa salvou antes, junta as duas versões (o que mexi vence) e salva de novo;
 * a junção volta para a tela em `incoming`. Com `create`, o quadro só passa a existir no primeiro cartão.
 */
export function useBoardSave(initial: Whiteboard | null, create?: (data: BoardData) => Promise<Whiteboard>) {
  const [state, setState] = useState<"saved" | "saving" | "error">("saved");
  const [error, setError] = useState("");
  const [board, setBoard] = useState(initial);
  const [incoming, setIncoming] = useState<{ n: number; data: BoardData; undoable?: boolean }>();
  const base = useRef<BoardData>(initial ? contentOf(initial) : { mode: "mind", items: [], links: [] });
  const pending = useRef<BoardData | null>(null);
  const current = useRef(initial);
  const timer = useRef(0);
  const running = useRef<Promise<void> | null>(null);
  const alive = useRef(true);
  const makeRef = useRef(create);
  makeRef.current = create;

  const save = useCallback((): Promise<void> => {
    window.clearTimeout(timer.current);
    if (running.current) return running.current.then(() => (pending.current ? save() : undefined));
    const data = pending.current;
    if (!data) return Promise.resolve();
    pending.current = null;
    /** true = ainda há o que salvar já (deu certo, ou juntou com a versão de outra pessoa). */
    const run = async (): Promise<boolean> => {
      try {
        const target = current.current;
        if (!target) {
          if (!makeRef.current || !data.items.length) return true;
          const created = await makeRef.current(data);
          current.current = created;
          base.current = data;
          if (alive.current) setBoard(created);
        } else {
          const saved = await whiteboards.update(target._id, { ...data, rev: target.rev });
          current.current = saved ? { ...target, rev: saved.rev } : null;
          base.current = data;
          if (!saved && alive.current) setBoard(null);
        }
        if (alive.current && !pending.current) setState("saved");
        if (alive.current) setError("");
        return true;
      } catch (failure) {
        const response = (failure as AxiosError<{ data?: Whiteboard }>).response;
        const theirs = response?.status === 409 ? response.data?.data : undefined;
        if (theirs?.items) {
          const merged = mergeBoards(base.current, pending.current || data, contentOf(theirs));
          base.current = contentOf(theirs);
          current.current = { ...current.current!, rev: theirs.rev };
          pending.current = merged;
          if (alive.current) setIncoming((last) => ({ n: (last?.n || 0) + 1, data: merged }));
          return true;
        }
        pending.current ??= data;
        if (!alive.current) return false;
        setState("error");
        setError(apiError(failure, "Não foi possível salvar."));
        // Sem conexão ou servidor fora: tenta de novo sozinho.
        if (!response || response.status >= 500) timer.current = window.setTimeout(() => void save(), RETRY);
        return false;
      }
    };
    let again = false;
    running.current = run()
      .then((more) => {
        again = more;
      })
      .finally(() => {
        running.current = null;
      });
    return running.current.then(() => (again && pending.current ? save() : undefined));
  }, []);

  const change = useCallback(
    (data: BoardData) => {
      pending.current = data;
      setState("saving");
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void save(), DELAY);
    },
    [save],
  );

  useEffect(() => {
    alive.current = true;
    const leave = (event: BeforeUnloadEvent) => {
      if (!pending.current && !running.current) return;
      void save();
      event.preventDefault();
    };
    window.addEventListener("beforeunload", leave);
    return () => {
      alive.current = false;
      window.removeEventListener("beforeunload", leave);
      void save();
    };
  }, [save]);

  /** Troca o conteúdo da tela (importação), com desfazer. */
  const replace = useCallback((data: BoardData) => setIncoming((last) => ({ n: (last?.n || 0) + 1, data, undoable: true })), []);
  /** O conteúdo mais novo, salvo ou não. */
  const latest = useCallback(() => pending.current || base.current, []);

  return { board, setBoard, state, error, change, save, incoming, replace, latest };
}
