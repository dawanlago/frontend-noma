import { useEffect, useState } from "react";
import { HiOutlineLockClosed } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { shiftDate } from "@/components/agenda/DayTimeline";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";

type Mode = "dia" | "semana" | "datas";
const MODES: { value: Mode; label: string }[] = [
  { value: "dia", label: "Um dia" },
  { value: "semana", label: "Uma semana" },
  { value: "datas", label: "Datas escolhidas" },
];
const short = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" }).replace(/\./g, "");

/** Dias seguidos viram um período só. */
function periods(dates: string[]) {
  const result: string[][] = [];
  for (const date of [...dates].sort()) {
    const last = result[result.length - 1];
    if (last && shiftDate(last[last.length - 1], 1) === date) last.push(date);
    else result.push([date]);
  }
  return result;
}

interface CloseAgendaDialogProps {
  open: boolean;
  /** Dia sugerido (o que está aberto na Agenda). */
  date: string;
  today: string;
  closed: string[];
  onClose: () => void;
  onChanged: () => Promise<unknown>;
}

/** Fecha a própria agenda por um dia, uma semana ou datas escolhidas, e mostra o que já está fechado. */
export default function CloseAgendaDialog({ open, date, today, closed, onClose, onChanged }: CloseAgendaDialogProps) {
  const [mode, setMode] = useState<Mode>("dia");
  const [start, setStart] = useState(date);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setMode("dia");
    setStart(date < today ? today : date);
    setPicked([]);
    setError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const dates = mode === "datas" ? picked : !start ? [] : mode === "dia" ? [start] : Array.from({ length: 7 }, (_, index) => shiftDate(start, index));
  const current = periods(closed.filter((item) => item >= today));

  async function run(action: () => Promise<unknown>, done?: () => void) {
    setBusy(true);
    setError("");
    try {
      await action();
      await onChanged();
      done?.();
    } catch (err) {
      setError(apiError(err, "Não foi possível alterar a sua agenda."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Fechar minha agenda"
      description='Nesses dias, os outros veem só "Agenda fechada" e ninguém marca nada novo com você, nem pelo link de agendamento. O que já estava marcado continua valendo.'
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" disabled={busy || !dates.length} onClick={() => void run(() => resources.agendaRules.close(dates), onClose)}>
            <HiOutlineLockClosed className="h-4 w-4" /> {busy ? "Salvando..." : "Fechar agenda"}
          </button>
        </>
      }
    >
      <div className="grid gap-4">
        <div role="radiogroup" aria-label="Por quanto tempo" className="grid grid-cols-3 gap-2">
          {MODES.map((item) => (
            <button
              key={item.value}
              type="button"
              role="radio"
              aria-checked={mode === item.value}
              onClick={() => setMode(item.value)}
              className={`rounded-xl border px-2 py-2.5 text-[13px] font-semibold transition ${mode === item.value ? "border-tan bg-tan/[0.14] text-charcoal" : "border-charcoal/[0.12] text-charcoal/70 hover:border-charcoal/30"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <label className="grid gap-1.5 text-[13px] text-charcoal/70">
          {mode === "dia" ? "Dia" : mode === "semana" ? "A partir de" : "Adicionar data"}
          <input
            type="date"
            className="input-search"
            min={today}
            value={mode === "datas" ? "" : start}
            onChange={(event) => {
              const value = event.target.value;
              if (mode !== "datas") setStart(value);
              else if (value >= today && value.length === 10) setPicked((list) => [...new Set([...list, value])].sort());
            }}
          />
        </label>
        {mode === "semana" && start ? (
          <p className="text-[13px] text-charcoal/70">
            Fecha de {short(start)} a {short(shiftDate(start, 6))}.
          </p>
        ) : null}
        {mode === "datas" && picked.length ? (
          <div className="flex flex-wrap gap-1.5">
            {picked.map((item) => (
              <button key={item} type="button" title="Tirar" onClick={() => setPicked((list) => list.filter((value) => value !== item))} className="rounded-full bg-charcoal/[0.08] px-3 py-1 text-[12.5px] text-charcoal hover:bg-charcoal/[0.14]">
                {short(item)} ×
              </button>
            ))}
          </div>
        ) : null}
        {error ? <p role="alert" className="text-sm text-burgundy">{error}</p> : null}
        {current.length ? (
          <div>
            <p className="mb-1.5 text-[13px] font-semibold text-charcoal">Já fechada</p>
            <ul className="divide-y divide-charcoal/[0.08] rounded-xl border border-charcoal/[0.1]">
              {current.map((range) => (
                <li key={range[0]} className="flex items-center justify-between gap-3 px-3 py-2 text-[13px] text-charcoal">
                  <span>{range.length === 1 ? short(range[0]) : `${short(range[0])} a ${short(range[range.length - 1])}`}</span>
                  <button type="button" className="font-semibold text-charcoal/70 underline-offset-2 hover:text-charcoal hover:underline" disabled={busy} onClick={() => void run(() => resources.agendaRules.reopen(range))}>
                    Reabrir
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
