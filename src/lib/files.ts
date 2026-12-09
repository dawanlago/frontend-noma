import { api } from "@/lib/api";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import { MAX_UPLOAD_BYTES, uploadToCloudinary } from "@/lib/upload";
import type { StoredFile } from "@/types";

export const MAX_FILE_BYTES = MAX_UPLOAD_BYTES;

/** Envia o arquivo ao Cloudinary e registra no sistema. */
export async function uploadFile(file: File, meta: Partial<StoredFile>, onProgress?: (fraction: number) => void): Promise<StoredFile> {
  const asset = await uploadToCloudinary(file, "arquivos", { fileName: file.name, onProgress });
  return resources.files.register({
    ...meta,
    name: file.name,
    mimeType: file.type || "application/octet-stream",
    size: file.size,
    url: asset.url,
    publicId: asset.publicId,
    resourceType: asset.resourceType,
  });
}

/** Arquivo guardado no Cloudinary (precisa de link assinado para abrir). */
export function isCloudinaryUrl(url?: string) {
  return /^https:\/\/res\.cloudinary\.com\/[^/]+\/(raw|image|video)\/upload\//i.test(url || "");
}

/** Link assinado e temporário para abrir um arquivo do Cloudinary (GET /files/open-url). */
export async function signedFileUrl(url: string, download = false) {
  const { data } = await api.get<{ data: { url: string } }>("/files/open-url", { params: { url, ...(download ? { download: "1" } : {}) } });
  return data.data.url;
}

/**
 * Abre o arquivo numa nova aba. Arquivos do Cloudinary abrem por link assinado: a entrega
 * direta de PDF dá "HTTP ERROR 401" quando a conta bloqueia PDF/ZIP. A aba é aberta já no
 * clique (antes de buscar o link) para o navegador não bloquear como pop-up.
 */
export async function openFileUrl(url: string) {
  if (!url) return;
  if (!isCloudinaryUrl(url)) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  const tab = window.open("", "_blank");
  if (tab) {
    tab.opener = null;
    tab.document.title = "Abrindo arquivo…";
    tab.document.body.innerHTML = '<p style="font:14px system-ui;padding:24px">Abrindo arquivo…</p>';
  }
  try {
    const signed = await signedFileUrl(url);
    if (tab) tab.location.href = signed;
    else window.location.href = signed;
  } catch (err) {
    tab?.close();
    window.alert(apiError(err, "Não foi possível abrir o arquivo."));
  }
}

/** Abre o arquivo (PDF e imagens abrem no navegador; outros formatos baixam). */
export function openStoredFile(file: StoredFile) {
  void openFileUrl(file.url);
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}
