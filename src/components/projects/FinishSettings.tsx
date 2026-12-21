import { useEffect, useState } from "react";
import FinishNoticeFields from "@/components/projects/FinishNoticeFields";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { apiError } from "@/lib/errors";
import { finishApi, noticeDraft, noticeFromDraft, type FinishOptions, type NoticeDraft } from "@/lib/finishNotice";
import { FINISH_STAY, type Project, type ProjectPayload } from "@/lib/projects";

/** "Perguntar sempre" (o Select trata "" como vazio). */
const ASK = "*";

/** O que acontece neste quadro ao concluir uma demanda: etapa de destino e quem avisar. */
export default function FinishSettings({
  open,
  project,
  onClose,
  onSave,
}: {
  open: boolean;
  project: Pick<Project, "_id" | "phases" | "finishPhaseId">;
  onClose: () => void;
  onSave: (payload: ProjectPayload) => Promise<unknown>;
}) {
  const [phase, setPhase] = useState(ASK);
  const [options, setOptions] = useState<FinishOptions | null>(null);
  const [draft, setDraft] = useState<NoticeDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setPhase(project.finishPhaseId || ASK);
    setOptions(null);
    setDraft(null);
    setError("");
    finishApi
      .options({ projectId: project._id })
      .then((data) => {
        if (!alive) return;
        setOptions(data);
        setDraft(noticeDraft(data.notice, data));
      })
      .catch((err) => alive && setError(apiError(err, "Não foi possível carregar os avisos.")));
    return () => {
      alive = false;
    };
    // Só ao abrir: o quadro se atualiza sozinho e apagaria o que está sendo escolhido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, project._id]);

  async function save() {
    const result = draft ? noticeFromDraft(draft) : null;
    if (result && "error" in result) {
      setError(result.error);
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({ finishPhaseId: phase === ASK ? "" : phase, ...(result ? { finishNotice: result.notice } : {}) });
      onClose();
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title="Ao concluir uma demanda"
      description="Para qual etapa vai o cartão e quem fica sabendo. Vale também para o que for concluído pelas Atividades."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" disabled={saving} onClick={() => void save()}>
            {saving ? "Salvando…" : "Salvar"}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <div>
          <p className="label-caps mb-1.5">Etapa de destino</p>
          <Select
            value={phase}
            onChange={setPhase}
            options={[{ value: ASK, label: "Perguntar sempre" }, { value: FINISH_STAY, label: "Manter na etapa em que está" }, ...project.phases.map((item) => ({ value: item._id, label: item.name }))]}
          />
        </div>
        <div>
          <p className="label-caps mb-1.5">Quem avisar</p>
          {options && draft ? <FinishNoticeFields draft={draft} options={options} onChange={setDraft} /> : error ? null : <div className="skeleton h-12" />}
        </div>
        {error ? (
          <p className="text-[12.5px] text-burgundy" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
