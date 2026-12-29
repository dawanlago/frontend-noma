import { api } from "./api";
import type { FileEntry, Task } from "@/types";
import type { FinishNotice } from "./finishNotice";
import type { FileEntryPayload } from "./tasks";

/** Seções do projeto que cada pessoa da equipe pode ver (Equipe → "O que vê"). */
export type ProjectSection =
  | "financeiro"
  | "proposta"
  | "briefing"
  | "roteiro"
  | "arquivos"
  | "anotacoes"
  | "cliente"
  | "negociacao"
  | "demandas"
  | "atualizacoes";

export const PROJECT_SECTIONS: { value: ProjectSection; label: string; hint: string }[] = [
  { value: "financeiro", label: "Financeiro", hint: "Valor do projeto" },
  { value: "proposta", label: "Proposta", hint: "Proposta ligada ao projeto" },
  { value: "briefing", label: "Briefing", hint: "Briefing do projeto e das demandas" },
  { value: "roteiro", label: "Roteiro", hint: "Roteiro do projeto e das demandas (leitura)" },
  { value: "arquivos", label: "Arquivos", hint: "Arquivos e links anexados" },
  { value: "anotacoes", label: "Anotações", hint: "Anotações do projeto" },
  { value: "cliente", label: "Cliente", hint: "Nome e contato do cliente" },
  { value: "negociacao", label: "Negociação", hint: "Negócio do CRM ligado ao projeto" },
  { value: "demandas", label: "Todas as demandas", hint: "Desmarcado: só as demandas dela" },
  { value: "atualizacoes", label: "Atualizações", hint: "Atualizações do dia" },
];

export const ALL_SECTIONS: ProjectSection[] = PROJECT_SECTIONS.map((item) => item.value);

/** Grupos salvos antes de cada ferramenta ter o seu acesso. */
const LEGACY_SECTIONS: Record<string, ProjectSection[]> = {
  documentos: ["proposta", "briefing", "roteiro", "arquivos"],
  informacoes: ["anotacoes", "cliente", "negociacao"],
};

export function expandSections(sections: string[]): ProjectSection[] {
  const wanted = new Set(sections.flatMap((section) => LEGACY_SECTIONS[section] || [section as ProjectSection]));
  return ALL_SECTIONS.filter((section) => wanted.has(section));
}

/** "stay" = a demanda concluída fica na etapa em que está. */
export const FINISH_STAY = "stay";

export interface MemberAccess {
  userId: string;
  sections: ProjectSection[];
}

export type ProjectStatus = "planejamento" | "em_andamento" | "pausado" | "concluido" | "cancelado";

export const PROJECT_STATUSES: { value: ProjectStatus; label: string; chip: string }[] = [
  { value: "planejamento", label: "Planejamento", chip: "bg-charcoal/[0.06] text-charcoal/65" },
  { value: "em_andamento", label: "Em andamento", chip: "bg-tan/10 text-tan" },
  { value: "pausado", label: "Pausado", chip: "bg-gold/10 text-gold" },
  { value: "concluido", label: "Concluído", chip: "bg-sage/[0.12] text-sage" },
  { value: "cancelado", label: "Cancelado", chip: "bg-burgundy/[0.08] text-burgundy" },
];

export const ACTIVE_STATUSES: ProjectStatus[] = ["planejamento", "em_andamento", "pausado"];

export function statusInfo(status: ProjectStatus) {
  return PROJECT_STATUSES.find((item) => item.value === status) || PROJECT_STATUSES[0];
}

export type ProjectKind = "unico" | "recorrente";
export type DurationUnit = "dias" | "semanas" | "meses";

export const PROJECT_KINDS: { value: ProjectKind; label: string }[] = [
  { value: "unico", label: "Único (avulso)" },
  { value: "recorrente", label: "Recorrente (contrato)" },
];

export const DURATION_UNITS: { value: DurationUnit; label: string; one: string }[] = [
  { value: "dias", label: "dias", one: "dia" },
  { value: "semanas", label: "semanas", one: "semana" },
  { value: "meses", label: "meses", one: "mês" },
];

