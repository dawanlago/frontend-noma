import { useState } from "react";
import { HiOutlineClipboardDocumentCheck, HiOutlineMagnifyingGlass, HiOutlinePlus } from "react-icons/hi2";
import MediaThumb, { type MediaKind } from "@/components/clientArea/MediaThumb";
import { OverflowMenu } from "@/components/projects/BoardKit";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { TONE_CLASS, areaAdminApi, formatTimecode, latestVersions, shortDate, videoThumb, type AreaDelivery, type AreaVideo, type Tone } from "@/lib/clientArea";
import { showToast } from "@/components/ui/Toast";
import { apiError } from "@/lib/errors";
import { NotifyFields, notifyClient, parseEmails, savedEmails } from "./NotifyClient";
import SendForApproval, { VideoPreview } from "./SendForApproval";
import { Field, attempt, type SectionProps } from "./shared";

type Draft = { delivery: AreaDelivery | null; taskId: string; title: string };
type State = "aprovacao" | "ajustes" | "aprovado";

interface Item {
  id: string;
  kind: MediaKind;
  src: string;
  url: string;
  title: string;
  detail: string;
  /** Vídeo (demanda) a que o material pertence. */
  owner: string;
  state: State;
  dueDate: string;
  notes: { key: string; mark: string; text: string }[];
  delivery?: AreaDelivery;
  older: AreaDelivery[];
}

const STATES: Record<State, { label: string; chip: string; tone: Tone }> = {
  aprovacao: { label: "Em aprovação", chip: "Com o cliente", tone: "attention" },
  ajustes: { label: "Ajustes solicitados", chip: "Ajustes pedidos", tone: "alert" },
  aprovado: { label: "Aprovados", chip: "Aprovado", tone: "done" },
};
const fold = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** O que fazer agora, na ordem do que trava a produção. */
function nextStep(count: Record<State, number>, missingFile: number) {
  if (count.ajustes) return { title: "Fazer os ajustes", text: `${count.ajustes} ${count.ajustes === 1 ? "material voltou" : "materiais voltaram"} do cliente com pedidos.`, filter: "ajustes" as const };
  if (count.aprovacao) return { title: "Acompanhar aprovações", text: `${count.aprovacao} ${count.aprovacao === 1 ? "material aguarda" : "materiais aguardam"} o retorno do cliente.`, filter: "aprovacao" as const };
  if (missingFile) return { title: "Liberar arquivos finais", text: `${missingFile} ${missingFile === 1 ? "vídeo aprovado está" : "vídeos aprovados estão"} sem arquivo para baixar.`, filter: "aprovado" as const };
  if (count.aprovado) return { title: "Tudo aprovado", text: "Envie o próximo material quando estiver pronto.", filter: null };
  return { title: "Enviar o primeiro material", text: "Vídeo, imagem, arquivo ou roteiro para o cliente aprovar.", filter: null };
}

