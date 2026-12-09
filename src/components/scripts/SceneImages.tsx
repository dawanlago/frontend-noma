import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import MuiModal from "@mui/material/Modal";
import {
  HiOutlineArrowLeft,
  HiOutlineArrowRight,
  HiOutlineArrowUpTray,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineLink,
  HiOutlinePhoto,
  HiOutlineTrash,
  HiOutlineXMark,
} from "react-icons/hi2";
import { apiError } from "@/lib/errors";
import { isImageUrl, MAX_SCENE_IMAGES, sceneId, type ScriptImage } from "@/lib/scripts/model";
import { MAX_UPLOAD_BYTES, uploadImage } from "@/lib/upload";

interface SceneImagesProps {
  sceneLabel: string;
  images: ScriptImage[];
  /** Sempre por função: os envios terminam depois e não podem perder o que mudou no meio. */
  onChange: (update: (images: ScriptImage[]) => ScriptImage[]) => void;
}

interface Pending {
  id: string;
  name: string;
}

/** Confere se o link abre como imagem antes de salvar. */
function probeImage(url: string) {
  return new Promise<boolean>((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => resolve(false), 12_000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(true);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    img.src = url;
  });
}

function move<T>(list: T[], from: number, to: number) {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * Fotos de referência de uma cena: envia do computador, cola (Ctrl+V) ou por link;
 * miniaturas com legenda, reordenar (arrastar ou setas), remover e ver em tela cheia.
 */
export default function SceneImages({ sceneLabel, images, onChange }: SceneImagesProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [error, setError] = useState("");
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState("");
  const [checkingLink, setCheckingLink] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);

  const room = MAX_SCENE_IMAGES - images.length - pending.length;
  const full = room <= 0;

  async function addFiles(files: File[]) {
    setError("");
    const valid = files.filter((file) => file.type.startsWith("image/"));
    if (!valid.length) {
      if (files.length) setError("Escolha imagens (PNG, JPG, WEBP ou GIF).");
      return;
    }
    const tooBig = valid.filter((file) => file.size > MAX_UPLOAD_BYTES);
    const accepted = valid.filter((file) => file.size <= MAX_UPLOAD_BYTES).slice(0, Math.max(0, room));
    const problems: string[] = [];
    if (tooBig.length) problems.push(`${tooBig.length === 1 ? "Uma imagem passa" : `${tooBig.length} imagens passam`} de 10 MB.`);
    if (valid.length - tooBig.length > accepted.length) problems.push(`Cada cena aceita até ${MAX_SCENE_IMAGES} fotos.`);
    const jobs = accepted.map((file) => ({ id: sceneId(), name: file.name || "imagem colada", file }));
    setPending((current) => [...current, ...jobs.map(({ id, name }) => ({ id, name }))]);
    await Promise.all(
      jobs.map(async (job) => {
        try {
          const url = await uploadImage(job.file, "roteiros", 1920, 0.85);
          onChange((current) => (current.length >= MAX_SCENE_IMAGES ? current : [...current, { id: job.id, url, caption: "" }]));
        } catch (err) {
          problems.push(apiError(err, "Não foi possível enviar a imagem."));
        } finally {
          setPending((current) => current.filter((item) => item.id !== job.id));
        }
      }),
    );
    if (problems.length) setError(Array.from(new Set(problems)).join(" "));
  }

  async function addLink(raw: string) {
    const url = raw.trim();
    setError("");
    if (!isImageUrl(url)) {
      setError("Cole um link que comece com https://.");
      return false;
    }
    if (full) {
      setError(`Cada cena aceita até ${MAX_SCENE_IMAGES} fotos.`);
      return false;
    }
    setCheckingLink(true);
    const ok = await probeImage(url);
    setCheckingLink(false);
    if (!ok) {
      setError("Esse link não abriu como imagem. Use o link direto da foto (clique com o botão direito → “Copiar endereço da imagem”).");
      return false;
    }
    onChange((current) => (current.length >= MAX_SCENE_IMAGES ? current : [...current, { id: sceneId(), url, caption: "" }]));
    return true;
  }

  function handlePaste(event: ClipboardEvent<HTMLDivElement>) {
    const files = Array.from(event.clipboardData.files).filter((file) => file.type.startsWith("image/"));
    if (files.length) {
      event.preventDefault();
      void addFiles(files);
      return;
    }
    // Link colado direto na área (não nos campos de texto).
    const target = event.target as HTMLElement;
    if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;
    const text = event.clipboardData.getData("text").trim();
    if (text && isImageUrl(text)) {
      event.preventDefault();
      void addLink(text);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    setDropActive(false);
    if (dragIndex !== null) return;
    event.preventDefault();
    const files = Array.from(event.dataTransfer.files);
    if (files.length) {
      void addFiles(files);
      return;
    }
    const uri = event.dataTransfer.getData("text/uri-list") || event.dataTransfer.getData("text/plain");
    if (uri && isImageUrl(uri.split("\n")[0])) void addLink(uri.split("\n")[0]);
  }

  const setCaption = (id: string, caption: string) => onChange((current) => current.map((item) => (item.id === id ? { ...item, caption } : item)));
  const remove = (id: string) => onChange((current) => current.filter((item) => item.id !== id));
  const reorder = (from: number, to: number) => onChange((current) => move(current, from, to));

  return (
    <div
      className={`mt-3 rounded-xl border border-dashed p-3 outline-none transition ${
        dropActive ? "border-tan bg-tan/[0.06]" : "border-charcoal/15"
      } focus-visible:border-tan`}
      tabIndex={0}
      aria-label={`Fotos de referência da ${sceneLabel}. Cole uma imagem com Ctrl+V ou arraste para cá.`}
      onPaste={handlePaste}
      onDragOver={(event) => {
        if (dragIndex !== null) return;
        event.preventDefault();
        setDropActive(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropActive(false);
      }}
      onDrop={handleDrop}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="label-caps flex items-center gap-1.5 text-charcoal/55">
          <HiOutlinePhoto className="h-4 w-4" />
          Fotos de referência
          <span className="font-normal normal-case tracking-normal text-charcoal/40">
            {images.length}/{MAX_SCENE_IMAGES}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" className="btn-secondary !h-8 gap-1.5 whitespace-nowrap !px-3 !text-xs" disabled={full} onClick={() => fileRef.current?.click()}>
            <HiOutlineArrowUpTray className="h-4 w-4" />
            Enviar fotos
          </button>
          <button
            type="button"
            className="btn-ghost !h-8 !w-auto gap-1.5 whitespace-nowrap !px-3 text-xs font-semibold"
            disabled={full}
            aria-expanded={linkOpen}
            onClick={() => {
              setLinkOpen((open) => !open);
              setError("");
            }}
          >
            <HiOutlineLink className="h-4 w-4" />
            Por link
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(event) => {
            const files = Array.from(event.target.files || []);
            event.target.value = "";
            void addFiles(files);
          }}
        />
      </div>

      {linkOpen ? (
        <form
          className="mt-2 flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void addLink(link).then((ok) => {
              if (ok) {
                setLink("");
                setLinkOpen(false);
              }
            });
          }}
        >
          <input
            className="input-search min-w-0 flex-1"
            type="url"
            inputMode="url"
            value={link}
            placeholder="https://… (link direto da imagem)"
            aria-label="Link da imagem"
            autoFocus
            onChange={(event) => setLink(event.target.value)}
          />
          <button type="submit" className="btn-primary !h-10 justify-center" disabled={checkingLink || !link.trim()}>
            {checkingLink ? "Conferindo…" : "Adicionar"}
          </button>
        </form>
      ) : null}

      {images.length || pending.length ? (
        <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {images.map((image, index) => (
            <li
              key={image.id}
              className={`group overflow-hidden rounded-lg border bg-beige transition ${
                dragIndex === index ? "border-tan opacity-50" : "border-charcoal/10"
              }`}
              draggable
              onDragStart={(event) => {
                setDragIndex(index);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/x-noma-scene-image", image.id);
              }}
              onDragOver={(event) => {
                if (dragIndex === null) return;
                event.preventDefault();
                if (dragIndex !== index) {
                  reorder(dragIndex, index);
                  setDragIndex(index);
                }
              }}
              onDrop={(event) => {
                if (dragIndex !== null) event.preventDefault();
                setDragIndex(null);
              }}
              onDragEnd={() => setDragIndex(null)}
            >
              <div className="relative">
                <button
                  type="button"
                  className="relative block aspect-video w-full cursor-zoom-in overflow-hidden bg-charcoal/[0.04]"
                  aria-label={`Ampliar foto ${index + 1}${image.caption ? `: ${image.caption}` : ""}`}
                  onClick={() => setViewer(index)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image.url} alt={image.caption || `Referência ${index + 1}`} loading="lazy" draggable={false} className="h-full w-full object-cover" />
                </button>
                <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-md bg-surface/90 px-1.5 text-[11px] font-semibold tabular-nums text-charcoal">
                  {index + 1}
                </span>
                <div className="absolute bottom-1.5 right-1.5 flex items-center gap-0.5 rounded-full border border-charcoal/10 bg-surface/90 p-0.5">
                  <button
                    type="button"
                    className="btn-ghost !h-7 !w-7 disabled:opacity-30"
                    aria-label="Mover foto para a esquerda"
                    disabled={index === 0}
                    onClick={() => reorder(index, index - 1)}
                  >
                    <HiOutlineArrowLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    className="btn-ghost !h-7 !w-7 disabled:opacity-30"
                    aria-label="Mover foto para a direita"
                    disabled={index === images.length - 1}
                    onClick={() => reorder(index, index + 1)}
                  >
                    <HiOutlineArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" className="btn-ghost !h-7 !w-7 !text-burgundy" aria-label="Remover foto" onClick={() => remove(image.id)}>
                    <HiOutlineTrash className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <input
                className="block w-full border-t border-charcoal/[0.08] bg-surface px-2.5 py-2 text-xs text-charcoal outline-none placeholder:text-charcoal/40 focus:bg-beige"
                value={image.caption}
                maxLength={200}
                placeholder="Legenda (opcional)"
                aria-label={`Legenda da foto ${index + 1}`}
                onChange={(event) => setCaption(image.id, event.target.value)}
              />
            </li>
          ))}
          {pending.map((item) => (
            <li key={item.id} className="overflow-hidden rounded-lg border border-charcoal/10">
              <div className="skeleton flex aspect-video w-full items-center justify-center !rounded-none">
                <span className="text-xs font-semibold text-charcoal/55">Enviando…</span>
              </div>
              <p className="truncate px-2 py-2 text-xs text-charcoal/45">{item.name}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs leading-5 text-charcoal/45">
          Envie do computador, arraste para cá ou clique nesta área e cole (Ctrl+V / ⌘V) uma imagem ou o link dela. Até {MAX_SCENE_IMAGES} fotos de 10 MB.
        </p>
      )}
      {error ? (
        <p className="mt-2 text-xs text-burgundy" role="alert">
          {error}
        </p>
      ) : null}

      <Lightbox images={images} index={viewer} onIndex={setViewer} sceneLabel={sceneLabel} />
    </div>
  );
}

export function Lightbox({
  images,
  index,
  onIndex,
  sceneLabel,
}: {
  images: ScriptImage[];
  index: number | null;
  onIndex: (index: number | null) => void;
  sceneLabel: string;
}) {
  const open = index !== null && index < images.length;
  const go = useCallback(
    (step: number) => {
      if (index === null || !images.length) return;
      onIndex((index + step + images.length) % images.length);
    },
    [index, images.length, onIndex],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, go]);

  // Foto removida enquanto aberta: fecha.
  useEffect(() => {
    if (index !== null && index >= images.length) onIndex(images.length ? images.length - 1 : null);
  }, [index, images.length, onIndex]);

  if (!open || index === null) return null;
  const image = images[index];

  return (
    <MuiModal open onClose={() => onIndex(null)} aria-label={`${sceneLabel} — foto ${index + 1} de ${images.length}`}>
      <div className="fixed inset-0 flex flex-col bg-canvas/95 outline-none" onClick={() => onIndex(null)}>
        <div className="flex items-center justify-between gap-3 px-4 py-3" onClick={(event) => event.stopPropagation()}>
          <p className="truncate text-sm font-semibold text-charcoal">
            {sceneLabel} · <span className="tabular-nums text-charcoal/60">{index + 1}/{images.length}</span>
          </p>
          <div className="flex items-center gap-1">
            <a href={image.url} target="_blank" rel="noreferrer" className="btn-ghost !h-9 !w-auto whitespace-nowrap !px-3 text-xs font-semibold">
              Abrir original
            </a>
            <button type="button" className="btn-ghost !h-9 !w-9 !p-0" aria-label="Fechar" onClick={() => onIndex(null)}>
              <HiOutlineXMark className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-2 sm:px-16">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image.url}
            alt={image.caption || `Referência ${index + 1}`}
            className="max-h-full max-w-full rounded-lg object-contain shadow-lift"
            onClick={(event) => event.stopPropagation()}
          />
          {images.length > 1 ? (
            <>
              <button
                type="button"
                className="absolute left-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-charcoal/10 bg-surface/90 text-charcoal hover:bg-surface sm:left-4"
                aria-label="Foto anterior"
                onClick={(event) => {
                  event.stopPropagation();
                  go(-1);
                }}
              >
                <HiOutlineChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-charcoal/10 bg-surface/90 text-charcoal hover:bg-surface sm:right-4"
                aria-label="Próxima foto"
                onClick={(event) => {
                  event.stopPropagation();
                  go(1);
                }}
              >
                <HiOutlineChevronRight className="h-5 w-5" />
              </button>
            </>
          ) : null}
        </div>
        {image.caption.trim() ? (
          <p className="px-4 pb-5 text-center text-sm text-charcoal/80" onClick={(event) => event.stopPropagation()}>
            {image.caption}
          </p>
        ) : null}
      </div>
    </MuiModal>
  );
}
