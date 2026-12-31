import type { OptionItem, Task, TaskPerson } from "@/types";

/** Compromisso na Agenda. Nome, foto e id de colegas só vêm para quem acompanha a equipe. */
export type AgendaItem = Omit<Task, "ownerId"> & {
  ownerId?: string;
  canEdit: boolean;
  /** Quem está logado participa. */
  mine?: boolean;
  /** Quantas outras pessoas participam (vem mesmo sem os nomes). */
  others?: number;
  /** Compromisso da empresa: todos veem. */
  companyWide?: boolean;
  projectName?: string;
  /** Evento pessoal do Google Agenda (só leitura). Dos outros chega apenas "Ocupado". */
  google?: "own" | "busy";
  /** Evento do Google marcado como "Disponível": não ocupa o horário. */
  free?: boolean;
};

/** Evento do Google Agenda como a API devolve. */
export interface GoogleAgendaItem {
  _id: string;
  userId: string;
  title: string;
  dueDate: string;
  time: string;
  duration: number;
  free?: boolean;
}

/** Tipos usados só na tela para os eventos do Google. */
export const PERSONAL = "google:pessoal";
export const BUSY = "google:ocupado";

export function fromGoogle(event: GoogleAgendaItem, meId: string): AgendaItem {
  const own = event.userId === meId;
  return {
    _id: event._id,
    title: event.title,
    type: own ? PERSONAL : BUSY,
    dueDate: event.dueDate,
    time: event.time,
    duration: event.duration,
    ownerId: event.userId,
    assigneeIds: [],
    done: false,
    mine: own,
    canEdit: false,
    google: own ? "own" : "busy",
    free: Boolean(event.free),
  } as unknown as AgendaItem;
}

/** Domingo de Páscoa (algoritmo de Meeus). */
function easter(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const value = h + l - 7 * m + 114;
  return new Date(year, Math.floor(value / 31) - 1, (value % 31) + 1);
}
const FIXED_HOLIDAYS: Record<string, string> = {
  "01-01": "Confraternização Universal",
  "04-21": "Tiradentes",
  "05-01": "Dia do Trabalho",
  "09-07": "Independência do Brasil",
  "10-12": "Nossa Senhora Aparecida",
  "11-02": "Finados",
  "11-15": "Proclamação da República",
  "11-20": "Consciência Negra",
  "12-25": "Natal",
};
/** Feriado nacional do dia ("" = não é). */
export function holidayOn(date: string) {
  const fixed = FIXED_HOLIDAYS[date.slice(5)];
  if (fixed) return fixed;
  const [year, month, day] = date.split("-").map(Number);
  return Math.round((new Date(year, month - 1, day).getTime() - easter(year).getTime()) / 86_400_000) === -2 ? "Sexta-feira Santa" : "";
}

/** Texto na cor do tipo, legível no tema claro e no escuro. */
export const typeInk = (color: string) => `color-mix(in srgb, ${color} 60%, hsl(var(--c-ink)))`;
/** Listras de "Ocupado". */
export const HATCH = "repeating-linear-gradient(135deg, hsl(var(--c-ink) / 0.07) 0 6px, transparent 6px 14px)";

export interface AgendaClosure {
  userId: string;
  dates: string[];
}

export interface AgendaData {
  /** Pode abrir a agenda da equipe (Administrador, Gestor ou Agenda no nível "Todos"). */
  team: boolean;
  people: TaskPerson[];
  tasks: AgendaItem[];
  /** Dias com a agenda fechada: os próprios e, na agenda da equipe, os de todos. */
  closures?: AgendaClosure[];
}

export interface AgendaCheck {
  closed: { userId: string; name: string }[];
  conflicts: { userId: string; name: string; title: string; start: string; end: string }[];
  suggestion: { date: string; time: string } | null;
}

export const TYPE_PALETTE = ["#E0B04B", "#8AB0DC", "#E4705F", "#98C79A", "#BFA0D8", "#45B8AC", "#E07FB0", "#C98B5B"];
const TYPE_COLORS: Record<string, string> = { recording: "#E0B04B", meeting: "#8AB0DC", editing: "#98C79A", publishing: "#BFA0D8", call: "#45B8AC", email: "#A98BEB", followup: "#C98B5B" };
const NO_TYPE = "#9C948A";

function hashed(text: string) {
  let sum = 0;
  for (const char of text) sum = (sum * 31 + char.charCodeAt(0)) >>> 0;
  return TYPE_PALETTE[sum % TYPE_PALETTE.length];
}

/** Cor do tipo: a escolhida no cadastro ou uma fixa pelo nome. */
export function typeColor(type?: string, options: OptionItem[] = []) {
  if (!type || type === PERSONAL || type === BUSY) return NO_TYPE;
  return options.find((option) => option.value === type)?.color || TYPE_COLORS[type] || hashed(type);
}

