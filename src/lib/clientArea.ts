import type { CSSProperties } from "react";
import { api } from "@/lib/api";
import { accentOf } from "@/theme/appearance";
import { detectLink } from "@/lib/baseLibrary";

/* Área do cliente: tipos, chamadas (link público e gestão interna) e utilitários do player. */

export type ScriptStatus = "aguardando" | "alteracao" | "elaboracao" | "aprovado";
export type ChangePart = "geral" | "gancho" | "desenvolvimento" | "prova" | "chamada";
export type RecordingStatus = "agendada" | "remarcada" | "confirmada" | "remarcacao_pedida" | "realizada";
export type RecordingDisplayStatus = RecordingStatus | "aguardando_roteiros";
export type DeliveryStatus = "revisar" | "ajuste" | "aprovado";
export type VideoTurn = "cliente" | "noma" | "concluido";
export type AttentionKind = "script" | "recording" | "delivery" | "meeting" | "approval";
export type ApprovalState = "aguardando" | "aprovado" | "ajustes";
export type ApprovalKind = "material" | "imagem";
export type SendKind = "roteiro" | "video" | "material" | "imagem";
export type StageKind = "roteiro" | "gravacao" | "edicao" | "revisao" | "entregue";

export const APPROVAL_STATE_LABELS: Record<ApprovalState, string> = { aguardando: "Aguardando cliente", aprovado: "Aprovado", ajustes: "Ajustes pedidos" };
export const approvalTone = (state: ApprovalState): Tone => (state === "aguardando" ? "attention" : state === "aprovado" ? "done" : "alert");
export const SEND_KIND_LABELS: Record<SendKind, string> = { roteiro: "Roteiro", video: "Vídeo / entrega", material: "Material / arquivo", imagem: "Imagem" };

export const SCRIPT_STATUS_LABELS: Record<ScriptStatus, string> = {
  aguardando: "Aguardando você",
  alteracao: "Alteração pedida",
  elaboracao: "Em elaboração",
  aprovado: "Aprovado",
};
export const CHANGE_PARTS: { value: ChangePart; label: string }[] = [
  { value: "geral", label: "Geral" },
  { value: "gancho", label: "Gancho" },
  { value: "desenvolvimento", label: "Desenvolvimento" },
  { value: "prova", label: "Prova" },
  { value: "chamada", label: "Chamada final" },
];
export const RECORDING_STATUS_LABELS: Record<RecordingDisplayStatus, string> = {
  agendada: "Agendada",
  remarcada: "Remarcada",
  confirmada: "Confirmada",
  remarcacao_pedida: "Remarcação pedida",
  realizada: "Realizada",
  aguardando_roteiros: "Aguardando roteiros",
};
export const DELIVERY_STATUS_LABELS: Record<DeliveryStatus, string> = { revisar: "Revisar", ajuste: "Em ajuste", aprovado: "Aprovado" };
export const TURN_LABELS: Record<VideoTurn, string> = { cliente: "Sua vez", noma: "Com a Noma", concluido: "Concluído" };

/** Tom do selo de status (classes de token, sem cores fixas). */
export type Tone = "attention" | "progress" | "done" | "muted" | "alert";
export const TONE_CLASS: Record<Tone, string> = {
  attention: "bg-tan/15 text-tan",
  progress: "bg-charcoal/[0.08] text-charcoal/75",
  done: "bg-sage/15 text-sage",
  muted: "bg-charcoal/[0.05] text-charcoal/55",
  alert: "bg-burgundy/15 text-burgundy",
};
export const scriptTone = (status: ScriptStatus): Tone =>
  status === "aguardando" ? "attention" : status === "aprovado" ? "done" : status === "alteracao" ? "alert" : "progress";
export const recordingTone = (status: RecordingDisplayStatus): Tone =>
  status === "confirmada" || status === "realizada" ? "done" : status === "remarcacao_pedida" || status === "aguardando_roteiros" ? "alert" : "attention";
export const deliveryTone = (status: DeliveryStatus): Tone => (status === "revisar" ? "attention" : status === "aprovado" ? "done" : "progress");
export const turnTone = (turn: VideoTurn): Tone => (turn === "cliente" ? "attention" : turn === "concluido" ? "done" : "progress");

