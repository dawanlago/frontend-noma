import { useRef, useState } from "react";
import {
  HiOutlineArrowUpTray,
  HiOutlineDocument,
  HiOutlineDocumentText,
  HiOutlineLink,
  HiOutlinePencil,
  HiOutlinePhoto,
  HiOutlineTrash,
} from "react-icons/hi2";
import {
  SiGoogledocs,
  SiGoogledrive,
  SiGooglesheets,
  SiGoogleslides,
} from "react-icons/si";
import { confirmDialog } from "@/components/ui/DialogHost";
import { apiError } from "@/lib/errors";
import { formatBytes, openFileUrl } from "@/lib/files";
import type { FileEntryPayload } from "@/lib/tasks";
import { MAX_UPLOAD_BYTES, uploadToCloudinary } from "@/lib/upload";
import type { FileEntry } from "@/types";
import { formatDateOnly } from "@/utils/format";

/** Tipo de link conhecido (ícone e rótulo). */
export function linkKind(url: string) {
  if (/docs\.google\.com\/presentation\//i.test(url))
    return {
      label: "Google Apresentações",
      Icon: SiGoogleslides,
      color: "text-gold",
    };
  if (/docs\.google\.com\/document\//i.test(url))
    return {
      label: "Google Docs",
      Icon: SiGoogledocs,
      color: "text-tan",
    };
  if (/docs\.google\.com\/spreadsheets\//i.test(url))
    return {
      label: "Google Planilhas",
      Icon: SiGooglesheets,
      color: "text-sage",
    };
  if (/drive\.google\.com\//i.test(url))
    return {
      label: "Google Drive",
      Icon: SiGoogledrive,
      color: "text-sage",
    };
  let host = "Link";
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    /* texto livre */
  }
  return { label: host, Icon: HiOutlineLink, color: "text-tan" };
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function fileVisual(file: FileEntry) {
  if (file.kind === "link") return linkKind(file.url);
  const name = file.name.toLowerCase();
  if (file.mime === "application/pdf" || name.endsWith(".pdf"))
    return {
      label: "PDF",
      Icon: HiOutlineDocumentText,
      color: "text-burgundy",
    };
  if (
    (file.mime || "").startsWith("image/") ||
    /\.(png|jpe?g|webp|gif|svg)$/.test(name)
  )
    return { label: "Imagem", Icon: HiOutlinePhoto, color: "text-sage" };
  return {
    label: (name.split(".").pop() || "arquivo").toUpperCase(),
    Icon: HiOutlineDocument,
    color: "text-charcoal/60",
  };
}

export interface FilesApi {
  add: (payload: FileEntryPayload) => Promise<FileEntry[]>;
  rename: (fileId: string, name: string) => Promise<FileEntry[]>;
  remove: (fileId: string) => Promise<FileEntry[]>;
}

/**
 * "Arquivos" de um projeto ou demanda: enviar arquivos (PDF e outros, até 10 MB), adicionar
 * links (Google Apresentações, Docs, Drive...), abrir, renomear e excluir. Salva na hora.
 */
export default function FilesPanel({
  files: initial,
  api,
  onChange,
  title = "Arquivos",
  className = "panel-glass p-5",
}: {
  files: FileEntry[];
  api: FilesApi;
  onChange?: (files: FileEntry[]) => void;
  title?: string;
  className?: string;
}) {
  const [files, setFiles] = useState<FileEntry[]>(initial);
  const [source, setSource] = useState(initial);
  const [progress, setProgress] = useState<{
    name: string;
    fraction: number;
  } | null>(null);
  const [linking, setLinking] = useState(false);
  const [link, setLink] = useState({ url: "", name: "" });
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  // Lista nova vinda de fora (ex.: recarregou o projeto).
  if (initial !== source) {
    setSource(initial);
    setFiles(initial);
  }

  function apply(next: FileEntry[]) {
    setFiles(next);
    onChange?.(next);
  }

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    setError("");
    try {
      for (const file of Array.from(list)) {
        if (file.size > MAX_UPLOAD_BYTES)
          throw new Error(`"${file.name}" passa de 10 MB.`);
        setProgress({ name: file.name, fraction: 0 });
        const asset = await uploadToCloudinary(file, "arquivos", {
          fileName: file.name,
          onProgress: (fraction) => setProgress({ name: file.name, fraction }),
        });
        apply(
          await api.add({
            kind: "file",
            name: file.name,
            url: asset.url,
            mime: file.type || "application/octet-stream",
            size: file.size,
          }),
        );
      }
    } catch (err) {
      setError(
        err instanceof Error && !("response" in err)
          ? err.message
          : apiError(err, "Não foi possível enviar o arquivo."),
      );
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  }

  async function addLink(event: React.FormEvent) {
    event.preventDefault();
    const url = link.url.trim();
    if (!url) return;
    setError("");
    try {
      apply(
        await api.add({
          kind: "link",
          url: /^https?:\/\//i.test(url) ? url : `https://${url}`,
          name: link.name.trim() || undefined,
        }),
      );
      setLink({ url: "", name: "" });
      setLinking(false);
    } catch (err) {
      setError(apiError(err, "Não foi possível adicionar o link."));
    }
  }

  async function rename() {
    if (!editing) return;
    const file = files.find((item) => item._id === editing.id);
    const name = editing.name.trim();
    setEditing(null);
    if (!file || !name || name === file.name) return;
    setFiles((current) =>
      current.map((item) => (item._id === file._id ? { ...item, name } : item)),
    );
    try {
      apply(await api.rename(file._id, name));
    } catch (err) {
      setFiles(files);
      setError(apiError(err, "Não foi possível renomear."));
    }
  }

  async function remove(file: FileEntry) {
    const ok = await confirmDialog({
      title: `Excluir "${file.name}"?`,
      message:
        file.kind === "file"
          ? "O arquivo será apagado."
          : "O link sai da lista.",
      confirmLabel: "Excluir",
      danger: true,
    });
    if (!ok) return;
    try {
      apply(await api.remove(file._id));
    } catch (err) {
      setError(apiError(err, "Não foi possível excluir."));
    }
  }

  const preview = link.url.trim()
    ? linkKind(
        /^https?:\/\//i.test(link.url.trim())
          ? link.url.trim()
          : `https://${link.url.trim()}`,
      )
    : null;

  return (
    <section className={className} aria-label={title}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="label-caps">
          {title}
          {files.length ? (
            <span className="ml-1.5 normal-case tracking-normal text-charcoal/45">
              ({files.length})
            </span>
          ) : null}
        </p>
      </div>

      {files.length ? (
        <ul className="space-y-1.5">
          {files.map((file) => {
            const visual = fileVisual(file);
            const meta =
              file.kind === "link"
                ? [
                    file.name !== visual.label
                      ? visual.label
                      : hostOf(file.url),
                    file.createdAt
                      ? formatDateOnly(file.createdAt.slice(0, 10))
                      : "",
                    file.uploadedByName,
                  ]
                : [
                    file.size ? formatBytes(file.size) : "",
                    file.createdAt
                      ? formatDateOnly(file.createdAt.slice(0, 10))
                      : "",
                    file.uploadedByName,
                  ];
            return (
              <li
                key={file._id}
                className="group card-muted flex items-center gap-2.5 px-3 py-2.5"
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface ${visual.color}`}
                  aria-hidden
                >
                  <visual.Icon className="h-4 w-4" />
                </span>
                {editing?.id === file._id ? (
                  <input
                    ref={(element) => {
                      if (element && document.activeElement !== element) {
                        element.focus();
                        element.select();
                      }
                    }}
                    className="input-search !py-1 min-w-0 flex-1 text-sm"
                    aria-label="Renomear arquivo"
                    value={editing.name}
                    maxLength={200}
                    onChange={(event) =>
                      setEditing({ id: file._id, name: event.target.value })
                    }
                    onBlur={() => void rename()}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void rename();
                      }
                      if (event.key === "Escape") setEditing(null);
                    }}
                  />
                ) : (
                  <div className="min-w-0 flex-1">
                    {file.url ? (
                      <button
                        type="button"
                        className="block w-full truncate text-left text-[13px] font-medium text-charcoal hover:text-tan hover:underline"
                        title={`Abrir ${file.name}`}
                        onClick={() => void openFileUrl(file.url)}
                      >
                        {file.name}
                      </button>
                    ) : (
                      <span className="block truncate text-[13px] font-medium text-charcoal">
                        {file.name}
                      </span>
                    )}
                    <span className="block truncate text-[11px] text-charcoal/45">
                      {meta.filter(Boolean).join(" · ")}
                    </span>
                  </div>
                )}
                {editing?.id !== file._id ? (
                  <div className="flex shrink-0 items-center opacity-100 transition sm:opacity-0 sm:focus-within:opacity-100 sm:group-hover:opacity-100 [@media(hover:none)]:opacity-100">
                    <button
                      type="button"
                      className="btn-ghost !h-7 !w-7"
                      aria-label={`Renomear ${file.name}`}
                      onClick={() =>
                        setEditing({ id: file._id, name: file.name })
                      }
                    >
                      <HiOutlinePencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className="btn-ghost !h-7 !w-7 hover:text-burgundy"
                      aria-label={`Excluir ${file.name}`}
                      onClick={() => void remove(file)}
                    >
                      <HiOutlineTrash className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-[13px] text-charcoal/45">
          Nenhum arquivo ainda. Envie PDFs e outros arquivos (até 10 MB) ou
          adicione links do Google Apresentações, Docs e Drive.
        </p>
      )}

      {progress ? (
        <div className="mt-3" role="status">
          <p className="truncate text-[12px] text-charcoal/60">
            Enviando {progress.name}…
          </p>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-charcoal/[0.08]">
            <div
              className="h-full rounded-full bg-tan transition-all"
              style={{ width: `${Math.round(progress.fraction * 100)}%` }}
            />
          </div>
        </div>
      ) : null}

      {linking ? (
        <form
          onSubmit={addLink}
          className="mt-3 space-y-2 rounded-xl border border-charcoal/[0.08] p-3"
        >
          <input
            className="input-search"
            placeholder="Cole o link (Google Apresentações, Docs, Drive…)"
            aria-label="Link"
            value={link.url}
            autoFocus
            onChange={(event) =>
              setLink((current) => ({ ...current, url: event.target.value }))
            }
          />
          {preview ? (
            <p
              className={`flex items-center gap-1.5 text-[12px] font-semibold ${preview.color}`}
            >
              <preview.Icon className="h-3.5 w-3.5" /> {preview.label}
            </p>
          ) : null}
          <input
            className="input-search"
            placeholder={
              preview
                ? `Nome (opcional · padrão: ${preview.label})`
                : "Nome (opcional)"
            }
            aria-label="Nome do link"
            maxLength={200}
            value={link.name}
            onChange={(event) =>
              setLink((current) => ({ ...current, name: event.target.value }))
            }
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn-secondary !rounded-full !px-4"
              onClick={() => setLinking(false)}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-primary !rounded-full !px-4"
              disabled={!link.url.trim()}
            >
              Adicionar
            </button>
          </div>
        </form>
      ) : null}

      <input
        ref={input}
        type="file"
        multiple
        className="hidden"
        aria-label="Escolher arquivos"
        onChange={(event) => void upload(event.target.files)}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-secondary !rounded-full !px-3 text-[13px]"
          onClick={() => input.current?.click()}
          disabled={Boolean(progress)}
        >
          <HiOutlineArrowUpTray className="h-4 w-4" />{" "}
          {progress ? "Enviando…" : "Enviar arquivo"}
        </button>
        {!linking ? (
          <button
            type="button"
            className="btn-secondary !rounded-full !px-3 text-[13px]"
            onClick={() => setLinking(true)}
          >
            <HiOutlineLink className="h-4 w-4" /> Adicionar link
          </button>
        ) : null}
      </div>
      {error ? <p className="mt-2 text-xs text-burgundy">{error}</p> : null}
    </section>
  );
}
