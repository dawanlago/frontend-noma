import { api } from "@/lib/api";
import { resources } from "@/lib/resources";
import type { ToolDocument } from "@/types";
import type { ScriptData, ScriptImage } from "./model";

const base = resources.tools.scripts;

/** Vínculos do roteiro já com os nomes atuais (só na listagem). */
export interface ScriptLinks {
  client: { kind: "contact" | "company"; id: string; name: string } | null;
  /** Nome digitado (roteiros antigos ou sem cliente da base). */
  clientText: string;
  project: { id: string; name: string; clientName: string } | null;
  task: { id: string; title: string } | null;
  /** Link público ativo. */
  shareActive: boolean;
}

/** Resumo do roteiro para a galeria (só na listagem). */
export interface ScriptPreview {
  /** Primeira foto de referência (vazio = sem foto). */
  cover: string;
  format: string;
  scenes: number;
  seconds: number;
  opening: { n: number; description: string; audio: string }[];
}

export type ScriptListItem = Omit<ToolDocument<ScriptData>, "data" | "preview"> & { links?: ScriptLinks | null; preview?: ScriptPreview };

/** Link público do roteiro (/r/<token>). */
export interface ScriptShare {
  link: { token: string; isActive: boolean; hideNotes: boolean; createdAt: string; updatedAt: string } | null;
}

/** Roteiro como aparece no link público (sem vínculos internos). */
export interface PublicScriptScene {
  id: string;
  description: string;
  audio: string;
  duration: string;
  notes: string;
  images: ScriptImage[];
}

export interface PublicScriptResponse {
  unchanged: boolean;
  /** Última alteração salva do roteiro ("Atualizado há…"). */
  updatedAt: string;
  /** Versão do conteúdo (roteiro + opções do link), enviada de volta em `since`. */
  version: string;
  hideNotes?: boolean;
  script?: { title: string; client: string; format: string; notes: string; scenes: PublicScriptScene[] };
  brand?: { name: string; logo: string; color: string };
}

/** Pessoa da equipe com acesso ao roteiro. */
export type ScriptPerson = { userId: string; level: "view" | "edit" };

const sharePath = (id: string) => `/tools/script/documents/${id}/share`;

/** `resources.tools.scripts` com o tipo dos dados do roteiro. */
export const scriptsApi = {
  /** `briefingId` filtra os roteiros de um briefing. */
  list: (params?: { ownerId?: string; briefingId?: string }) => base.list(params) as unknown as Promise<ScriptListItem[]>,
  get: (id: string) => base.get(id) as Promise<ToolDocument<ScriptData>>,
  create: (payload: { title: string; data: ScriptData }) => base.create(payload) as Promise<ToolDocument<ScriptData>>,
  update: (id: string, payload: { title?: string; data?: ScriptData }) => base.update(id, payload) as Promise<ToolDocument<ScriptData>>,
  duplicate: (id: string) => base.duplicate(id) as Promise<ToolDocument<ScriptData>>,
  remove: base.remove,
  /** Define quem da equipe vê ou edita (substitui a lista). */
  setPeople: async (id: string, people: ScriptPerson[]) =>
    (await api.put<{ data: { sharedWith: ScriptPerson[] } }>(`/tools/script/documents/${id}/people`, { people })).data.data.sharedWith,
  share: {
    get: async (id: string) => (await api.get<{ data: ScriptShare }>(sharePath(id))).data.data,
    /** Cria, reativa ou (com `regenerate`) troca o link. */
    create: async (id: string, payload: { regenerate?: boolean; hideNotes?: boolean } = {}) =>
      (await api.post<{ data: ScriptShare }>(sharePath(id), payload)).data.data,
    setHideNotes: async (id: string, hideNotes: boolean) => (await api.patch<{ data: ScriptShare }>(sharePath(id), { hideNotes })).data.data,
    disable: async (id: string) => (await api.delete<{ data: ScriptShare }>(sharePath(id))).data.data,
  },
};

/**
 * Busca vários roteiros completos (exportação em massa) com poucas requisições ao mesmo tempo
 * e uma nova tentativa por roteiro. Um roteiro que falha não derruba os outros: volta em `failed`.
 */
export async function getScriptsForExport(ids: string[], { concurrency = 4 }: { concurrency?: number } = {}) {
  const loaded = new Map<string, ToolDocument<ScriptData>>();
  const failed: { id: string; error: unknown }[] = [];
  let cursor = 0;
  async function worker() {
    while (cursor < ids.length) {
      const id = ids[cursor++];
      try {
        loaded.set(id, await scriptsApi.get(id));
      } catch {
        try {
          await new Promise((resolve) => setTimeout(resolve, 400));
          loaded.set(id, await scriptsApi.get(id));
        } catch (error) {
          failed.push({ id, error });
        }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, ids.length) }, worker));
  return { loaded, failed };
}

/** Erro do link público com o status HTTP (404 = link desativado/inexistente, 429 = muitas consultas). */
export class PublicScriptError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/**
 * Roteiro aberto pelo link público (sem login). Usa `fetch` puro: a sessão de quem estiver logado
 * neste navegador não vai junto. `since` = última versão recebida (resposta curta se nada mudou).
 */
export async function fetchPublicScript(token: string, since?: string): Promise<PublicScriptResponse> {
  const query = since ? `?since=${encodeURIComponent(since)}` : "";
  const response = await fetch(`${api.defaults.baseURL}/public/scripts/${encodeURIComponent(token)}${query}`, {
    credentials: "omit",
    cache: "no-store",
  });
  const body = (await response.json().catch(() => null)) as { data?: PublicScriptResponse; error?: string } | null;
  if (!response.ok || !body?.data) throw new PublicScriptError(body?.error || "Não foi possível carregar o roteiro.", response.status);
  return body.data;
}

export function scriptLinkUrl(token: string) {
  return `${window.location.origin}/r/${token}`;
}