export const DAY_MINUTES = 24 * 60;
export const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + (minutes || 0);
};
/** Minutos do dia → "HH:MM". Passou da meia-noite: continua no dia seguinte (24:30 → 00:30). */
export function toTime(minutes: number) {
  const value = ((minutes % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

/** "10:00 – 11:30", "10:00" ou "" (sem horário). */
export function timeRange(item: Pick<Task, "time" | "duration">) {
  if (!item.time) return "";
  return item.duration ? `${item.time} – ${toTime(toMinutes(item.time) + item.duration)}` : item.time;
}

/** 90 → "1h30", 60 → "1h", 45 → "45min". */
export function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  if (!hours) return `${rest}min`;
  return rest ? `${hours}h${String(rest).padStart(2, "0")}` : `${hours}h`;
}

/** Participa do compromisso como responsável ou membro. */
export const involves = (item: AgendaItem, userId: string) => item.ownerId === userId || (item.assigneeIds || []).includes(userId);

export const clientOf = (item: AgendaItem) => item.leadName || item.clientName || item.projectName || "";
/** "Gravação · Cliente". */
export const headline = (item: AgendaItem) => [item.title, clientOf(item)].filter(Boolean).join(" · ");

/** Pessoas do compromisso (responsável primeiro). Vazio para quem só vê a própria agenda. */
export function crewOf(item: AgendaItem): TaskPerson[] {
  return [
    ...(item.ownerName ? [{ _id: item.ownerId || "", name: item.ownerName, avatarUrl: item.ownerAvatar }] : []),
    ...(item.assignees || []).filter((person) => person._id !== item.ownerId),
  ];
}

/** "Ana, Bia" ou, sem os nomes, "com mais 2 pessoas". */
export function peopleLabel(item: AgendaItem) {
  if (item.google) return "";
  const crew = crewOf(item);
  if (crew.length) return crew.map((person) => person.name.split(" ")[0]).join(", ");
  return item.others ? `com mais ${item.others} ${item.others === 1 ? "pessoa" : "pessoas"}` : "";
}

const lengthOf = (item: AgendaItem) => (item.time ? item.duration || 60 : 0);
export const totalMinutes = (items: AgendaItem[]) => items.reduce((sum, item) => sum + lengthOf(item), 0);

/** Minutos por tipo, do maior para o menor. */
export function minutesByType(items: AgendaItem[]) {
  const map = new Map<string, number>();
  for (const item of items) if (item.time) map.set(item.type || "", (map.get(item.type || "") || 0) + lengthOf(item));
  return [...map].map(([type, minutes]) => ({ type, minutes })).sort((a, b) => b.minutes - a.minutes);
}

/** Quantidade por tipo, da maior para a menor. */
export function countByType(items: AgendaItem[]) {
  const map = new Map<string, number>();
  for (const item of items) map.set(item.type || "", (map.get(item.type || "") || 0) + 1);
  return [...map].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count);
}

/** Intervalos livres entre `from` e `to` (minutos do dia), com pelo menos `min` minutos. */
export function freeRanges(items: AgendaItem[], from = 0, to = DAY_MINUTES, min = 15) {
  const busy = items
    // Evento de dia inteiro do Google ocupa o dia; tarefa do Noma sem horário, não.
    .filter((item) => !item.free && (item.time || item.google))
    .map((item) => (item.time ? { start: toMinutes(item.time), end: toMinutes(item.time) + lengthOf(item) } : { start: 0, end: DAY_MINUTES }))
    .sort((a, b) => a.start - b.start);
  const free: { start: number; end: number }[] = [];
  let cursor = from;
  for (const range of busy) {
    if (range.start - cursor >= min) free.push({ start: cursor, end: Math.min(range.start, to) });
    cursor = Math.max(cursor, range.end);
  }
  if (to - cursor >= min) free.push({ start: cursor, end: to });
  return free;
}

/** Horários livres em uma linha: "até 09:00 · 10:00–11:00 · depois de 18:00". */
export function freeLabel(ranges: { start: number; end: number }[]) {
  if (!ranges.length) return "Sem horário livre";
  return ranges
    .map(({ start, end }) => (start <= 0 && end >= DAY_MINUTES ? "o dia todo" : start <= 0 ? `até ${toTime(end)}` : end >= DAY_MINUTES ? `depois de ${toTime(start)}` : `${toTime(start)}–${toTime(end)}`))
    .join(" · ");
}

/** "09:00 – 24:00" (o fim do dia aparece como 24:00). */
export const rangeLabel = (range: { start: number; end: number }) => `${toTime(range.start)} – ${range.end >= DAY_MINUTES ? "24:00" : toTime(range.end)}`;
