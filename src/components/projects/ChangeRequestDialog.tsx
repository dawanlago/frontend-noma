import { useState } from "react";
import Dialog from "@mui/material/Dialog";
import { HiOutlineArrowPath } from "react-icons/hi2";
import DateInput from "@/components/ui/DateInput";
import Select from "@/components/ui/Select";
import { addBusinessDays, defaultChangeTarget, suggestedDeadline } from "@/lib/demandFlow";
import { apiError } from "@/lib/errors";
import { tasksApi } from "@/lib/tasks";
import type { Task } from "@/types";
import { formatDateOnly, todayISO } from "@/utils/format";

const DAYS = [1, 2, 3, 5];

/** "Pedir alteração": o que mudar, o prazo novo e a etapa para onde o cartão volta. No celular, sobe da parte de baixo. */
export default function ChangeRequestDialog({ task, phases, onClose, onSaved }: { task: Task; phases: { _id: string; name: string }[]; onClose: () => void; onSaved: (task: Task) => void }) {
  const today = todayISO();
  const [text, setText] = useState("");
  const [due, setDue] = useState(() => suggestedDeadline(task.dueDate || "", today));
  const [phase, setPhase] = useState(defaultChangeTarget(phases)?._id || "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const past = Boolean(due && due < today);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (!text.trim() || past) return;
    setSending(true);
    setError("");
    try {
      onSaved(await tasksApi.requestChange(task._id, { text: text.trim(), phaseId: phase || undefined, dueDate: due || undefined }));
      onClose();
    } catch (err) {
      setError(apiError(err, "Não foi possível pedir a alteração."));
      setSending(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      sx={{ zIndex: 1400, "& .MuiDialog-container": { alignItems: { xs: "flex-end", sm: "center" } } }}
      slotProps={{ paper: { sx: { borderRadius: { xs: "20px 20px 0 0", sm: "16px" }, m: { xs: 0, sm: 4 }, width: { xs: "100%", sm: undefined }, maxWidth: { xs: "100%", sm: 444 } } } }}
    >
      <form onSubmit={send} className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <h2 className="flex items-center gap-2 text-base font-semibold text-charcoal">
          <HiOutlineArrowPath className="h-5 w-5 text-tan" aria-hidden /> Pedir alteração
        </h2>
        <textarea autoFocus className="input-search mt-3 min-h-[100px] resize-y" placeholder="O que precisa mudar?" aria-label="O que precisa mudar" value={text} onChange={(event) => setText(event.target.value)} />
        <p className="label-caps mb-1.5 mt-4">Novo prazo</p>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {DAYS.map((days) => {
            const date = addBusinessDays(today, days);
            return (
              <button key={days} type="button" className="pill" aria-pressed={due === date} onClick={() => setDue(date)}>
                +{days} {days === 1 ? "dia útil" : "dias úteis"}
              </button>
            );
          })}
        </div>
        <DateInput className="input-search" value={due} min={today} aria-label="Novo prazo" noClear={Boolean(task.dueDate)} onChange={setDue} />
        <p className="mt-1.5 text-[12px] text-charcoal/55">
          {past ? <span className="text-burgundy">Escolha uma data de hoje em diante.</span> : task.dueDate ? `O prazo de ${formatDateOnly(task.dueDate)} fica guardado: o que foi entregue até ele não conta como atraso.` : "Esta demanda não tem prazo. Escolha um se quiser."}
        </p>
        <p className="label-caps mb-1.5 mt-4">Volta para a etapa</p>
        <Select value={phase} onChange={setPhase} options={phases.map((item) => ({ value: item._id, label: item.name }))} />
        {error ? (
          <p className="mt-3 text-[12.5px] text-burgundy" role="alert">
            {error}
          </p>
        ) : null}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-secondary max-sm:flex-1" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn-primary max-sm:flex-1" disabled={sending || !text.trim() || past}>
            {sending ? "Enviando…" : "Enviar pedido"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
