import { useAuth } from "@/contexts/AuthContext";
import { useWorkspaceMode } from "@/contexts/WorkspaceModeContext";
import { WORKSPACE_MODES } from "./navigation";

/** Comercial | Produção: controle segmentado do topo (e da gaveta no celular). */
export default function WorkspaceSwitch({ className = "", size = "md" }: { className?: string; size?: "sm" | "md" }) {
  const { mode, setMode } = useWorkspaceMode();
  const { org } = useAuth();
  // Conta pessoal: o menu já junta tudo o que está ligado, sem separar Comercial | Produção.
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
          className={`seg-item ${size === "md" ? "px-5 py-2 text-[13.5px]" : "flex-1 px-3 py-1.5"}`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
