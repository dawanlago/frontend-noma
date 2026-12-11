import Link from "next/link";
import FileLink from "@/components/base/FileLink";
import DailyUpdates from "@/components/projects/DailyUpdates";
import { DifficultyStars } from "@/components/projects/DemandModal";
import TaskSteps from "@/components/tasks/TaskSteps";
import TimerWidget from "@/components/time/TimerWidget";
import { useDemandTime } from "@/lib/demandTime";
import type { ProjectDetail, ProjectTask } from "@/lib/projects";
import { formatDuration } from "@/lib/time";
import type { TaskStep } from "@/types";
import { formatDateOnly } from "@/utils/format";

/** Link clicável quando for URL; texto quando for só uma descrição ("pasta do Drive"). */
export function MaybeLink({ value }: { value?: string }) {
  if (!value) return <span className="text-charcoal/35">—</span>;
  if (/^https?:\/\//i.test(value)) {
    return (
      <FileLink href={value} className="break-all text-tan hover:underline">
        {value.replace(/^https?:\/\//i, "").slice(0, 60)}
      </FileLink>
    );
  }
  return <span className="break-words">{value}</span>;
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-3 border-b border-charcoal/[0.06] py-2.5 text-[13px] last:border-b-0">
      <dt className="text-charcoal/50">{label}</dt>
      <dd className="min-w-0 text-charcoal">{children}</dd>
    </div>
  );
}

export function roundsLabel(rounds?: number) {
  if (!rounds) return "";
  return `${rounds} rodada${rounds === 1 ? "" : "s"} de ajuste`;
}

/** Painel abaixo do quadro: informações, tempo e atualizações da demanda selecionada. */
export default function SelectedDemand({
  project,
  task,
  onStepsChange,
  stacked = false,
  showUpdates = true,
}: {
  project: ProjectDetail;
  task: ProjectTask;
  /** Dentro de uma coluna estreita (janela do projeto): duas colunas no máximo, sem o fundo de painel. */
  stacked?: boolean;
  /** Etapas da demanda alteradas aqui (atualiza o indicador do cartão no quadro). */
  onStepsChange?: (steps: TaskStep[]) => void;
  /** Seção "Atualizações" liberada para quem está vendo (Equipe → "O que vê"). */
  showUpdates?: boolean;
}) {
  const time = useDemandTime(task._id);
  const phase = project.phases.find((item) => item._id === task.phaseId);
  const href = `/projetos/${project._id}/demandas/${task._id}`;

  return (
    <section className={stacked ? "card-muted p-4 sm:p-5" : "panel-glass mb-5 p-5 sm:p-6"} aria-label="Demanda selecionada">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="label-caps">
            Demanda selecionada{phase ? <span className="normal-case tracking-normal"> · {phase.name}</span> : null}
          </p>
          <h2 className={`mt-1 break-words text-xl font-semibold tracking-tight sm:text-2xl ${task.done ? "text-charcoal/50 line-through" : "text-charcoal"}`}>{task.title}</h2>
        </div>
        <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
          <Link href={href} className="order-2 text-[13px] font-semibold text-tan hover:underline sm:order-none">
            Abrir informações completas →
          </Link>
          <div className="text-left sm:text-right">
            <p className="text-[11px] text-charcoal/50">Tempo acumulado</p>
            <p className="stat-number whitespace-nowrap">{time ? formatDuration(time.totalSec) : "—"}</p>
          </div>
        </div>
      </div>

      <div className={`mt-5 grid grid-cols-1 gap-6 ${stacked ? "sm:grid-cols-2" : "lg:grid-cols-3"}`}>
        <div className="min-w-0">
          <div className="mb-1 flex items-center justify-between">
            <p className="label-caps">Informações da demanda</p>
            <Link href={href} className="text-xs font-semibold text-tan hover:underline">
              Editar
            </Link>
          </div>
          <dl>
            <InfoRow label="Cliente">{task.clientName || project.clientName || <span className="text-charcoal/35">—</span>}</InfoRow>
            <InfoRow label="Responsável">
              {[task.ownerName, ...(task.assignees || []).map((person) => person.name)].filter(Boolean).join(", ") || "—"}
            </InfoRow>
            <InfoRow label="Tipo de entrega">{task.deliveryType || <span className="text-charcoal/35">—</span>}</InfoRow>
            <InfoRow label="Formato">{task.format || <span className="text-charcoal/35">—</span>}</InfoRow>
            <InfoRow label="Prazo">{task.dueDate ? formatDateOnly(task.dueDate) : <span className="text-charcoal/35">—</span>}</InfoRow>
            <InfoRow label="Vídeos p/ edição">
              <MaybeLink value={task.videosUrl || task.materialsUrl} />
            </InfoRow>
            <InfoRow label="Roteiro">
              <MaybeLink value={task.scriptUrl} />
            </InfoRow>
            <InfoRow label="Briefing">
              <MaybeLink value={task.briefingUrl} />
            </InfoRow>
            <InfoRow label="Vídeo final">
              <MaybeLink value={task.finalUrl} />
            </InfoRow>
            {task.referenceUrl ? (
              <InfoRow label="Referências">
                <MaybeLink value={task.referenceUrl} />
              </InfoRow>
            ) : null}
            <InfoRow label="Dificuldade">{task.difficulty ? <DifficultyStars value={task.difficulty} size="sm" /> : <span className="text-charcoal/35">—</span>}</InfoRow>
            <InfoRow label="Ajustes">{roundsLabel(task.adjustmentRounds) || <span className="text-charcoal/35">—</span>}</InfoRow>
            {(task.customFields || []).map((field, index) => (
              <InfoRow key={`${field.label}-${index}`} label={field.label}>
                <MaybeLink value={field.value} />
              </InfoRow>
            ))}
            <InfoRow label="Observações">
              {task.notes ? <span className="line-clamp-4 whitespace-pre-wrap">{task.notes}</span> : <span className="text-charcoal/35">—</span>}
            </InfoRow>
          </dl>
        </div>

        <div className="min-w-0">
          <TaskSteps task={task} compact onChange={(saved) => onStepsChange?.(saved.steps || [])} />
          <p className="label-caps mb-3 mt-6">Tempo da demanda</p>
          <TimerWidget variant="compact" projectId={project._id} taskId={task._id} label={task.title} showLines={false} />
          {time?.byUser.length ? (
            <ul className="mt-4">
              {time.byUser.map((person) => (
                <li key={person.userId} className="flex items-center justify-between gap-3 border-b border-charcoal/[0.06] py-2 text-[13px] last:border-b-0">
                  <span className="min-w-0 truncate text-charcoal/70">{person.name}</span>
                  <span className="font-semibold tabular-nums text-charcoal">{formatDuration(person.sec)}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <Link href={`/registro-de-tempo?taskId=${task._id}`} className="mt-3 inline-block text-xs font-semibold text-tan hover:underline">
            Ver registros de tempo →
          </Link>
        </div>

        {showUpdates ? (
          <div className={`min-w-0 ${stacked ? "sm:col-span-2" : ""}`}>
            <p className="label-caps mb-3">Atualização do dia</p>
            <DailyUpdates projectId={project._id} taskId={task._id} limit={3} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
