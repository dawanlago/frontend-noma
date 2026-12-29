import { lateLabel } from "@/lib/projects";
import { forwardRef, useEffect, useMemo, useState } from "react";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import Link from "next/link";
import CloseRounded from "@mui/icons-material/CloseRounded";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Slide from "@mui/material/Slide";
import type { TransitionProps } from "@mui/material/transitions";
import useMediaQuery from "@mui/material/useMediaQuery";
import {
  HiCheck,
  HiOutlineArrowTopRightOnSquare,
  HiOutlineArrowsRightLeft,
  HiOutlineChatBubbleLeftEllipsis,
  HiOutlineCheck,
  HiOutlineChevronDown,
  HiOutlineDocumentDuplicate,
  HiOutlineEye,
  HiOutlineEyeSlash,
  HiOutlineCheckBadge,
  HiOutlineInformationCircle,
  HiOutlinePencilSquare,
  HiOutlineQueueList,
} from "react-icons/hi2";
import ComplexityStars from "@/components/projects/ComplexityStars";
import DailyUpdates from "@/components/projects/DailyUpdates";
import FilesPanel from "@/components/projects/FilesPanel";
import InlineTitle from "@/components/projects/InlineTitle";
import TaskLabels from "@/components/projects/TaskLabels";
import { ContractChip, PipelineChip, ProgressBar, StatusChip } from "@/components/projects/ProjectBits";
import SaveTemplateDialog from "@/components/projects/SaveTemplateDialog";
import SelectedDemand from "@/components/projects/SelectedDemand";
import { StepsIndicator } from "@/components/tasks/TaskSteps";
import TimerWidget from "@/components/time/TimerWidget";
import { apiError } from "@/lib/errors";
import { recurrenceLabel, recurrenceOf, type BoardStage } from "@/lib/projectBoard";
import { contractLabel, projectsApi, type Project, type ProjectDetail } from "@/lib/projects";
import { labelHex, useTaskLabels } from "@/lib/taskLabels";
import { formatDuration } from "@/lib/time";
import { formatDateOnly } from "@/utils/format";

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[130px_1fr] gap-3 border-b border-charcoal/[0.07] py-2.5 text-[13px] last:border-b-0">
      <dt className="text-charcoal/55">{label}</dt>
      <dd className="min-w-0 break-words text-charcoal">{children}</dd>
    </div>
  );
}

/** Folha do celular: sobe de baixo. */
const SlideUp = forwardRef(function SlideUp(props: TransitionProps & { children: React.ReactElement }, ref: React.Ref<unknown>) {
  return <Slide direction="up" ref={ref} {...props} />;
});

const EMPTY = <span className="text-charcoal/40">—</span>;

function SectionTitle({ icon: Icon, children, aside }: { icon: React.ComponentType<{ className?: string }>; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h3 className="flex items-center gap-2 text-[14px] font-semibold text-charcoal">
        <Icon className="h-[18px] w-[18px] text-charcoal/55" aria-hidden />
        {children}
      </h3>
      {aside}
    </div>
  );
}

