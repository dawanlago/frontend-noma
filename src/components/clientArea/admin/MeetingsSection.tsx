import { useState } from "react";
import { HiOutlinePlus, HiOutlineTrash } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { areaAdminApi, shortDate, type AreaMeeting } from "@/lib/clientArea";
import { Field, attempt, type SectionProps } from "./shared";

type Decision = AreaMeeting["decisions"][number];
type Task = Omit<AreaMeeting["tasks"][number], "canToggle">;

export default function MeetingsSection({ areaId, detail, reload }: SectionProps) {
  const [editing, setEditing] = useState<AreaMeeting | "new" | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-charcoal/60">A ata só aparece para o cliente depois de publicada. Ata nova ou com tarefa do cliente pendente conta como atenção.</p>
        <button type="button" className="btn-primary shrink-0" onClick={() => setEditing("new")}>
          <HiOutlinePlus className="h-4 w-4" /> Ata
        </button>
      </div>
      {detail.meetings.length ? (
        <ul className="space-y-2">
          {detail.meetings.map((meeting) => (
            <li key={meeting.id}>
              <button type="button" onClick={() => setEditing(meeting)} className="card flex w-full flex-wrap items-center gap-3 p-3 text-left">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-charcoal">{meeting.title}</p>
                  <p className="truncate text-xs text-charcoal/55">
                    {meeting.date ? shortDate(meeting.date) : "Sem data"} · {meeting.decisions.length} decisão(ões) · {meeting.tasks.length} tarefa(s)
                    {meeting.acknowledgedAt ? " · confirmada pelo cliente" : ""}
                  </p>
                </div>
                <span className={`chip ${meeting.published ? "bg-sage/15 text-sage" : "bg-charcoal/[0.06] text-charcoal/60"}`}>{meeting.published ? "Publicada" : "Rascunho"}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="card-muted px-4 py-6 text-center text-sm text-charcoal/60">Nenhuma ata.</p>
      )}
      {editing ? <MeetingEditor key={editing === "new" ? "new" : editing.id} areaId={areaId} detail={detail} reload={reload} meeting={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

const today = () => new Date().toLocaleDateString("en-CA");

function MeetingEditor({ areaId, detail, reload, meeting, onClose }: SectionProps & { meeting: AreaMeeting | null; onClose: () => void }) {
  const [title, setTitle] = useState(meeting?.title || "");
  const [date, setDate] = useState(meeting?.date || today());
  const [summary, setSummary] = useState(meeting?.summary || "");
  const [decisions, setDecisions] = useState<Decision[]>(meeting?.decisions || []);
  const [tasks, setTasks] = useState<Task[]>(meeting?.tasks || []);
  const [noteId, setNoteId] = useState(meeting?.noteId || "");
  const [busy, setBusy] = useState(false);

  const save = async (published?: boolean) => {
    setBusy(true);
    const body = { title, date, summary, decisions, tasks, noteId: noteId || undefined, ...(published !== undefined ? { published } : {}) };
    if (await attempt(() => areaAdminApi.save(areaId, "meetings", meeting?.id || null, body), reload, published ? "Ata publicada" : "Ata salva")) onClose();
    setBusy(false);
  };

  const importNote = (id: string) => {
    setNoteId(id);
    const note = detail.options.notes.find((item) => item.id === id);
    if (!note) return;
    if (!title) setTitle(note.title);
    if (!summary) setSummary(note.content);
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      variant="drawer"
      title={meeting ? "Editar ata" : "Nova ata"}
      description={meeting?.published ? "Publicada: o cliente já vê esta ata." : "Rascunho: o cliente ainda não vê."}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          {meeting ? (
            <button
              type="button"
              className="text-xs font-semibold text-burgundy"
              onClick={async () => {
                if (await confirmDialog({ title: "Excluir esta ata?", confirmLabel: "Excluir", danger: true }))
                  if (await attempt(() => areaAdminApi.removeItem(areaId, "meetings", meeting.id), reload, "Ata excluída")) onClose();
              }}
            >
              Excluir
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            {meeting?.published ? (
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => void save(false)}>
                Despublicar
              </button>
            ) : (
              <button type="button" className="btn-secondary" disabled={busy || !title.trim()} onClick={() => void save()}>
                Salvar rascunho
              </button>
            )}
            <button type="button" className="btn-primary" disabled={busy || !title.trim()} onClick={() => void save(true)}>
              {meeting?.published ? "Salvar" : "Publicar"}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        {detail.options.notes.length ? (
          <Field label="Puxar de uma anotação/ata interna (revise antes de publicar)">
            <select className="input-search" value={noteId} onChange={(event) => importNote(event.target.value)}>
              <option value="">Nenhuma</option>
              {detail.options.notes.map((note) => (
                <option key={note.id} value={note.id}>
                  {note.title} · {new Date(note.createdAt).toLocaleDateString("pt-BR")}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <div className="grid grid-cols-[1fr_150px] gap-2">
          <Field label="Título">
            <input className="input-search" placeholder="Alinhamento de dezembro" value={title} onChange={(event) => setTitle(event.target.value)} />
          </Field>
          <Field label="Data">
            <input type="date" className="input-search" value={date} onChange={(event) => setDate(event.target.value)} />
          </Field>
        </div>
        <Field label="Resumo">
          <textarea className="input-search min-h-[110px]" value={summary} onChange={(event) => setSummary(event.target.value)} />
        </Field>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="label-caps">Decisões</span>
            <button type="button" className="text-xs font-semibold text-tan" onClick={() => setDecisions([...decisions, { id: "", text: "", status: "alinhado" }])}>
              + Decisão
            </button>
          </div>
          <div className="space-y-1.5">
            {decisions.map((decision, index) => (
              <div key={index} className="flex gap-2">
                <input className="input-search py-1.5" value={decision.text} onChange={(event) => setDecisions(decisions.map((item, i) => (i === index ? { ...item, text: event.target.value } : item)))} />
                <select
                  className="input-search w-40 py-1.5"
                  value={decision.status}
                  onChange={(event) => setDecisions(decisions.map((item, i) => (i === index ? { ...item, status: event.target.value as Decision["status"] } : item)))}
                >
                  <option value="alinhado">Alinhado</option>
                  <option value="conversar">Conversar mais</option>
                </select>
                <button type="button" className="btn-ghost shrink-0" aria-label="Remover" onClick={() => setDecisions(decisions.filter((_, i) => i !== index))}>
                  <HiOutlineTrash className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="label-caps">Próximas etapas (tarefas)</span>
            <div className="flex gap-3">
              <button
                type="button"
                className="text-xs font-semibold text-tan"
                onClick={() => setTasks([...tasks, { id: "", text: "Aprovar roteiros", owner: "clinica", kind: "aprovar_roteiros", dueDate: "", done: false }])}
              >
                + Aprovar roteiros
              </button>
              <button type="button" className="text-xs font-semibold text-tan" onClick={() => setTasks([...tasks, { id: "", text: "", owner: "clinica", kind: "manual", dueDate: "", done: false }])}>
                + Tarefa
              </button>
            </div>
          </div>
          <div className="space-y-1.5">
            {tasks.map((task, index) => {
              const set = (patch: Partial<Task>) => setTasks(tasks.map((item, i) => (i === index ? { ...item, ...patch } : item)));
              return (
                <div key={index} className="card-muted space-y-1.5 p-2">
                  <div className="flex gap-2">
                    <input className="input-search py-1.5" value={task.text} disabled={task.kind === "aprovar_roteiros"} onChange={(event) => set({ text: event.target.value })} />
                    <button type="button" className="btn-ghost shrink-0" aria-label="Remover" onClick={() => setTasks(tasks.filter((_, i) => i !== index))}>
                      <HiOutlineTrash className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select className="input-search w-32 py-1" value={task.owner} onChange={(event) => set({ owner: event.target.value as Task["owner"] })}>
                      <option value="clinica">Clínica</option>
                      <option value="noma">Noma</option>
                    </select>
                    <input type="date" className="input-search w-40 py-1" value={task.dueDate} onChange={(event) => set({ dueDate: event.target.value })} />
                    {task.kind === "manual" ? (
                      <label className="flex items-center gap-1.5 text-charcoal/70">
                        <input type="checkbox" checked={task.done} onChange={(event) => set({ done: event.target.checked })} /> Feita
                      </label>
                    ) : (
                      <span className="text-charcoal/55">Marca sozinha quando os roteiros forem aprovados</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}
