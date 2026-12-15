import { useMemo, useState, type DragEvent } from "react";
import Link from "next/link";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { HiOutlineAdjustmentsHorizontal, HiOutlineCheck, HiOutlineCheckCircle, HiOutlinePaperAirplane, HiOutlinePencilSquare, HiOutlineTrash } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import {
  APPROVAL_STATE_LABELS,
  DELIVERY_STATUS_LABELS,
  SCRIPT_STATUS_LABELS,
  TONE_CLASS,
  TURN_LABELS,
  approvalTone,
  areaAdminApi,
  turnTone,
  type AreaStage,
  type AreaVideo,
} from "@/lib/clientArea";
import SendForApproval from "./SendForApproval";
import StagesModal from "./StagesModal";
import { CheckList, attempt, type SectionProps } from "./shared";

const DRAG_TYPE = "text/area-video-id";

function MoveMenu({ stages, current, onMove }: { stages: AreaStage[]; current: string; onMove: (stageId: string) => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <button
        type="button"
        className="pill !px-2.5 !py-1 !text-[11.5px]"
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        onClick={(event) => {
          event.stopPropagation();
          setAnchor(event.currentTarget);
        }}
      >
        Mover
      </button>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        onClick={(event) => event.stopPropagation()}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        {stages.map((stage) => (
          <MenuItem
            key={stage.id}
            selected={stage.id === current}
            onClick={() => {
              setAnchor(null);
              if (stage.id !== current) onMove(stage.id);
            }}
          >
            <span className="flex w-full items-center justify-between gap-6 text-[13px]">
              {stage.name}
              {stage.id === current ? <HiOutlineCheck className="h-4 w-4" aria-label="etapa atual" /> : null}
            </span>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

/**
 * Quadro da área do cliente (como o quadro de projetos): vídeos/demandas por etapa da área.
 * Arrastar (ou "Mover") troca a etapa; "Enviar para aprovação" manda roteiro, vídeo, material ou imagem para o cliente.
 */
export default function BoardSection({ areaId, detail, reload }: SectionProps) {
  const { stages, videos } = detail;
  const [draggingId, setDraggingId] = useState("");
  const [overStage, setOverStage] = useState("");
  // Etapa escolhida enquanto o servidor confirma (cartão já aparece na coluna nova).
  const [pending, setPending] = useState<Record<string, string>>({});
  const [openId, setOpenId] = useState("");
  const [sendId, setSendId] = useState("");
  const [stagesOpen, setStagesOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);

  const stageOf = (video: AreaVideo) => pending[video.id] || video.stageId;
  const columns = useMemo(
    () =>
      stages.map((stage, index) => ({
        stage,
        last: index === stages.length - 1,
        items: videos.filter((video) => (pending[video.id] || video.stageId) === stage.id),
      })),
    [stages, videos, pending],
  );
  const open = videos.find((video) => video.id === openId) || null;
  const sending = videos.find((video) => video.id === sendId) || null;

  const move = async (video: AreaVideo, stageId: string) => {
    if (stageOf(video) === stageId) return;
    setPending((current) => ({ ...current, [video.id]: stageId }));
    await attempt(() => areaAdminApi.updateVideo(areaId, video.id, { stageId }), reload);
    setPending((current) => {
      const next = { ...current };
      delete next[video.id];
      return next;
    });
  };

  const drop = (event: DragEvent<HTMLElement>, stageId: string) => {
    event.preventDefault();
    const id = event.dataTransfer.getData(DRAG_TYPE) || draggingId;
    setDraggingId("");
    setOverStage("");
    const video = videos.find((item) => item.id === id);
    if (video) void move(video, stageId);
  };

  const used = detail.options.usedProjects;

  return (
    <div className="space-y-3">
      <div className="card flex flex-wrap items-center gap-2 p-3">
        <span className="label-caps mr-1">Projetos que alimentam a área</span>
        {used.length ? (
          used.map((project) => (
            <Link key={project.id} href={`/projetos/${project.id}`} className="chip bg-charcoal/[0.07] text-charcoal/80 hover:bg-charcoal/[0.12]">
              {project.name}
            </Link>
          ))
        ) : (
          <span className="text-xs text-charcoal/55">Nenhum projeto ligado.</span>
        )}
        {!detail.settings.projectIds.length && used.length ? <span className="text-[11px] text-charcoal/50">(todos do contato/empresa)</span> : null}
        <span className="ml-auto flex flex-wrap gap-2">
          <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => setProjectsOpen(true)}>
            <HiOutlinePencilSquare className="h-4 w-4" /> Escolher projetos
          </button>
          <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => setStagesOpen(true)}>
            <HiOutlineAdjustmentsHorizontal className="h-4 w-4" /> Etapas
          </button>
        </span>
      </div>

      {videos.length ? (
        <div className="-mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 pb-2 [scrollbar-width:thin] sm:mx-0 sm:snap-none sm:px-0" style={{ height: "min(72vh, 760px)" }}>
          {columns.map(({ stage, items, last }) => {
            const isOver = overStage === stage.id && Boolean(draggingId);
            return (
              <section
                key={stage.id}
                aria-label={stage.name}
                onDragOver={(event) => {
                  if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
                  event.preventDefault();
                  if (overStage !== stage.id) setOverStage(stage.id);
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node)) setOverStage((current) => (current === stage.id ? "" : current));
                }}
                onDrop={(event) => drop(event, stage.id)}
                className={`flex w-[85vw] shrink-0 snap-start flex-col rounded-2xl border bg-charcoal/[0.03] transition sm:w-[272px] ${
                  isOver ? "border-gold/60 bg-charcoal/[0.06]" : "border-charcoal/[0.08]"
                }`}
              >
                <header className="flex shrink-0 items-center justify-between gap-2 px-3 pb-2 pt-3">
                  <h3 className="flex min-w-0 items-center gap-1.5 truncate text-[13px] font-semibold text-charcoal">
                    <span className="truncate">{stage.name}</span>
                    {stage.clientTurn ? <span className="chip shrink-0 bg-tan/15 !py-0 text-[10px] text-tan">cliente</span> : null}
                  </h3>
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-charcoal/[0.08] px-1.5 text-[11px] font-semibold tabular-nums text-charcoal/70">{items.length}</span>
                </header>
                <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-2 pb-2 [scrollbar-width:thin]">
                  {items.map((video) => (
                    <article
                      key={video.id}
                      draggable
                      tabIndex={0}
                      aria-label={video.title}
                      onDragStart={(event) => {
                        event.dataTransfer.setData(DRAG_TYPE, video.id);
                        event.dataTransfer.effectAllowed = "move";
                        setDraggingId(video.id);
                      }}
                      onDragEnd={() => {
                        setDraggingId("");
                        setOverStage("");
                      }}
                      onClick={() => setOpenId(video.id)}
                      onKeyDown={(event) => {
                        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                          event.preventDefault();
                          setOpenId(video.id);
                        }
                      }}
                      className={`card-muted shrink-0 cursor-pointer border border-transparent p-3 transition hover:border-charcoal/[0.12] focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40 ${
                        draggingId === video.id ? "opacity-40" : ""
                      } ${pending[video.id] ? "opacity-70" : ""}`}
                    >
                      <p className="flex items-start gap-1.5 break-words text-[13.5px] font-semibold leading-snug text-charcoal">
                        {last ? <HiOutlineCheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-sage" aria-hidden /> : null}
                        {video.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11.5px] text-charcoal/55">{video.next}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {video.approval ? <span className={`chip ${TONE_CLASS[approvalTone(video.approval)]}`}>{APPROVAL_STATE_LABELS[video.approval]}</span> : null}
                        {!video.approval && video.turn === "cliente" ? <span className={`chip ${TONE_CLASS[turnTone(video.turn)]}`}>{TURN_LABELS[video.turn]}</span> : null}
                        {video.deliveryType ? <span className="chip bg-charcoal/[0.08] text-charcoal/80">{video.deliveryType}</span> : null}
                        {video.stageIds?.length ? <span className="chip bg-charcoal/[0.05] text-charcoal/60">{video.stepCount} etapas</span> : null}
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          className="pill !px-2.5 !py-1 !text-[11.5px]"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSendId(video.id);
                          }}
                        >
                          <HiOutlinePaperAirplane className="h-3.5 w-3.5" /> Enviar p/ aprovação
                        </button>
                        <MoveMenu stages={stages} current={stageOf(video)} onMove={(stageId) => void move(video, stageId)} />
                      </div>
                    </article>
                  ))}
                  {!items.length ? (
                    <p className="rounded-xl border border-dashed border-charcoal/[0.12] px-3 py-5 text-center text-[12px] text-charcoal/45">Arraste um cartão para cá</p>
                  ) : null}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <p className="card-muted px-4 py-6 text-center text-sm text-charcoal/60">
          Nenhum vídeo ainda. Os cartões são as demandas dos projetos ligados: escolha os projetos acima ou crie demandas no projeto.
        </p>
      )}

      {open ? <VideoDialog key={open.id} areaId={areaId} detail={detail} video={open} reload={reload} onClose={() => setOpenId("")} onSend={() => { setOpenId(""); setSendId(open.id); }} /> : null}
      {sending ? <SendForApproval areaId={areaId} detail={detail} video={sending} reload={reload} onClose={() => setSendId("")} /> : null}
      {stagesOpen ? <StagesModal areaId={areaId} detail={detail} reload={reload} onClose={() => setStagesOpen(false)} /> : null}
      {projectsOpen ? <ProjectsDialog areaId={areaId} detail={detail} reload={reload} onClose={() => setProjectsOpen(false)} /> : null}
    </div>
  );
}

/** Detalhe do cartão: etapas próprias do vídeo e o que foi enviado ao cliente. */
function VideoDialog({ areaId, detail, video, reload, onClose, onSend }: SectionProps & { video: AreaVideo; onClose: () => void; onSend: () => void }) {
  const [custom, setCustom] = useState(Boolean(video.stageIds?.length));
  const [chosen, setChosen] = useState<string[]>(video.stageIds?.length ? video.stageIds : video.stages.map((stage) => stage.id));
  const [busy, setBusy] = useState(false);
  const lastId = detail.stages[detail.stages.length - 1]?.id || "";
  const scripts = detail.scripts.filter((script) => script.taskId === video.id);
  const deliveries = detail.deliveries.filter((delivery) => delivery.taskId === video.id);
  const approvals = detail.approvals.filter((item) => item.taskId === video.id);

  const saveStages = async () => {
    setBusy(true);
    await attempt(() => areaAdminApi.updateVideo(areaId, video.id, { stageIds: custom ? [...new Set([...chosen, lastId])] : [] }), reload, "Etapas do vídeo salvas");
    setBusy(false);
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={video.title}
      description={`Etapa ${video.stepLabel}${video.manual ? " (movido à mão)" : ""} · ${video.next}`}
      footer={
        <div className="flex w-full flex-wrap justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Fechar
          </button>
          <button type="button" className="btn-primary" onClick={onSend}>
            <HiOutlinePaperAirplane className="h-4 w-4" /> Enviar para aprovação do cliente
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex gap-1" aria-hidden>
          {video.stages.map((stage, index) => (
            <span key={stage.id} title={stage.name} className={`h-1.5 flex-1 rounded-full ${index < video.step || video.done ? "bg-tan" : index === video.step ? "bg-tan/50" : "bg-charcoal/[0.1]"}`} />
          ))}
        </div>

        <section>
          <p className="label-caps mb-1.5">Enviado ao cliente</p>
          {scripts.length || deliveries.length || approvals.length ? (
            <ul className="divide-y divide-charcoal/[0.06] text-sm">
              {scripts.map((script) => (
                <li key={script.id} className="flex flex-wrap items-center gap-2 py-1.5">
                  <span className="min-w-0 flex-1 truncate">Roteiro · {script.code || script.title}</span>
                  <span className="chip bg-charcoal/[0.06] text-charcoal/70">{SCRIPT_STATUS_LABELS[script.status]}</span>
                </li>
              ))}
              {deliveries.map((delivery) => (
                <li key={delivery.id} className="flex flex-wrap items-center gap-2 py-1.5">
                  <span className="min-w-0 flex-1 truncate">
                    Vídeo · {delivery.title} (v{delivery.version})
                  </span>
                  <span className="chip bg-charcoal/[0.06] text-charcoal/70">{DELIVERY_STATUS_LABELS[delivery.status]}</span>
                </li>
              ))}
              {approvals.map((item) => (
                <li key={item.id} className="py-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <a href={item.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate hover:underline">
                      {item.kind === "imagem" ? "Imagem" : "Material"} · {item.title}
                    </a>
                    <span className={`chip ${TONE_CLASS[approvalTone(item.status)]}`}>{APPROVAL_STATE_LABELS[item.status]}</span>
                    <button
                      type="button"
                      className="btn-ghost !h-7 !w-7"
                      aria-label={`Retirar ${item.title} da área`}
                      onClick={async () => {
                        if (await confirmDialog({ title: "Retirar da área do cliente?", message: "O item deixa de aparecer para o cliente.", confirmLabel: "Retirar", danger: true }))
                          await attempt(() => areaAdminApi.removeApproval(areaId, item.id), reload, "Item retirado");
                      }}
                    >
                      <HiOutlineTrash className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {item.clientComment ? <p className="mt-1 rounded-lg bg-charcoal/[0.04] px-2 py-1 text-xs text-charcoal/80">Cliente: {item.clientComment}</p> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-charcoal/55">Nada enviado ainda.</p>
          )}
        </section>

        <section>
          <p className="label-caps mb-1.5">Etapas deste vídeo</p>
          <div className="seg mb-2" role="tablist">
            <button type="button" role="tab" aria-selected={!custom} className="seg-item" onClick={() => setCustom(false)}>
              Padrão da área
            </button>
            <button type="button" role="tab" aria-selected={custom} className="seg-item" onClick={() => setCustom(true)}>
              Escolher etapas
            </button>
          </div>
          {custom ? (
            <CheckList
              items={detail.stages.map((stage) => ({ id: stage.id, label: stage.name, sublabel: stage.id === lastId ? "final" : stage.optional ? "extra" : "" }))}
              value={[...new Set([...chosen, lastId])]}
              onChange={(next) => setChosen(next.includes(lastId) ? next : [...next, lastId])}
              empty=""
            />
          ) : (
            <p className="text-xs text-charcoal/55">{detail.stages.filter((stage) => !stage.optional).map((stage) => stage.name).join(" → ")}</p>
          )}
          <button type="button" className="btn-secondary mt-2 px-3 py-1.5 text-xs" disabled={busy} onClick={() => void saveStages()}>
            Salvar etapas do vídeo
          </button>
        </section>
      </div>
    </Modal>
  );
}

/** Quais projetos (quadros) alimentam a área. Nenhum marcado = todos do contato/empresa. */
function ProjectsDialog({ areaId, detail, reload, onClose }: SectionProps & { onClose: () => void }) {
  const [value, setValue] = useState(detail.settings.projectIds);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const fold = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const items = detail.options.projects
    .filter((project) => value.includes(project.id) || !query.trim() || fold(`${project.name} ${project.clientName}`).includes(fold(query.trim())))
    .sort((a, b) => Number(value.includes(b.id)) - Number(value.includes(a.id)) || Number(b.suggested) - Number(a.suggested))
    .slice(0, 80)
    .map((project) => ({ id: project.id, label: project.name, sublabel: [project.suggested ? "do cliente" : project.clientName, project.status].filter(Boolean).join(" · ") }));

  const save = async () => {
    setBusy(true);
    const ok = await attempt(() => areaAdminApi.update(areaId, { projectIds: value }), reload, "Projetos salvos");
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Projetos que alimentam a área"
      description="As demandas desses projetos viram os cartões do quadro e os vídeos que o cliente vê."
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {value.length ? (
            <button type="button" className="mr-auto text-xs font-semibold text-charcoal/60" onClick={() => setValue([])}>
              Limpar (usar todos do contato/empresa)
            </button>
          ) : null}
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}>
            Salvar
          </button>
        </div>
      }
    >
      <input className="input-search mb-2" placeholder="Buscar projeto" value={query} onChange={(event) => setQuery(event.target.value)} />
      <CheckList items={items} value={value} onChange={setValue} empty="Nenhum projeto encontrado." />
      <p className="mt-2 text-[11px] text-charcoal/50">Nenhum marcado = todos os projetos do contato/empresa (menos cancelados).</p>
    </Modal>
  );
}
