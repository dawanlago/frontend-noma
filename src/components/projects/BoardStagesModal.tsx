import { useEffect, useState } from "react";
import { HiOutlineArrowDown, HiOutlineArrowUp, HiOutlinePlus, HiOutlineTrash } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { apiError } from "@/lib/errors";
import { boardApi, type BoardStage } from "@/lib/projectBoard";

type Draft = Omit<BoardStage, "_id"> & { _id?: string };

/** Etapas (colunas) do quadro: nome, ordem e qual é a de entrega. */
export default function BoardStagesModal({
  open,
  stages,
  onClose,
  onSaved,
}: {
  open: boolean;
  stages: BoardStage[];
  onClose: () => void;
  onSaved: (stages: BoardStage[]) => void;
}) {
  const [items, setItems] = useState<Draft[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setItems(stages.map((stage) => ({ ...stage })));
    setError("");
  }, [open, stages]);

  function set(index: number, patch: Partial<Draft>) {
    setItems((current) => current.map((item, position) => (position === index ? { ...item, ...patch } : patch.done ? { ...item, done: false } : item)));
  }

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    setItems(next);
  }

  async function save() {
    const clean = items.filter((item) => item.name.trim());
    if (!clean.length) {
      setError("Deixe ao menos uma etapa.");
      return;
    }
    setSaving(true);
    try {
      onSaved(await boardApi.saveStages(clean));
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar as etapas."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Etapas do quadro"
      description="Colunas do quadro de projetos. Mover um cartão para a etapa de entrega conclui o projeto."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" disabled={saving} onClick={() => void save()}>
            {saving ? "Salvando..." : "Salvar etapas"}
          </button>
        </>
      }
    >
      <div className="space-y-2">
        {items.map((item, index) => (
          <div key={item._id || `new-${index}`} className="card-muted flex items-center gap-2 p-2">
            <span className="w-5 shrink-0 text-center text-xs font-semibold text-charcoal/45">{index + 1}</span>
            <input
              className="input-search min-w-0 flex-1"
              value={item.name}
              placeholder="Nome da etapa"
              aria-label="Nome da etapa"
              onChange={(event) => set(index, { name: event.target.value })}
            />
            <label className="flex shrink-0 items-center gap-1.5 text-xs text-charcoal/65">
              <input type="radio" name="done-stage" checked={item.done} onChange={() => set(index, { done: true })} />
              Entrega
            </label>
            <div className="flex shrink-0">
              <button type="button" className="btn-ghost !h-8 !w-8" aria-label="Subir" onClick={() => move(index, -1)} disabled={index === 0}>
                <HiOutlineArrowUp className="h-4 w-4" />
              </button>
              <button type="button" className="btn-ghost !h-8 !w-8" aria-label="Descer" onClick={() => move(index, 1)} disabled={index === items.length - 1}>
                <HiOutlineArrowDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                className="btn-ghost !h-8 !w-8 hover:!text-burgundy"
                aria-label="Remover etapa"
                onClick={() => setItems((current) => current.filter((_, position) => position !== index))}
              >
                <HiOutlineTrash className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
        <button type="button" className="btn-secondary !py-1.5" onClick={() => setItems((current) => [...current, { name: "", done: false }])}>
          <HiOutlinePlus className="h-4 w-4" /> Adicionar etapa
        </button>
        <p className="text-xs text-charcoal/55">Cartões de uma etapa removida voltam para a primeira etapa.</p>
        {error ? <p className="text-sm text-burgundy">{error}</p> : null}
      </div>
    </Modal>
  );
}
