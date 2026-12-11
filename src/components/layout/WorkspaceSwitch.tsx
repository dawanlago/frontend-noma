import { useAuth } from "@/contexts/AuthContext";
import { useWorkspaceMode } from "@/contexts/WorkspaceModeContext";
import { WORKSPACE_MODES } from "./navigation";

/** Comercial | Operacional | Gestão: controle segmentado do topo (e da gaveta no celular). */
export default function WorkspaceSwitch({ className = "", size = "md" }: { className?: string; size?: "sm" | "md" }) {
  const { mode, setMode } = useWorkspaceMode();
  const { org } = useAuth();
  // Conta pessoal: o menu já junta tudo o que está ligado, sem separar os espaços.
  if (org?.kind === "pessoal") return null;
  return (
    <div role="radiogroup" aria-label="Espaço de trabalho" className={`seg ${className}`}>
      {WORKSPACE_MODES.map((item) => (
        <button
          key={item.value}
          type="button"
          role="radio"
          aria-checked={mode === item.value}
          onClick={() => {
            if (mode !== item.value) setMode(item.value);
          }}
          className={`seg-item whitespace-nowrap ${
            // No topo, encolhe nas telas médias para o cabeçalho caber numa linha.
            size === "md" ? "px-3 py-1.5 text-[12.5px] xl:px-5 xl:py-2 xl:text-[13.5px]" : "flex-1 px-2 py-1.5"
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
