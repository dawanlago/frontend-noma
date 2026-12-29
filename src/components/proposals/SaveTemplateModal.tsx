import { useEffect, useState } from "react";
import Modal from "@/components/ui/Modal";
import { showToast } from "@/components/ui/Toast";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";

/** "Salvar como modelo": guarda uma cópia da proposta, sem o cliente, na aba Modelos. */
export default function SaveTemplateModal({
  source,
  beforeSave,
  onClose,
  onSaved,
}: {
  source: { id: string; title: string } | null;
  beforeSave?: () => Promise<boolean>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!source) return;
    setName(source.title);
    setError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source?.id]);

  async function save() {
    if (!source || !name.trim()) return;
    setBusy(true);
    setError("");
    try {
      if (beforeSave && !(await beforeSave())) {
        setError("A última alteração da proposta ainda não foi salva. Confira a conexão e tente de novo.");
        return;
      }
      await resources.tools.proposals.duplicate(source.id, { asTemplate: true, title: name.trim() });
      showToast({ message: "Modelo salvo na aba Modelos." });
      onSaved();
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar o modelo."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={Boolean(source)}
      onClose={onClose}
      title="Salvar como modelo"
      description="O conteúdo, os valores e o visual ficam guardados para a equipe usar. O cliente não vai junto."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" disabled={busy || !name.trim()} onClick={() => void save()}>
            {busy ? "Salvando…" : "Salvar modelo"}
          </button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold text-charcoal">Nome do modelo</span>
          <input className="input-search" autoFocus maxLength={160} value={name} placeholder="Ex.: Social media mensal" onChange={(event) => setName(event.target.value)} />
        </label>
        {error ? <p className="mt-2 text-sm text-burgundy">{error}</p> : null}
      </form>
    </Modal>
  );
}
