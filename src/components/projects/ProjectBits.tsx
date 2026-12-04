import EntityAvatar from "@/components/base/Avatar";
import { HiOutlineArrowPath, HiOutlineClock, HiOutlineViewColumns } from "react-icons/hi2";
import { contractLabel, contractMonth, durationLabel, statusInfo, type Project, type ProjectStatus } from "@/lib/projects";
import { formatDateOnly, todayISO } from "@/utils/format";

/** Barra de progresso com o percentual. Concluído fica verde; atrasado, vinho. */
export function ProgressBar({ percent, late, size = "md" }: { percent: number; late?: boolean; size?: "sm" | "md" | "lg" }) {
  const value = Math.min(100, Math.max(0, Math.round(percent)));
  const fill = value >= 100 ? "bg-sage" : late ? "bg-burgundy" : "bg-tan";
  const height = size === "lg" ? "h-2.5" : size === "sm" ? "h-1.5" : "h-2";
  return (
    <div className="flex items-center gap-2.5">
      <div
        className={`${height} min-w-0 flex-1 overflow-hidden rounded-full bg-charcoal/[0.07]`}
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className={`h-full rounded-full ${fill} transition-[width] duration-500`} style={{ width: `${value}%` }} />
      </div>
      <span
        className={`shrink-0 text-right font-semibold text-charcoal [font-variant-numeric:tabular-nums] ${size === "lg" ? "w-12 text-lg" : "w-10 text-[13px]"}`}
      >
        {value}%
      </span>
    </div>
  );
}

export function StatusChip({ status }: { status: ProjectStatus }) {
  const info = statusInfo(status);
  return <span className={`chip ${info.chip}`}>{info.label}</span>;
}

/** Responsável e supervisão: fotos sobrepostas com o nome no title. */
export function PeopleAvatars({
  ownerName,
  ownerAvatar,
  supervisorName,
  supervisorAvatar,
}: {
  ownerName: string;
  ownerAvatar?: string;
  supervisorName?: string;
  supervisorAvatar?: string;
}) {
  return (
    <div className="flex items-center gap-2 text-xs text-charcoal/60">
      <div className="flex -space-x-1.5">
        <span title={`Responsável: ${ownerName || "—"}`} className="rounded-full ring-2 ring-surface">
          <EntityAvatar name={ownerName || "?"} image={ownerAvatar} size={24} />
        </span>
        {supervisorName ? (
          <span title={`Supervisão: ${supervisorName}`} className="rounded-full ring-2 ring-surface">
            <EntityAvatar name={supervisorName} image={supervisorAvatar} size={24} />
          </span>
        ) : null}
      </div>
      <span className="min-w-0 truncate">
        {ownerName || "Sem responsável"}
        {supervisorName ? <span className="text-charcoal/40"> · sup. {supervisorName}</span> : null}
      </span>
    </div>
  );
}

/** Tipo do projeto e duração: "Recorrente · 12 meses · mês 3/12" ou "Único · 30 dias". */
export function ProjectKindBadge({ project, showEnd }: { project: Pick<Project, "kind" | "durationValue" | "durationUnit" | "startDate" | "endDate">; showEnd?: boolean }) {
  const recurring = project.kind === "recorrente";
  const duration = durationLabel(project.durationValue, project.durationUnit);
  const month = recurring && project.durationUnit === "meses" ? contractMonth(project.startDate, project.durationValue || 0, todayISO()) : null;
  const Icon = recurring ? HiOutlineArrowPath : HiOutlineClock;
  return (
    <span className={`chip !font-medium ${recurring ? "bg-tan/10 text-tan" : "bg-charcoal/[0.06] text-charcoal/60"}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {recurring ? "Recorrente" : "Único"}
      {duration ? ` · ${duration}` : ""}
      {month ? ` · mês ${month}/${project.durationValue}` : ""}
      {showEnd && project.endDate ? ` · até ${formatDateOnly(project.endDate)}` : ""}
    </span>
  );
}

/** Pipeline do projeto: etapa do quadro de projetos ("Pipeline: Edição"). */
export function PipelineChip({ stageName }: { stageName?: string }) {
  if (!stageName) return null;
  return (
    <span className="chip !font-medium bg-charcoal/[0.06] text-charcoal/70">
      <HiOutlineViewColumns className="h-3.5 w-3.5" aria-hidden />
      Pipeline: {stageName}
    </span>
  );
}

/** Duração do contrato no lugar da antiga "Entrega": "Contrato: 3 meses · até 04/03/2027 · mês 1/3". */
export function ContractChip({
  project,
}: {
  project: Pick<Project, "kind" | "durationValue" | "durationUnit" | "startDate" | "endDate" | "dueDate">;
}) {
  const recurring = project.kind === "recorrente";
  const month = recurring && project.durationUnit === "meses" ? contractMonth(project.startDate, project.durationValue || 0, todayISO()) : null;
  const Icon = recurring ? HiOutlineArrowPath : HiOutlineClock;
  return (
    <span className={`chip !font-medium ${recurring ? "bg-tan/10 text-tan" : "bg-charcoal/[0.06] text-charcoal/65"}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {contractLabel(project)}
      {month ? ` · mês ${month}/${project.durationValue}` : ""}
    </span>
  );
}
