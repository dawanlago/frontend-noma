import { api } from "./api";

/*
 * Base de dados operacional: "Ferramentas de uso" (/ferramentas) e "Banco de referências" (/referencias).
 * Mesmas regras do servidor (backend src/lib/baseLibrary.ts); aqui só o que a tela precisa.
 */

export type WorkToolStatus = "active" | "wishlist" | "cancelled";

export interface LinkItem {
  label: string;
  url: string;
}

export interface WorkTool {
  _id: string;
  name: string;
  /** Para que serve. */
  purpose?: string;
  category: string;
  url: string;
  account: string;
  plan: string;
  monthlyCost: number;
  renewalDate: string;
  userIds: string[];
  status: WorkToolStatus;
  notes: string;
  links: LinkItem[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkToolSummary {
  monthlyTotal: number;
  active: number;
  wishlist: number;
  cancelled: number;
}

export type WorkToolPayload = Omit<WorkTool, "_id" | "createdAt" | "updatedAt">;

export const WORK_TOOL_STATUS_LABELS: Record<WorkToolStatus, string> = { active: "Assinada", wishlist: "Não assinada", cancelled: "Cancelada" };

export type ReferenceType = "video" | "image" | "script" | "audio" | "site";
export type LinkProvider = "youtube" | "instagram" | "vimeo" | "drive" | "tiktok" | "other" | "";

export const REFERENCE_TYPES: { value: ReferenceType; label: string }[] = [
  { value: "video", label: "Vídeo" },
  { value: "image", label: "Imagem" },
  { value: "script", label: "Roteiro" },
  { value: "audio", label: "Áudio" },
  { value: "site", label: "Site" },
];

export const REFERENCE_TYPE_LABELS = Object.fromEntries(REFERENCE_TYPES.map((item) => [item.value, item.label])) as Record<ReferenceType, string>;

export const PROVIDER_LABELS: Record<Exclude<LinkProvider, "">, string> = {
  youtube: "YouTube",
  instagram: "Instagram",
  vimeo: "Vimeo",
  drive: "Google Drive",
  tiktok: "TikTok",
  other: "Link",
};

export interface Reference {
  _id: string;
  title: string;
  type: ReferenceType;
  url: string;
  provider: LinkProvider;
  thumbnail: string;
  image: string;
  tags: string[];
  clientId: string | null;
  projectId: string | null;
  clientName: string;
  projectName: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type ReferencePayload = Pick<Reference, "title" | "type" | "url" | "image" | "tags" | "clientId" | "projectId" | "notes">;

export const baseLibraryApi = {
  tools: {
    list: async () => (await api.get<{ data: WorkTool[]; summary: WorkToolSummary }>("/work-tools")).data,
    create: async (payload: WorkToolPayload) => (await api.post<{ data: WorkTool }>("/work-tools", payload)).data.data,
    update: async (id: string, payload: Partial<WorkToolPayload>) => (await api.patch<{ data: WorkTool }>(`/work-tools/${id}`, payload)).data.data,
    remove: async (id: string) => {
      await api.delete(`/work-tools/${id}`);
    },
  },
  references: {
    list: async () => (await api.get<{ data: Reference[] }>("/references")).data.data,
    create: async (payload: ReferencePayload) => (await api.post<{ data: Reference }>("/references", payload)).data.data,
    update: async (id: string, payload: Partial<ReferencePayload>) => (await api.patch<{ data: Reference }>(`/references/${id}`, payload)).data.data,
    remove: async (id: string) => {
      await api.delete(`/references/${id}`);
    },
  },
};

/** Custo mensal das ferramentas assinadas. */
export function monthlyTotal(tools: Pick<WorkTool, "status" | "monthlyCost">[]) {
  return Math.round(tools.reduce((sum, tool) => (tool.status === "active" ? sum + (tool.monthlyCost || 0) : sum), 0) * 100) / 100;
}

/** Dias até a renovação (negativo = já passou); null sem data. */
export function daysUntil(date: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const today = new Date();
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = date.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - start) / 86_400_000);
}

function toUrl(value: string): URL | null {
  const raw = value.trim();
  if (!raw) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/** Mesmo reconhecimento do servidor: serviço do link e miniatura (YouTube/Drive), para a prévia no formulário. */
export function detectLink(value: string): { provider: LinkProvider; thumbnail: string } {
  const parsed = toUrl(value);
  if (!parsed) return { provider: "", thumbnail: "" };
  const host = parsed.hostname.replace(/^www\.|^m\./, "").toLowerCase();
  if (host === "youtu.be" || host.endsWith("youtube.com")) {
    const id =
      host === "youtu.be"
        ? parsed.pathname.slice(1).split("/")[0]
        : parsed.searchParams.get("v") || parsed.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/)?.[1] || "";
    return { provider: "youtube", thumbnail: /^[\w-]{6,20}$/.test(id) ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : "" };
  }
  if (host === "instagram.com" || host === "instagr.am") return { provider: "instagram", thumbnail: "" };
  if (host === "vimeo.com" || host === "player.vimeo.com") return { provider: "vimeo", thumbnail: "" };
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) return { provider: "tiktok", thumbnail: "" };
  if (host === "drive.google.com" || host === "docs.google.com") {
    const id = parsed.pathname.match(/\/d\/([\w-]{10,})/)?.[1] || parsed.searchParams.get("id") || "";
    return {
      provider: "drive",
      thumbnail: /^[\w-]{10,}$/.test(id) && host === "drive.google.com" ? `https://drive.google.com/thumbnail?id=${id}&sz=w640` : "",
    };
  }
  return { provider: "other", thumbnail: "" };
}

/** Link pronto para abrir (aceita "site.com"). */
export function hrefOf(value: string): string {
  return toUrl(value)?.toString() || "";
}

/** Domínio curto para mostrar (ex.: "adobe.com"). */
export function hostOf(value: string): string {
  return toUrl(value)?.hostname.replace(/^www\./, "") || "";
}