/** "12 meses", "1 semana"... ("" sem duração). */
export function durationLabel(value?: number, unit: DurationUnit = "meses") {
  if (!value) return "";
  const info = DURATION_UNITS.find((item) => item.value === unit) || DURATION_UNITS[2];
  return `${value} ${value === 1 ? info.one : info.label}`;
}

/** Último dia do período (início + duração, inclusivo), igual ao cálculo do servidor. */
export function computeEndDate(startDate: string, value: number, unit: DurationUnit): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDate || "");
  const amount = Math.round(Number(value) || 0);
  if (!match || amount <= 0) return "";
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (unit === "meses") {
    const end = new Date(Date.UTC(year, month - 1 + amount, 1));
    const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
    end.setUTCDate(Math.min(day, lastDay));
    if (end.getUTCDate() === day) end.setUTCDate(day - 1);
    return end.toISOString().slice(0, 10);
  }
  return new Date(Date.UTC(year, month - 1, day + amount * (unit === "semanas" ? 7 : 1) - 1)).toISOString().slice(0, 10);
}

/** Mês atual de um contrato recorrente ("mês 3 de 12"), ou null fora do período. */
export function contractMonth(startDate: string, months: number, today: string) {
  if (!startDate || !months || today < startDate) return null;
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  const elapsed = (ty - sy) * 12 + (tm - sm) - (td < sd ? 1 : 0);
  return elapsed >= months ? null : elapsed + 1;
}

