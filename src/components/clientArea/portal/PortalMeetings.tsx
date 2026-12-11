import { useEffect, useState } from "react";
import { HiCheck } from "react-icons/hi2";
import { portalApi, shortDate, type AreaMeeting } from "@/lib/clientArea";
import { EmptyState, Paragraphs, StatusBadge, usePortal } from "./PortalContext";

export default function PortalMeetings() {
  const { data, focusId, clearFocus } = usePortal();
  const [openId, setOpenId] = useState(() => data.meetings[0]?.id || "");

  useEffect(() => {
    if (!focusId) return;
    setOpenId(focusId);
    clearFocus();
  }, [focusId, clearFocus]);

  if (!data.meetings.length) return <EmptyState>Nenhuma ata publicada ainda. A Noma publica a ata depois de cada reunião.</EmptyState>;

  return (
    <ul className="space-y-3">
      {data.meetings.map((meeting) => (
        <li key={meeting.id}>
          <MeetingCard meeting={meeting} open={openId === meeting.id} onToggle={() => setOpenId(openId === meeting.id ? "" : meeting.id)} />
        </li>
      ))}
    </ul>
  );
}

function MeetingCard({ meeting, open, onToggle }: { meeting: AreaMeeting; open: boolean; onToggle: () => void }) {
  const { token, run } = usePortal();
  const [busy, setBusy] = useState(false);
  const clientTasks = meeting.tasks.filter((task) => task.owner === "clinica");
  const nomaTasks = meeting.tasks.filter((task) => task.owner === "noma");

  const toggle = async (taskId: string, done: boolean) => {
    setBusy(true);
    await run(() => portalApi.toggleMeetingTask(token, meeting.id, taskId, done));
    setBusy(false);
  };
  const ack = async () => {
    setBusy(true);
    await run(() => portalApi.ackMeeting(token, meeting.id), "Ata confirmada.");
    setBusy(false);
  };

  const taskList = (tasks: AreaMeeting["tasks"], title: string) =>
    tasks.length ? (
      <div>
        <p className="label-caps mb-2">{title}</p>
        <ul className="space-y-1.5">
          {tasks.map((task) => (
            <li key={task.id} className="flex items-start gap-3 rounded-xl bg-charcoal/[0.04] px-3 py-2">
              <button
                type="button"
                role="checkbox"
                aria-checked={task.done}
                aria-label={task.text}
                disabled={!task.canToggle || busy}
                onClick={() => toggle(task.id, !task.done)}
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                  task.done ? "border-tan bg-tan text-on-accent" : "border-charcoal/25"
                } ${task.canToggle ? "cursor-pointer" : "cursor-default opacity-80"}`}
              >
                {task.done ? <HiCheck className="h-3.5 w-3.5" /> : null}
              </button>
              <div className="min-w-0 flex-1">
                <p className={`text-sm ${task.done ? "text-charcoal/50 line-through" : "text-charcoal"}`}>{task.text}</p>
                <p className="text-[11px] text-charcoal/50">
                  {task.owner === "clinica" ? "Você" : "Noma"}
                  {task.dueDate ? ` · até ${shortDate(task.dueDate)}` : ""}
                  {task.kind === "aprovar_roteiros" ? " · marca sozinha quando os roteiros forem aprovados" : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  return (
    <div className="card overflow-hidden">
      <button type="button" onClick={onToggle} className="flex w-full items-center gap-3 p-4 text-left" aria-expanded={open}>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-charcoal">{meeting.title}</p>
          <p className="text-xs text-charcoal/55">{meeting.date ? shortDate(meeting.date) : ""}</p>
        </div>
        {meeting.pendingForClient ? (
          <StatusBadge tone="attention">{meeting.acknowledgedAt ? `${meeting.pendingForClient} pendente(s)` : "Nova"}</StatusBadge>
        ) : (
          <StatusBadge tone="done">Em dia</StatusBadge>
        )}
      </button>
      {open ? (
        <div className="space-y-4 border-t border-charcoal/[0.07] p-4">
          {meeting.summary ? (
            <div>
              <p className="label-caps mb-1.5">Resumo</p>
              <Paragraphs text={meeting.summary} />
            </div>
          ) : null}
          {meeting.decisions.length ? (
            <div>
              <p className="label-caps mb-2">Decisões</p>
              <ul className="space-y-1.5">
                {meeting.decisions.map((decision) => (
                  <li key={decision.id} className="flex items-start justify-between gap-3 text-sm text-charcoal">
                    <span>{decision.text}</span>
                    <StatusBadge tone={decision.status === "alinhado" ? "done" : "attention"}>{decision.status === "alinhado" ? "Alinhado" : "Conversar mais"}</StatusBadge>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {taskList(clientTasks, "Suas tarefas")}
          {taskList(nomaTasks, "Com a Noma")}
          <div className="flex items-center justify-end gap-3">
            {meeting.acknowledgedAt ? (
              <p className="text-xs text-charcoal/55">Você confirmou esta ata em {new Date(meeting.acknowledgedAt).toLocaleDateString("pt-BR")}.</p>
            ) : (
              <button type="button" className="btn-primary" onClick={ack} disabled={busy}>
                Li e estou de acordo
              </button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