export interface AttentionItem {
  kind: AttentionKind;
  id: string;
  title: string;
  subtitle: string;
  action: string;
}

export interface AreaScript {
  id: string;
  code: string;
  title: string;
  status: ScriptStatus;
  taskId: string | null;
  videoTitle: string;
  hasContent: boolean;
  canApprove: boolean;
  canRequestChange: boolean;
  requests: { id: string; part: ChangePart; text: string; from: "client" | "team"; authorName: string; at: string }[];
  approvedAt: string | null;
  updatedAt: string | null;
  scriptId?: string | null;
  sections?: { id: string; title: string; text: string }[];
}

export interface AreaRecording {
  id: string;
  title: string;
  date: string;
  time: string;
  location: string;
  status: RecordingStatus;
  displayStatus: RecordingDisplayStatus;
  canConfirm: boolean;
  /** Falta a equipe enviar roteiro deste dia. */
  scriptsMissing?: boolean;
  canReschedule: boolean;
  pendingScripts: { id: string; code: string; title: string }[];
  videos: { id: string; title: string }[];
  scripts: { id: string; code: string; title: string; status: ScriptStatus }[];
  history: { status: RecordingStatus; note: string; at: string; by: "client" | "team" }[];
  rescheduleRequest: { date: string; time: string; reason: string; at: string } | null;
  teamReply: string;
  taskIds?: string[];
  scriptIds?: string[];
}

export interface AreaDelivery {
  id: string;
  taskId: string | null;
  title: string;
  version: number;
  videoUrl: string;
  downloadUrl: string;
  hasDownload: boolean;
  status: DeliveryStatus;
  /** Já existe versão mais nova deste vídeo. */
  superseded: boolean;
  canComment: boolean;
  canRequestChanges: boolean;
  canApprove: boolean;
  comments: { id: string; seconds: number; text: string; at: string }[];
  decidedAt: string | null;
  createdAt: string | null;
}

export interface AreaMeeting {
  id: string;
  title: string;
  date: string;
  summary: string;
  decisions: { id: string; text: string; status: "alinhado" | "conversar" }[];
  tasks: { id: string; text: string; owner: "clinica" | "noma"; kind: "manual" | "aprovar_roteiros"; dueDate: string; done: boolean; canToggle: boolean }[];
  pendingForClient: number;
  published: boolean;
  publishedAt: string | null;
  acknowledgedAt: string | null;
  noteId?: string | null;
}

/** Etapa da área (configurável). Campos internos só na gestão. */
export interface AreaStage {
  id: string;
  name: string;
  clientTurn: boolean;
  phaseName?: string;
  kind?: StageKind | "";
  optional?: boolean;
}

export interface AreaApproval {
  id: string;
  taskId: string | null;
  videoTitle: string;
  kind: ApprovalKind;
  title: string;
  note: string;
  url: string;
  status: ApprovalState;
  clientComment: string;
  canDecide: boolean;
  sentByName: string;
  decidedAt: string | null;
  createdAt: string | null;
}

export interface AreaVideo {
  id: string;
  title: string;
  dueDate: string;
  /** Posição na lista de etapas do vídeo (0..stepCount-1). */
  step: number;
  stepCount: number;
  stepLabel: string;
  stageId: string;
  stages: { id: string; name: string }[];
  done: boolean;
  approval: ApprovalState | null;
  turn: VideoTurn;
  next: string;
  scriptId: string | null;
  recordingId: string | null;
  deliveryId: string | null;
  videoUrl: string;
  doneAt: string | null;
  phaseName?: string;
  projectId?: string | null;
  deliveryType?: string;
  autoStageId?: string;
  manual?: boolean;
  stageIds?: string[];
  scriptStatus?: ScriptStatus | null;
  deliveryStatus?: DeliveryStatus | null;
}

export interface AreaMaterial {
  id: string;
  title: string;
  description: string;
  status: "pending" | "received";
  files: { id: string; name: string; url: string; at: string }[];
  sentAt: string | null;
  receivedAt: string | null;
}

