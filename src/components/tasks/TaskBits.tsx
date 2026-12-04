import { HiOutlineBars3BottomLeft, HiOutlineChatBubbleLeft } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import type { Task, TaskPerson } from "@/types";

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
