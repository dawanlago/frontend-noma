import { api } from "@/lib/api";
import type { BoardData, BoardRef, Whiteboard, WhiteboardCard } from "./types";

export interface MentionTarget {
  type: BoardRef["type"];
  id: string;
  name: string;
}

export interface MentionName {
  name: string;
  /** "gone" = apagado; "hidden" = existe, mas a pessoa não tem acesso. */
  status: "ok" | "gone" | "hidden";
}

interface Saved {
  _id: string;
  name: string;
  team: boolean;
  rev: number;
  updatedAt: string;
}

export const whiteboards = {
  list: async () => (await api.get<{ data: WhiteboardCard[] }>("/whiteboards")).data.data,
  templates: async () => (await api.get<{ data: WhiteboardCard[] }>("/whiteboards", { params: { templates: "1" } })).data.data,
  get: async (id: string) => (await api.get<{ data: Whiteboard }>(`/whiteboards/${id}`)).data.data,
  ofNote: async (noteId: string) => (await api.get<{ data: Whiteboard | null }>(`/notes/${noteId}/whiteboard`)).data.data,
  create: async (payload: Partial<BoardData> & { name?: string; team?: boolean; noteId?: string; isTemplate?: boolean; texts?: boolean }) =>
    (await api.post<{ data: Whiteboard }>("/whiteboards", payload)).data.data,
  /** `null`: o mapa da nota ficou sem cartões e deixou de existir. */
  update: async (id: string, payload: Partial<BoardData> & { name?: string; team?: boolean; rev?: number }) => (await api.patch<{ data: Saved | null }>(`/whiteboards/${id}`, payload)).data.data,
  remove: async (id: string) => {
    await api.delete(`/whiteboards/${id}`);
  },
};

export const mentions = {
  search: async (q: string) => (await api.get<{ data: MentionTarget[] }>("/mentions/search", { params: { q } })).data.data,
  names: async (notes: string[], boards: string[]) => (await api.post<{ data: Record<string, MentionName> }>("/mentions/names", { notes, boards })).data.data,
};

export const mentionHref = (ref: BoardRef) => (ref.type === "note" ? `/anotacoes/${ref.id}` : `/quadros/${ref.id}`);
