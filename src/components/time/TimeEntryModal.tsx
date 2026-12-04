import { useEffect, useState, type FormEvent } from "react";
import FormField from "@/components/ui/FormField";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { apiError } from "@/lib/errors";
import { entryTaskIds, localDay, timeApi, type TimeEntry, type TimeEntryTask } from "@/lib/time";
import DemandPickerModal from "./DemandPickerModal";
import { QUICK_LABELS } from "./TimerWidget";

export interface ProjectChoice {
  _id: string;
  name: string;
}

interface TimeEntryModalProps {
  open: boolean;
  /** Registro a editar (sem ele: lançamento manual). */
  entry?: TimeEntry | null;
  projects: ProjectChoice[];
  onClose: () => void;
  onSaved: () => void;
}

const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (value: string | Date) => {
  const date = new Date(value);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
/** Data local + "HH:MM" → ISO. */
const toIso = (day: string, time: string) => {
  const [y, m, d] = day.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(y, m - 1, d, hh, mm).toISOString();
};

/** Lançar tempo manualmente ou ajustar um registro (projeto/rótulo, descrição, data e horários). */
export default function TimeEntryModal({ open, entry, projects, onClose, onSaved }: TimeEntryModalProps) {
  const running = Boolean(entry && !entry.endedAt);
  const [projectId, setProjectId] = useState("");
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [day, setDay] = useState(localDay());
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("10:00");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  /** Demandas mencionadas (a primeira define o projeto). */
  const [tasks, setTasks] = useState<TimeEntryTask[]>([]);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError("");
    if (entry) {
      const ids = entryTaskIds(entry);
      setTasks(ids.map((id) => entry.tasks?.find((task) => task._id === id) || { _id: id, title: id === entry.taskId ? entry.taskTitle || "Demanda" : "Demanda" }));
      setProjectId(entry.projectId || "");
      setLabel(entry.label || "");
      setDescription(entry.description || "");
      setDay(localDay(entry.startedAt));
      setStart(hhmm(entry.startedAt));
      setEnd(entry.endedAt ? hhmm(entry.endedAt) : hhmm(new Date()));
    } else {
      const now = new Date();
      const hourAgo = new Date(now.getTime() - 3600_000);
      setTasks([]);
      setProjectId("");
      setLabel("");
      setDescription("");
      setDay(localDay(hourAgo));
      setStart(hhmm(hourAgo));
      setEnd(hhmm(now));
    }
  }, [open, entry]);

  const options = [...projects];
  if (entry?.projectId && !options.some((item) => item._id === entry.projectId)) {
    options.unshift({ _id: entry.projectId, name: entry.projectName || "Projeto" });
  }
  for (const task of tasks) {
    if (task.projectId && !options.some((item) => item._id === task.projectId)) options.push({ _id: task.projectId, name: task.projectName || "Projeto" });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    const startedAt = toIso(day, start);
    let endedAt: string | undefined;
    if (!running) {
      // Fim antes do início = passou da meia-noite.
      const endDay = end <= start ? (() => {
        const [y, m, d] = day.split("-").map(Number);
        return localDay(new Date(y, m - 1, d + 1));
      })() : day;
      endedAt = toIso(endDay, end);
    }
    const links = {
      projectId,
      // Com demandas, o projeto é o da primeira (as de outro projeto saem ao trocar o projeto).
      taskIds: tasks.map((task) => task._id),
      label: projectId ? "" : label.trim(),
      description: description.trim(),
    };
    setSaving(true);
    try {
      if (entry) await timeApi.update(entry._id, { ...links, startedAt, ...(endedAt ? { endedAt } : {}) });
      else await timeApi.create({ ...links, startedAt, endedAt });
      onSaved();
      onClose();
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar o registro."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={entry ? "Editar registro" : "Lançar tempo"}
      description={entry ? undefined : "Para o tempo que não passou pelo timer."}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="time-entry-form" className="btn-primary" disabled={saving}>
            {saving ? "Salvando…" : "Salvar"}
          </button>
        </>
      }
    >
      <form id="time-entry-form" onSubmit={submit} className="pt-1">
        <FormField label="Demandas" hint="Em que se trabalhou neste período (o tempo conta para cada uma).">
          <div className="flex flex-wrap items-center gap-1.5">
            {tasks.map((task) => (
              <span key={task._id} className="pill is-active max-w-full py-1 text-[12.5px]">
                <span className="truncate">{task.title}</span>
              </span>
            ))}
            <button type="button" className="btn-secondary h-8 px-3 text-[12.5px]" onClick={() => setPicking(true)}>
              {tasks.length ? "Alterar" : "Mencionar demandas"}
            </button>
          </div>
        </FormField>
        <FormField label="Projeto">
          <Select
            value={projectId}
            onChange={(next) => {
              setProjectId(next);
              // Demandas de outro projeto saem (as sem projeto ficam).
              setTasks((current) => current.filter((task) => !task.projectId || task.projectId === next));
            }}
            placeholder="Sem projeto"
            options={[{ value: "", label: "Sem projeto" }, ...options.map((item) => ({ value: item._id, label: item.name }))]}
          />
        </FormField>
        {!projectId ? (
          <FormField label="Rótulo" hint="Para tempo fora de projeto (ex.: Comercial).">
            <div className="flex flex-wrap items-center gap-2">
              {QUICK_LABELS.map((quick) => (
                <button key={quick} type="button" className="pill" aria-pressed={label === quick} onClick={() => setLabel(label === quick ? "" : quick)}>
                  {quick}
                </button>
              ))}
              <input className="input-search min-w-[160px] flex-1" value={label} maxLength={80} onChange={(event) => setLabel(event.target.value)} placeholder="Outro rótulo" />
            </div>
          </FormField>
        ) : null}
        <FormField label="O que foi feito">
          <input
            className="input-search"
            value={description}
            maxLength={500}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Ex.: Edição do vídeo"
          />
        </FormField>
        <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-3">
          <FormField label="Data">
            <input type="date" className="input-search" value={day} max={localDay()} required onChange={(event) => setDay(event.target.value)} />
          </FormField>
          <FormField label="Início">
            <input type="time" className="input-search" value={start} required onChange={(event) => setStart(event.target.value)} />
          </FormField>
          <FormField label="Fim" hint={running ? "O timer ainda está rodando." : undefined}>
            <input type="time" className="input-search" value={end} required disabled={running} onChange={(event) => setEnd(event.target.value)} />
          </FormField>
        </div>
        {error ? <p className="text-[13px] text-burgundy">{error}</p> : null}
      </form>
      <DemandPickerModal
        open={picking}
        mode="edit"
        initial={tasks.map((task) => task._id)}
        known={tasks}
        projectId={projectId || undefined}
        onClose={() => setPicking(false)}
        onConfirm={(_ids, picked) => {
          setTasks(picked);
          const first = picked.find((task) => task.projectId);
          if (first?.projectId) setProjectId(first.projectId);
          setPicking(false);
        }}
      />
    </Modal>
  );
}
