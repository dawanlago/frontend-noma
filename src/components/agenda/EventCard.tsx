import { useState, type ReactNode } from "react";
import Link from "next/link";
import { HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlineTrash, HiOutlineXMark } from "react-icons/hi2";
import ConflictNotice from "@/components/agenda/ConflictNotice";
import EntityPicker from "@/components/base/EntityPicker";
import OptionSelect from "@/components/options/OptionSelect";
import { AvatarStack } from "@/components/tasks/TaskBits";
import UserMultiSelect from "@/components/tasks/UserMultiSelect";
import Select from "@/components/ui/Select";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { clientOf, crewOf, DAY_MINUTES, durationLabel, peopleLabel, timeRange, toMinutes, toTime, typeColor, type AgendaItem } from "@/lib/agenda";
import type { Lead, TaskPerson, TaskStatus } from "@/types";

export interface EventDraft {
  title: string;
  type: string;
  date: string;
  /** Vazio = sem horário. */
  time: string;
  duration: number;
  notes: string;
  leadId: string;
  status: TaskStatus;
  ownerId: string;
  assigneeIds: string[];
  /** Compromisso da empresa: todos veem. */
  companyWide: boolean;
}

const STATUSES: { value: TaskStatus; label: string }[] = [
  { value: "todo", label: "A fazer" },
  { value: "doing", label: "Em andamento" },
  { value: "done", label: "Concluído" },
];
const STEP = 30;
const MIN_DURATION = 15;

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[84px_minmax(0,1fr)] items-center gap-3">
      <span className="text-[13px] text-charcoal/55">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** ‹ 11:30 ›: as setas andam 30 minutos e o horário também pode ser digitado. */
function TimeStepper({ label, value, onChange, onStep }: { label: string; value: string; onChange: (value: string) => void; onStep: (minutes: number) => void }) {
  const arrow = "flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-charcoal/[0.1] text-charcoal transition hover:bg-charcoal/[0.18]";
  return (
    <span className="flex min-w-0 flex-1 items-center justify-between rounded-full bg-charcoal/[0.05] p-0.5">
      <button type="button" className={arrow} aria-label={`${label}: 30 minutos antes`} onClick={() => onStep(-STEP)}>
        <HiOutlineChevronLeft className="h-3.5 w-3.5" />
      </button>
      <input
        type="time"
        aria-label={label}
        value={value}
        onChange={(event) => event.target.value && onChange(event.target.value)}
        className="w-[58px] min-w-0 bg-transparent text-center text-[13.5px] tabular-nums text-charcoal focus:outline-none [&::-webkit-calendar-picker-indicator]:!hidden"
      />
      <button type="button" className={arrow} aria-label={`${label}: 30 minutos depois`} onClick={() => onStep(STEP)}>
        <HiOutlineChevronRight className="h-3.5 w-3.5" />
      </button>
    </span>
  );
}

interface EventCardProps {
  item: AgendaItem | null;
  draft: EventDraft;
  onChange: (draft: EventDraft) => void;
  /** Pessoas da empresa; vazio para quem só vê a própria agenda (o campo nem aparece). */
  people: TaskPerson[];
  leads: Lead[];
  meId: string;
  googleConnected: boolean;
  busy: boolean;
  error: string;
  onSave: () => void;
  onDelete: () => void;
  onClose: () => void;
  onOpenOrg: (orgId: string) => void;
}

