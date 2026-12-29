import { useState } from "react";
import { HiOutlinePlus } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { RECORDING_STATUS_LABELS, TONE_CLASS, areaAdminApi, recordingTone, shortDate, shortDateTime, type AreaRecording, type RecordingStatus } from "@/lib/clientArea";
import { CheckList, Field, attempt, type SectionProps } from "./shared";

const STATUSES: RecordingStatus[] = ["agendada", "remarcada", "confirmada", "remarcacao_pedida", "realizada"];

export default function RecordingsSection({ areaId, detail, reload }: SectionProps) {
  const [editing, setEditing] = useState<AreaRecording | "new" | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-charcoal/60">O cliente só confirma quando todos os roteiros do dia estão aprovados. Mudar data/hora marca como Remarcada e atende o pedido de remarcação.</p>
        <button type="button" className="btn-primary shrink-0" onClick={() => setEditing("new")}>
          <HiOutlinePlus className="h-4 w-4" /> Gravação
        </button>
      </div>
      {detail.recordings.length ? (
        <ul className="space-y-2">
          {detail.recordings.map((recording) => (
            <li key={recording.id}>
              <button type="button" onClick={() => setEditing(recording)} className="card flex w-full flex-wrap items-center gap-3 p-3 text-left">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-charcoal">
                    {shortDate(recording.date)}
                    {recording.time ? `, ${recording.time}` : ""} · {recording.title}
                  </p>
                  <p className="truncate text-xs text-charcoal/55">
                    {recording.videos.length} vídeo(s) · {recording.scripts.length} roteiro(s)
                    {recording.rescheduleRequest && recording.status === "remarcacao_pedida"
                      ? ` · cliente pediu ${shortDate(recording.rescheduleRequest.date)}${recording.rescheduleRequest.time ? ` ${recording.rescheduleRequest.time}` : ""}`
                      : ""}
                  </p>
                </div>
                <span className={`chip ${TONE_CLASS[recordingTone(recording.displayStatus)]}`}>{RECORDING_STATUS_LABELS[recording.displayStatus]}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="card-muted px-4 py-6 text-center text-sm text-charcoal/60">Nenhuma gravação agendada.</p>
      )}
      {editing ? (
        <RecordingEditor key={editing === "new" ? "new" : editing.id} areaId={areaId} detail={detail} reload={reload} recording={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}

function RecordingEditor({ areaId, detail, reload, recording, onClose }: SectionProps & { recording: AreaRecording | null; onClose: () => void }) {
  const [title, setTitle] = useState(recording?.title || "");
  const [date, setDate] = useState(recording?.date || "");
  const [time, setTime] = useState(recording?.time || "");
  const [location, setLocation] = useState(recording?.location || "");
  const [taskIds, setTaskIds] = useState(recording?.taskIds || []);
  const [scriptIds, setScriptIds] = useState(recording?.scriptIds || []);
  const [status, setStatus] = useState<RecordingStatus>(recording?.status || "agendada");
  const [teamReply, setTeamReply] = useState(recording?.teamReply || "");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const body: Record<string, unknown> = { title, date, time, location, taskIds, scriptIds };
    if (recording) {
      body.teamReply = teamReply;
      if (status !== recording.status) body.status = status;
    }
    if (await attempt(() => areaAdminApi.save(areaId, "recordings", recording?.id || null, body), reload, "Gravação salva")) onClose();
    setBusy(false);
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      variant="drawer"
      title={recording ? "Editar gravação" : "Agendar gravação"}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          {recording ? (
            <button
              type="button"
              className="text-xs font-semibold text-burgundy"
              onClick={async () => {
                if (await confirmDialog({ title: "Excluir esta gravação?", confirmLabel: "Excluir", danger: true }))
                  if (await attempt(() => areaAdminApi.removeItem(areaId, "recordings", recording.id), reload, "Gravação excluída")) onClose();
              }}
            >
              Excluir
            </button>
          ) : (
            <span />
          )}
          <button type="button" className="btn-primary" disabled={busy || !title.trim() || !date} onClick={save}>
            Salvar
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        {recording?.rescheduleRequest && recording.status === "remarcacao_pedida" ? (
          <div className="rounded-xl bg-burgundy/10 p-3 text-sm text-charcoal">
            <p className="font-semibold">Cliente pediu remarcação</p>
            <p className="text-charcoal/75">
              Nova data: {shortDate(recording.rescheduleRequest.date)}
              {recording.rescheduleRequest.time ? `, ${recording.rescheduleRequest.time}` : ""}
              {recording.rescheduleRequest.reason ? ` · ${recording.rescheduleRequest.reason}` : ""}
            </p>
            <button
              type="button"
              className="mt-2 text-xs font-semibold text-tan"
              onClick={() => {
                setDate(recording.rescheduleRequest!.date);
                if (recording.rescheduleRequest!.time) setTime(recording.rescheduleRequest!.time);
              }}
            >
              Usar a data pedida
            </button>
          </div>
        ) : null}
        <Field label="Título">
          <input className="input-search" placeholder="Depoimento de paciente" value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Data">
            <input type="date" className="input-search" value={date} onChange={(event) => setDate(event.target.value)} />
          </Field>
          <Field label="Horário">
            <input type="time" className="input-search" value={time} onChange={(event) => setTime(event.target.value)} />
          </Field>
        </div>
        <Field label="Local">
          <input className="input-search" placeholder="Endereço da clínica" value={location} onChange={(event) => setLocation(event.target.value)} />
        </Field>
        {recording ? (
          <Field label="Status">
            <select className="input-search" value={status} onChange={(event) => setStatus(event.target.value as RecordingStatus)}>
              {STATUSES.map((value) => (
                <option key={value} value={value}>
                  {RECORDING_STATUS_LABELS[value]}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <div>
          <p className="label-caps mb-1">Vídeos gravados neste dia</p>
          <CheckList items={detail.options.tasks.map((task) => ({ id: task.id, label: task.title, sublabel: task.projectName }))} value={taskIds} onChange={setTaskIds} empty="Sem demandas nos projetos do cliente." />
        </div>
        <div>
          <p className="label-caps mb-1">Roteiros do dia (além dos ligados aos vídeos)</p>
          <CheckList
            items={detail.scripts.map((script) => ({ id: script.id, label: `${script.code ? `${script.code} · ` : ""}${script.title}`, sublabel: script.status }))}
            value={scriptIds}
            onChange={setScriptIds}
            empty="Nenhum roteiro na área."
          />
        </div>
        <p className="text-xs text-charcoal/55">O cliente só confirma a presença depois de aprovar os roteiros do dia. Se a gravação não tem roteiro, mude o status para Confirmada por aqui.</p>
        {recording ? (
          <Field label="Resposta ao cliente (aparece no cartão da gravação)">
            <textarea className="input-search min-h-[60px]" value={teamReply} onChange={(event) => setTeamReply(event.target.value)} />
          </Field>
        ) : null}
        {recording?.history.length ? (
          <div>
            <p className="label-caps mb-1">Histórico</p>
            <ol className="space-y-1 text-xs text-charcoal/70">
              {recording.history.map((entry, index) => (
                <li key={index}>
                  {RECORDING_STATUS_LABELS[entry.status]} · {shortDateTime(entry.at)} · {entry.by === "client" ? "cliente" : "equipe"}
                  {entry.note ? ` · ${entry.note}` : ""}
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
