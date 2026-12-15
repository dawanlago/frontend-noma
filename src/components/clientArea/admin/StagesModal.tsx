import { useState } from "react";
import { HiOutlineArrowDown, HiOutlineArrowUp, HiOutlinePlus, HiOutlineTrash } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { areaAdminApi, type AreaDetail, type AreaStage } from "@/lib/clientArea";
import { attempt } from "./shared";

type Draft = Omit<AreaStage, "id"> & { id?: string; key: string };

let seq = 0;
const toDraft = (stage: Omit<AreaStage, "id"> & { id?: string }): Draft => ({
  ...stage,
  key: stage.id || `novo-${(seq += 1)}`,
  phaseName: stage.phaseName || "",
  kind: stage.kind || "",
  optional: Boolean(stage.optional),
});

/** Etapas dos vídeos/entregas da área: nome, ordem, vez do cliente, etapa do projeto ligada e etapa extra. */
export default function StagesModal({ areaId, detail, onClose, reload }: { areaId: string; detail: AreaDetail; onClose: () => void; reload: () => Promise<void> }) {
  const [list, setList] = useState<Draft[]>(() => detail.stages.map(toDraft));
  const [busy, setBusy] = useState(false);
  const phaseNames = detail.options.phaseNames;

  const patch = (key: string, value: Partial<Draft>) => setList((current) => current.map((item) => (item.key === key ? { ...item, ...value } : item)));
  const move = (index: number, delta: number) =>
    setList((current) => {
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(index + delta, 0, item!);
      return next;
    });

  const applyPreset = async (key: string) => {
    const preset = detail.options.stagePresets.find((item) => item.key === key);
    if (!preset) return;
    if (!(await confirmDialog({ title: `Usar o modelo “${preset.name}”?`, message: "As etapas abaixo são trocadas pelas do modelo. Os cartões voltam para a etapa automática.", confirmLabel: "Usar modelo" }))) return;
    setList(preset.stages.map((stage) => toDraft(stage)));
  };

  const save = async () => {
    setBusy(true);
    const ok = await attempt(
      () =>
        areaAdminApi.update(areaId, {
          videoStages: list.map((item) => ({ id: item.id, name: item.name, clientTurn: item.clientTurn, phaseName: item.phaseName, kind: item.kind, optional: item.optional })),
        }),
      reload,
      "Etapas salvas",
    );
    setBusy(false);
    if (ok) onClose();
  };

  const valid = list.filter((item) => item.name.trim()).length >= 2;

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Etapas dos vídeos e entregas"
      description="Valem para o quadro e para a barra de progresso que o cliente vê. A última etapa é a de concluído."
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <label className="mr-auto flex items-center gap-2 text-xs text-charcoal/60">
            Modelo
            <select className="input-search w-auto py-1.5" value="" onChange={(event) => void applyPreset(event.target.value)}>
              <option value="">Escolher…</option>
              {detail.options.stagePresets.map((preset) => (
                <option key={preset.key} value={preset.key}>
                  {preset.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" disabled={!valid || busy} onClick={() => void save()}>
            Salvar etapas
          </button>
        </div>
      }
    >
      <ol className="space-y-2">
        {list.map((item, index) => {
          const last = index === list.length - 1;
          return (
            <li key={item.key} className="card-muted space-y-2 p-3">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-charcoal/[0.08] text-[11px] font-bold text-charcoal/70">{index + 1}</span>
                <input
                  className="input-search min-w-0 flex-1 py-1.5"
                  value={item.name}
                  maxLength={60}
                  placeholder="Nome da etapa"
                  aria-label={`Nome da etapa ${index + 1}`}
                  onChange={(event) => patch(item.key, { name: event.target.value })}
                />
                <button type="button" className="btn-ghost !h-8 !w-8" aria-label="Subir" disabled={index === 0} onClick={() => move(index, -1)}>
                  <HiOutlineArrowUp className="h-4 w-4" />
                </button>
                <button type="button" className="btn-ghost !h-8 !w-8" aria-label="Descer" disabled={last} onClick={() => move(index, 1)}>
                  <HiOutlineArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className="btn-ghost !h-8 !w-8"
                  aria-label={`Remover ${item.name || "etapa"}`}
                  disabled={list.length <= 2}
                  onClick={() => setList((current) => current.filter((other) => other.key !== item.key))}
                >
                  <HiOutlineTrash className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pl-8 text-xs text-charcoal/70">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={item.clientTurn} onChange={(event) => patch(item.key, { clientTurn: event.target.checked })} />
                  Vez do cliente
                </label>
                {!last ? (
                  <label className="flex items-center gap-1.5" title="Etapa extra: só aparece nos vídeos em que você marcar">
                    <input type="checkbox" checked={item.optional} onChange={(event) => patch(item.key, { optional: event.target.checked })} />
                    Só em vídeos escolhidos
                  </label>
                ) : (
                  <span className="chip bg-sage/15 text-sage">Concluído</span>
                )}
                <label className="flex min-w-0 items-center gap-1.5">
                  Etapa do projeto
                  <select className="input-search w-auto max-w-[200px] py-1" value={item.phaseName} onChange={(event) => patch(item.key, { phaseName: event.target.value })}>
                    <option value="">{item.kind ? "Automática" : "Nenhuma"}</option>
                    {[...new Set([...phaseNames, ...(item.phaseName ? [item.phaseName] : [])])].map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        className="btn-secondary mt-3"
        disabled={list.length >= 20}
        onClick={() => setList((current) => [...current.slice(0, -1), toDraft({ name: "", clientTurn: false, phaseName: "", kind: "", optional: false }), ...current.slice(-1)])}
      >
        <HiOutlinePlus className="h-4 w-4" /> Adicionar etapa
      </button>
      <p className="mt-2 text-[11px] text-charcoal/50">
        Ao mover um cartão para uma etapa ligada a uma etapa do projeto, a demanda também muda de etapa no projeto. Etapas “só em vídeos escolhidos” são marcadas no cartão de cada vídeo.
      </p>
    </Modal>
  );
}
