/*
 * Etiquetas personalizáveis das demandas (projetos). São da empresa: nome + cor de uma paleta
 * fixa (tons que funcionam nos temas claro e escuro). A lista fica em cache no módulo e é
 * compartilhada por todos os componentes da página (useTaskLabels).
 */
import { useEffect, useState } from "react";
import { api } from "./api";

export type TaskLabelColor = "tan" | "sage" | "burgundy" | "gold" | "sky" | "plum" | "slate" | "coral";

export interface TaskLabel {
  _id: string;
  name: string;
  color: TaskLabelColor;
  createdBy?: string;
}

/** Paleta: `dot` é a cor cheia; o chip usa a mesma cor com transparência (legível nos dois temas). */
export const TASK_LABEL_PALETTE: { value: TaskLabelColor; label: string; hex: string }[] = [
  { value: "tan", label: "Caramelo", hex: "#B08660" },
  { value: "sage", label: "Sálvia", hex: "#6F9A76" },
  { value: "burgundy", label: "Vinho", hex: "#B04A58" },
  { value: "gold", label: "Dourado", hex: "#C9A227" },
  { value: "sky", label: "Azul", hex: "#4F94C4" },
  { value: "plum", label: "Ameixa", hex: "#8E6BB0" },
  { value: "slate", label: "Grafite", hex: "#7A8699" },
  { value: "coral", label: "Coral", hex: "#E07A5F" },
];

export function labelHex(color: string) {
  return TASK_LABEL_PALETTE.find((item) => item.value === color)?.hex || TASK_LABEL_PALETTE[0].hex;
}

export const taskLabelsApi = {
  list: async () => (await api.get<{ data: TaskLabel[] }>("/task-labels")).data.data,
  create: async (payload: { name: string; color: TaskLabelColor }) => (await api.post<{ data: TaskLabel }>("/task-labels", payload)).data.data,
  update: async (id: string, payload: Partial<{ name: string; color: TaskLabelColor }>) =>
    (await api.patch<{ data: TaskLabel }>(`/task-labels/${id}`, payload)).data.data,
  remove: async (id: string) => {
    await api.delete(`/task-labels/${id}`);
  },
};

/* ---------- Cache compartilhado ---------- */

let cache: TaskLabel[] | null = null;
let loading: Promise<TaskLabel[]> | null = null;
const listeners = new Set<(labels: TaskLabel[]) => void>();

function publish(next: TaskLabel[]) {
  cache = [...next].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  listeners.forEach((listener) => listener(cache!));
}

export function refreshTaskLabels() {
  loading = taskLabelsApi
    .list()
    .then((list) => {
      publish(list);
      return cache!;
    })
    .catch(() => cache || [])
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** Atualiza o cache depois de criar/renomear/apagar (todas as telas abertas mudam juntas). */
export const taskLabelsStore = {
  upsert(label: TaskLabel) {
    publish([...(cache || []).filter((item) => item._id !== label._id), label]);
  },
  remove(id: string) {
    publish((cache || []).filter((item) => item._id !== id));
  },
};

/** Etiquetas da empresa (carrega uma vez por página). */
export function useTaskLabels(): TaskLabel[] {
  const [labels, setLabels] = useState<TaskLabel[]>(cache || []);
  useEffect(() => {
    listeners.add(setLabels);
    if (cache) setLabels(cache);
    else if (!loading) void refreshTaskLabels();
    return () => {
      listeners.delete(setLabels);
    };
  }, []);
  return labels;
}
