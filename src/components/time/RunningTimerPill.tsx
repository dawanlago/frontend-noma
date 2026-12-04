import Link from "next/link";
import { HiOutlineStop } from "react-icons/hi2";
import { alertDialog } from "@/components/ui/DialogHost";
import { useActiveTimer } from "@/contexts/TimerContext";
import { apiError } from "@/lib/errors";
import { entryContext, formatClock } from "@/lib/time";

/** Pílula na barra do topo enquanto um timer roda: relógio (abre os registros), contexto e Parar. */
export default function RunningTimerPill() {
  const timer = useActiveTimer();
  if (!timer.running || !timer.entry) return null;
  const context = entryContext(timer.entry);

  async function stop() {
    try {
      await timer.stop();
    } catch (error) {
      await alertDialog({ title: "Não foi possível parar o timer", message: apiError(error, "Tente de novo.") });
    }
  }

  return (
    <div className="hidden h-8 shrink-0 items-center gap-1 rounded-full sm:inline-flex border border-charcoal/[0.08] bg-charcoal/[0.06] pl-2.5 pr-1">
      <span className="relative mr-0.5 flex h-2 w-2" aria-hidden>
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-tan opacity-60 motion-reduce:animate-none" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-tan" />
      </span>
      <Link
        href="/registro-de-tempo"
        className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-semibold text-charcoal [font-variant-numeric:tabular-nums]"
        title={`Timer: ${context}`}
      >
        {formatClock(timer.elapsedSec)}
        <span className="hidden max-w-[140px] truncate font-medium text-charcoal/55 2xl:inline">{context}</span>
      </Link>
      <button
        type="button"
        className="ml-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-charcoal/[0.08] text-charcoal/80 transition hover:bg-charcoal/[0.14] hover:text-charcoal disabled:opacity-50"
        onClick={() => void stop()}
        disabled={timer.busy}
        aria-label="Parar timer"
        title="Parar timer"
      >
        <HiOutlineStop className="text-[13px]" strokeWidth={2.2} />
      </button>
    </div>
  );
}
