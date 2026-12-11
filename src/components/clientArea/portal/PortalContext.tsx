import { createContext, useContext, type ReactNode } from "react";
import { TONE_CLASS, VIDEO_STEPS, type PublicAreaData, type Tone } from "@/lib/clientArea";

export type PortalTab = "inicio" | "videos" | "roteiros" | "gravacoes" | "reunioes" | "entregas" | "combinados";

export interface PortalContextValue {
  token: string;
  data: PublicAreaData;
  reload: () => Promise<void>;
  /** Roda uma ação, mostra o erro (se houver) e recarrega. Devolve true quando deu certo. */
  run: (action: () => Promise<unknown>, success?: string) => Promise<boolean>;
  /** Vai para a aba e abre o item (roteiro, gravação, ata, entrega). */
  go: (tab: PortalTab, focusId?: string) => void;
  focusId: string;
  clearFocus: () => void;
  openMessage: () => void;
}

export const PortalContext = createContext<PortalContextValue | null>(null);

export function usePortal() {
  const value = useContext(PortalContext);
  if (!value) throw new Error("usePortal fora do portal");
  return value;
}

export function StatusBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`chip shrink-0 ${TONE_CLASS[tone]}`}>{children}</span>;
}

/** Barra de cinco etapas (Roteiro → Entregue). */
export function StepBar({ step, compact = false }: { step: number; compact?: boolean }) {
  return (
    <div>
      <div className="flex gap-1" aria-label={`Etapa ${VIDEO_STEPS[step]}`}>
        {VIDEO_STEPS.map((label, index) => (
          <span
            key={label}
            className={`h-1.5 flex-1 rounded-full ${index < step || step === 4 ? "bg-tan" : index === step ? "bg-tan/50" : "bg-charcoal/[0.1]"}`}
          />
        ))}
      </div>
      {!compact ? (
        <div className="mt-1.5 flex justify-between gap-1 text-[10.5px] font-medium text-charcoal/50">
          {VIDEO_STEPS.map((label, index) => (
            <span key={label} className={index === step ? "text-charcoal" : ""}>
              {label}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function SectionCard({ title, aside, children, className = "" }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-4 sm:p-5 ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="label-caps">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="card-muted px-4 py-6 text-center text-sm text-charcoal/60">{children}</p>;
}

export function Paragraphs({ text, className = "" }: { text: string; className?: string }) {
  return <p className={`whitespace-pre-line break-words text-sm leading-relaxed text-charcoal/85 ${className}`}>{text.trim()}</p>;
}