/** Informações do projeto (as mesmas do antigo painel "Projeto selecionado"). */
function ProjectInfoList({
  project,
  detail,
  stage,
  totalSec,
  onComplexityChange,
}: {
  project: Project;
  detail: ProjectDetail | null;
  stage?: BoardStage;
  totalSec: number;
  onComplexityChange?: (value: number) => void;
}) {
  const allLabels = useTaskLabels();
  // Etiquetas do projeto = as usadas nas demandas dele.
  const labels = useMemo(() => {
    const used = new Set((detail?.tasks || []).flatMap((task) => task.labelIds || []));
    return allLabels.filter((label) => used.has(label._id));
  }, [allLabels, detail]);
  return (
    <dl>
      <InfoRow label="Cliente">{project.clientName || EMPTY}</InfoRow>
      <InfoRow label="Responsável">{project.ownerName || EMPTY}</InfoRow>
      <InfoRow label="Complexidade">
        {onComplexityChange ? <ComplexityStars value={project.complexity || 0} onChange={onComplexityChange} size="md" /> : <ComplexityStars value={project.complexity} />}
        {!onComplexityChange && !project.complexity ? EMPTY : null}
      </InfoRow>
      <InfoRow label="Tempo acumulado">{formatDuration(totalSec)}</InfoRow>
      <InfoRow label="Etiquetas">
        {labels.length ? (
          <span className="flex flex-wrap gap-1">
            {labels.map((label) => (
              <span key={label._id} className="chip !py-0.5 text-on-accent" style={{ backgroundColor: labelHex(label.color) }}>
                {label.name}
              </span>
            ))}
          </span>
        ) : (
          EMPTY
        )}
      </InfoRow>
      <InfoRow label="Etapas">
        {project.phases.length ? (
          <span className="flex flex-wrap gap-1">
            {project.phases.map((phase) => {
              const percent = project.progress.phases.find((item) => item.phaseId === phase._id)?.percent || 0;
              return (
                <span
                  key={phase._id}
                  className={`chip !px-2 !py-0.5 !font-medium ${percent >= 100 ? "bg-sage/[0.12] text-sage" : percent > 0 ? "bg-tan/10 text-tan" : "bg-charcoal/[0.05] text-charcoal/60"}`}
                >
                  {phase.name} {percent}%
                </span>
              );
            })}
          </span>
        ) : (
          EMPTY
        )}
      </InfoRow>
      <InfoRow label="Tipo de entrega">{project.deliveryType || EMPTY}</InfoRow>
      <InfoRow label="Formato">{project.format || EMPTY}</InfoRow>
      <InfoRow label="Pipeline">{stage?.name || EMPTY}</InfoRow>
      <InfoRow label="Contrato">{contractLabel(project).replace(/^Contrato: /, "")}</InfoRow>
      {project.dueDate && project.durationValue ? (
        <InfoRow label="Deadline do projeto">
          <span className={project.late && !project.lateTasks ? "font-semibold text-burgundy" : ""}>{formatDateOnly(project.dueDate)}</span>
        </InfoRow>
      ) : null}
      <InfoRow label="Recorrência">{recurrenceLabel(recurrenceOf(project))}</InfoRow>
      <InfoRow label="Supervisão">{project.supervisorName || EMPTY}</InfoRow>
      <InfoRow label="Observações">{project.notes ? <span className="whitespace-pre-wrap">{project.notes}</span> : EMPTY}</InfoRow>
    </dl>
  );
}

