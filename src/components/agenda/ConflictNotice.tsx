import { useEffect, useState } from "react";
import { HiOutlineExclamationTriangle, HiOutlineLockClosed } from "react-icons/hi2";
import type { AgendaCheck } from "@/lib/agenda";
import { resources } from "@/lib/resources";

interface ConflictNoticeProps {
  date: string;
  time: string;
  duration: number;
  userIds: string[];
  ignoreId?: string;
  meId: string;
  onPick: (slot: { date: string; time: string }) => void;
}

/** Avisa quando alguém já tem compromisso no horário ou está com a agenda fechada, e sugere um horário livre. */
export default function ConflictNotice({ date, time, duration, userIds, ignoreId, meId, onPick }: ConflictNoticeProps) {
  const [result, setResult] = useState<AgendaCheck | null>(null);
  const ids = userIds.join();

  useEffect(() => {
    setResult(null);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      resources.agendaRules
        .check({ date, time, duration, userIds: ids.split(",").filter(Boolean), ignoreId })
        .then((data) => alive && setResult(data))
        // Sem internet não dá para conferir: salvar continua possível.
        .catch(() => undefined);
    }, 350);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [date, time, duration, ids, ignoreId]);

  if (!result || (!result.closed.length && !result.conflicts.length)) return null;
  const { closed, conflicts, suggestion } = result;
  const name = (entry: { userId: string; name: string }) => (entry.userId === meId ? "Você" : entry.name.split(" ")[0]);
  const Icon = closed.length ? HiOutlineLockClosed : HiOutlineExclamationTriangle;
  return (
    <div role="status" className="grid gap-2 rounded-xl border border-gold/50 bg-gold/[0.12] p-3 text-[13px] text-charcoal">
      <div className="flex gap-2">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="grid min-w-0 gap-1">
          {closed.length ? <p className="font-semibold">Agenda fechada neste dia: {closed.map(name).join(", ")}. Não dá para marcar.</p> : null}
          {conflicts.length ? <p className="font-semibold">Já há compromisso neste horário</p> : null}
          {conflicts.slice(0, 4).map((item, index) => (
            <p key={index} className="truncate text-[12.5px] text-charcoal/75">
              {name(item)}: {item.title} ({item.start} – {item.end})
            </p>
          ))}
          {conflicts.length > 4 ? <p className="text-[12.5px] text-charcoal/75">e mais {conflicts.length - 4}</p> : null}
          {conflicts.length && !closed.length ? <p className="text-[12px] text-charcoal/65">Se quiser, salve assim mesmo.</p> : null}
        </div>
      </div>
      {suggestion ? (
        <button type="button" className="btn-secondary !w-full justify-center !py-1.5" onClick={() => onPick(suggestion)}>
          Usar {suggestion.date === date ? "" : `${suggestion.date.slice(8)}/${suggestion.date.slice(5, 7)} às `}
          {suggestion.time}, que está livre
        </button>
      ) : null}
    </div>
  );
}