export interface AreaPlan {
  name: string;
  videosPerMonth: number;
  validity: string;
  deliveryDeadline: string;
  extraInfo: string;
}

/** Aparência do portal escolhida para cada cliente. */
export interface PortalLook {
  theme: "escuro" | "claro";
  /** Chave de theme/appearance ou "custom" (com a cor em `custom`). */
  accent: string;
  custom: string;
  logo: "auto" | "original" | "branca" | "preta" | "propria" | "nenhuma";
  logoUrl: string;
  logoPosition: "esquerda" | "centro" | "direita";
  menu: "topo" | "lateral";
  coverSize: "grande" | "compacta" | "sem";
}

export interface AreaSnapshot {
  area: {
    id: string;
    name: string;
    sigla: string;
    /** Imagem do topo do portal ("" = fundo padrão). */
    cover: string;
    startDate: string;
    deliveryDate: string;
    look: PortalLook;
    plan: AreaPlan;
    teamContacts: { id: string; role: string; name: string; phone: string; email: string }[];
    materials: AreaMaterial[];
  };
  attention: AttentionItem[];
  counts: { total: number; roteiros: number; gravacoes: number; reunioes: number; entregas: number };
  home: {
    nextRecording: AreaRecording | null;
    month: {
      key: string;
      total: number;
      delivered: number;
      byStage: { id: string; name: string; count: number }[];
      videos: { id: string; step: number; stepCount: number; done: boolean }[];
    };
    lastMeeting: { id: string; title: string; date: string; pending: number } | null;
  };
  stages: AreaStage[];
  videos: AreaVideo[];
  approvals: AreaApproval[];
  scripts: AreaScript[];
  recordings: AreaRecording[];
  deliveries: AreaDelivery[];
  meetings: AreaMeeting[];
  activities: { id: string; text: string; at: string }[];
  messages: { id: string; from: "client" | "team"; text: string; authorName: string; at: string; readAt?: string | null }[];
  /** Respostas da equipe que o cliente ainda não abriu. */
  unreadReplies?: number;
}

export interface PublicAreaData extends AreaSnapshot {
  brand: { name: string; logo: string };
}

export interface PublicScriptContent {
  id: string;
  code: string;
  title: string;
  status: ScriptStatus;
  sections: { id: string; title: string; text: string }[];
  content: {
    title: string;
    format: string;
    scenes: { id: string; description: string; audio: string; duration: string; images: { id: string; url: string; caption: string }[] }[];
  } | null;
}

export class PortalError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/* ------------------------------ Link público ------------------------------ */

