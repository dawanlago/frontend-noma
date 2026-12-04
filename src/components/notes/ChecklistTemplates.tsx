import { useEffect, useRef, useState } from "react";
import { HiOutlineChevronDown, HiOutlinePencilSquare, HiOutlineTrash } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import type { ChecklistTemplate, NoteChecklistItem } from "@/types";

/*
 * Modelos de checklist do parecer: "Usar modelo" (carrega os itens), "Salvar como modelo"
 * (o checklist atual vira um modelo) e "Gerenciar modelos" (renomear, editar itens, excluir).
 */

let cache: Promise<ChecklistTemplate[]> | null = null;

/** Modelos da empresa (uma busca por visita; recarrega depois de salvar/excluir). */
export function loadChecklistTemplates(force = false) {
  if (!cache || force) cache = resources.notes.checklistTemplates.list().catch(() => {
    cache = null;
    return [] as ChecklistTemplate[];
  });
  return cache;
}

/** Modelo sugerido para um parecer novo: o do espaço, senão o padrão da área (Produção/Comercial). */
export function suggestedTemplate(templates: ChecklistTemplate[], spaceId: string, mode: "producao" | "comercial") {
  return (
    templates.find((template) => spaceId && template.spaceId === spaceId) ||
    templates.find((template) => template.isDefault && template.name.toLowerCase().includes(mode === "producao" ? "produção" : "comercial")) ||
    templates[0]
  );
}

interface Props {
  checklist: NoteChecklistItem[];
  spaceId: string;
  onApply: (items: NoteChecklistItem[]) => void;
}

