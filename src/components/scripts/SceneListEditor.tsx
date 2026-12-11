import { HiOutlineArrowDown, HiOutlineArrowUp, HiOutlineTrash } from "react-icons/hi2";
import Field from "@/components/tools/Field";
import { newScene, type ScriptData, type ScriptImage, type ScriptScene } from "@/lib/scripts/model";
import SceneImages from "./SceneImages";

export function Area({ value, onChange, placeholder, rows = 3 }: { value: string; onChange: (value: string) => void; placeholder?: string; rows?: number }) {
  return (
    <textarea className="input-search resize-y" rows={rows} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
  );
}

interface SceneListEditorProps {
  scenes: ScriptScene[];
  setData: (updater: (current: ScriptData) => ScriptData) => void;
  /** Grade de 2 colunas a partir de `sm` (editor completo) ou só em telas largas (visualização rápida). */
  compact?: boolean;
}

/** Cenas do roteiro (ação, fala, duração, observações e fotos): editor completo e visualização rápida. */
export default function SceneListEditor({ scenes, setData, compact }: SceneListEditorProps) {
  const update = setData;
  const setScene = (sceneId: string, value: Partial<ScriptScene>) =>
    update((current) => ({ ...current, scenes: current.scenes.map((scene) => (scene.id === sceneId ? { ...scene, ...value } : scene)) }));
  const updateImages = (sceneId: string, change: (images: ScriptImage[]) => ScriptImage[]) =>
    update((current) => ({
      ...current,
      scenes: current.scenes.map((scene) => (scene.id === sceneId ? { ...scene, images: change(scene.images) } : scene)),
    }));
  const moveScene = (index: number, to: number) =>
    update((current) => {
      if (to < 0 || to >= current.scenes.length) return current;
      const next = current.scenes.slice();
      const [item] = next.splice(index, 1);
      next.splice(to, 0, item);
      return { ...current, scenes: next };
    });

  return (
    <>
      <ol className="space-y-4">
        {scenes.map((scene, index) => (
          <li key={scene.id} className="rounded-xl border border-charcoal/10 p-3 sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-tan">Cena {index + 1}</span>
              <div className="flex items-center gap-1">
                <button type="button" className="btn-ghost !h-8 !w-8" aria-label="Subir cena" disabled={index === 0} onClick={() => moveScene(index, index - 1)}>
                  <HiOutlineArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className="btn-ghost !h-8 !w-8"
                  aria-label="Descer cena"
                  disabled={index === scenes.length - 1}
                  onClick={() => moveScene(index, index + 1)}
                >
                  <HiOutlineArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className="btn-ghost !h-8 !w-8 text-burgundy"
                  aria-label="Remover cena"
                  onClick={() => update((current) => ({ ...current, scenes: current.scenes.filter((item) => item.id !== scene.id) }))}
                >
                  <HiOutlineTrash className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className={`grid gap-3 ${compact ? "md:grid-cols-2" : "sm:grid-cols-2"}`}>
              <Field label="Descrição / ação">
                <Area value={scene.description} onChange={(description) => setScene(scene.id, { description })} placeholder="O que aparece em quadro" />
              </Field>
              <Field label="Áudio / fala">
                <Area value={scene.audio} onChange={(audio) => setScene(scene.id, { audio })} placeholder="Locução, fala ou trilha" />
              </Field>
              <Field label="Duração">
                <input
                  className="input-search"
                  value={scene.duration}
                  placeholder="Ex.: 15s ou 0:15"
                  onChange={(e) => setScene(scene.id, { duration: e.target.value })}
                />
              </Field>
              <Field label="Observações">
                <input className="input-search" value={scene.notes} placeholder="Enquadramento, objeto de cena…" onChange={(e) => setScene(scene.id, { notes: e.target.value })} />
              </Field>
            </div>
            <SceneImages sceneLabel={`Cena ${index + 1}`} images={scene.images} onChange={(change) => updateImages(scene.id, change)} />
          </li>
        ))}
      </ol>
      <button type="button" className="btn-secondary mt-4" onClick={() => update((current) => ({ ...current, scenes: [...current.scenes, newScene()] }))}>
        + Adicionar cena
      </button>
    </>
  );
}