async function call<T>(token: string, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(`${api.defaults.baseURL}/public/client-area/${encodeURIComponent(token)}${path}`, {
    method: init.method || "GET",
    credentials: "omit",
    cache: "no-store",
    headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const body = (await response.json().catch(() => null)) as { data?: T; error?: string } | null;
  if (!response.ok || !body?.data) throw new PortalError(body?.error || "Não foi possível concluir. Tente de novo.", response.status);
  return body.data;
}

export const portalApi = {
  load: (token: string) => call<PublicAreaData>(token, ""),
  script: (token: string, id: string) => call<PublicScriptContent>(token, `/scripts/${id}`),
  approveScript: (token: string, id: string) => call(token, `/scripts/${id}/approve`, { method: "POST", body: {} }),
  requestScriptChange: (token: string, id: string, part: ChangePart, text: string) => call(token, `/scripts/${id}/changes`, { method: "POST", body: { part, text } }),
  confirmRecording: (token: string, id: string) => call(token, `/recordings/${id}/confirm`, { method: "POST", body: {} }),
  reschedule: (token: string, id: string, body: { date: string; time: string; reason: string }) => call(token, `/recordings/${id}/reschedule`, { method: "POST", body }),
  ackMeeting: (token: string, id: string) => call(token, `/meetings/${id}/ack`, { method: "POST", body: {} }),
  toggleMeetingTask: (token: string, id: string, taskId: string, done: boolean) => call(token, `/meetings/${id}/tasks/${taskId}`, { method: "POST", body: { done } }),
  addComment: (token: string, id: string, seconds: number, text: string) => call(token, `/deliveries/${id}/comments`, { method: "POST", body: { seconds, text } }),
  deleteComment: (token: string, id: string, commentId: string) => call(token, `/deliveries/${id}/comments/${commentId}`, { method: "DELETE" }),
  requestChanges: (token: string, id: string) => call(token, `/deliveries/${id}/request-changes`, { method: "POST", body: {} }),
  approveDelivery: (token: string, id: string) => call(token, `/deliveries/${id}/approve`, { method: "POST", body: {} }),
  approveItem: (token: string, id: string) => call(token, `/approvals/${id}/approve`, { method: "POST", body: {} }),
  requestItemChanges: (token: string, id: string, text: string) => call(token, `/approvals/${id}/changes`, { method: "POST", body: { text } }),
  addMaterialFile: (token: string, id: string, name: string, url: string) => call(token, `/materials/${id}/files`, { method: "POST", body: { name, url } }),
  readMessages: (token: string) => call(token, "/messages/read", { method: "POST" }),
  sendMessage: (token: string, text: string) => call(token, "/messages", { method: "POST", body: { text } }),
  /** Envia o arquivo direto ao Cloudinary com a assinatura do link (pasta "arquivos"). */
  upload: async (token: string, file: File): Promise<string> => {
    if (file.size > 10 * 1024 * 1024) throw new Error("O arquivo precisa ter até 10 MB. Para arquivos maiores, cole um link (Drive, Dropbox...).");
    const sign = await call<{ cloudName: string; apiKey: string; timestamp: number; folder: string; signature: string }>(token, "/uploads/sign", { method: "POST", body: {} });
    const body = new FormData();
    body.append("file", file, file.name);
    body.append("api_key", sign.apiKey);
    body.append("timestamp", String(sign.timestamp));
    body.append("folder", sign.folder);
    body.append("signature", sign.signature);
    const kind = file.type.startsWith("image/") ? "image" : "raw";
    const response = await fetch(`https://api.cloudinary.com/v1_1/${sign.cloudName}/${kind}/upload`, { method: "POST", body });
    const json = (await response.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } };
    if (!response.ok || !json.secure_url) throw new Error(json.error?.message || "Não foi possível enviar o arquivo.");
    return json.secure_url;
  },
};

/* ------------------------------ Gestão interna ------------------------------ */

export interface AreaListItem {
  id: string;
  name: string;
  cover: string;
  sigla: string;
  token: string;
  isActive: boolean;
  contact: { id: string; name: string } | null;
  company: { id: string; name: string } | null;
  attention: number;
  videos: number;
  unreadMessages: number;
  pendingRequests: number;
  lastVisitAt: string | null;
}

export interface AreaDetail extends AreaSnapshot {
  brand: { name: string; logo: string };
  settings: {
    token: string;
    isActive: boolean;
    contact: { id: string; name: string; phone: string; email: string } | null;
    company: { id: string; name: string } | null;
    projectIds: string[];
    hiddenTaskIds: string[];
    internalNotes: string;
    lastVisitAt: string | null;
    whatsappReady: boolean;
    /** E-mails do cliente que recebem "itens para aprovar", e o último envio. */
    notifyEmails: string[];
    notifiedAt: string | null;
    emailReady: boolean;
  };
  options: {
    projects: { id: string; name: string; clientName: string; status: string; suggested: boolean }[];
    usedProjects: { id: string; name: string }[];
    phaseNames: string[];
    stagePresets: { key: string; name: string; stages: Omit<AreaStage, "id">[] }[];
    tasks: { id: string; title: string; projectName: string; done: boolean; scriptId: string | null }[];
    scripts: { id: string; title: string; linked: boolean }[];
    notes: { id: string; title: string; content: string; createdAt: string }[];
  };
}

const data = <T,>(promise: Promise<{ data: { data: T } }>) => promise.then((response) => response.data.data);

export const areaAdminApi = {
  list: () => data<AreaListItem[]>(api.get("/client-areas")),
  create: (body: { name?: string; sigla?: string; contactId?: string; companyId?: string }) => data<{ id: string }>(api.post("/client-areas", body)),
  get: (id: string) => data<AreaDetail>(api.get(`/client-areas/${id}`)),
  update: (id: string, body: Record<string, unknown>) => data(api.patch(`/client-areas/${id}`, body)),
  remove: (id: string) => data(api.delete(`/client-areas/${id}`)),
  regenerate: (id: string) => data<{ token: string }>(api.post(`/client-areas/${id}/token`)),
  save: (id: string, kind: "scripts" | "recordings" | "deliveries" | "meetings", itemId: string | null, body: Record<string, unknown>) =>
    data(itemId ? api.patch(`/client-areas/${id}/${kind}/${itemId}`, body) : api.post(`/client-areas/${id}/${kind}`, body)),
  removeItem: (id: string, kind: "scripts" | "recordings" | "deliveries" | "meetings", itemId: string) => data(api.delete(`/client-areas/${id}/${kind}/${itemId}`)),
  receiveMaterial: (id: string, materialId: string, received: boolean) => data(api.post(`/client-areas/${id}/materials/${materialId}/receive`, { received })),
  reply: (id: string, text: string, whatsapp: boolean) => data<{ viaWhatsApp: boolean; whatsappError: string }>(api.post(`/client-areas/${id}/messages`, { text, whatsapp })),
  markRead: (id: string) => data(api.post(`/client-areas/${id}/messages/read`)),
  updateVideo: (id: string, taskId: string, body: { stageId?: string; stageIds?: string[] }) => data(api.patch(`/client-areas/${id}/videos/${taskId}`, body)),
  sendForApproval: (id: string, taskId: string, body: Record<string, unknown>) => data<{ id: string; tab: string }>(api.post(`/client-areas/${id}/videos/${taskId}/send`, body)),
  /** E-mail para o cliente com os itens que esperam aprovação (`ids` = só estes). */
  notify: (id: string, body: { emails: string[]; ids?: string[]; message?: string }) => data<{ sent: number; failed: string[]; items: number }>(api.post(`/client-areas/${id}/notify`, body)),
  /** O arquivo do Drive abre para quem não está logado? */
  checkVideo: (url: string) => data<{ access: "ok" | "private" | "missing" | "unknown" }>(api.post("/client-areas/video-check", { url })),
  removeApproval: (id: string, approvalId: string) => data(api.delete(`/client-areas/${id}/approvals/${approvalId}`)),
};

export function portalUrl(token: string) {
  return `${typeof window !== "undefined" ? window.location.origin : ""}/cliente/${token}`;
}

/* ------------------------------ Datas e player ------------------------------ */

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export function dayMonth(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return { day: "", month: "", weekday: "" };
  return { day: String(d), month: MONTHS[m - 1], weekday: WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] };
}

