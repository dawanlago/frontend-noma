import { useEffect, useRef, useState } from "react";
import OpenInNewRounded from "@mui/icons-material/OpenInNewRounded";
import EntityPicker, { type PickerItem } from "@/components/base/EntityPicker";
import Field from "@/components/tools/Field";
import { confirmDialog } from "@/components/ui/DialogHost";
import Modal from "@/components/ui/Modal";
import {
  baseLibraryApi,
  detectLink,
  hrefOf,
  PROVIDER_LABELS,
  REFERENCE_TYPES,
  type Reference,
  type ReferencePayload,
} from "@/lib/baseLibrary";
import { apiError } from "@/lib/errors";
import { uploadImage } from "@/lib/upload";
import ReferenceThumb from "./ReferenceThumb";
import TagsInput from "./TagsInput";

interface ReferenceFormProps {
  open: boolean;
  reference: Reference | null;
  clients: PickerItem[];
  projects: (PickerItem & { companyId?: string })[];
  tagSuggestions: string[];
  onClose: () => void;
  onSaved: (reference: Reference) => void;
  onDeleted: (id: string) => void;
}

function emptyDraft(): ReferencePayload {
  return { title: "", type: "video", url: "", image: "", tags: [], clientId: null, projectId: null, notes: "" };
}

