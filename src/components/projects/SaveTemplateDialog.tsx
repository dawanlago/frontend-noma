import { useEffect, useState } from "react";
import Modal from "@/components/ui/Modal";
import { apiError } from "@/lib/errors";
import { boardApi } from "@/lib/projectBoard";

interface SaveTemplateDialogProps {
  open: boolean;
  projectId: string;
  projectName: string;
  /** O cartão já está oculto do quadro. */
  hidden?: boolean;
  onClose: () => void;
  /** Modelo salvo (e se o cartão ficou oculto do quadro). */
  onSaved: (result: { name: string; hiddenFromBoard: boolean }) => void;
}

/**
 * "Salvar como modelo": o cartão (etapas, demandas, descrição e etapas das demandas) vira um
 * modelo em "+ Novo cartão". Opcionalmente tira o cartão original do quadro (ex.: "MODELO BASE").
 */
export default function SaveTemplateDialog({ open, projectId, projectName, hidden, onClose, onSaved }: SaveTemplateDialogProps) {
  const [name, setName] = useState(projectName);
  const [hide, setHide] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(projectName);
    // Cartões que já se chamam "modelo" normalmente existem só para isso.
    setHide(!hidden && /modelo/i.test(projectName));
    setError("");
  }, [open, projectName, hidden]);

  async function save() {
    setSaving(true);
    setError("");
    try {
      const result = await boardApi.templateFromProject(projectId, { name: name.trim() || projectName, hideProject: hide });
      onSaved({ name: result.data.name, hiddenFromBoard: result.hiddenFromBoard });
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar o modelo."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Salvar como modelo"
      description="As etapas e demandas deste cartão (com descrição e etapas de cada demanda) viram um modelo em “Novo cartão”."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" onClick={() => void save()} disabled={saving}>
            {saving ? "Salvando…" : "Salvar modelo"}
          </button>
        </>
      }
    >
      <label className="block">
        <span className="mb-1.5 block text-[12px] font-medium text-charcoal/60">Nome do modelo</span>
        <input className="input-search" value={name} placeholder={projectName} onChange={(event) => setName(event.target.value)} />
      </label>
      {!hidden ? (
        <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-[13px] text-charcoal">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--c-tan))]" checked={hide} onChange={(event) => setHide(event.target.checked)} />
          <span>
            Ocultar este cartão do quadro
            <span className="block text-[12px] text-charcoal/55">Ele continua na Lista e pode voltar ao quadro quando quiser.</span>
          </span>
        </label>
      ) : null}
      <p className="mt-4 text-[12px] text-charcoal/55">Prazos viram “dias após o início”. Responsáveis e o que já foi feito não entram no modelo.</p>
      {error ? <p className="mt-3 text-sm text-burgundy">{error}</p> : null}
    </Modal>
  );
}
