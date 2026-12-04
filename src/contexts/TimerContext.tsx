import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { entrySeconds, timeApi, type TimeEntry, type TimeLinks } from "@/lib/time";

interface TimerContextValue {
  /** Timer rodando de quem está logado (null = parado). */
  entry: TimeEntry | null;
  /** Segundos do timer rodando (atualiza a cada segundo). */
  elapsedSec: number;
  running: boolean;
  /** Carregou o estado inicial do servidor. */
  ready: boolean;
  /** Iniciando/parando. */
  busy: boolean;
  /** Muda sempre que um timer começa ou para (widgets recarregam resumos com ele). */
  version: number;
  /** Encerra o que estiver rodando e começa um novo para o projeto/atividade/rótulo. */
  start: (opts?: TimeLinks) => Promise<TimeEntry | null>;
  stop: () => Promise<TimeEntry | null>;
  /** Troca as demandas mencionadas no timer rodando (mantém projeto/negociação quando ficar sem demanda). */
  setTasks: (taskIds: string[]) => Promise<TimeEntry | null>;
  refresh: () => Promise<void>;
  /** Avisa os widgets que registros mudaram (lançamento manual, edição, exclusão). */
  notifyChange: () => void;
}

const TimerContext = createContext<TimerContextValue | null>(null);

const POLL_MS = 30_000;

/** Timer compartilhado: todos os widgets (painel, projeto, demanda, barra do topo) mostram o mesmo. */
export function TimerProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const [entry, setEntry] = useState<TimeEntry | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const entryIdRef = useRef<string | null>(null);
  const entryRef = useRef<TimeEntry | null>(null);
  entryRef.current = entry;

  const apply = useCallback((next: TimeEntry | null) => {
    const id = next?._id || null;
    if (id !== entryIdRef.current) {
      entryIdRef.current = id;
      setVersion((value) => value + 1);
    }
    setEntry(next);
  }, []);

  const refresh = useCallback(async () => {
    try {
      apply(await timeApi.active());
    } catch {
      // Sem conexão/sem acesso: mantém o que já estava.
    } finally {
      setReady(true);
    }
  }, [apply]);

  useEffect(() => {
    if (!isAuthenticated) {
      setEntry(null);
      entryIdRef.current = null;
      setReady(false);
      return;
    }
    void refresh();
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener("focus", onFocus);
    };
    // Troca de usuário/empresa recarrega.
  }, [isAuthenticated, user?._id, user?.orgId, refresh]);

  useEffect(() => {
    if (!entry || entry.endedAt) return;
    setNow(Date.now());
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [entry]);

  const start = useCallback(
    async (opts: TimeLinks = {}) => {
      setBusy(true);
      try {
        const next = await timeApi.start(opts);
        apply(next);
        return next;
      } finally {
        setBusy(false);
      }
    },
    [apply],
  );

  const stop = useCallback(async () => {
    setBusy(true);
    try {
      const stopped = await timeApi.stop();
      apply(null);
      // Mesmo id antes e depois não conta como mudança: força os widgets a recarregar.
      setVersion((value) => value + 1);
      return stopped;
    } finally {
      setBusy(false);
    }
  }, [apply]);

  const setTasks = useCallback(
    async (taskIds: string[]) => {
      const current = entryRef.current;
      if (!current || current.endedAt) return null;
      setBusy(true);
      try {
        const next = await timeApi.update(current._id, { taskIds, projectId: current.projectId || "", leadId: current.leadId || "" });
        setEntry(next);
        // Resumos/visão da equipe mostram as demandas: recarregam.
        setVersion((value) => value + 1);
        return next;
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  const notifyChange = useCallback(() => setVersion((value) => value + 1), []);

  const running = Boolean(entry && !entry.endedAt);
  const elapsedSec = running && entry ? entrySeconds(entry, now) : 0;

  const value = useMemo(
    () => ({ entry: running ? entry : null, elapsedSec, running, ready, busy, version, start, stop, setTasks, refresh, notifyChange }),
    [entry, elapsedSec, running, ready, busy, version, start, stop, setTasks, refresh, notifyChange],
  );

  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>;
}

const FALLBACK: TimerContextValue = {
  entry: null,
  elapsedSec: 0,
  running: false,
  ready: false,
  busy: false,
  version: 0,
  start: async () => null,
  stop: async () => null,
  setTasks: async () => null,
  refresh: async () => undefined,
  notifyChange: () => undefined,
};

/** Timer ativo de quem está logado (precisa do <TimerProvider>, montado no AppLayout). */
export function useActiveTimer(): TimerContextValue {
  return useContext(TimerContext) || FALLBACK;
}
