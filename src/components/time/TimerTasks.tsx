import { useState } from "react";
import { HiOutlinePencilSquare } from "react-icons/hi2";
import { alertDialog } from "@/components/ui/DialogHost";
import { useActiveTimer } from "@/contexts/TimerContext";
import { apiError } from "@/lib/errors";
import { entryTaskIds, entryTasksLabel, type TimeLinks } from "@/lib/time";
import DemandPickerModal from "./DemandPickerModal";

/**
 * "Trabalhando em: [P02.12] Natal – ACN, Teaser · editar" do timer rodando de quem está logado.
 * Editar abre a escolha de demandas e troca as do timer sem pará-lo.
 */
export function TimerWorkingOn({ className = "", projectId }: { className?: string; projectId?: string }) {
  const timer = useActiveTimer();
  const [open, setOpen] = useState(false);
  if (!timer.running || !timer.entry) return null;
  const entry = timer.entry;
  const label = entryTasksLabel(entry);

  async function save(taskIds: string[]) {
    try {
      await timer.setTasks(taskIds);
      setOpen(false);
    } catch (error) {
      await alertDialog({ title: "Não foi possível trocar as demandas", message: apiError(error, "Tente de novo.") });
    }
  }

  return (
    <>
      <p className={`flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12.5px] text-charcoal/55 ${className}`}>
        <span className="shrink-0">Trabalhando em:</span>
        <span className={`min-w-0 break-words font-semibold ${label ? "text-charcoal/85" : "text-charcoal/45"}`}>{label || "nenhuma demanda"}</span>
        <button
          type="button"
          className="inline-flex shrink-0 items-center gap-1 font-semibold text-tan underline-offset-2 hover:underline"
          onClick={() => setOpen(true)}
          aria-label="Editar demandas do timer"
        >
          <HiOutlinePencilSquare className="h-3.5 w-3.5" /> {label ? "editar" : "mencionar"}
        </button>
      </p>
      <DemandPickerModal
        open={open}
        mode="edit"
        initial={entryTaskIds(entry)}
        known={entry.tasks}
        projectId={projectId || entry.projectId}
        busy={timer.busy}
        onClose={() => setOpen(false)}
        onConfirm={save}
      />
    </>
  );
}

/**
 * Iniciar o timer perguntando as demandas: `begin(links, preselected)` abre a escolha e, ao confirmar,
 * inicia com `taskIds`. Renderize `modal` no componente.
 */
export function useStartWithDemands() {
  const timer = useActiveTimer();
  const [pending, setPending] = useState<{ links: TimeLinks; initial: string[]; projectId?: string } | null>(null);

  async function confirm(taskIds: string[]) {
    if (!pending) return;
    const { links } = pending;
    try {
      // Com demandas, o projeto vem da primeira; sem, vale o projeto/rótulo escolhido.
      await timer.start({ ...links, taskId: undefined, taskIds });
      setPending(null);
    } catch (error) {
      await alertDialog({ title: "Não foi possível iniciar o timer", message: apiError(error, "Tente de novo.") });
    }
  }

  const modal = (
    <DemandPickerModal
      open={pending !== null}
      mode="start"
      initial={pending?.initial || []}
      projectId={pending?.projectId}
      busy={timer.busy}
      onClose={() => setPending(null)}
      onConfirm={confirm}
    />
  );

  return {
    begin: (links: TimeLinks, initial: string[] = [], projectId?: string) => setPending({ links, initial, projectId: projectId || links.projectId }),
    modal,
  };
}