function brDate(iso: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

/** Fim do contrato/projeto: o calculado pelo servidor ou início + duração. */
export function contractEnd(project: Pick<Project, "startDate" | "durationValue" | "durationUnit" | "endDate">) {
  return project.endDate || computeEndDate(project.startDate, project.durationValue || 0, project.durationUnit || "meses");
}

/**
 * Duração do contrato no lugar da antiga "Entrega":
 * recorrente → "Contrato: 3 meses · até 04/03/2027"; único → "Projeto único · 30 dias · até 10/01/2027".
 * Sem duração, o único mostra o deadline do projeto (se houver).
 */
export function contractLabel(project: Pick<Project, "kind" | "startDate" | "durationValue" | "durationUnit" | "endDate" | "dueDate">) {
  const duration = durationLabel(project.durationValue, project.durationUnit || "meses");
  const end = duration ? brDate(contractEnd(project)) : "";
  const until = end ? ` · até ${end}` : "";
  if (project.kind === "recorrente") return `Contrato: ${duration || "sem duração"}${until}`;
  if (duration) return `Projeto único · ${duration}${until}`;
  return project.dueDate ? `Projeto único · deadline do projeto ${brDate(project.dueDate)}` : "Projeto único";
}

export interface ProjectPhase {
  _id?: string;
  name: string;
  weight: number;
  manualProgress: number;
}

export interface PhaseProgress {
  phaseId: string;
  total: number;
  done: number;
  percent: number;
  /** Etapa sem demandas: o % vem do valor manual. */
  manual: boolean;
}

export interface ProjectProgress {
  percent: number;
  phases: PhaseProgress[];
  tasksTotal: number;
  tasksDone: number;
}

export interface Project {
  _id: string;
  ownerId: string;
  ownerName: string;
  ownerAvatar: string;
  supervisorId?: string;
  supervisorName: string;
  supervisorAvatar: string;
  /** Equipe do projeto (também vê o projeto no acesso "Só os meus"). */
  memberIds?: string[];
  members?: { _id: string; name: string; avatar: string }[];
  name: string;
  contactId?: string;
  companyId?: string;
  clientName: string;
  leadId?: string;
  proposalId?: string;
  briefingId?: string;
  /** Roteiro (ferramenta Roteiros). */
  scriptId?: string;
  value: number;
  status: ProjectStatus;
  startDate: string;
  dueDate: string;
  /** Projetos antigos não têm: tratar como "unico" sem duração. */
  kind?: ProjectKind;
  durationValue?: number;
  durationUnit?: DurationUnit;
  /** Fim calculado (início + duração). */
  endDate?: string;
  phases: (ProjectPhase & { _id: string })[];
  notes: string;
  /** Quadro de projetos: etapa (coluna), recorrência do cartão e dados de entrega. */
  boardStageId?: string;
  recurrence?: "none" | "mensal" | "trimestral" | "semestral" | "anual";
  autoRenew?: boolean;
  deliveryType?: string;
  format?: string;
  /** Cartão oculto do quadro (ex.: usado só como modelo). */
  hiddenFromBoard?: boolean;
  /** Complexidade (1 a 5 estrelas; 0 = não informada). */
  complexity?: number;
  /** Ordem manual na coluna do quadro (menor = mais acima). */
  position?: number;
  /** Arquivado do quadro (só aparece com "Mostrar arquivados"). */
  archivedAt?: string;
  /** Imagem de capa do quadro (galeria e cartões). */
  cover?: string;
  /** Para onde vai a demanda concluída: "" = perguntar, "stay" = fica onde está, ou a etapa. */
  finishPhaseId?: string;
  /** Cartões simples (estilo Trello): descrição, checklist, comentários e atividade. */
  simpleCards?: boolean;
  /** Quem avisar ao concluir uma demanda (sem valor = aviso padrão). */
  finishNotice?: FinishNotice;
  /** Quando entrou na etapa de entrega (agrupa a etapa final por mês). */
  deliveredAt?: string;
  completedAt?: string;
  progress: ProjectProgress;
  late: boolean;
  /** Demandas em aberto fora do prazo. */
  lateTasks?: number;
  createdAt: string;
  updatedAt: string;
}

export interface LinkedDoc {
  _id: string;
  title: string;
  updatedAt: string;
}

export type ProjectTask = Task & {
  projectId?: string;
  phaseId?: string;
  /** Ordem manual na coluna (etapa) da página do projeto. */
  boardPosition?: number;
  ownerAvatar?: string;
  /** Roteiro ligado à demanda. */
  scriptId?: string;
  script?: LinkedDoc | null;
  /** Demanda salva como modelo ("Usar modelo" ao criar demandas). */
  isTemplate?: boolean;
  /** Etiquetas personalizáveis (ver lib/taskLabels). */
  labelIds?: string[];
};

export interface ProjectDetail extends Project {
  tasks: ProjectTask[];
  /** Arquivos e links do projeto (sem a seção "documentos": não vem). */
  files?: FileEntry[];
  /** Acesso por pessoa da equipe (só para quem pode alterar). */
  memberAccess?: MemberAccess[];
  /** O que quem está logado vê e se pode mudar o acesso dos outros. */
  access?: { sections: ProjectSection[]; canManage: boolean };
  proposal: LinkedDoc | null;
  briefing: LinkedDoc | null;
  script?: LinkedDoc | null;
  lead: { _id: string; name: string; status: string } | null;
}

export interface LinkableDoc extends LinkedDoc {
  leadId: string;
  clientName: string;
}

export type ProjectPayload = Partial<{
  name: string;
  contactId: string;
  companyId: string;
  clientName: string;
  leadId: string;
  proposalId: string;
  briefingId: string;
  scriptId: string;
  hiddenFromBoard: boolean;
  complexity: number;
  value: number;
  status: ProjectStatus;
  startDate: string;
  dueDate: string;
  kind: ProjectKind;
  durationValue: number;
  durationUnit: DurationUnit;
  ownerId: string;
  supervisorId: string;
  memberIds: string[];
  memberAccess: MemberAccess[];
  notes: string;
  phases: ProjectPhase[];
  recurrence: "none" | "mensal" | "trimestral" | "semestral" | "anual";
  autoRenew: boolean;
  deliveryType: string;
  format: string;
  cover: string;
  finishPhaseId: string;
  simpleCards: boolean;
  /** null = volta ao aviso padrão. */
  finishNotice: FinishNotice | null;
  /** Espaço que recebe as conclusões ("none" = nenhum). */
  completionSpace: string;
}>;

export type ProjectTaskPayload = Partial<{
  title: string;
  ownerId: string;
  assigneeIds: string[];
  dueDate: string;
  phaseId: string;
  done: boolean;
  /** Com `done`: fica na etapa em que está. */
  stay: boolean;
  finishNotice: FinishNotice;
  completionSpace: string;
  notes: string;
  type: string;
  scriptId: string;
  isTemplate: boolean;
  labelIds: string[];
  /** Criar a partir de uma demanda-modelo (copia descrição, cartão e etapas). */
  fromTaskId: string;
  /** Com `fromTaskId`: copia também responsável e membros. */
  copyPeople: boolean;
}>;

export type LinkableTool = "proposal" | "briefing" | "script";

/** Demanda salva como modelo (GET /projects/demand-templates). */
export interface DemandTemplate {
  _id: string;
  title: string;
  projectId: string;
  projectName: string;
  deliveryType: string;
  format: string;
  stepsCount: number;
  createdAt?: string;
}

export const projectsApi = {
  list: async (params?: { status?: string; ownerId?: string }) =>
    (await api.get<{ data: Project[] }>("/projects", { params })).data.data,
  get: async (id: string) => (await api.get<{ data: ProjectDetail }>(`/projects/${id}`)).data.data,
  create: async (payload: ProjectPayload) => (await api.post<{ data: ProjectDetail }>("/projects", payload)).data.data,
  update: async (id: string, payload: ProjectPayload) => (await api.patch<{ data: ProjectDetail }>(`/projects/${id}`, payload)).data.data,
  remove: async (id: string) => {
    await api.delete(`/projects/${id}`);
  },
  fromLead: async (leadId: string) =>
    (await api.post<{ data: ProjectDetail; existing: boolean }>(`/projects/from-lead/${leadId}`, {})).data,
  addTask: async (id: string, payload: ProjectTaskPayload) =>
    (await api.post<{ data: ProjectTask }>(`/projects/${id}/tasks`, payload)).data.data,
  updateTask: async (id: string, taskId: string, payload: ProjectTaskPayload) =>
    (await api.patch<{ data: ProjectTask }>(`/projects/${id}/tasks/${taskId}`, payload)).data.data,
  removeTask: async (id: string, taskId: string) => {
    await api.delete(`/projects/${id}/tasks/${taskId}`);
  },
  /** Arquivos e links do projeto (devolvem a lista atualizada). */
  addFile: async (id: string, payload: FileEntryPayload) => (await api.post<{ data: FileEntry[] }>(`/projects/${id}/files`, payload)).data.data,
  renameFile: async (id: string, fileId: string, name: string) => (await api.patch<{ data: FileEntry[] }>(`/projects/${id}/files/${fileId}`, { name })).data.data,
  removeFile: async (id: string, fileId: string) => (await api.delete<{ data: FileEntry[] }>(`/projects/${id}/files/${fileId}`)).data.data,
  /** Planilha (.xlsx) com as demandas do quadro, no modelo da importação. */
  exportDemands: async (id: string) => (await api.get<Blob>(`/projects/${id}/export`, { responseType: "blob" })).data,
  template: async () => (await api.get<{ data: { phases: ProjectPhase[] } }>("/projects/template")).data.data.phases,
  saveTemplate: async (phases: ProjectPhase[]) =>
    (await api.put<{ data: { phases: ProjectPhase[] } }>("/projects/template", { phases })).data.data.phases,
  documents: async (tool: LinkableTool) => (await api.get<{ data: LinkableDoc[] }>(`/projects/documents/${tool}`)).data.data,
  demandTemplates: async () => (await api.get<{ data: DemandTemplate[] }>("/projects/demand-templates")).data.data,
  /** Tira demandas da lista de modelos (continuam nos projetos). */
  unmarkDemandTemplates: async (ids: string[]) => (await api.post<{ data: { updated: number } }>("/projects/demand-templates/unmark", { ids })).data.data,
};

/** "2 demandas atrasadas"; quadro ainda sem cartões olha a própria data. "" = em dia. */
export function lateLabel(project: Pick<Project, "late" | "lateTasks">) {
  if (!project.late) return "";
  const count = project.lateTasks || 0;
  return count ? `${count} ${count === 1 ? "demanda atrasada" : "demandas atrasadas"}` : "Prazo do quadro vencido";
}
