import { api } from "./api";
import type { LinkItem } from "./baseLibrary";

/* Inventário de equipamentos (/inventario). Mesmas regras do servidor (backend src/lib/equipment.ts). */

export type EquipmentStatus = "available" | "in_use" | "loaned" | "rented" | "maintenance" | "retired";

export interface Equipment {
  _id: string;
  name: string;
  brand: string;
  line: string;
  category: string;
  tags: string[];
  photo: string;
  quantity: number;
  unitValue: number;
  dailyRate: number;
  status: EquipmentStatus;
  holder: string;
  returnDate: string;
  serial: string;
  purchaseDate: string;
  links: LinkItem[];
  notes: string;
  updatedAt: string;
}

export interface EquipmentSummary {
  patrimony: number;
  active: number;
  models: number;
  available: number;
  out: number;
  maintenance: number;
  overdue: number;
}

export type EquipmentPayload = Omit<Equipment, "_id" | "updatedAt">;

export const EQUIPMENT_STATUS: Record<EquipmentStatus, { label: string; tone: string }> = {
  available: { label: "Disponível", tone: "bg-sage/15 text-sage" },
  in_use: { label: "Em uso", tone: "bg-tan/15 text-tan" },
  loaned: { label: "Emprestado", tone: "bg-gold/15 text-gold" },
  rented: { label: "Alugado", tone: "bg-gold/15 text-gold" },
  maintenance: { label: "Manutenção", tone: "bg-burgundy/15 text-burgundy" },
  retired: { label: "Baixa", tone: "bg-charcoal/[0.08] text-charcoal/55" },
};

/** Situações em que o equipamento está com alguém. */
export const isOut = (status: EquipmentStatus) => status === "in_use" || status === "loaned" || status === "rented";

export const equipmentApi = {
  list: async () => (await api.get<{ data: Equipment[]; summary: EquipmentSummary }>("/equipment")).data,
  create: async (payload: EquipmentPayload) => (await api.post<{ data: Equipment }>("/equipment", payload)).data.data,
  update: async (id: string, payload: Partial<EquipmentPayload>) => (await api.patch<{ data: Equipment }>(`/equipment/${id}`, payload)).data.data,
  remove: async (id: string) => {
    await api.delete(`/equipment/${id}`);
  },
};
