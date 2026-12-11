import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/router";
import { noteSpaceMode, toWorkspaceMode, workspacesForPath, type WorkspaceMode } from "@/components/layout/navigation";

export type { WorkspaceMode } from "@/components/layout/navigation";

export const WORKSPACE_KEY = "noma:workspace";

interface WorkspaceModeValue {
  /** Espaço escolhido no topo: muda o menu lateral e o foco do Início. */
  mode: WorkspaceMode;
  /** Espaço de notas equivalente ("producao" | "comercial"), para quem compara com `NoteSpace.mode`. */
  spaceMode: "producao" | "comercial";
  setMode: (mode: WorkspaceMode) => void;
}

const WorkspaceModeContext = createContext<WorkspaceModeValue | undefined>(undefined);

function readMode(): WorkspaceMode | null {
  try {
    // "producao" (nome antigo) vira "operacional".
    return toWorkspaceMode(window.localStorage.getItem(WORKSPACE_KEY));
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
 * Comercial | Operacional | Gestão (fica salvo neste navegador). Trocar de espaço numa página que não é do
 * novo espaço volta para o Início; abrir uma página que não existe no espaço escolhido (link, busca) troca
 * o espaço junto (para o primeiro em que ela aparece), para o menu mostrar onde a pessoa está.
 */
export function WorkspaceModeProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [mode, setModeState] = useState<WorkspaceMode>("comercial");

  useEffect(() => {
    const saved = readMode();
    if (saved) {
      setModeState(saved);
      saveMode(saved);
    }
  }, []);

  // Página que não está no espaço escolhido: acompanha.
  useEffect(() => {
    const modes = workspacesForPath(router.pathname);
    if (!modes || !modes.length) return;
    setModeState((current) => {
      if (modes.includes(current)) return current;
      saveMode(modes[0]);
      return modes[0];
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

  const value = useMemo(() => ({ mode, spaceMode: noteSpaceMode(mode), setMode }), [mode, setMode]);
  return <WorkspaceModeContext.Provider value={value}>{children}</WorkspaceModeContext.Provider>;
}

export function useWorkspaceMode(): WorkspaceModeValue {
  const context = useContext(WorkspaceModeContext);
  if (!context) throw new Error("useWorkspaceMode must be used within WorkspaceModeProvider");
  return context;
}
