import Link from "next/link";
import { useState } from "react";
import { HiOutlineCheck } from "react-icons/hi2";
import HubCard from "@/components/hub/HubCard";
import { alertDialog } from "@/components/ui/DialogHost";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { apiError } from "@/lib/errors";
import type { MyDashboard, UpcomingTask } from "@/lib/myDashboard";
import { tasksApi } from "@/lib/tasks";
import { localDay } from "@/lib/time";

const hrefOf = (task: UpcomingTask) => (task.projectId ? `/projetos/${task.projectId}?demanda=${task._id}` : `/atividades?tarefa=${task._id}`);

/** Próximas tarefas: atrasadas primeiro, com o número do dia e o check para concluir. */
export default function UpcomingTasks({ data, onChanged }: { data: MyDashboard; onChanged: () => void }) {
  const { labelOf } = useWorkspace();
  const [saving, setSaving] = useState("");
  const today = localDay();
  const items = data.upcoming?.items || [];

  async function finish(task: UpcomingTask) {
    setSaving(task._id);
    try {
      await tasksApi.update(task._id, { done: true });
      onChanged();
    } catch (error) {
      await alertDialog({ title: "Não foi possível", message: apiError(error, "Não foi possível concluir a atividade.") });
    } finally {
      setSaving("");
    }
  }

  return (
    <HubCard title="Próximas tarefas" className="flex-1" action={<Link href="/atividades" className="text-[12.5px] font-semibold text-tan hover:underline">Ver todas</Link>}>
      {items.length ? (
        <ul className="-my-1.5">
          {items.map((task) => {
            const date = new Date(`${task.dueDate}T12:00:00`);
            return (
              <li key={task._id} className="flex items-center gap-3.5 border-b border-charcoal/[0.07] py-2 last:border-0">
                <span className={`w-9 shrink-0 text-center ${task.late ? "text-burgundy" : task.dueDate === today ? "text-tan" : "text-charcoal/75"}`}>
                  <span className="block text-[19px] font-semibold leading-none tabular-nums">{date.getDate()}</span>
                  <span className="text-[10.5px]">{date.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}</span>
                </span>
                <Link href={hrefOf(task)} className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium text-charcoal">{task.title}</span>
                  <span className="block truncate text-[11.5px] text-charcoal/55">
                    {[task.time, task.type ? labelOf("taskType", task.type) : task.projectId ? "Demanda" : "", task.dueDate === today ? "Hoje" : ""].filter(Boolean).join(" · ") || date.toLocaleDateString("pt-BR", { weekday: "long" })}
                  </span>
                </Link>
                {task.late ? <span className="chip shrink-0 bg-burgundy/[0.12] text-burgundy">Atrasada</span> : null}
                <button
                  type="button"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-charcoal/25 text-transparent transition hover:border-tan hover:text-tan focus-visible:text-tan disabled:opacity-40"
                  aria-label={`Concluir ${task.title}`}
                  title="Concluir"
                  disabled={saving === task._id}
                  onClick={() => void finish(task)}
                >
                  <HiOutlineCheck className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-6 text-center text-[13px] text-charcoal/55">Nenhuma tarefa com prazo pela frente.</p>
      )}
    </HubCard>
  );
}
