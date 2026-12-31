import { useState, type ReactNode } from "react";
import Link from "next/link";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { HiCheck, HiOutlineChevronDown } from "react-icons/hi2";
import type { DiaryArea, DiaryDemand, DiaryPerson, DiaryStage } from "@/lib/diary";

/* Peças do diário de bordo: datas, etapas em pílulas, anel de progresso e cabeçalho. */

export const AREA_LABEL: Record<DiaryArea, string> = { producao: "Produção", comercial: "Comercial" };

const at = (date: string) => new Date(`${date}T12:00:00`);
export const addDays = (date: string, days: number) => {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};
export const weekday = (date: string) => {
  const name = at(date).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
  return `${name[0].toUpperCase()}${name.slice(1)}`;
};
/** "Terça, 29 dez" */
export const longDate = (date: string) => {
  const name = at(date).toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "");
  return `${name[0].toUpperCase()}${name.slice(1)}, ${Number(date.slice(8))} ${at(date).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}`;
};
export const shortDay = (date: string) => (date ? `${date.slice(8, 10)}/${date.slice(5, 7)}` : "");
export const localDay = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) : "");
export const clock = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "");
export const hoursLabel = (sec: number) => {
  if (!sec) return "0h";
  const hours = Math.floor(sec / 3600);
  const minutes = Math.round((sec % 3600) / 60);
  return hours ? `${hours}h${minutes ? String(minutes).padStart(2, "0") : ""}` : `${Math.max(1, minutes)}min`;
};
/** "21 a 31 dez" ou "28 dez a 3 jan" */
export const periodLabel = (from: string, to: string) => {
  const month = (date: string) => at(date).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
  return from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))} a ${Number(to.slice(8))} ${month(to)}` : `${Number(from.slice(8))} ${month(from)} a ${Number(to.slice(8))} ${month(to)}`;
};

/** Cliente e tipo (ou projeto), sem repetir o cliente quando o nome do projeto já o traz. */
export const demandSubtitle = (demand: Pick<DiaryDemand, "client" | "type" | "projectName">) =>
  (demand.type ? [demand.client || demand.projectName, demand.type] : [demand.projectName.includes(demand.client) ? "" : demand.client, demand.projectName]).filter(Boolean).join(" · ");

export const panelClass = "rounded-3xl bg-charcoal/[0.04] p-4";

export function DoneCircle({ done, late, label, onClick, disabled }: { done: boolean; late?: boolean; label: string; onClick?: () => void; disabled?: boolean }) {
  const look = done ? "border-sage bg-sage text-on-accent" : late ? "border-burgundy/70 hover:bg-burgundy/10" : "border-charcoal/35 hover:border-tan hover:bg-tan/10";
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      disabled={disabled || !onClick}
      className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition ${look}`}
      onClick={(event) => {
        event.stopPropagation();
        onClick?.();
      }}
    >
      {done ? <HiCheck className="h-3.5 w-3.5" /> : null}
    </button>
  );
}

const stageTone = (demand: Pick<DiaryDemand, "current" | "late" | "done">, index: number) =>
  demand.done || index < demand.current ? "bg-sage/25 text-charcoal/75" : index === demand.current ? (demand.late ? "bg-burgundy text-white" : "bg-tan text-on-accent") : "bg-charcoal/[0.06] text-charcoal/50";

export function StagePills({ demand, onStage, busy }: { demand: DiaryDemand; onStage?: (stage: DiaryStage, index: number) => void; busy?: boolean }) {
  if (!demand.stages.length) return <span className="text-[12px] text-charcoal/40">Sem etapas</span>;
  return (
    <div className="flex min-w-0 flex-1 gap-1">
      {demand.stages.map((stage, index) => {
        const isCurrent = !demand.done && index === demand.current;
        return (
          <button
            key={stage.id}
            type="button"
            disabled={busy || demand.done || !onStage}
            title={isCurrent ? `Concluir ${stage.name}` : stage.name}
            aria-label={isCurrent ? `Concluir ${stage.name}` : stage.name}
            aria-current={isCurrent ? "step" : undefined}
            className={`h-7 min-w-0 flex-1 truncate rounded-full px-2 text-[11.5px] font-medium transition enabled:hover:brightness-95 ${stageTone(demand, index)}`}
            onClick={(event) => {
              event.stopPropagation();
              onStage?.(stage, index);
            }}
          >
            {stage.name}
          </button>
        );
      })}
    </div>
  );
}

/** Anel de progresso com um valor no meio. */
export function Ring({ pct, size = 52, children, tone = "tan" }: { pct: number; size?: number; children: ReactNode; tone?: "tan" | "sage" }) {
  const width = size > 60 ? 7 : 5;
  const radius = (size - width) / 2;
  const length = 2 * Math.PI * radius;
  const part = Math.max(0, Math.min(1, pct / 100));
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={width} className="stroke-charcoal/10" />
        {part ? <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={width} strokeLinecap="round" strokeDasharray={`${length * part} ${length}`} className={tone === "sage" ? "stroke-sage" : "stroke-tan"} /> : null}
      </svg>
      <span className="absolute text-center font-semibold tabular-nums text-charcoal">{children}</span>
    </span>
  );
}

export function PersonPicker({ people, person, onChange, ownLabel = "Meu diário", currentUserId }: { people: DiaryPerson[]; person: DiaryPerson; onChange: (id: string) => void; ownLabel?: string; currentUserId: string }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  if (people.length < 2) return null;
  const label = (item: DiaryPerson) => (item._id === currentUserId ? ownLabel : item.name);
  return (
    <>
      <button type="button" className="btn-secondary h-9 max-w-[190px] rounded-full px-3 text-[12.5px]" aria-haspopup="menu" onClick={(event) => setAnchor(event.currentTarget)}>
        <span className="truncate">{label(person)}</span> <HiOutlineChevronDown className="h-3.5 w-3.5 shrink-0" />
      </button>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        {people.map((item) => (
          <MenuItem
            key={item._id}
            selected={item._id === person._id}
            onClick={() => {
              setAnchor(null);
              onChange(item._id === currentUserId ? "" : item._id);
            }}
          >
            {label(item)}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

export function AreaSwitch({ areas, area, onChange }: { areas: DiaryArea[]; area: DiaryArea; onChange: (area: DiaryArea) => void }) {
  if (areas.length < 2) return null;
  return (
    <div className="seg" role="tablist" aria-label="Área do diário">
      {areas.map((item) => (
        <button key={item} type="button" role="tab" aria-selected={item === area} className="seg-item px-3 py-1 text-[12px]" onClick={() => onChange(item)}>
          {AREA_LABEL[item]}
        </button>
      ))}
    </div>
  );
}

export function DiaryHeader({ area, title, status, children }: { area: DiaryArea; title: string; status?: ReactNode; children: ReactNode }) {
  return (
    <header className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
      <Link href="/anotacoes" className="text-[13px] font-semibold text-tan hover:underline">
        ‹ {AREA_LABEL[area]}
      </Link>
      <h1 className="text-[21px] font-semibold tracking-tight text-charcoal sm:text-[24px]">{title}</h1>
      {status}
      <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>
    </header>
  );
}