/** Cartão do compromisso (criar, ver e editar), aberto ao lado do dia. */
export default function EventCard({ item, draft, onChange, people, leads, meId, googleConnected, busy, error, onSave, onDelete, onClose, onOpenOrg }: EventCardProps) {
  const { labelOf, optionsOf } = useWorkspace();
  const types = optionsOf("taskType");
  const [more, setMore] = useState(Boolean(draft.leadId));
  const readOnly = Boolean(item && !item.canEdit);
  const set = (patch: Partial<EventDraft>) => onChange({ ...draft, ...patch });
  const end = draft.time ? toTime(toMinutes(draft.time) + draft.duration) : "";
  const divider = <div className="border-t border-dashed border-charcoal/[0.16]" />;

  const header = (
    <div className="flex items-center gap-3">
      {readOnly ? (
        <h2 className="min-w-0 flex-1 break-words text-[17px] font-medium text-charcoal">{item!.title}</h2>
      ) : (
        <input
          className="min-w-0 flex-1 bg-transparent text-[17px] font-medium text-charcoal placeholder:text-charcoal/40 focus:outline-none"
          value={draft.title}
          autoFocus={!item}
          maxLength={200}
          placeholder="Nome do compromisso"
          aria-label="Nome do compromisso"
          onChange={(event) => set({ title: event.target.value })}
        />
      )}
      <button type="button" className="btn-ghost h-8 w-8 shrink-0" aria-label="Fechar" onClick={onClose}>
        <HiOutlineXMark className="h-4 w-4" />
      </button>
    </div>
  );

  if (readOnly) {
    const crew = crewOf(item!);
    return (
      <div className="grid gap-4 p-5">
        {header}
        {divider}
        <Row label="Data">
          <span className="text-sm text-charcoal">{new Date(`${item!.dueDate}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })}</span>
        </Row>
        <Row label="Horário">
          <span className="text-sm text-charcoal">{[timeRange(item!), item!.time && item!.duration ? durationLabel(item!.duration) : ""].filter(Boolean).join(" · ") || "Sem horário"}</span>
        </Row>
        {item!.type ? (
          <Row label="Tipo">
            <span className="flex items-center gap-2 text-sm text-charcoal">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: typeColor(item!.type, types) }} /> {labelOf("taskType", item!.type)}
            </span>
          </Row>
        ) : null}
        {clientOf(item!) ? (
          <Row label="Cliente">
            <span className="text-sm text-charcoal">{clientOf(item!)}</span>
          </Row>
        ) : null}
        {!item!.orgName && crew.length ? (
          <Row label="Pessoas">
            <span className="flex items-center gap-2 text-sm text-charcoal">
              <AvatarStack people={crew} max={5} size={26} />
              <span className="min-w-0 truncate">{crew.map((person) => person.name.split(" ")[0]).join(", ")}</span>
            </span>
          </Row>
        ) : null}
        <Row label="Nota">
          <span className="block whitespace-pre-line break-words text-sm text-charcoal">{item!.notes?.trim() || "Sem nota."}</span>
        </Row>
        {divider}
        {item!.orgName ? (
          <button type="button" className="btn-primary justify-self-center" onClick={() => onOpenOrg(item!.orgId || "")}>
            Abrir a empresa {item!.orgName}
          </button>
        ) : (
          <p className="text-center text-xs text-charcoal/55">{item!.companyWide && !item!.mine ? "Compromisso da empresa, visível para todos." : "Só quem participa deste compromisso pode alterar."}</p>
        )}
      </div>
    );
  }

  return (
    <form
      className="grid gap-4 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onSave();
      }}
    >
      {header}
      {divider}
      <Row label="Data">
        <input className="input-search" type="date" value={draft.date} aria-label="Data" onChange={(event) => set({ date: event.target.value })} />
      </Row>
      <Row label="Tipo">
        <div className="flex items-center gap-2.5">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: typeColor(draft.type, types) }} aria-hidden />
          <div className="min-w-0 flex-1">
            <OptionSelect list="taskType" value={draft.type} emptyLabel="Sem tipo" onChange={(type) => set({ type })} />
          </div>
        </div>
      </Row>
      <Row label="Horário">
        {draft.time ? (
          <div>
            <div className="flex items-center gap-1.5">
              <TimeStepper label="Início" value={draft.time} onChange={(time) => set({ time })} onStep={(minutes) => set({ time: toTime(Math.min(Math.max(toMinutes(draft.time) + minutes, 0), DAY_MINUTES - STEP)) })} />
              <TimeStepper
                label="Fim"
                value={end}
                // Terminar antes do início quer dizer no dia seguinte (gravação que vira a noite).
                onChange={(value) => set({ duration: (toMinutes(value) - toMinutes(draft.time) + DAY_MINUTES) % DAY_MINUTES || DAY_MINUTES })}
                onStep={(minutes) => set({ duration: Math.min(Math.max(draft.duration + minutes, MIN_DURATION), DAY_MINUTES) })}
              />
            </div>
            <p className="mt-1.5 flex justify-between gap-2 text-xs text-charcoal/60">
              <button type="button" className="hover:text-charcoal hover:underline" onClick={() => set({ time: "" })}>
                Deixar sem horário
              </button>
              <span>
                {durationLabel(draft.duration)}
                {toMinutes(draft.time) + draft.duration > DAY_MINUTES ? ", termina no dia seguinte" : ""}
              </span>
            </p>
          </div>
        ) : (
          <button type="button" className="rounded-full bg-charcoal/[0.07] px-3.5 py-1.5 text-[13px] text-charcoal/80 transition hover:bg-charcoal/[0.12]" onClick={() => set({ time: "10:00" })}>
            Definir horário
          </button>
        )}
      </Row>
      <Row label="Nota">
        <textarea
          className="input-search min-h-[42px] resize-y [field-sizing:content]"
          rows={1}
          value={draft.notes}
          placeholder="Pauta, local, observações"
          aria-label="Nota"
          onChange={(event) => set({ notes: event.target.value })}
        />
      </Row>
      {people.length ? (
        <>
          <Row label="Responsável">
            <Select
              value={draft.ownerId}
              options={people.map((person) => ({ value: person._id, label: person._id === meId ? `${person.name} (eu)` : person.name }))}
              placeholder={item?.ownerName || "Escolha"}
              onChange={(ownerId) => set({ ownerId, assigneeIds: draft.assigneeIds.filter((id) => id !== ownerId) })}
            />
          </Row>
          <Row label="Membros">
            <UserMultiSelect users={people} value={draft.assigneeIds} exclude={[draft.ownerId]} addLabel="Adicionar" onChange={(assigneeIds) => set({ assigneeIds })} />
          </Row>
        </>
      ) : null}
      {!item || !item.orgName ? (
        <ConflictNotice
          date={draft.date}
          time={draft.time}
          duration={draft.duration}
          userIds={[draft.ownerId, ...draft.assigneeIds]}
          ignoreId={item?._id}
          meId={meId}
          onPick={(slot) => set({ date: slot.date, time: slot.time })}
        />
      ) : null}
      {people.length ? (
        <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-charcoal">
          <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--c-tan))]" checked={draft.companyWide} onChange={(event) => set({ companyWide: event.target.checked })} />
          Compromisso da empresa (todos veem)
        </label>
      ) : item?.others ? (
        <Row label="Pessoas">
          <span className="text-sm text-charcoal">Você, {peopleLabel(item)}</span>
        </Row>
      ) : null}
      {item ? (
        <Row label="Status">
          <Select value={draft.status} options={STATUSES} onChange={(status) => set({ status: status as TaskStatus })} />
        </Row>
      ) : null}
      {more ? (
        <Row label="Negociação">
          <EntityPicker
            items={leads.map((lead) => ({ id: lead._id, label: lead.name, sublabel: lead.company || lead.contactName }))}
            value={draft.leadId}
            onChange={(leadId) => set({ leadId })}
            placeholder="Sem negociação"
            showAvatar={false}
          />
        </Row>
      ) : leads.length ? (
        <button type="button" className="justify-self-start text-[13px] text-charcoal/60 hover:text-charcoal hover:underline" onClick={() => setMore(true)}>
          + Ligar a uma negociação
        </button>
      ) : null}
      {divider}
      {error ? <p role="alert" className="text-sm text-burgundy">{error}</p> : null}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <span>
          {item ? (
            <button type="button" className="btn-ghost h-9 w-9 hover:!text-burgundy" aria-label="Excluir compromisso" title="Excluir" disabled={busy} onClick={onDelete}>
              <HiOutlineTrash className="h-4 w-4" />
            </button>
          ) : null}
        </span>
        <button type="submit" className="btn-primary min-w-[104px] justify-center" disabled={busy}>
          {busy ? "Salvando..." : "Salvar"}
        </button>
        <span className="text-right text-[12.5px]">
          {item?.projectId ? (
            <Link href={`/projetos/${item.projectId}?demanda=${item._id}`} className="text-charcoal/60 hover:text-charcoal hover:underline">
              Ver demanda
            </Link>
          ) : item?.leadId ? (
            <Link href={`/crm/${item.leadId}`} className="text-charcoal/60 hover:text-charcoal hover:underline">
              Ver negociação
            </Link>
          ) : null}
        </span>
      </div>
      {googleConnected && draft.time && draft.ownerId === meId ? <p className="text-center text-xs text-charcoal/50">Também vai para o seu Google Agenda.</p> : null}
    </form>
  );
}
