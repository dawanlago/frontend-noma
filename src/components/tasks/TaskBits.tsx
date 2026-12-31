import Link from "next/link";
import { HiOutlineBars3BottomLeft, HiOutlineChatBubbleLeft } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { taskBoardHref } from "@/lib/tasks";
import type { Task, TaskPerson } from "@/types";
import { formatDateOnly } from "@/utils/format";

/** Responsável + membros de uma atividade (responsável primeiro). */
export function taskPeople(task: Task): TaskPerson[] {
  const owner: TaskPerson = { _id: task.ownerId, name: task.ownerName || "", avatarUrl: task.ownerAvatar };
  return [owner, ...(task.assignees || []).filter((person) => person._id !== task.ownerId)].filter((person) => person.name);
}

/** Fotos sobrepostas, com "+N" quando passa do limite. */
export function AvatarStack({ people, max = 3, size = 22 }: { people: TaskPerson[]; max?: number; size?: number }) {
  if (!people.length) return null;
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <span className="flex -space-x-1.5" title={people.map((person) => person.name).join(", ")}>
      {shown.map((person) => (
        <span key={person._id} className="rounded-full bg-surface ring-2 ring-surface">
          <EntityAvatar name={person.name} image={person.avatarUrl} size={size} />
        </span>
      ))}
      {rest > 0 ? (
        <span
          className="flex items-center justify-center rounded-full bg-beige text-[10px] font-semibold text-charcoal/60 ring-2 ring-surface"
          style={{ width: size, height: size }}
        >
          +{rest}
        </span>
      ) : null}
    </span>
  );
}

/** Indicadores estilo Trello: tem descrição, quantos comentários. */
export function TaskIndicators({ task }: { task: Task }) {
  const comments = task.commentsCount ?? task.comments?.length ?? 0;
  const hasNotes = Boolean(task.notes?.trim());
  if (!hasNotes && !comments) return null;
  return (
    <span className="inline-flex items-center gap-2 text-charcoal/45">
      {hasNotes ? (
        <span title="Tem descrição" className="inline-flex">
          <HiOutlineBars3BottomLeft className="h-3.5 w-3.5" aria-label="Tem descrição" />
        </span>
      ) : null}
      {comments ? (
        <span className="inline-flex items-center gap-0.5 text-[11.5px]" title={`${comments} comentário${comments === 1 ? "" : "s"}`}>
          <HiOutlineChatBubbleLeft className="h-3.5 w-3.5" aria-hidden />
          {comments}
        </span>
      ) : null}
    </span>
  );
}

/** 31/12 no ano corrente; 31/12/2027 nos outros. */
function shortDate(iso: string, today: string) {
  const text = formatDateOnly(iso);
  return iso.slice(0, 4) === today.slice(0, 4) ? text.slice(0, 5) : text;
}

/** Linha discreta da atividade: prazo, tipo, projeto ou negociação, rodadas e indicadores (só o que existir). */
export function TaskMeta({ task, today }: { task: Task; today: string }) {
  const { labelOf } = useWorkspace();
  const late = !task.done && Boolean(task.dueDate) && task.dueDate < today;
  const when = [task.dueDate ? (task.dueDate === today ? "Hoje" : shortDate(task.dueDate, today)) : "", task.time].filter(Boolean).join(" · ");
  const link = task.projectId
    ? { href: taskBoardHref(task), label: task.projectName || "Projeto" }
    : task.leadId
      ? { href: `/crm/${task.leadId}`, label: task.leadName || "Negociação" }
      : null;
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] leading-5 text-charcoal/55">
      {when ? <span className={`whitespace-nowrap tabular-nums ${late ? "font-semibold text-burgundy" : !task.done && task.dueDate === today ? "font-semibold text-gold" : ""}`}>{when}</span> : null}
      {task.type ? <span>{labelOf("taskType", task.type)}</span> : null}
      {link ? (
        <Link href={link.href} onClick={(event) => event.stopPropagation()} className="max-w-full truncate hover:text-charcoal hover:underline">
          {link.label}
        </Link>
      ) : null}
      {task.adjustmentRounds ? (
        <span className={task.changeRequestOpen && !task.done ? "font-semibold text-burgundy" : ""} title="Rodadas de ajuste">
          {task.adjustmentRounds} {task.adjustmentRounds === 1 ? "rodada" : "rodadas"}
        </span>
      ) : null}
      <TaskIndicators task={task} />
    </span>
  );
}

/**
 * "Mostrar no quadro do projeto": atividade ligada a um projeto pode ficar só nas Atividades
 * (fora das colunas, do progresso e da visão geral do projeto).
 */
export function ProjectBoardSwitch({ shown, onChange, disabled }: { shown: boolean; onChange: (shown: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={shown}
        aria-label="Mostrar no quadro do projeto"
        disabled={disabled}
        onClick={() => onChange(!shown)}
        className={`relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition disabled:opacity-50 ${shown ? "bg-gold" : "bg-charcoal/[0.15]"}`}
      >
        <span className={`absolute top-1 h-4 w-4 rounded-full bg-surface shadow transition-all ${shown ? "left-5" : "left-1"}`} />
      </button>
      <div className="min-w-0 text-[13px] leading-snug">
        <p className="font-semibold text-charcoal">Mostrar no quadro do projeto</p>
        <p className="text-xs text-charcoal/50">
          {shown ? "Aparece como demanda nas etapas e no progresso do projeto." : "Fica só nas Atividades: não aparece nas etapas, no progresso nem na visão geral do projeto."}
        </p>
      </div>
    </div>
  );
}
