import { useState } from "react";
import Link from "next/link";
import { HiOutlinePlus, HiOutlineTrash } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { CHANGE_PARTS, SCRIPT_STATUS_LABELS, TONE_CLASS, areaAdminApi, scriptTone, shortDateTime, type AreaScript, type ScriptStatus } from "@/lib/clientArea";
import { Field, attempt, type SectionProps } from "./shared";

const DEFAULT_SECTIONS = ["Gancho", "Desenvolvimento", "Prova", "Chamada final"].map((title) => ({ id: "", title, text: "" }));

export default function ScriptsSection({ areaId, detail, reload }: SectionProps) {
  const [editing, setEditing] = useState<AreaScript | "new" | null>(null);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-charcoal/60">Roteiros enviados ao cliente. Em elaboração não pode ser aprovado; mude para “Aguardando você” para pedir a aprovação.</p>
        <button type="button" className="btn-primary shrink-0" onClick={() => setEditing("new")}>
          <HiOutlinePlus className="h-4 w-4" /> Roteiro
        </button>
      </div>
      {detail.scripts.length ? (
        <ul className="space-y-2">
          {detail.scripts.map((script) => (
            <li key={script.id}>
              <button type="button" onClick={() => setEditing(script)} className="card flex w-full flex-wrap items-center gap-3 p-3 text-left">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-charcoal">
                    {script.code ? `${script.code} · ` : ""}
                    {script.title}
                  </p>
                  <p className="truncate text-xs text-charcoal/55">
                    {script.videoTitle || "Sem vídeo"} · {script.scriptId ? "roteiro da base" : `${script.sections?.length || 0} parte(s)`}
                    {script.requests.length ? ` · ${script.requests.length} mensagem(ns)` : ""}
                  </p>
                </div>
                <span className={`chip ${TONE_CLASS[scriptTone(script.status)]}`}>{SCRIPT_STATUS_LABELS[script.status]}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="card-muted px-4 py-6 text-center text-sm text-charcoal/60">Nenhum roteiro na área.</p>
      )}
      {editing ? <ScriptEditor key={editing === "new" ? "new" : editing.id} areaId={areaId} detail={detail} reload={reload} script={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function ScriptEditor({ areaId, detail, reload, script, onClose }: SectionProps & { script: AreaScript | null; onClose: () => void }) {
  const [title, setTitle] = useState(script?.title || "");
  const [code, setCode] = useState(script?.code || "");
  const [taskId, setTaskId] = useState(script?.taskId || "");
  const [scriptId, setScriptId] = useState(script?.scriptId || "");
  const [status, setStatus] = useState<ScriptStatus>(script?.status || "elaboracao");
  const [sections, setSections] = useState(script ? script.sections || [] : DEFAULT_SECTIONS);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const body = { title, code, taskId: taskId || null, scriptId: scriptId || null, status, sections: sections.filter((s) => s.title || s.text), reply: reply.trim() || undefined };
    if (await attempt(() => areaAdminApi.save(areaId, "scripts", script?.id || null, body), reload, "Roteiro salvo")) onClose();
    setBusy(false);
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      variant="drawer"
      title={script ? "Editar roteiro" : "Novo roteiro na área"}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          {script ? (
            <button
              type="button"
              className="text-xs font-semibold text-burgundy"
              onClick={async () => {
                if (await confirmDialog({ title: "Tirar este roteiro da área?", confirmLabel: "Remover", danger: true }))
                  if (await attempt(() => areaAdminApi.removeItem(areaId, "scripts", script.id), reload, "Roteiro removido")) onClose();
              }}
            >
              Remover da área
            </button>
          ) : (
            <span />
          )}
          <button type="button" className="btn-primary" disabled={busy || (!title.trim() && !scriptId)} onClick={save}>
            Salvar
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-[110px_1fr] gap-2">
          <Field label="Código">
            <input className="input-search" placeholder="P04.12" value={code} onChange={(event) => setCode(event.target.value)} />
          </Field>
          <Field label="Título">
            <input className="input-search" placeholder="Dicas de cuidado no verão" value={title} onChange={(event) => setTitle(event.target.value)} />
          </Field>
        </div>
        <Field label="Vídeo (demanda)">
          <select className="input-search" value={taskId} onChange={(event) => setTaskId(event.target.value)}>
            <option value="">Sem vídeo</option>
            {detail.options.tasks.map((task) => (
              <option key={task.id} value={task.id}>
                {task.title} · {task.projectName}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Roteiro da base (ferramenta Roteiros)">
          <select className="input-search" value={scriptId} onChange={(event) => setScriptId(event.target.value)}>
            <option value="">Nenhum (usar as partes abaixo)</option>
            {detail.options.scripts.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.title}
                {doc.linked ? " · deste cliente" : ""}
              </option>
            ))}
          </select>
        </Field>
        {scriptId ? (
          <p className="text-xs text-charcoal/55">
            O cliente vê as cenas e falas do roteiro (sem as observações).{" "}
            <Link href={`/roteiros?id=${scriptId}`} className="font-semibold text-tan" target="_blank">
              Abrir roteiro
            </Link>
          </p>
        ) : null}
        <Field label="Status">
          <select className="input-search" value={status} onChange={(event) => setStatus(event.target.value as ScriptStatus)}>
            {(Object.keys(SCRIPT_STATUS_LABELS) as ScriptStatus[]).map((value) => (
              <option key={value} value={value}>
                {SCRIPT_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </Field>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="label-caps">Partes do roteiro (estrutura personalizável)</span>
            <button type="button" className="text-xs font-semibold text-tan" onClick={() => setSections([...sections, { id: "", title: "", text: "" }])}>
              + Parte
            </button>
          </div>
          <div className="space-y-2">
            {sections.map((section, index) => (
              <div key={index} className="card-muted space-y-1.5 p-2.5">
                <div className="flex gap-2">
                  <input
                    className="input-search py-1.5"
                    placeholder="Título da parte"
                    value={section.title}
                    onChange={(event) => setSections(sections.map((item, i) => (i === index ? { ...item, title: event.target.value } : item)))}
                  />
                  <button type="button" className="btn-ghost shrink-0" aria-label="Remover parte" onClick={() => setSections(sections.filter((_, i) => i !== index))}>
                    <HiOutlineTrash className="h-4 w-4" />
                  </button>
                </div>
                <textarea
                  className="input-search min-h-[64px]"
                  value={section.text}
                  onChange={(event) => setSections(sections.map((item, i) => (i === index ? { ...item, text: event.target.value } : item)))}
                />
              </div>
            ))}
          </div>
        </div>

        {script?.requests.length ? (
          <div>
            <p className="label-caps mb-1">Conversa do roteiro</p>
            <ul className="space-y-1.5">
              {script.requests.map((request) => (
                <li key={request.id} className={`rounded-xl px-3 py-2 text-sm ${request.from === "client" ? "bg-tan/10" : "bg-charcoal/[0.05]"}`}>
                  <p className="text-xs font-semibold text-charcoal/60">
                    {request.from === "client" ? "Cliente" : request.authorName} · {CHANGE_PARTS.find((part) => part.value === request.part)?.label} · {shortDateTime(request.at)}
                  </p>
                  <p className="whitespace-pre-line text-charcoal">{request.text}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {script ? (
          <Field label="Responder ao cliente (aparece na conversa do roteiro)">
            <textarea className="input-search min-h-[60px]" value={reply} onChange={(event) => setReply(event.target.value)} />
          </Field>
        ) : null}
      </div>
    </Modal>
  );
}
