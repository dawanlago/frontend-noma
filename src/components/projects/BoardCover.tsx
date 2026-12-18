import { useRef, useState } from "react";
import { HiOutlinePhoto, HiOutlineTrash } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { coverGradient } from "@/lib/boards";
import { apiError } from "@/lib/errors";
import { projectsApi } from "@/lib/projects";
import { uploadImage } from "@/lib/upload";

/** Capa do quadro: a imagem enviada ou um degradê próprio. */
export default function BoardCover({ id, cover, className = "" }: { id: string; cover?: string; className?: string }) {
  return (
    <span className={`block overflow-hidden bg-cover bg-center ${className}`} style={cover ? undefined : { backgroundImage: coverGradient(id) }} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {cover ? <img src={cover} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover" /> : null}
    </span>
  );
}

/** Trocar ou remover a capa do quadro. */
export function CoverDialog({ project, onClose, onSaved }: { project: { _id: string; name: string; cover?: string } | null; onClose: () => void; onSaved: (id: string, cover: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(getCover: () => Promise<string>) {
    if (!project) return;
    setBusy(true);
    setError("");
    try {
      const saved = await projectsApi.update(project._id, { cover: await getCover() });
      onSaved(project._id, saved.cover || "");
      onClose();
    } catch (err) {
      setError(apiError(err, err instanceof Error ? err.message : "Não foi possível salvar a capa."));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <Modal open={Boolean(project)} title="Capa do quadro" description={project?.name} onClose={onClose}>
      {project ? (
        <div className="space-y-4">
          <BoardCover id={project._id} cover={project.cover} className="h-40 w-full rounded-2xl" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" disabled={busy} onClick={() => input.current?.click()}>
              <HiOutlinePhoto className="h-4 w-4" /> {busy ? "Enviando…" : project.cover ? "Trocar imagem" : "Enviar imagem"}
            </button>
            {project.cover ? (
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => void save(async () => "")}>
                <HiOutlineTrash className="h-4 w-4" /> Remover capa
              </button>
            ) : null}
          </div>
          <p className="text-[12px] text-charcoal/55">PNG, JPG ou WEBP. Aparece na galeria, no cartão do CRM e em “Mudar de quadros”.</p>
          {error ? <p className="text-[13px] text-burgundy">{error}</p> : null}
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void save(() => uploadImage(file, "projetos", 1200));
            }}
          />
        </div>
      ) : null}
    </Modal>
  );
}