export default function ChecklistTemplates({ checklist, spaceId, onApply }: Props) {
  const [templates, setTemplates] = useState<ChecklistTemplate[]>([]);
  const [open, setOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string; items: string } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void loadChecklistTemplates().then(setTemplates);
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const refresh = async () => setTemplates(await loadChecklistTemplates(true));

  async function apply(template: ChecklistTemplate) {
    setOpen(false);
    const fresh = template.items.map((text) => ({ text, done: false }));
    if (!checklist.length) {
      onApply(fresh);
      return;
    }
    const linked = checklist.filter((item) => item.taskId);
    const ok = await confirmDialog({
      title: `Usar "${template.name}"?`,
      message: linked.length
        ? "Os itens atuais são trocados pelos do modelo (os ligados a demandas continuam)."
        : "Os itens atuais são trocados pelos do modelo.",
      confirmLabel: "Usar modelo",
    });
    if (ok) onApply([...fresh, ...linked]);
  }

  async function saveAsTemplate() {
    setSaving(true);
    setError("");
    try {
      await resources.notes.checklistTemplates.create({ name: name.trim(), items: checklist.map((item) => item.text), spaceId: spaceId || undefined });
      await refresh();
      setSaveOpen(false);
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar o modelo."));
    } finally {
      setSaving(false);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    setError("");
    try {
      await resources.notes.checklistTemplates.update(editing.id, {
        name: editing.name.trim(),
        items: editing.items
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
      });
      setEditing(null);
      await refresh();
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar o modelo."));
    }
  }

  async function removeTemplate(template: ChecklistTemplate) {
    const ok = await confirmDialog({ title: `Excluir "${template.name}"?`, message: "Os pareceres que já usaram o modelo não mudam.", confirmLabel: "Excluir", danger: true });
    if (!ok) return;
    setError("");
    try {
      await resources.notes.checklistTemplates.remove(template._id);
      await refresh();
    } catch (err) {
      setError(apiError(err, "Não foi possível excluir o modelo."));
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative" ref={menuRef}>
          <button type="button" className="inline-flex items-center gap-1 rounded-full bg-charcoal/[0.06] px-3 py-1.5 text-[12px] font-semibold text-charcoal/75 transition hover:bg-charcoal/10" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            Usar modelo <HiOutlineChevronDown className="h-3.5 w-3.5" />
          </button>
          {open ? (
            <div className="absolute right-0 top-full z-30 mt-1 w-72 max-w-[80vw] rounded-xl border border-charcoal/10 bg-surface p-1 shadow-soft">
              {templates.length === 0 ? <p className="px-3 py-2 text-[12.5px] text-charcoal/45">Nenhum modelo ainda.</p> : null}
              {templates.map((template) => (
                <button key={template._id} type="button" onClick={() => void apply(template)} className="flex w-full flex-col items-start rounded-lg px-3 py-2 text-left hover:bg-charcoal/[0.05]">
                  <span className="w-full truncate text-[13px] font-medium text-charcoal">{template.name}</span>
                  <span className="text-[11.5px] text-charcoal/45">{template.items.length} itens</span>
                </button>
              ))}
              <button
                type="button"
                className="mt-1 w-full border-t border-charcoal/[0.07] px-3 py-2 text-left text-[12.5px] font-semibold text-tan hover:underline"
                onClick={() => {
                  setOpen(false);
                  setError("");
                  setManageOpen(true);
                }}
              >
                Gerenciar modelos
              </button>
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className="whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-semibold text-tan transition hover:bg-tan/10 disabled:opacity-50"
          disabled={!checklist.length}
          title={checklist.length ? undefined : "Adicione itens para salvar como modelo"}
          onClick={() => {
            setName("");
            setError("");
            setSaveOpen(true);
          }}
        >
          Salvar como modelo
        </button>
      </div>

      <Modal
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        title="Salvar como modelo"
        description={`Os ${checklist.length} itens do checklist viram um modelo para os próximos pareceres.`}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setSaveOpen(false)}>
              Cancelar
            </button>
            <button type="button" className="btn-primary" disabled={saving || !name.trim()} onClick={() => void saveAsTemplate()}>
              {saving ? "Salvando..." : "Salvar modelo"}
            </button>
          </>
        }
      >
        <label className="block">
          <span className="label-caps mb-1.5 block">Nome do modelo</span>
          <input className="input-search" autoFocus value={name} placeholder="Ex.: Revisão de vídeo" onChange={(event) => setName(event.target.value)} />
        </label>
        <ul className="mt-3 max-h-48 list-disc space-y-0.5 overflow-y-auto pl-5 text-[12.5px] text-charcoal/60">
          {checklist.map((item, index) => (
            <li key={`${item.text}-${index}`}>{item.text}</li>
          ))}
        </ul>
        {error ? <p className="mt-2 text-sm text-burgundy">{error}</p> : null}
      </Modal>

      <Modal
        open={manageOpen}
        onClose={() => {
          setManageOpen(false);
          setEditing(null);
        }}
        title="Modelos de checklist"
        description="Renomeie, edite os itens (um por linha) ou exclua. Só quem criou o modelo ou um administrador altera."
        footer={
          <button type="button" className="btn-secondary" onClick={() => setManageOpen(false)}>
            Fechar
          </button>
        }
      >
        <div className="space-y-2">
          {templates.length === 0 ? <p className="text-[13px] text-charcoal/45">Nenhum modelo.</p> : null}
          {templates.map((template) =>
            editing?.id === template._id ? (
              <div key={template._id} className="space-y-2 rounded-xl bg-charcoal/[0.04] p-3">
                <input className="input-search" value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} aria-label="Nome do modelo" />
                <textarea className="input-search min-h-[140px] resize-y" value={editing.items} onChange={(event) => setEditing({ ...editing, items: event.target.value })} aria-label="Itens do modelo" />
                <div className="flex justify-end gap-2">
                  <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>
                    Cancelar
                  </button>
                  <button type="button" className="btn-primary" disabled={!editing.name.trim() || !editing.items.trim()} onClick={() => void saveEdit()}>
                    Salvar
                  </button>
                </div>
              </div>
            ) : (
              <div key={template._id} className="flex items-center gap-2 rounded-xl bg-charcoal/[0.04] px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium text-charcoal">{template.name}</p>
                  <p className="text-[11.5px] text-charcoal/45">
                    {template.items.length} itens{template.isDefault ? " · padrão" : ""}
                  </p>
                </div>
                {template.canManage ? (
                  <>
                    <button
                      type="button"
                      className="rounded-md p-1.5 text-charcoal/45 transition hover:text-tan"
                      aria-label={`Editar ${template.name}`}
                      onClick={() => setEditing({ id: template._id, name: template.name, items: template.items.join("\n") })}
                    >
                      <HiOutlinePencilSquare className="h-4 w-4" />
                    </button>
                    <button type="button" className="rounded-md p-1.5 text-charcoal/45 transition hover:text-burgundy" aria-label={`Excluir ${template.name}`} onClick={() => void removeTemplate(template)}>
                      <HiOutlineTrash className="h-4 w-4" />
                    </button>
                  </>
                ) : null}
              </div>
            ),
          )}
          {error ? <p className="text-sm text-burgundy">{error}</p> : null}
        </div>
      </Modal>
    </>
  );
}
