import { TASK_LABEL_PALETTE } from "./taskLabels";

/* Quadros (projetos): cor de capa e quadros abertos recentemente neste navegador. */

const RECENT_KEY = "noma:quadros:recentes";

/** Capa sem imagem: degradê fixo por quadro. */
export function coverGradient(id: string) {
  const hash = [...id].reduce((total, char) => (total * 31 + char.charCodeAt(0)) >>> 0, 7);
  const from = TASK_LABEL_PALETTE[hash % TASK_LABEL_PALETTE.length].hex;
  const to = TASK_LABEL_PALETTE[(hash >>> 4) % TASK_LABEL_PALETTE.length].hex;
  return `linear-gradient(135deg, ${from}, ${to === from ? `${from}88` : to})`;
}

export function recentBoards(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(saved) ? saved.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function rememberBoard(id: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...recentBoards().filter((item) => item !== id)].slice(0, 6)));
  } catch {
    /* sem armazenamento local */
  }
}