export function shortDate(date: string) {
  const { day, month } = dayMonth(date);
  return day ? `${day} ${month}` : "";
}

export function shortDateTime(iso: string | null | undefined) {
  if (!iso) return "";
  const value = new Date(iso);
  return `${value.getDate()} ${MONTHS[value.getMonth()]}`;
}

export function formatTimecode(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

/** Miniatura do vídeo, quando o serviço oferece uma (YouTube, Drive e Cloudinary). */
export function videoThumb(url: string): string {
  const value = url.trim();
  if (/^https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\//.test(value)) return value.replace("/video/upload/", "/video/upload/so_1,w_640/").replace(/\.\w+(\?.*)?$/, ".jpg");
  return detectLink(value).thumbnail;
}

/** Só a versão mais nova de cada vídeo; as anteriores ficam em `older` (da mais nova para a mais antiga). */
export function latestVersions(deliveries: AreaDelivery[]): { current: AreaDelivery; older: AreaDelivery[] }[] {
  const groups = new Map<string, AreaDelivery[]>();
  deliveries.forEach((item) => {
    const key = item.taskId || `titulo:${item.title.trim().toLowerCase()}`;
    groups.set(key, [...(groups.get(key) || []), item]);
  });
  return [...groups.values()].map((list) => {
    const [current, ...older] = [...list].sort((a, b) => b.version - a.version);
    return { current, older };
  });
}

/** "1:15" / "75" / "1:02:05" → segundos (null se inválido). */
export function parseTimecode(value: string): number | null {
  const text = value.trim();
  if (!text) return null;
  if (!/^\d+(:\d{1,2}){0,2}$/.test(text)) return null;
  return text.split(":").reduce((total, part) => total * 60 + Number(part), 0);
}

export type VideoSource = { kind: "file"; src: string } | { kind: "embed"; src: string; provider: string } | { kind: "link"; src: string };

const VIDEO_FILE = /\.(mp4|webm|mov|m4v)$/i;

/** Link do vídeo → player: arquivo direto (<video>), embed (YouTube, Vimeo, Drive, Loom) ou só link. */
export function videoSource(url: string): VideoSource {
  const value = url.trim();
  const link: VideoSource = { kind: "link", src: value };
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return link;
  }
  if (!/^https?:$/.test(parsed.protocol)) return link;
  const host = parsed.hostname.toLowerCase().replace(/^(www|m)\./, "");
  const { pathname: path, searchParams: query } = parsed;

  if (host === "youtu.be" || /(^|\.)youtube(-nocookie)?\.com$/.test(host)) {
    const id = host === "youtu.be" ? path.split("/")[1] : query.get("v") || path.match(/^\/(?:shorts|embed|live|v)\/([^/]+)/)?.[1] || "";
    return /^[\w-]{6,20}$/.test(id) ? { kind: "embed", provider: "YouTube", src: `https://www.youtube.com/embed/${id}?enablejsapi=1&rel=0&playsinline=1` } : link;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const match = path.match(/\/(\d{5,})(?:\/(\w+))?/);
    const hash = query.get("h") || match?.[2] || "";
    return match ? { kind: "embed", provider: "Vimeo", src: `https://player.vimeo.com/video/${match[1]}${/^\w+$/.test(hash) ? `?h=${hash}` : ""}` } : link;
  }
  if (host === "drive.google.com" || host === "docs.google.com" || host === "drive.usercontent.google.com") {
    const folder = path.match(/\/folders\/([\w-]{10,})/)?.[1];
    if (folder) return { kind: "embed", provider: "Google Drive", src: `https://drive.google.com/embeddedfolderview?id=${folder}#grid` };
    const id = path.match(/^\/file\/(?:u\/\d+\/)?d\/([\w-]{10,})/)?.[1] || (/^\/(open|uc|download)/.test(path) ? query.get("id") : "") || "";
    const key = query.get("resourcekey") || "";
    return /^[\w-]{10,}$/.test(id) ? { kind: "embed", provider: "Google Drive", src: `https://drive.google.com/file/d/${id}/preview${/^[\w-]+$/.test(key) ? `?resourcekey=${key}` : ""}` } : link;
  }
  if (host === "loom.com") {
    const id = path.match(/^\/(?:share|embed)\/(\w+)/)?.[1];
    return id ? { kind: "embed", provider: "Loom", src: `https://www.loom.com/embed/${id}` } : link;
  }
  if (host === "dropbox.com") {
    // O link de compartilhar abre uma página; com raw=1 vem o arquivo.
    if (!VIDEO_FILE.test(path)) return link;
    parsed.searchParams.delete("dl");
    parsed.searchParams.set("raw", "1");
    return { kind: "file", src: parsed.toString() };
  }
  if (host === "res.cloudinary.com" && /\/video\/upload\//.test(path)) return { kind: "file", src: value.replace(/\.(mov|m4v)(\?|#|$)/i, ".mp4$2") };
  return VIDEO_FILE.test(path) ? { kind: "file", src: value } : link;
}

/** Variáveis do tema do portal, para a prévia dentro da gestão (mesmos valores de styles/globals.css). */
export function portalVars(look: PortalLook): CSSProperties {
  const accent = accentOf(look.accent, look.custom);
  const light = look.theme === "claro";
  return {
    "--c-tan": light ? accent.light : accent.dark,
    "--c-on-accent": light ? "0 0% 100%" : "24 30% 8%",
    "--c-ink": light ? "24 18% 9%" : "36 33% 95%",
    "--c-surface": light ? "0 0% 100%" : "24 8% 18%",
    "--c-canvas": light ? "36 25% 98%" : "20 12% 8%",
  } as CSSProperties;
}
