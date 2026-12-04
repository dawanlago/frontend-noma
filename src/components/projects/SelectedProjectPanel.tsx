import Link from "next/link";
import DailyUpdates from "@/components/projects/DailyUpdates";
import TimerWidget from "@/components/time/TimerWidget";
import { recurrenceLabel, recurrenceOf, type BoardStage } from "@/lib/projectBoard";
import { contractLabel, type Project } from "@/lib/projects";
import { formatDuration } from "@/lib/time";
import { formatDateOnly } from "@/utils/format";

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-3 border-b border-charcoal/[0.07] py-2.5 text-[13px] last:border-b-0">
      <dt className="text-charcoal/55">{label}</dt>
      <dd className="min-w-0 break-words text-charcoal">{children}</dd>
    </div>
  );
}

const EMPTY = <span className="text-charcoal/40">—</span>;

/** Painel "Projeto selecionado" do quadro: prazo, tempo, atualização do dia e informações. */
export default function SelectedProjectPanel({
  project,
  stage,
  totalSec,
}: {
  project: Project;
  stage?: BoardStage;
  totalSec: number;
}) {
  const href = `/projetos/${project._id}`;
  const recurrence = recurrenceOf(project);

  return (
    <section id="projeto-selecionado" className="panel-glass mb-6 scroll-mt-4 p-4 sm:p-6" aria-label="Projeto selecionado">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="label-caps">
            Projeto selecionado{stage ? <span className="normal-case tracking-normal"> · {stage.name}</span> : null}
          </p>
          <h2 className="mt-1 break-words text-xl font-semibold tracking-tight text-charcoal sm:text-2xl">
            {project.name}
            {project.clientName ? <span className="text-charcoal/70"> · {project.clientName}</span> : null}
          </h2>
          <p className="mt-1 text-[12.5px] text-charcoal/60">
            {stage ? `Pipeline: ${stage.name} · ` : ""}
            {contractLabel(project)} · responsável {project.ownerName || "—"}
          </p>
          <Link href={href} className="mt-2 inline-block text-[13px] font-semibold text-tan hover:underline">
            Abrir página do projeto →
          </Link>
        </div>
        <div className="shrink-0 text-left sm:text-right">
          <p className="text-[11px] text-charcoal/55">Tempo acumulado</p>
          <p className="stat-number">{formatDuration(totalSec)}</p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0">
          <p className="label-caps mb-3">Tempo do projeto</p>
          <TimerWidget variant="compact" projectId={project._id} label={project.name} />
        </div>

        <div className="min-w-0">
          <p className="label-caps mb-3">Atualização do dia</p>
          <DailyUpdates key={project._id} projectId={project._id} limit={3} />
        </div>

        <div className="min-w-0">
          <div className="mb-1 flex items-center justify-between">
            <p className="label-caps">Informações do projeto</p>
            <Link href={`${href}/editar`} className="text-xs font-semibold text-tan hover:underline">
              Editar
            </Link>
          </div>
          <dl>
            <InfoRow label="Cliente">{project.clientName || EMPTY}</InfoRow>
            <InfoRow label="Tipo de entrega">{project.deliveryType || EMPTY}</InfoRow>
            <InfoRow label="Formato">{project.format || EMPTY}</InfoRow>
            <InfoRow label="Pipeline">{stage?.name || EMPTY}</InfoRow>
            <InfoRow label="Contrato">{contractLabel(project).replace(/^Contrato: /, "")}</InfoRow>
            {project.dueDate && project.durationValue ? (
              <InfoRow label="Prazo final">
                <span className={project.late ? "font-semibold text-burgundy" : ""}>{formatDateOnly(project.dueDate)}</span>
              </InfoRow>
            ) : null}
            <InfoRow label="Recorrência">{recurrenceLabel(recurrence)}</InfoRow>
            <InfoRow label="Supervisão">{project.supervisorName || EMPTY}</InfoRow>
            <InfoRow label="Demandas">
              {project.progress.tasksTotal ? `${project.progress.tasksDone}/${project.progress.tasksTotal} concluídas · ${project.progress.percent}%` : EMPTY}
            </InfoRow>
            <InfoRow label="Observações">
              {project.notes ? <span className="line-clamp-4 whitespace-pre-wrap">{project.notes}</span> : EMPTY}
            </InfoRow>
          </dl>
        </div>
      </div>
    </section>
  );
}