/** Cadastro/edição de uma referência criativa (link com miniatura automática ou imagem enviada). */
export default function ReferenceForm({ open, reference, clients, projects, tagSuggestions, onClose, onSaved, onDeleted }: ReferenceFormProps) {
  const [form, setForm] = useState<ReferencePayload>(emptyDraft);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setForm(
      reference
        ? {
            title: reference.title,
            type: reference.type,
            url: reference.url,
            image: reference.image,
            tags: reference.tags || [],
            clientId: reference.clientId || null,
            projectId: reference.projectId || null,
            notes: reference.notes,
          }
        : emptyDraft(),
    );
    setError("");
  }, [open, reference]);

  const set = <K extends keyof ReferencePayload>(key: K, value: ReferencePayload[K]) => setForm((current) => ({ ...current, [key]: value }));
  const link = detectLink(form.url);
  const preview = form.image || link.thumbnail;

  async function handleImage(file?: File) {
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      set("image", await uploadImage(file, "arquivos", 1400, 0.85));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível enviar a imagem.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleSave() {
    if (!form.title.trim()) {
      setError("Informe o título da referência.");
      return;
    }
    if (!form.url.trim() && !form.image && form.type !== "script") {
      setError("Informe um link ou envie uma imagem.");
      return;
    }
    setIsSaving(true);
    setError("");
    try {
      const saved = reference ? await baseLibraryApi.references.update(reference._id, form) : await baseLibraryApi.references.create(form);
      onSaved(saved);
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar a referência."));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!reference) return;
    const ok = await confirmDialog({ title: `Excluir "${reference.title}"?`, message: "A referência sai do banco de referências.", confirmLabel: "Excluir", danger: true });
    if (!ok) return;
    setIsSaving(true);
    try {
      await baseLibraryApi.references.remove(reference._id);
      onDeleted(reference._id);
    } catch (err) {
      setError(apiError(err, "Não foi possível excluir a referência."));
    } finally {
      setIsSaving(false);
    }
  }

  // Projeto escolhido: preenche o cliente do projeto quando ele ainda está vazio.
  function pickProject(projectId: string) {
    const project = projects.find((item) => item.id === projectId);
    setForm((current) => ({
      ...current,
      projectId: projectId || null,
      clientId: current.clientId || (project?.companyId && clients.some((item) => item.id === project.companyId) ? project.companyId : null),
    }));
  }

  return (
    <Modal
      variant="drawer"
      open={open}
      onClose={onClose}
      size="lg"
      title={reference ? "Editar referência" : "Nova referência"}
      footer={
        <>
          {reference ? (
            <button type="button" className="btn-secondary mr-auto hover:!text-burgundy" onClick={() => void handleDelete()} disabled={isSaving}>
              Excluir
            </button>
          ) : null}
          <button type="button" className="btn-secondary" onClick={onClose} disabled={isSaving}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" onClick={() => void handleSave()} disabled={isSaving || uploading}>
            {isSaving ? "Salvando..." : "Salvar referência"}
          </button>
        </>
      }
    >
      <form
        className="grid gap-4 pt-1 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSave();
        }}
      >
        <Field label="Título *" full>
          <input className="input-search" value={form.title} autoFocus placeholder="Ex.: Reels com luz natural" onChange={(e) => set("title", e.target.value)} />
        </Field>
        <Field label="Tipo" full group>
          <div className="flex flex-wrap gap-1.5">
            {REFERENCE_TYPES.map((item) => (
              <button key={item.value} type="button" className="pill" aria-pressed={form.type === item.value} onClick={() => set("type", item.value)}>
                {item.label}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Link" full hint="YouTube, Instagram, Vimeo, TikTok, Google Drive ou qualquer site. Do YouTube a miniatura vem sozinha.">
          <div className="flex gap-2">
            <input className="input-search min-w-0 flex-1" value={form.url} placeholder="https://" inputMode="url" onChange={(e) => set("url", e.target.value)} />
            {hrefOf(form.url) ? (
              <a href={hrefOf(form.url)} target="_blank" rel="noopener noreferrer" className="btn-secondary h-10 w-10 shrink-0 px-0" aria-label="Abrir link">
                <OpenInNewRounded sx={{ fontSize: 18 }} />
              </a>
            ) : null}
          </div>
          {link.provider ? <span className="mt-1 block text-xs font-semibold text-tan">{PROVIDER_LABELS[link.provider]}</span> : null}
        </Field>
        <Field label="Imagem" full group>
          <div className="flex items-center gap-4">
            <ReferenceThumb src={preview} type={form.type} className="aspect-video w-40 shrink-0 rounded-xl border border-charcoal/10" iconSize={28} />
            <div className="text-sm">
              <button type="button" className="font-semibold text-tan hover:underline" disabled={uploading} onClick={() => fileRef.current?.click()}>
                {uploading ? "Enviando..." : form.image ? "Trocar imagem" : "Enviar imagem"}
              </button>
              {form.image ? (
                <button type="button" className="ml-3 font-semibold text-burgundy hover:underline" onClick={() => set("image", "")}>
                  Remover
                </button>
              ) : null}
              <p className="mt-1 text-xs text-charcoal/50">{form.image ? "A imagem enviada aparece no lugar da miniatura do link." : "Print, frame ou moodboard (até 10 MB)."}</p>
            </div>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => void handleImage(event.target.files?.[0])} />
          </div>
        </Field>
        <Field label="Etiquetas" full group>
          <TagsInput value={form.tags} onChange={(tags) => set("tags", tags)} suggestions={tagSuggestions} />
        </Field>
        <Field label="Cliente" group>
          <EntityPicker items={clients} value={form.clientId || ""} onChange={(id) => set("clientId", id || null)} placeholder="Buscar cliente" square />
        </Field>
        <Field label="Projeto" group>
          <EntityPicker items={projects} value={form.projectId || ""} onChange={pickProject} placeholder="Buscar projeto" showAvatar={false} />
        </Field>
        <Field label="Observações" full>
          <textarea
            className="input-search min-h-[100px] resize-y"
            value={form.notes}
            placeholder={form.type === "script" ? "Cole o roteiro ou o trecho de referência" : "O que chamou atenção: ritmo, luz, enquadramento..."}
            onChange={(e) => set("notes", e.target.value)}
          />
        </Field>
        {error ? <p className="text-sm font-medium text-burgundy sm:col-span-2">{error}</p> : null}
        <button type="submit" className="hidden" aria-hidden />
      </form>
    </Modal>
  );
}
