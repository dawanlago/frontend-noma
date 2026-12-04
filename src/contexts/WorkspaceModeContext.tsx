import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/router";
import { workspacesForPath, type WorkspaceMode } from "@/components/layout/navigation";

export type { WorkspaceMode } from "@/components/layout/navigation";

export const WORKSPACE_KEY = "noma:workspace";

interface WorkspaceModeValue {
  /** Espaço escolhido no topo: muda o menu lateral e o foco do Início. */
  mode: WorkspaceMode;
  setMode: (mode: WorkspaceMode) => void;
}

const WorkspaceModeContext = createContext<WorkspaceModeValue | undefined>(undefined);

function readMode(): WorkspaceMode | null {
  try {
    const saved = window.localStorage.getItem(WORKSPACE_KEY);
    return saved === "comercial" || saved === "producao" ? saved : null;
  } catch {
    return null;
  }
}

function saveMode(mode: WorkspaceMode) {
  try {
    window.localStorage.setItem(WORKSPACE_KEY, mode);
  } catch {
    // Sem armazenamento local: vale só até recarregar.
  }
}

/**
 * Comercial | Produção (fica salvo neste navegador). Trocar de espaço numa página que não é do novo
 * espaço volta para o Início; abrir uma página que só existe no outro espaço (link, busca) troca o
 * espaço junto, para o menu mostrar onde a pessoa está.
 */
export function WorkspaceModeProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [mode, setModeState] = useState<WorkspaceMode>("comercial");

  useEffect(() => {
    const saved = readMode();
    if (saved) setModeState(saved);
  }, []);

  // Página só do outro espaço: acompanha.
  useEffect(() => {
    const modes = workspacesForPath(router.pathname);
    if (!modes || modes.length !== 1) return;
    const only = modes[0];
    setModeState((current) => {
      if (current === only) return current;
      saveMode(only);
      return only;
    });
  }, [router.pathname]);

  const setMode = useCallback(
    (next: WorkspaceMode) => {
      setModeState(next);
      saveMode(next);
      const modes = workspacesForPath(router.pathname);
      if (modes && !modes.includes(next)) void router.push("/");
    },
    [router],
  );

  const value = useMemo(() => ({ mode, setMode }), [mode, setMode]);
  return <WorkspaceModeContext.Provider value={value}>{children}</WorkspaceModeContext.Provider>;
}

export function useWorkspaceMode(): WorkspaceModeValue {
  const context = useContext(WorkspaceModeContext);
  if (!context) throw new Error("useWorkspaceMode must be used within WorkspaceModeProvider");
  return context;
}