/** Materiais da área: tudo que foi mandado para o cliente aprovar, com miniatura, filtro por situação e o próximo passo. */
export default function DeliveriesSection({ areaId, detail, reload }: SectionProps) {
  const [editing, setEditing] = useState<Draft | null>(null);
  const [filter, setFilter] = useState<State | "todos">("todos");
  const [search, setSearch] = useState("");
  const [picking, setPicking] = useState(false);
  const [pickSearch, setPickSearch] = useState("");
  const [sending, setSending] = useState<{ video: AreaVideo; title?: string } | null>(null);

  const video = (taskId: string | null) => detail.videos.find((item) => item.id === taskId);
  const items: Item[] = [
    ...latestVersions(detail.deliveries).map(({ current, older }) => ({
      id: current.id,
      kind: "video" as const,
      src: videoThumb(current.videoUrl),
      url: current.videoUrl,
      title: current.title,
      detail: `Versão ${current.version}${current.status === "aprovado" ? (current.hasDownload ? " · arquivo liberado" : " · sem arquivo final") : ""}`,
      owner: video(current.taskId)?.title || "",
      state: current.status === "revisar" ? ("aprovacao" as const) : current.status === "ajuste" ? ("ajustes" as const) : ("aprovado" as const),
      dueDate: video(current.taskId)?.dueDate || "",
      notes: current.comments.map((comment) => ({ key: comment.id, mark: formatTimecode(comment.seconds), text: comment.text })),
      delivery: current,
      older,
    })),
    ...detail.approvals.map((item) => ({
      id: item.id,
      kind: item.kind,
      src: item.kind === "imagem" ? item.url : videoThumb(item.url),
      url: item.url,
      title: item.title,
      detail: item.sentByName ? `Enviado por ${item.sentByName}` : "",
      owner: item.videoTitle,
      state: item.status === "aguardando" ? ("aprovacao" as const) : item.status === "ajustes" ? ("ajustes" as const) : ("aprovado" as const),
      dueDate: video(item.taskId)?.dueDate || "",
      notes: item.clientComment ? [{ key: item.id, mark: "", text: item.clientComment }] : [],
      older: [],
    })),
  ];
  const term = fold(search.trim());
  const found = items.filter((item) => !term || fold(`${item.title} ${item.owner}`).includes(term));
  const shown = found.filter((item) => filter === "todos" || item.state === filter);
  const count = { aprovacao: 0, ajustes: 0, aprovado: 0 };
  items.forEach((item) => (count[item.state] += 1));
  const missingFile = items.filter((item) => item.delivery && item.state === "aprovado" && !item.delivery.hasDownload).length;
  const step = nextStep(count, missingFile);
  const add = () => (detail.videos.length ? (setPickSearch(""), setPicking(true)) : setEditing({ delivery: null, taskId: "", title: "" }));

  /** Próxima versão pela mesma janela de envio (com prévia e aviso por e-mail). */
  function newVersion(item: Item) {
    const target = video(item.delivery?.taskId || null);
    if (target) setSending({ video: target, title: item.title });
    else setEditing({ delivery: null, taskId: item.delivery?.taskId || "", title: item.title });
  }

  async function removeApproval(item: Item) {
    if (!(await confirmDialog({ title: `Tirar "${item.title}" da área?`, message: "O cliente deixa de ver este material e a resposta dele some.", confirmLabel: "Tirar", danger: true }))) return;
    await attempt(() => areaAdminApi.removeApproval(areaId, item.id), reload, "Material retirado");
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_240px]">
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <label className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <span className="sr-only">Buscar material</span>
            <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" aria-hidden />
            <input className="input-search !py-2 !pl-9" placeholder="Buscar material" value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <button type="button" className="btn-primary sm:ml-auto" onClick={add}>
            <HiOutlinePlus className="h-4 w-4" /> Novo material
          </button>
        </div>
        <div className="mb-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Situação">
          {(["todos", "aprovacao", "ajustes", "aprovado"] as const).map((key) => (
            <button key={key} type="button" role="tab" aria-selected={filter === key} className="pill shrink-0" onClick={() => setFilter(key)}>
              {key === "todos" ? "Todos" : STATES[key].label}
              <span className="tabular-nums opacity-60">{key === "todos" ? items.length : count[key]}</span>
            </button>
          ))}
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
          {shown.map((item) => {
            const edit = item.delivery ? () => setEditing({ delivery: item.delivery!, taskId: item.delivery!.taskId || "", title: item.title }) : undefined;
            return (
              <li key={item.id} className="card group flex min-w-0 flex-col overflow-hidden">
                <a href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${item.title}`}>
                  <MediaThumb id={item.id} kind={item.kind} src={item.src} />
                </a>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start gap-1">
                    <p className="line-clamp-2 min-w-0 flex-1 text-[14.5px] font-semibold leading-snug text-charcoal">{item.title}</p>
                    <span className="-mr-2 -mt-1.5">
                      <OverflowMenu
                        plain
                        label={`Ações de ${item.title}`}
                        items={[
                          Boolean(edit) && { label: item.delivery?.hasDownload ? "Editar" : "Editar e pôr arquivo final", onClick: edit! },
                          Boolean(item.delivery) && item.state !== "aprovado" && { label: "Mandar nova versão", onClick: () => newVersion(item) },
                          ...item.older.map((old) => ({ label: `Ver versão ${old.version}`, onClick: () => setEditing({ delivery: old, taskId: old.taskId || "", title: old.title }) })),
                          !item.delivery && { label: "Tirar da área", danger: true, onClick: () => void removeApproval(item) },
                        ]}
                      />
                    </span>
                  </div>
                  <p className="mt-0.5 text-[12.5px] text-charcoal/60">{item.detail}</p>
                  {item.owner && item.owner !== item.title ? <p className="truncate text-[12.5px] text-charcoal/60">{item.owner}</p> : null}
                  {item.notes.length ? (
                    <ul className="mt-2.5 space-y-1 border-t border-charcoal/[0.07] pt-2.5 text-[12.5px] text-charcoal/80">
                      {item.notes.slice(0, 3).map((note) => (
                        <li key={note.key} className="line-clamp-2">
                          {note.mark ? <span className="font-semibold tabular-nums text-tan">{note.mark} </span> : null}
                          {note.text}
                        </li>
                      ))}
                      {item.notes.length > 3 ? <li className="text-charcoal/55">e mais {item.notes.length - 3}</li> : null}
                    </ul>
                  ) : null}
                  <div className="mt-auto flex items-center justify-between gap-2 pt-3.5">
                    <span className={`chip ${TONE_CLASS[STATES[item.state].tone]}`}>{STATES[item.state].chip}</span>
                    {item.dueDate && item.state !== "aprovado" ? <span className="text-[12px] text-charcoal/55">Até {shortDate(item.dueDate)}</span> : null}
                  </div>
                </div>
              </li>
            );
          })}
          {filter === "todos" && !term ? (
            <li>
              <button type="button" onClick={add} className="flex h-full min-h-[220px] w-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-charcoal/20 px-6 text-center transition hover:border-tan/50 hover:bg-charcoal/[0.03]">
                <HiOutlinePlus className="h-6 w-6 text-tan" />
                <span className="text-[14px] font-semibold text-charcoal">Adicionar material</span>
                <span className="text-[12.5px] text-charcoal/60">Entrega final ou pedido de aprovação</span>
              </button>
            </li>
          ) : null}
        </ul>
        {!shown.length && (filter !== "todos" || term) ? <p className="card-muted px-4 py-8 text-center text-sm text-charcoal/60">Nenhum material aqui.</p> : null}
      </div>

      <aside className="order-first hidden content-start gap-4 sm:grid sm:grid-cols-2 xl:order-none xl:grid-cols-1">
        <section className="card p-4">
          <HiOutlineClipboardDocumentCheck className="h-6 w-6 text-tan" aria-hidden />
          <p className="mt-2.5 text-[12px] text-charcoal/60">Próximo passo</p>
          <h2 className="text-[16px] font-semibold tracking-tight text-charcoal">{step.title}</h2>
          <p className="mt-1 text-[13px] leading-snug text-charcoal/65">{step.text}</p>
          {step.filter ? (
            <button type="button" className="mt-3 text-[13px] font-semibold text-tan hover:underline" onClick={() => setFilter(step.filter!)}>
              Ver materiais
            </button>
          ) : null}
        </section>
        <section className="card p-4">
          <h2 className="mb-2 text-[13px] font-semibold text-charcoal">Por situação</h2>
          <dl className="space-y-2 text-[13px]">
            {(Object.keys(STATES) as State[]).map((key) => (
              <div key={key} className="flex items-center justify-between gap-3">
                <dt className="text-charcoal/65">{STATES[key].label}</dt>
                <dd className="font-semibold tabular-nums text-charcoal">{count[key]}</dd>
              </div>
            ))}
          </dl>
        </section>
      </aside>

      {picking ? (
        <Modal open onClose={() => setPicking(false)} title="Novo material" description="De qual vídeo é este material?">
          <input autoFocus className="input-search mb-2" placeholder="Buscar vídeo" aria-label="Buscar vídeo" value={pickSearch} onChange={(event) => setPickSearch(event.target.value)} />
          <ul className="max-h-[50vh] space-y-1 overflow-y-auto">
            {detail.videos.filter((item) => fold(item.title).includes(fold(pickSearch.trim()))).map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-charcoal/[0.06]"
                  onClick={() => {
                    setPicking(false);
                    setSending({ video: item });
                  }}
                >
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-charcoal">{item.title}</span>
                  <span className="shrink-0 text-xs text-charcoal/55">{item.stepLabel}</span>
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="btn-secondary mt-3 w-full"
            onClick={() => {
              setPicking(false);
              setEditing({ delivery: null, taskId: "", title: "" });
            }}
          >
            É um vídeo que não está na lista
          </button>
        </Modal>
      ) : null}
      {sending ? <SendForApproval areaId={areaId} detail={detail} video={sending.video} startKind={sending.title ? "video" : undefined} startTitle={sending.title} onClose={() => setSending(null)} reload={reload} /> : null}
      {editing ? <DeliveryEditor key={editing.delivery?.id || `new-${editing.taskId}`} areaId={areaId} detail={detail} reload={reload} draft={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function DeliveryEditor({ areaId, detail, reload, draft, onClose }: SectionProps & { draft: Draft; onClose: () => void }) {
  const delivery = draft.delivery;
  const [taskId, setTaskId] = useState(draft.taskId);
  const [title, setTitle] = useState(draft.title);
  const [videoUrl, setVideoUrl] = useState(delivery?.videoUrl || "");
  const [downloadUrl, setDownloadUrl] = useState(delivery?.downloadUrl || "");
  const [mail, setMail] = useState(false);
  const [emails, setEmails] = useState(savedEmails(detail));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const parsed = mail ? parseEmails(emails) : { emails: [], error: "" };
    setError(parsed.error);
    if (parsed.error) return;
    setBusy(true);
    const body = delivery ? { title, videoUrl, downloadUrl } : { taskId: taskId || undefined, title, videoUrl, downloadUrl };
    if (await attempt(() => areaAdminApi.save(areaId, "deliveries", delivery?.id || null, body), reload, delivery ? "Entrega salva" : "Vídeo enviado ao cliente")) {
      onClose();
      if (mail) {
        await notifyClient(areaId, { emails: parsed.emails, message: message.trim() || undefined }).catch((err) =>
          showToast({ message: `O vídeo está no portal, mas o e-mail não saiu: ${apiError(err, "tente em Avisar cliente.")}` }),
        );
      }
    }
    setBusy(false);
  };

  return (
    <Modal
      open
      onClose={onClose}
      variant="drawer"
      title={delivery ? `Editar entrega · v${delivery.version}` : "Enviar vídeo para revisão"}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          {delivery ? (
            <button
              type="button"
              className="text-xs font-semibold text-burgundy"
              onClick={async () => {
                if (await confirmDialog({ title: "Excluir esta entrega?", message: "Os comentários do cliente nesta versão também somem.", confirmLabel: "Excluir", danger: true }))
                  if (await attempt(() => areaAdminApi.removeItem(areaId, "deliveries", delivery.id), reload, "Entrega excluída")) onClose();
              }}
            >
              Excluir
            </button>
          ) : (
            <span />
          )}
          <button type="button" className="btn-primary" disabled={busy || !/^https?:\/\//i.test(videoUrl.trim()) || (!title.trim() && !taskId)} onClick={save}>
            {delivery ? "Salvar" : "Enviar"}
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        {!delivery ? (
          <Field label="Vídeo (demanda)">
            <select
              className="input-search"
              value={taskId}
              onChange={(event) => {
                setTaskId(event.target.value);
                const task = detail.options.tasks.find((item) => item.id === event.target.value);
                if (task && !title) setTitle(task.title);
              }}
            >
              <option value="">Sem demanda</option>
              {detail.options.tasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title} · {task.projectName}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <Field label="Título">
          <input className="input-search" value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Link do vídeo (para assistir)">
          <input className="input-search" placeholder="https://youtu.be/… · vimeo · drive · .mp4" value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} />
        </Field>
        <VideoPreview url={videoUrl} />
        <Field label="Arquivo final para baixar (liberado após aprovação)">
          <input className="input-search" placeholder="https://…" value={downloadUrl} onChange={(event) => setDownloadUrl(event.target.value)} />
        </Field>
        {!delivery && taskId && detail.deliveries.some((item) => item.taskId === taskId) ? (
          <p className="text-xs text-charcoal/55">Este vídeo já tem versões: esta será a próxima versão.</p>
        ) : null}
        {!delivery && detail.settings.emailReady ? (
          <div className="border-t border-charcoal/[0.08] pt-3">
            <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px] font-medium text-charcoal">
              <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--c-tan))]" checked={mail} onChange={(event) => setMail(event.target.checked)} />
              Avisar o cliente por e-mail
            </label>
            {mail ? (
              <div className="mt-3">
                <NotifyFields emails={emails} message={message} onEmails={setEmails} onMessage={setMessage} />
              </div>
            ) : null}
          </div>
        ) : null}
        {error ? (
          <p className="text-[13px] text-burgundy" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
