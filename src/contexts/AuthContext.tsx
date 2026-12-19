import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, AUTH_TOKEN_KEY, ORG_KEY } from "@/lib/api";
import { clearOfflineCache } from "@/lib/offline/client";
import type { ModuleKey, User, OrgSummary } from "@/types";

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  /** O usuário tem acesso a pelo menos um dos módulos? */
  can: (...modules: ModuleKey[]) => boolean;
  /** Vê os registros de todos no módulo (nível "todos")? */
  seesAll: (module: ModuleKey) => boolean;
  /** Empresa ativa. */
  org: OrgSummary | null;
  switchOrg: (orgId: string) => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/** Última sessão confirmada pelo servidor, para abrir o painel na hora (e conferir em segundo plano). */
const SESSION_KEY = "noma:session";

function readSession(token: string): User | null {
  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || "null") as { token?: string; user?: User } | null;
    return saved?.token === token && saved.user ? saved.user : null;
  } catch {
    return null;
  }
}

function saveSession(token: string | null, user: User | null) {
  try {
    if (token && user) localStorage.setItem(SESSION_KEY, JSON.stringify({ token, user }));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Armazenamento cheio ou bloqueado: só perde o atalho.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const logout = useCallback(() => {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    saveSession(null, null);
    void clearOfflineCache();
    setUser(null);
  }, []);

  const loadUser = useCallback(async () => {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);

    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    // Mesma sessão (token) e mesma empresa de antes: mostra o painel já, com os dados salvos,
    // enquanto o servidor confirma. O servidor continua validando cada chamada.
    const saved = readSession(token);
    if (saved && saved.orgId === (localStorage.getItem(ORG_KEY) || saved.orgId)) {
      setUser(saved);
      setIsLoading(false);
    }

    try {
      const { data } = await api.get<{ user: User }>("/auth/me");
      // O servidor confirma a empresa ativa (a salva pode ter sido desativada ou o acesso removido).
      if (data.user.orgId) localStorage.setItem(ORG_KEY, data.user.orgId);
      saveSession(token, data.user);
      setUser(data.user);
    } catch (error) {
      // Sem conexão com a sessão salva: segue com ela (o modo offline cuida das telas).
      const offline = !(error as { response?: unknown })?.response;
      if (!(offline && saved)) {
        localStorage.removeItem(AUTH_TOKEN_KEY);
        saveSession(null, null);
        setUser(null);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUser();
  }, [loadUser]);

  // Voltou para a aba: confere se entrou numa conta nova (ela aparece na troca de empresa sem precisar sair).
  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      if (document.visibilityState !== "visible" || !token || Date.now() - last < 60_000) return;
      last = Date.now();
      void api
        .get<{ user: User }>("/auth/me")
        .then(({ data }) => {
          // Saiu ou trocou de login/empresa no meio do caminho: vale o que está na tela.
          if (localStorage.getItem(AUTH_TOKEN_KEY) !== token) return;
          setUser((current) => {
            if (!current || current._id !== data.user._id || current.orgId !== data.user.orgId) return current;
            if (JSON.stringify(current.orgs) === JSON.stringify(data.user.orgs)) return current;
            saveSession(token, data.user);
            return data.user;
          });
        })
        .catch(() => undefined);
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { data } = await api.post<{ token: string; user: User }>("/auth/login", {
      email,
      password,
    });

    localStorage.setItem(AUTH_TOKEN_KEY, data.token);
    if (data.user.orgId) localStorage.setItem(ORG_KEY, data.user.orgId);
    saveSession(data.token, data.user);
    setUser(data.user);
  }, []);

  /** Troca a empresa ativa e recarrega o sistema já dentro dela. */
  const switchOrg = useCallback((orgId: string) => {
    localStorage.setItem(ORG_KEY, orgId);
    window.location.assign("/");
  }, []);

  /** O usuário vê os registros de todos neste módulo (e não só os que criou)? */
  const seesAll = useCallback(
    (module: ModuleKey) => user?.role === "admin" || user?.access?.[module] === "all",
    [user],
  );

  /** Módulos ativos na conta (pessoa física liga só alguns); vale para todos, inclusive admins. */
  const orgModules = user?.orgs?.find((item) => item._id === user.orgId)?.modules;

  const can = useCallback(
    (...modules: ModuleKey[]) =>
      modules.some(
        (key) => (!orgModules || orgModules.includes(key)) && (user?.role === "admin" || (user?.permissions || []).includes(key)),
      ),
    [user, orgModules],
  );

  const value = useMemo(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === "admin",
      can,
      seesAll,
      org: user?.orgs?.find((item) => item._id === user.orgId) || null,
      switchOrg,
      login,
      logout,
    }),
    [user, isLoading, can, seesAll, switchOrg, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }

  return context;
}