/** Demandas do projeto agrupadas por etapa; clicar mostra a demanda logo abaixo. */
function DemandsSection({ project, detail, error }: { project: Project; detail: ProjectDetail | null; error: string }) {
  const [taskId, setTaskId] = useState("");
  const [tasks, setTasks] = useState(detail?.tasks || []);
  useEffect(() => setTasks(detail?.tasks || []), [detail]);

  const groups = useMemo(() => {
    if (!detail) return [];
    const known = new Set(detail.phases.map((phase) => phase._id));
    const list = detail.phases.map((phase) => ({ key: phase._id, name: phase.name, items: tasks.filter((task) => task.phaseId === phase._id) }));
    const orphans = tasks.filter((task) => !task.phaseId || !known.has(task.phaseId));
    if (orphans.length) list.push({ key: "", name: detail.phases.length ? "Sem etapa" : "Demandas", items: orphans });
    return list.filter((group) => group.items.length);
  }, [detail, tasks]);

  const selected = tasks.find((task) => task._id === taskId);
  const { tasksDone, tasksTotal, percent } = project.progress;
  const [renameError, setRenameError] = useState("");

  function patchTask(id: string, patch: Partial<ProjectDetail["tasks"][number]>) {
    setTasks((current) => current.map((item) => (item._id === id ? { ...item, ...patch } : item)));
  }

  async function rename(id: string, title: string) {
    setRenameError("");
    try {
      const saved = await projectsApi.updateTask(project._id, id, { title });
      patchTask(id, { title: saved.title });
    } catch (err) {
      setRenameError(apiError(err, "Não foi possível renomear a demanda."));
      throw err;
    }
  }

  return (
    <section aria-label="Demandas">
      <SectionTitle icon={HiOutlineQueueList} aside={tasksTotal ? <span className="text-[12px] text-charcoal/55">{tasksDone}/{tasksTotal} concluídas</span> : null}>
        Demandas
      </SectionTitle>
      <ProgressBar percent={percent} late={project.late} />

      {error ? (
        <p className="mt-3 text-sm text-burgundy">{error}</p>
      ) : !detail ? (
        <div className="mt-3 space-y-2">
          <div className="skeleton h-10" />
          <div className="skeleton h-10" />
        </div>
      ) : !groups.length ? (
        <p className="mt-3 text-[13px] text-charcoal/55">
          Nenhuma demanda ainda.{" "}
          <Link href={`/projetos/${project._id}`} className="font-semibold text-tan hover:underline">
            Criar no quadro →
          </Link>
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {groups.map((group) => (
            <div key={group.key || "sem-etapa"}>
              <p className="label-caps mb-1.5">{group.name}</p>
              <ul className="space-y-1">
                {group.items.map((task) => {
                  const active = task._id === taskId;
                  return (
                    <li key={task._id}>
                      <div
                        onClick={() => setTaskId(active ? "" : task._id)}
                        className={`flex w-full cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2 text-left transition ${active ? "bg-charcoal/[0.08]" : "hover:bg-charcoal/[0.05]"}`}
                      >
                        <span
                          className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border ${task.done ? "border-sage bg-sage text-on-accent" : "border-charcoal/30"}`}
                          aria-label={task.done ? "Concluída" : "Pendente"}
                        >
                          {task.done ? <HiCheck className="h-3 w-3" /> : null}
                        </span>
                        <span className={`min-w-0 flex-1 text-[13.5px] ${task.done ? "text-charcoal/50 line-through" : "text-charcoal"}`}>
                          <InlineTitle value={task.title} onSave={(title) => rename(task._id, title)} className="break-words" inputClassName="w-full text-[13.5px]" />
                        </span>
                        <StepsIndicator steps={task.steps} />
                        {task.dueDate ? <span className="shrink-0 text-[11.5px] text-charcoal/55">{formatDateOnly(task.dueDate)}</span> : null}
                        <button
                          type="button"
                          aria-expanded={active}
                          aria-label={active ? `Fechar detalhes de ${task.title}` : `Ver detalhes de ${task.title}`}
                          className="btn-ghost !h-6 !w-6 shrink-0"
                          onClick={(event) => {
                            event.stopPropagation();
                            setTaskId(active ? "" : task._id);
                          }}
                        >
                          <HiOutlineChevronDown className={`h-3.5 w-3.5 transition ${active ? "rotate-180" : ""}`} />
                        </button>
                        <TaskLabels
                          projectId={project._id}
                          taskId={task._id}
                          labels={task.labelIds}
                          onChange={(labelIds) => patchTask(task._id, { labelIds })}
                          small
                          className="basis-full pl-[30px]"
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}

      {renameError ? <p className="mt-2 text-sm text-burgundy">{renameError}</p> : null}
      {detail && selected ? (
        <div className="mt-4">
          <SelectedDemand
            key={selected._id}
            stacked
            project={{ ...detail, tasks }}
            task={selected}
            showUpdates={detail.access ? detail.access.sections.includes("atualizacoes") : true}
            onStepsChange={(steps) => setTasks((current) => current.map((item) => (item._id === selected._id ? { ...item, steps } : item)))}
          />
        </div>
      ) : null}
    </section>
  );
}

function MoveButton({ stages, currentStage, onMove }: { stages: BoardStage[]; currentStage: string; onMove: (stageId: string) => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <button type="button" className="btn-secondary w-full !justify-start" aria-haspopup="menu" aria-expanded={Boolean(anchor)} onClick={(event) => setAnchor(event.currentTarget)}>
        <HiOutlineArrowsRightLeft className="h-4 w-4" /> Mover de etapa
      </button>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
      >
        {stages.map((stage) => (
          <MenuItem
            key={stage._id}
            selected={stage._id === currentStage}
            onClick={() => {
              setAnchor(null);
              if (stage._id !== currentStage) onMove(stage._id);
            }}
          >
            <span className="flex w-full items-center justify-between gap-6 text-[13px]">
              {stage.name}
              {stage._id === currentStage ? <HiOutlineCheck className="h-4 w-4" aria-label="etapa atual" /> : null}
            </span>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

interface ProjectModalProps {
  /** Id do projeto aberto ("" = fechado). */
  projectId: string;
  /** Versão da lista (atualiza na hora quando o cartão é movido). */
  project: Project | null;
  stages: BoardStage[];
  /** Etapa atual do projeto (já resolvida pelo quadro). */
  stageId: string;
  totalSec: number;
  onClose: () => void;
  onMove: (project: Project, stageId: string) => void;
  /** Ocultar/mostrar o cartão no quadro. */
  onHiddenChange?: (project: Project, hidden: boolean) => void;
  /** Complexidade (estrelas) editável na janela. */
  onComplexityChange?: (project: Project, value: number) => void;
}

/**
 * Janela do projeto (estilo Trello): abre por cima do quadro ao clicar no cartão.
 * Coluna principal com informações, demandas e atualizações; lateral com ações e tempo.
 * No celular vira uma folha em tela cheia.
 */
export default function ProjectModal({ projectId, project, stages, stageId, totalSec, onClose, onMove, onHiddenChange, onComplexityChange }: ProjectModalProps) {
  const isPhone = useMediaQuery("(max-width:639.95px)");
  const [detail, setDetail] = useState<ProjectDetail | null>(null);
  const [error, setError] = useState("");
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [savedTemplate, setSavedTemplate] = useState("");

  useEffect(() => setSavedTemplate(""), [projectId]);

  useEffect(() => {
    setDetail(null);
    setError("");
    if (!projectId) return;
    let alive = true;
    projectsApi
      .get(projectId)
      .then((data) => alive && setDetail(data))
      .catch((err) => alive && setError(apiError(err, "Não foi possível carregar o projeto.")));
    return () => {
      alive = false;
    };
  }, [projectId]);

  // O que outras pessoas mudam aparece com a janela aberta.
  useLiveRefresh(Boolean(projectId && detail), (free) => {
    if (!projectId) return;
    void projectsApi
      .get(projectId)
      .then((fresh) => free() && setDetail((shown) => (shown?._id === fresh._id ? fresh : shown)))
      .catch(() => undefined);
  });

  // Sem o cartão na lista (ex.: link antigo), usa o que veio do servidor.
  const current: Project | null = project || detail;
  const open = Boolean(projectId);
  const stage = stages.find((item) => item._id === stageId);
  const href = current ? `/projetos/${current._id}` : "";
  const doneStage = stages.find((item) => item.done);
  const delivered = Boolean(doneStage && stageId === doneStage._id);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="lg"
      fullScreen={isPhone}
      scroll={isPhone ? "paper" : "body"}
      aria-labelledby="projeto-modal-titulo"
      slots={isPhone ? { transition: SlideUp } : undefined}
      slotProps={{
        // Sem "scroll anchoring": o conteúdo cresce ao carregar e não deve rolar a janela sozinho.
        container: { style: { overflowAnchor: "none" } },
        // O foco automático no papel (mais alto que a tela) rola a janela; ela abre sempre do topo.
        transition: {
          onEntering: (node: HTMLElement) => {
            node.scrollTop = 0;
            requestAnimationFrame(() => (node.scrollTop = 0));
          },
        },
        paper: { sx: isPhone ? { borderRadius: 0, border: 0 } : { maxWidth: 1080 } },
      }}
    >
      {!current ? (
        <div className="p-6">
          {error ? (
            <>
              <p className="text-sm text-burgundy">{error}</p>
              <button type="button" className="btn-secondary mt-4" onClick={onClose}>
                Fechar
              </button>
            </>
          ) : (
            <div className="space-y-3">
              <div className="skeleton h-8 w-2/3" />
              <div className="skeleton h-40" />
            </div>
          )}
        </div>
      ) : (
        <div className={isPhone ? "flex min-h-0 flex-1 flex-col" : ""}>
          <header className="sticky top-0 z-10 flex items-start gap-3 border-b border-charcoal/[0.08] bg-surface px-4 py-3.5 sm:static sm:border-b-0 sm:bg-transparent sm:px-7 sm:pb-2 sm:pt-6">
            <div className="min-w-0 flex-1">
              <p className="label-caps">
                Projeto{stage ? <span className="normal-case tracking-normal"> · na etapa {stage.name}</span> : null}
              </p>
              <h2 id="projeto-modal-titulo" className="mt-1 break-words text-lg font-semibold tracking-tight text-charcoal sm:text-2xl">
                {current.name}
                {current.clientName ? <span className="text-charcoal/70"> · {current.clientName}</span> : null}
              </h2>
            </div>
            <IconButton onClick={onClose} aria-label="Fechar" sx={{ mr: -1, mt: -0.5 }}>
              <CloseRounded />
            </IconButton>
          </header>

          <div className={`grid grid-cols-1 gap-6 px-4 pb-6 pt-3 sm:px-7 sm:pb-7 md:grid-cols-[minmax(0,1fr)_240px] md:gap-8 ${isPhone ? "min-h-0 flex-1 overflow-y-auto" : ""}`}>
            <div className="min-w-0 space-y-7">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusChip status={current.status} />
                <PipelineChip stageName={stage?.name} />
                <ContractChip project={current} />
                {current.late ? <span className="chip bg-burgundy/10 text-burgundy">{lateLabel(current)}</span> : null}
              </div>

              <section aria-label="Informações do projeto">
                <SectionTitle
                  icon={HiOutlineInformationCircle}
                  aside={
                    <Link href={`${href}/editar`} className="text-xs font-semibold text-tan hover:underline">
                      Editar
                    </Link>
                  }
                >
                  Informações do projeto
                </SectionTitle>
                <ProjectInfoList
                  project={current}
                  detail={detail}
                  stage={stage}
                  totalSec={totalSec}
                  onComplexityChange={onComplexityChange ? (value) => onComplexityChange(current, value) : undefined}
                />
              </section>

              <DemandsSection key={current._id} project={current} detail={detail} error={error} />

              {detail?.files ? (
                <div>
                  <FilesPanel
                    key={current._id}
                    title="Arquivos e links"
                    className=""
                    files={detail.files}
                    onChange={(files) => setDetail((value) => (value ? { ...value, files } : value))}
                    api={{
                      add: (payload) => projectsApi.addFile(current._id, payload),
                      rename: (fileId, name) => projectsApi.renameFile(current._id, fileId, name),
                      remove: (fileId) => projectsApi.removeFile(current._id, fileId),
                    }}
                  />
                </div>
              ) : null}

              <section aria-label="Comentários">
                <SectionTitle icon={HiOutlineChatBubbleLeftEllipsis}>Comentários</SectionTitle>
                <DailyUpdates key={current._id} projectId={current._id} limit={5} />
              </section>
            </div>

            <aside className="order-first min-w-0 space-y-5 md:order-none" aria-label="Ações do projeto">
              <div>
                <p className="label-caps mb-2">Ações</p>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-1">
                  {doneStage ? (
                    delivered ? (
                      <p className="col-span-2 flex items-center gap-2 rounded-xl bg-sage/[0.12] px-3 py-2 text-[13px] font-semibold text-sage md:col-span-1">
                        <HiOutlineCheckBadge className="h-4 w-4" /> Entregue
                      </p>
                    ) : (
                      <button type="button" className="btn-primary col-span-2 w-full !justify-start md:col-span-1" onClick={() => onMove(current, doneStage._id)}>
                        <HiOutlineCheckBadge className="h-4 w-4" /> Marcar como entregue
                      </button>
                    )
                  ) : null}
                  {stages.length ? <MoveButton stages={stages} currentStage={stageId} onMove={(next) => onMove(current, next)} /> : null}
                  <Link href={`${href}/editar`} className="btn-secondary w-full !justify-start">
                    <HiOutlinePencilSquare className="h-4 w-4" /> Editar
                  </Link>
                  <button type="button" className="btn-secondary w-full !justify-start" onClick={() => setSaveTemplateOpen(true)}>
                    <HiOutlineDocumentDuplicate className="h-4 w-4" /> Salvar como modelo
                  </button>
                  {onHiddenChange ? (
                    <button type="button" className="btn-secondary w-full !justify-start" onClick={() => onHiddenChange(current, !current.hiddenFromBoard)}>
                      {current.hiddenFromBoard ? <HiOutlineEye className="h-4 w-4" /> : <HiOutlineEyeSlash className="h-4 w-4" />}
                      {current.hiddenFromBoard ? "Mostrar no quadro" : "Ocultar do quadro"}
                    </button>
                  ) : null}
                  <Link href={href} className="btn-secondary col-span-2 w-full !justify-start md:col-span-1">
                    <HiOutlineArrowTopRightOnSquare className="h-4 w-4" /> Abrir quadro
                  </Link>
                </div>
                {current.hiddenFromBoard ? <p className="mt-2 text-[12px] text-charcoal/55">Este cartão está oculto do quadro.</p> : null}
                {savedTemplate ? (
                  <p className="mt-2 text-[12px] text-sage" role="status">
                    Modelo “{savedTemplate}” salvo em Novo cartão.
                  </p>
                ) : null}
              </div>

              <div className="card-muted p-4">
                <p className="text-[11px] text-charcoal/55">Tempo acumulado</p>
                <p className="stat-number">{formatDuration(totalSec)}</p>
                <p className="label-caps mb-3 mt-4">Tempo do projeto</p>
                <TimerWidget variant="compact" projectId={current._id} label={current.name} />
              </div>
            </aside>
          </div>
          <SaveTemplateDialog
            open={saveTemplateOpen}
            projectId={current._id}
            projectName={current.name}
            hidden={current.hiddenFromBoard}
            onClose={() => setSaveTemplateOpen(false)}
            onSaved={(result) => {
              setSaveTemplateOpen(false);
              setSavedTemplate(result.name);
              if (result.hiddenFromBoard && !current.hiddenFromBoard) onHiddenChange?.({ ...current, hiddenFromBoard: false }, true);
            }}
          />
        </div>
      )}
    </Dialog>
  );
}
