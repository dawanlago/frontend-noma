import { HiOutlineMinus, HiOutlinePlus } from "react-icons/hi2";
import { RecurrenceChips } from "@/components/projects/CardFields";
import { recurrenceShape, type Recurrence } from "@/lib/projectBoard";
import { computeEndDate, durationLabel, type DurationUnit } from "@/lib/projects";
import { formatDateOnly } from "@/utils/format";

export interface ContractValue {
  recurrence: Recurrence;
  durationValue: number;
  durationUnit: DurationUnit;
  startDate: string;
  /** Deadline do projeto (atraso e alertas). Sem duração, é o próprio fim do contrato. */
  dueDate: string;
  autoRenew?: boolean;
}

const UNITS: { value: DurationUnit; label: string }[] = [
  { value: "dias", label: "Dias" },
  { value: "semanas", label: "Semanas" },
  { value: "meses", label: "Meses" },
];

const CADENCE: Record<Exclude<Recurrence, "none">, string> = {
  mensal: "mensais",
  trimestral: "trimestrais",
  semestral: "semestrais",
  anual: "anuais",
};

function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  const className = "mb-1.5 block text-[12px] font-medium text-charcoal/60";
  return htmlFor ? (
    <label htmlFor={htmlFor} className={className}>
      {children}
    </label>
  ) : (
    <span className={className}>{children}</span>
  );
}

/** Frase de resumo: "Contrato de 3 meses, entregas mensais, até 04/03/2027…". */
export function contractSentence(value: ContractValue) {
  const duration = durationLabel(value.durationValue, value.durationUnit);
  const end = computeEndDate(value.startDate, value.durationValue, value.durationUnit);
  const endText = end ? ` (até ${formatDateOnly(end)})` : "";
  if (value.recurrence === "none") {
    return duration ? `Projeto único, com duração de ${duration}${endText}.` : "Projeto único, sem duração definida: o fim do contrato é a data informada.";
  }
  const renew = value.autoRenew === undefined ? "" : `, ${value.autoRenew ? "com" : "sem"} renovação automática`;
  return `Contrato${duration ? ` de ${duration}${endText}` : ""}, com cobrança e entregas ${CADENCE[value.recurrence]}${renew}.`;
}

/**
 * Pipeline/duração do contrato (substitui o antigo campo "Entrega"): recorrência e duração são o
 * controle principal; o "Fim do contrato" é calculado (início + duração) e só é editável sem duração.
 * O deadline do projeto (dueDate) continua existindo para atrasos.
 */
export default function ContractFields({
  value,
  onChange,
  idPrefix = "contrato",
}: {
  value: ContractValue;
  onChange: (patch: Partial<ContractValue>) => void;
  idPrefix?: string;
}) {
  const end = computeEndDate(value.startDate, value.durationValue, value.durationUnit);
  const hasDuration = value.durationValue > 0;

  function changeRecurrence(recurrence: Recurrence) {
    // Ao virar recorrente sem duração, sugere um ciclo (mensal = 1 mês...).
    const shape = recurrenceShape(recurrence);
    const needsDuration = recurrence !== "none" && !value.durationValue;
    onChange({
      recurrence,
      ...(needsDuration ? { durationValue: shape.durationValue, durationUnit: shape.durationUnit } : {}),
      ...(value.autoRenew !== undefined && recurrence === "none" ? { autoRenew: false } : {}),
    });
  }

  return (
    <div className="card-muted p-4 sm:p-5">
      <p className="label-caps mb-3">Duração do contrato</p>
      <div>
        <Label>Recorrência</Label>
        <RecurrenceChips value={value.recurrence} onChange={changeRecurrence} />
      </div>

      <div className="mt-4">
        <Label>Duração</Label>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="pill !h-10 !w-10 !px-0"
            aria-label="Diminuir duração"
            onClick={() => onChange({ durationValue: Math.max(0, value.durationValue - 1) })}
          >
            <HiOutlineMinus className="h-4 w-4" />
          </button>
          <input
            type="number"
            min={0}
            inputMode="numeric"
            aria-label="Duração"
            className="w-14 bg-transparent text-center text-xl font-semibold tabular-nums text-charcoal focus:outline-none"
            value={value.durationValue}
            onChange={(event) => onChange({ durationValue: Math.max(0, Math.round(Number(event.target.value) || 0)) })}
          />
          <button type="button" className="pill !h-10 !w-10 !px-0" aria-label="Aumentar duração" onClick={() => onChange({ durationValue: value.durationValue + 1 })}>
            <HiOutlinePlus className="h-4 w-4" />
          </button>
          <div className="ml-1 flex flex-wrap gap-2" role="radiogroup" aria-label="Unidade">
            {UNITS.map((unit) => (
              <button key={unit.value} type="button" role="radio" aria-checked={value.durationUnit === unit.value} className="pill" onClick={() => onChange({ durationUnit: unit.value })}>
                {unit.label}
              </button>
            ))}
          </div>
          {value.autoRenew !== undefined && value.recurrence !== "none" ? (
            <label className="ml-2 flex cursor-pointer items-center gap-2.5 text-[13px] text-charcoal/80">
              <button
                type="button"
                role="switch"
                aria-checked={value.autoRenew}
                aria-label="Renovação automática"
                onClick={() => onChange({ autoRenew: !value.autoRenew })}
                className={`relative h-7 w-12 shrink-0 rounded-full transition ${value.autoRenew ? "bg-gold" : "bg-charcoal/[0.15]"}`}
              >
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-surface shadow transition-all ${value.autoRenew ? "left-6" : "left-1"}`} />
              </button>
              Renovação automática
            </label>
          ) : null}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="min-w-0">
          <Label htmlFor={`${idPrefix}-inicio`}>Início</Label>
          <input id={`${idPrefix}-inicio`} type="date" className="input-search" value={value.startDate} onChange={(event) => onChange({ startDate: event.target.value })} />
        </div>
        <div className="min-w-0">
          <Label htmlFor={`${idPrefix}-fim`}>Fim do contrato</Label>
          {hasDuration ? (
            <input
              id={`${idPrefix}-fim`}
              className="input-search cursor-default opacity-80"
              readOnly
              value={end ? formatDateOnly(end) : "Informe o início"}
              title="Calculado: início + duração"
            />
          ) : (
            <input id={`${idPrefix}-fim`} type="date" className="input-search" value={value.dueDate} min={value.startDate || undefined} onChange={(event) => onChange({ dueDate: event.target.value })} />
          )}
        </div>
        {hasDuration ? (
          <div className="min-w-0">
            <Label htmlFor={`${idPrefix}-prazo`}>Deadline do projeto (opcional)</Label>
            <input
              id={`${idPrefix}-prazo`}
              type="date"
              className="input-search"
              value={value.dueDate}
              min={value.startDate || undefined}
              onChange={(event) => onChange({ dueDate: event.target.value })}
            />
          </div>
        ) : null}
      </div>
      <p className="mt-3 text-[12px] text-charcoal/55">
        {contractSentence(value)}
        {hasDuration ? " O deadline do projeto marca o projeto como atrasado depois da data." : ""}
      </p>
    </div>
  );
}
