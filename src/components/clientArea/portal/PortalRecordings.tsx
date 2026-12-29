import { useEffect, useRef, useState } from "react";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { RECORDING_STATUS_LABELS, dayMonth, portalApi, recordingTone, shortDate, shortDateTime, type AreaRecording } from "@/lib/clientArea";
import { EmptyState, StatusBadge, usePortal } from "./PortalContext";

export default function PortalRecordings() {
  const { data, focusId, clearFocus } = usePortal();
  const [highlight, setHighlight] = useState("");
  const [rescheduling, setRescheduling] = useState<AreaRecording | null>(null);
  const refs = useRef<Record<string, HTMLLIElement | null>>({});

  useEffect(() => {
    if (!focusId) return;
    setHighlight(focusId);
    window.setTimeout(() => refs.current[focusId]?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
    clearFocus();
  }, [focusId, clearFocus]);

  const upcoming = data.recordings.filter((recording) => recording.status !== "realizada");
  const done = data.recordings.filter((recording) => recording.status === "realizada").reverse();

  const item = (recording: AreaRecording) => (
    <li key={recording.id} ref={(node) => { refs.current[recording.id] = node; }}>
      <RecordingCard recording={recording} highlighted={highlight === recording.id} onReschedule={() => setRescheduling(recording)} />
    </li>
  );

  return (
    <div className="space-y-4">
      {upcoming.length ? <ul className="space-y-3">{upcoming.map(item)}</ul> : <EmptyState>Nenhuma gravação marcada.</EmptyState>}
      {done.length ? (
        <div>
          <h2 className="label-caps mb-2 px-1">Já realizadas</h2>
          <ul className="space-y-3">{done.map(item)}</ul>
        </div>
      ) : null}
      <RescheduleDialog recording={rescheduling} onClose={() => setRescheduling(null)} />
    </div>
  );
}

function RecordingCard({ recording, highlighted, onReschedule }: { recording: AreaRecording; highlighted: boolean; onReschedule: () => void }) {
  const { token, run } = usePortal();
  const [busy, setBusy] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const when = dayMonth(recording.date);

  const confirm = async () => {
    const ok = await confirmDialog({ title: "Confirmar presença?", message: `${recording.title} · ${shortDate(recording.date)}${recording.time ? `, ${recording.time}` : ""}`, confirmLabel: "Confirmar presença" });
    if (!ok) return;
    setBusy(true);
    await run(() => portalApi.confirmRecording(token, recording.id), "Presença confirmada.");
    setBusy(false);
  };

  return (
    <div className={`card p-4 transition ${highlighted ? "ring-2 ring-tan/40" : ""}`}>
      <div className="flex items-start gap-3">
        <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-tan/15 text-tan">
          <span className="text-lg font-bold leading-none">{when.day}</span>
          <span className="text-[10px] font-semibold uppercase">{when.month}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="text-sm font-semibold text-charcoal">{recording.title}</p>
            <StatusBadge tone={recordingTone(recording.displayStatus)}>{RECORDING_STATUS_LABELS[recording.displayStatus]}</StatusBadge>
          </div>
          <p className="text-xs text-charcoal/60">{[when.weekday, recording.time, recording.location].filter(Boolean).join(" · ")}</p>
          {recording.videos.length ? (
            <p className="mt-1 text-xs text-charcoal/60">
              {recording.videos.length === 1 ? "Vídeo" : `${recording.videos.length} vídeos`}: {recording.videos.map((video) => video.title).join(", ")}
            </p>
          ) : null}
        </div>
      </div>

      {recording.displayStatus === "aguardando_roteiros" ? (
        <p className="mt-3 rounded-xl bg-burgundy/10 px-3 py-2 text-xs text-charcoal/80">
          {recording.pendingScripts.length
            ? `Para confirmar esta data, aprove antes os roteiros: ${recording.pendingScripts.map((script) => script.code || script.title).join(", ")}.`
            : "A Noma ainda vai enviar os roteiros desta gravação. Depois que você aprovar, dá para confirmar a presença."}
        </p>
      ) : null}
      {recording.rescheduleRequest && recording.status === "remarcacao_pedida" ? (
        <p className="mt-3 rounded-xl bg-charcoal/[0.05] px-3 py-2 text-xs text-charcoal/75">
          Você pediu nova data: {shortDate(recording.rescheduleRequest.date)}
          {recording.rescheduleRequest.time ? `, ${recording.rescheduleRequest.time}` : ""}. A Noma vai responder por aqui.
        </p>
      ) : null}
      {recording.teamReply ? (
        <p className="mt-3 rounded-xl bg-tan/10 px-3 py-2 text-xs text-charcoal/85">
          <span className="font-semibold">Noma:</span> {recording.teamReply}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {recording.canConfirm ? (
          <button type="button" className="btn-primary" onClick={confirm} disabled={busy}>
            Confirmar presença
          </button>
        ) : null}
        {recording.canReschedule ? (
          <button type="button" className="btn-secondary" onClick={onReschedule}>
            Pedir remarcação
          </button>
        ) : null}
        {recording.history.length ? (
          <button type="button" className="text-xs font-semibold text-charcoal/60 hover:text-charcoal" onClick={() => setShowHistory((value) => !value)}>
            {showHistory ? "Ocultar histórico" : "Histórico"}
          </button>
        ) : null}
      </div>
      {showHistory ? (
        <ol className="mt-3 space-y-1.5 border-l border-charcoal/[0.1] pl-3">
          {recording.history.map((entry, index) => (
            <li key={index} className="text-xs text-charcoal/70">
              <span className="font-semibold text-charcoal">{RECORDING_STATUS_LABELS[entry.status]}</span> · {shortDateTime(entry.at)}
              {entry.note ? ` · ${entry.note}` : ""}
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

function RescheduleDialog({ recording, onClose }: { recording: AreaRecording | null; onClose: () => void }) {
  const { token, run } = usePortal();
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDate("");
    setTime("");
    setReason("");
  }, [recording?.id]);

  const submit = async () => {
    if (!recording || !date) return;
    setBusy(true);
    if (await run(() => portalApi.reschedule(token, recording.id, { date, time, reason }), "Pedido de remarcação enviado.")) onClose();
    setBusy(false);
  };

  return (
    <Modal
      open={Boolean(recording)}
      onClose={onClose}
      title="Pedir remarcação"
      description={recording ? `${recording.title} · ${shortDate(recording.date)}` : ""}
      footer={
        <div className="flex w-full justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" disabled={!date || busy} onClick={submit}>
            Enviar pedido
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <label className="block">
          <span className="label-caps">Nova data (obrigatória)</span>
          <input type="date" className="input-search mt-1" value={date} onChange={(event) => setDate(event.target.value)} required />
        </label>
        <label className="block">
          <span className="label-caps">Horário preferido</span>
          <input type="time" className="input-search mt-1" value={time} onChange={(event) => setTime(event.target.value)} />
        </label>
        <label className="block">
          <span className="label-caps">Motivo (opcional)</span>
          <textarea className="input-search mt-1 min-h-[80px]" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} />
        </label>
      </div>
    </Modal>
  );
}
