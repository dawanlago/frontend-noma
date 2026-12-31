export type UserRole = "admin" | "manager" | "seller";
export type TransactionType = "income" | "expense";
export type FinanceStatus = "received" | "pending" | "paid" | "planned";
export type ToolKey = "proposal" | "contract" | "budget" | "briefing" | "script";
export type StageKind = "open" | "won" | "lost";
export type LeadStatus = StageKind;
export type LeadTemperature = "cold" | "warm" | "hot";

export type ModuleKey =
  | "crm"
  | "atividades"
  | "agenda"
  | "nps"
  | "anotacoes"
  | "formularios"
  | "prospeccao"
  | "followup"
  | "propostas"
  | "orcamento"
  | "contratos"
  | "briefing"
  | "roteiros"
  | "projetos"
  | "financeiro"
  | "planejamento"
  | "base"
  | "produtos"
  | "configuracoes";

/** Registros com dono. `ownerName` vem preenchido pela API. */
export interface Owned {
  ownerId: string;
  ownerName?: string;
}

/** Até onde o usuário enxerga num módulo: nada, só o que criou, ou tudo da empresa. */
export type AccessLevel = "none" | "own" | "all";

/** Empresa do grupo (Noma, Brava...) que o usuário pode abrir. */
export interface OrgSummary {
  _id: string;
  name: string;
  logo: string;
  color: string;
  role?: UserRole;
  /** Nome da função nesta empresa ("Financeiro", "Vendedor"...). */
  roleName?: string;
  isActive?: boolean;
  /** A primeira empresa (guarda os dados de antes da separação): não pode ser excluída. */
  isPrimary?: boolean;
  /** "empresa" (estrutura completa) ou "pessoal" (pessoa física, só os módulos escolhidos). Sem isso: empresa. */
  kind?: OrgKind;
  /** Módulos ativos na conta (empresa: todos). */
  modules?: ModuleKey[];
}

export type OrgKind = "empresa" | "pessoal";

/** O que some junto com uma empresa excluída. */
export interface OrgUsage {
  members: { _id: string; name: string; email: string; onlyOrg: boolean }[];
  records: Record<string, number>;
  total: number;
}

/** Janela semanal de atendimento (0 = domingo). */
export interface WeeklyWindow {
  weekday: number;
  start: string;
  end: string;
}

/** Link de agendamento externo (o lead escolhe um horário livre). */
export interface SchedulingLink extends Owned {
  _id: string;
  slug: string;
  title: string;
  description: string;
  location: string;
  durationMinutes: number;
  bufferMinutes: number;
  minNoticeHours: number;
  horizonDays: number;
  windows: WeeklyWindow[];
  blocks: { _id?: string; start: string; end: string; note: string }[];
  confirmationMessage: string;
  isActive: boolean;
}

export interface Booking extends Owned {
  _id: string;
  linkId: string;
  start: string;
  end: string;
  name: string;
  email: string;
  phone: string;
  notes: string;
  status: "confirmed" | "cancelled";
  taskId?: string;
  leadId?: string;
}

/** Item ocupado na agenda (compromisso, reunião marcada, bloqueio ou Google Agenda). */
export interface BusyItem {
  start: string;
  end: string;
  source: "noma" | "reserva" | "bloqueio" | "google";
  title: string;
}

export interface PublicSchedule {
  title: string;
  description: string;
  location: string;
  durationMinutes: number;
  horizonDays: number;
  ownerName: string;
  brand: { companyName: string; logo: string; color: string };
  from: string;
  slots: string[];
}

export interface AppNotification {
  _id: string;
  type: string;
  title: string;
  body: string;
  link: string;
  readAt?: string;
  /** Empresa do aviso (o sino junta os avisos de todas as empresas da pessoa). */
  orgId?: string;
  orgName?: string;
  createdAt: string;
}

export interface NotificationPrefs {
  reminderMinutes: number;
  emailReminders: boolean;
  dailyDigest: boolean;
  /** Notas e pareceres publicados nos espaços (sem a chave = ligado). */
  notesActivity?: boolean;
  /** Mensagens na conversa dos espaços. */
  spaceChat?: boolean;
  /** Quando alguém me menciona com @. */
  mentions?: boolean;
  /** Demandas concluídas nos projetos que acompanho. */
  demandCompleted?: boolean;
}

export interface UserMembership {
  orgId: string;
  role: UserRole;
  /** Função personalizada da empresa (null = função do sistema). */
  roleId?: string | null;
  roleName?: string;
  access: Record<ModuleKey, AccessLevel>;
}

/**
 * Função de usuário da empresa. As do sistema (`system`) têm `_id` = papel ("admin" | "manager" | "seller");
 * as personalizadas (Comercial, Financeiro...) têm `base` = papel em que se baseiam.
 */
export interface UserRoleDef {
  _id: string;
  orgId: string;
  name: string;
  description: string;
  base: UserRole;
  access: Record<ModuleKey, AccessLevel>;
  system: boolean;
  /** Quantas pessoas usam a função. */
  members: number;
}

export interface User {
  _id: string;
  name: string;
  email: string;
  /** Papel na empresa ativa. */
  role: UserRole;
  /** Função personalizada na empresa ativa (null = função do sistema). */
  roleId?: string | null;
  /** Nome da função na empresa ativa ("Financeiro", "Vendedor"...). */
  roleName?: string;
  avatarUrl?: string;
  isActive: boolean;
  /** Módulos liberados na empresa ativa. */
  permissions: ModuleKey[];
  /** Nível de acesso por módulo na empresa ativa. */
  access?: Record<ModuleKey, AccessLevel>;
  /** Pode abrir a agenda da equipe (Administrador, Gestor ou Agenda em "Todos"). */
  teamAgenda?: boolean;
  /** Em /auth/me: empresa ativa e as que o usuário pode abrir. */
  orgId?: string;
  orgs?: OrgSummary[];
  /** Administrador geral: cria empresas e é admin em todas. */
  isSuperAdmin?: boolean;
  /** Na tela de usuários: acesso da pessoa em cada empresa que o administrador gerencia. */
  memberships?: UserMembership[];
  createdAt: string;
  updatedAt: string;
}

export type CustomValues = Record<string, string | string[]>;

export interface Company {
  _id: string;
  name: string;
  taxId: string;
  logo: string;
  niche: string;
  email: string;
  phone: string;
  instagram: string;
  website: string;
  affinity: number;
  kinds: string[];
  tags?: string[];
  supplierCategory: string;
  pixKey: string;
  notes: string;
  custom: CustomValues;
  isActive: boolean;
  contactsCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Contact {
  _id: string;
  name: string;
  email: string;
  phone: string;
  cpf: string;
  /** YYYY-MM-DD */
  birthDate: string;
  photo: string;
  niche: string;
  jobRole: string;
  instagram: string;
  /** Nome de exibição é `name`; estes são o nome completo e o apelido. */
  fullName?: string;
  nickname?: string;
  /** Cidade/UF. */
  location?: string;
  /** Origem do lead (lista `leadSource`). */
  leadSource?: string;
  /** Empresa principal (a primeira de `companyIds`). */
  companyId?: string;
  companyIds?: string[];
  affinity: number;
  kinds: string[];
  tags?: string[];
  supplierCategory: string;
  pixKey: string;
  notes: string;
  custom: CustomValues;
  createdAt: string;
  updatedAt: string;
}

/** Contato já cadastrado com o mesmo telefone/e-mail (resposta 409 ao salvar). */
export type ContactDuplicate = Pick<Contact, "_id" | "name" | "phone" | "email"> & { field?: "phone" | "email" };

export interface DuplicateGroup {
  key: string;
  fields: ("phone" | "email")[];
  contacts: (Pick<Contact, "_id" | "name" | "fullName" | "phone" | "email" | "companyId" | "kinds" | "createdAt"> & { leadsCount: number })[];
}

export type RelationKind = "contact" | "company" | "lead";

/** Relação de um registro com outro, vista a partir do registro aberto. */
export interface RelationItem {
  _id: string;
  type: string;
  note: string;
  /** "out": este registro é [tipo] do outro; "in": o outro é [tipo] deste. */
  direction: "out" | "in";
  other: { kind: RelationKind; id: string; name: string; image: string };
  createdAt: string;
}

/** Linha de custo do produto (a soma das linhas é o custo operacional). */
export interface ProductCost {
  label: string;
  value: number;
}

export interface Product {
  _id: string;
  name: string;
  description: string;
  /** Categoria (lista "productCategory"). */
  category?: string;
  costs?: ProductCost[];
  operationalCost: number;
  profit: number;
  createdAt: string;
  updatedAt: string;
}

export interface Label {
  _id: string;
  name: string;
  color: string;
  createdAt: string;
  updatedAt: string;
}

/** Microetapa: subdivisão de uma etapa do funil. */
export interface FunnelSubStage {
  _id: string;
  name: string;
}

export interface FunnelStage {
  _id: string;
  name: string;
  kind: StageKind;
  color: string;
  subStages?: FunnelSubStage[];
}

export interface Funnel {
  _id: string;
  name: string;
  order: number;
  stages: FunnelStage[];
  /** Etapa para onde vai a negociação aberta quando o contato responde um formulário de novo. */
  qualifiedStageId?: string;
  /** Quem criou o funil e quem responde por ele. */
  createdBy?: string;
  createdByName?: string;
  ownerId?: string;
  ownerName?: string;
}

export interface LeadProduct {
  productId?: string;
  name: string;
  /** Descrição só desta negociação. */
  description?: string;
  price: number;
}

export interface LeadComment {
  _id: string;
  text: string;
  authorId: string;
  authorName: string;
  createdAt: string;
  editedAt?: string;
}

export interface LeadHistory {
  at: string;
  text: string;
  userName: string;
}

export interface Lead extends Owned {
  _id: string;
  /** Quem criou a negociação (`ownerId` é o responsável). */
  createdBy?: string;
  createdByName?: string;
  /** Motivo da perda (lista "lostReason") e observação. */
  lostReason?: string;
  lostNote?: string;
  name: string;
  /** Contato principal (o primeiro de `contactIds`): WhatsApp, e-mail e formulários usam ele. */
  contactId?: string;
  /** Todos os contatos da negociação, o principal primeiro (antigas podem vir sem a lista). */
  contactIds?: string[];
  companyId?: string;
  contactName: string;
  company: string;
  funnelId: string;
  stageId: string;
  status: LeadStatus;
  service: string;
  products: LeadProduct[];
  customValue: number;
  value: number;
  /** Quando o valor foi lançado ou alterado pela última vez. */
  valueSetAt?: string;
  temperature: LeadTemperature;
  /** Etiquetas (Configurações → Etiquetas). */
  labelIds?: string[];
  nextActionDate?: string;
  source: string;
  notes: string;
  custom: CustomValues;
  /** Só no detalhe da negociação. */
  comments?: LeadComment[];
  history?: LeadHistory[];
  /** Só na listagem. */
  commentsCount?: number;
  wonAt?: string;
  lostAt?: string;
  /** Quando entrou no funil atual e na etapa atual. */
  funnelEnteredAt?: string;
  stageEnteredAt?: string;
  /** Microetapa atual e desde quando está nela. */
  subStageId?: string;
  subStageEnteredAt?: string;
  /** Último parecer ou atividade concluída. */
  lastContactAt?: string;
  /** Fechamento: valor oferecido e valor fechado (a diferença é o desconto). */
  offeredValue?: number;
  closedValue?: number;
  /** Data do evento (do formulário) e se caiu num período sem atendimento. */
  eventDate?: string;
  eventUnavailable?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type TaskStatus = "todo" | "doing" | "done";

/** Pessoa mencionada numa atividade (membro). */
export interface TaskPerson {
  _id: string;
  name: string;
  avatarUrl?: string;
}

/** Comentário de uma atividade/demanda. */
export interface TaskComment {
  _id: string;
  userId: string;
  userName: string;
  text: string;
  at: string;
}

/** Registro de atividades da demanda (concluída, reaberta, pedido de alteração, mudança de etapa). */
export interface TaskHistoryEntry {
  kind: "done" | "reopened" | "change_request" | "phase";
  text: string;
  userId?: string;
  userName: string;
  at: string;
}

/** Etapa (checklist) de uma demanda. Marcar todas não conclui a demanda. */
export interface TaskStep {
  _id: string;
  text: string;
  done: boolean;
  doneAt?: string;
  doneBy?: string;
  doneByName?: string;
  /** Pessoa responsável pela etapa (mencionada) e prazo da etapa (YYYY-MM-DD). */
  assigneeId?: string;
  assigneeName?: string;
  assigneeAvatar?: string;
  dueDate?: string;
}

/** Arquivo enviado ou link (Google Apresentações, Drive...) de um projeto ou demanda. */
export interface FileEntry {
  _id: string;
  name: string;
  url: string;
  kind: "file" | "link";
  mime?: string;
  size?: number;
  uploadedBy?: string;
  uploadedByName?: string;
  createdAt: string;
}

export interface Task extends Owned {
  _id: string;
  title: string;
  ownerAvatar?: string;
  /** Membros além do responsável (também veem a atividade nas próprias listas). */
  assigneeIds?: string[];
  assignees?: TaskPerson[];
  /** Só no detalhe (GET /tasks/:id); nas listas vem `commentsCount`. */
  comments?: TaskComment[];
  commentsCount?: number;
  /** Demanda de projeto. */
  projectId?: string;
  projectName?: string;
  phaseId?: string;
  projectPhases?: { _id: string; name: string }[];
  /** Destino da demanda concluída no quadro ("" = perguntar, "stay" = fica onde está). */
  projectFinish?: string;
  /** Valor da lista `taskType` (reunião, ligação...). */
  type?: string;
  /** YYYY-MM-DD ou vazio. */
  dueDate: string;
  /** HH:MM ou vazio. */
  time: string;
  status: TaskStatus;
  done: boolean;
  doneAt?: string;
  /** Arquivada à mão / trazida de volta (ver lib/taskArchive). */
  archivedAt?: string;
  unarchivedAt?: string;
  leadId?: string;
  leadName?: string;
  notes: string;
  /** Duração em minutos (compromissos com hora). */
  duration?: number;
  /** Evento no Google Agenda do responsável, quando sincronizado. */
  googleEventId?: string;
  /** Cartão de demanda (Informações da demanda). */
  deliveryType?: string;
  format?: string;
  materialsUrl?: string;
  referenceUrl?: string;
  adjustmentRounds?: number;
  customFields?: { label: string; value: string }[];
  attachments?: { name: string; url: string }[];
  useStandardCard?: boolean;
  /** Etapas da demanda (checklist). */
  steps?: TaskStep[];
  /** Demanda: entrou na ilha de edição (YYYY-MM-DD) e dificuldade (0 = sem nota, 1 a 5 estrelas). */
  editStartDate?: string;
  difficulty?: number;
  /** Cliente em texto livre (vazio = cliente do projeto). */
  clientName?: string;
  /** Links fixos: vídeos para edição, roteiro, briefing e vídeo final. */
  videosUrl?: string;
  scriptUrl?: string;
  briefingUrl?: string;
  finalUrl?: string;
  /** Pedido de alteração aberto (sai ao concluir) e registro de atividades da demanda. */
  changeRequestOpen?: boolean;
  changeRequestAt?: string;
  /** Rodadas encerradas por pedidos de alteração (o prazo que valia e o novo). */
  deadlines?: { dueDate: string; deliveredAt: string; requestedAt: string; nextDue: string }[];
  history?: TaskHistoryEntry[];
  /** Atividade ligada ao projeto fora do quadro do projeto (não aparece nas colunas nem no progresso). */
  hiddenFromProjectBoard?: boolean;
  /** Espaço que recebe a conclusão (vazio = o do projeto). */
  completionSpaceId?: string;
  completionSpaceOff?: boolean;
  /** Resposta provisória do modo offline (ainda não enviada). */
  offlinePending?: boolean;
  /** Etiquetas (demandas de projeto). */
  labelIds?: string[];
  /** Arquivos e links da demanda (só no detalhe/projeto). */
  files?: FileEntry[];
  /** Só na agenda: compromisso da pessoa em outra empresa (só leitura). */
  orgId?: string;
  orgName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NoteGroup {
  _id: string;
  /** Pasta do espaço (todos do espaço veem); vazio = só de quem criou. */
  spaceId?: string;
  name: string;
  order: number;
}

/** "documento" = página de documento (texto longo e/ou arquivo anexado). */
export type NoteKind = "nota" | "parecer" | "documento";

export interface NoteChecklistItem {
  _id?: string;
  text: string;
  done: boolean;
  /** Item ligado a uma demanda (e a uma etapa dela): marcar aqui marca a etapa. */
  taskId?: string;
  stepId?: string;
}

/** Demanda mencionada num parecer, com as etapas atuais (vazias para quem não acessa a demanda). */
export interface NoteMention {
  _id: string;
  title: string;
  done: boolean;
  dueDate: string;
  projectId?: string;
  accessible: boolean;
  steps: { _id: string; text: string; done: boolean }[];
}

/** Modelo de checklist dos pareceres. */
export interface ChecklistTemplate {
  _id: string;
  name: string;
  items: string[];
  spaceId?: string;
  createdBy?: string;
  isDefault?: boolean;
  canManage?: boolean;
  createdAt?: string;
}

/** Filtros de GET /notes (lista, histórico de pareceres e mural). */
export interface NoteListParams {
  spaceId?: string;
  kind?: NoteKind;
  q?: string;
  /** "1" = só as compartilhadas com o espaço. */
  shared?: "1";
  authorId?: string;
  /** YYYY-MM-DD (horário de Brasília). */
  from?: string;
  to?: string;
  projectId?: string;
  contactId?: string;
  leadId?: string;
  /** Vinculada ou mencionada. */
  taskId?: string;
  checklist?: "completo" | "incompleto";
  sort?: "recent";
  limit?: number;
  /** Data ISO: só as criadas antes (paginação do mural). */
  before?: string;
}

export interface NoteLinks {
  projectId?: string;
  contactId?: string;
  taskId?: string;
  leadId?: string;
  /** Demandas em aberto mencionadas no parecer. */
  taskIds?: string[];
  /** Negociações (CRM) mencionadas (espaço Comercial). */
  leadIds?: string[];
}

/** Negociação mencionada numa nota/parecer (etapa e valor só para quem acessa). */
export interface NoteLeadMention {
  _id: string;
  name: string;
  stageName: string;
  status: string;
  value: number;
  accessible: boolean;
}

/** Resultado de levar o checklist do parecer às etapas das demandas mencionadas. */
export interface NoteStepSync {
  updated: { _id: string; title: string; changed: number; created: number }[];
  skipped: { _id: string; title: string }[];
}

export interface NoteAttachment {
  name: string;
  url: string;
}

/** Espaço de notas (grupo de pessoas); notas com `shared` ficam visíveis aos membros. */
export interface NoteSpace {
  _id: string;
  name: string;
  memberIds: string[];
  members: { _id: string; name: string; avatarUrl?: string }[];
  mode?: "producao" | "comercial";
  createdBy?: string;
  order: number;
  isMember: boolean;
  canManage: boolean;
  /** Membros com papel "Só leitura" (os demais membros "Podem editar"). */
  viewerIds?: string[];
  /** Pessoas do espaço: administradores (fixos) e membros com o papel. */
  people?: NoteSpacePerson[];
  /** Convites por e-mail pendentes ("Convite enviado"). */
  invites?: { _id: string; email: string; createdAt?: string }[];
  /** Meu papel no espaço (null = fora dele). */
  myRole?: NoteSpaceRole | null;
  /** Posso criar/editar páginas, publicar no mural e escrever na conversa. */
  canWrite?: boolean;
}

export type PresenceStatus = "online" | "away" | "offline";

export interface SpacesLive {
  unread: Record<string, number>;
  favorites: string[];
  /** `at`: última atividade (ausente) ou última vez visto (offline). */
  people: Record<string, { status: PresenceStatus; since?: string; at?: string }>;
}

export type NoteSpaceRole = "admin" | "editor" | "viewer";

export interface NoteSpacePerson {
  _id: string;
  name: string;
  avatarUrl?: string;
  email?: string;
  role: NoteSpaceRole;
}

export interface Note {
  _id: string;
  ownerId: string;
  ownerName: string;
  groupId?: string;
  /** "nota" = anotação do dia; "parecer" = avaliação formal com checklist. */
  kind: NoteKind;
  spaceId?: string;
  /** Compartilhada com os membros do espaço. */
  shared: boolean;
  /** Recado do mural (não entra na lista de páginas). */
  mural?: boolean;
  /** Fixada no topo da lista. */
  pinned?: boolean;
  /** Guia fixado: quem responde pelas etapas dele. */
  responsibleId?: string;
  checklist?: NoteChecklistItem[];
  /** Detalhes extras do parecer. */
  review?: { result: string; steps: string; nextStep: string };
  links?: NoteLinks;
  linkNames?: { project?: string; contact?: string; task?: string; lead?: string; tasks?: { _id: string; title: string }[]; leads?: { _id: string; name: string }[] };
  /** Só no detalhe: demandas mencionadas com as etapas. */
  mentions?: NoteMention[];
  /** Só no detalhe: negociações mencionadas. */
  leadMentions?: NoteLeadMention[];
  /** Marcar um item do checklist marca a etapa de mesmo texto nas demandas mencionadas (padrão: ligado). */
  syncSteps?: boolean;
  /** Só na resposta de criar/salvar: o que o checklist mudou nas demandas. */
  stepSync?: NoteStepSync;
  ownerAvatar?: string;
  attachments?: NoteAttachment[];
  createdAt?: string;
  /** Página importada de um arquivo do Obsidian. */
  source?: { app: "obsidian"; vault: string; path: string };
  title: string;
  /** Markdown. */
  content: string;
  /** Revisão do título/texto (trava contra edição simultânea). */
  rev?: number;
  order: number;
  shares: NoteShare[];
  /** Demandas encontradas na anotação (última extração). */
  demands?: NoteDemand[];
  demandsExtractedAt?: string;
  /** Revisão do texto quando as demandas foram extraídas. */
  demandsRev?: number;
  /** Como a última lista foi lida: regras locais (sem custo) ou Claude. */
  demandsMode?: DemandExtractMode;
  updatedAt: string;
}

export type DemandLevel = "baixa" | "media" | "alta";

/** "local": regras de texto, sem IA e sem custo. "ai": Claude (usa créditos da Anthropic). */
export type DemandExtractMode = "local" | "ai";

export interface NoteDemand {
  _id: string;
  title: string;
  /** Trecho da anotação que originou a demanda. */
  context: string;
  /** Nome citado na ata. */
  responsible: string;
  /** YYYY-MM-DD ou vazio. */
  dueDate: string;
  priority: DemandLevel;
  confidence: DemandLevel;
  /** Usuário sugerido (ou escolhido) como responsável da atividade. */
  ownerId?: string;
  /** Atividade criada a partir da demanda. */
  taskId?: string;
  registeredAt?: string;
}

export type NoteDemandInput = Pick<NoteDemand, "title" | "context" | "responsible" | "dueDate" | "priority"> & { ownerId: string };

export type NotePermission = "view" | "edit";

export interface NoteShare {
  userId: string;
  name: string;
  permission: NotePermission;
}

export type FormFieldType =
  | "text"
  | "textarea"
  | "email"
  | "phone"
  | "number"
  | "date"
  | "select"
  | "multiselect"
  | "checkbox"
  /** A data do evento: mostra a antecedência e confere a regra de disponibilidade. */
  | "eventDate";
export type FormFieldTarget = "" | "name" | "email" | "phone" | "company" | "instagram";

/** Quando mostrar a pergunta: depende da resposta de outra (que vem antes). */
export interface FormFieldShowIf {
  fieldKey: string;
  /** eq = igual; neq = diferente; includes = contém / opção marcada; answered = qualquer resposta. */
  op: "eq" | "neq" | "includes" | "answered";
  value?: string;
}

export interface FormField {
  key: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  options: string[];
  placeholder: string;
  target: FormFieldTarget;
  showIf?: FormFieldShowIf;
}

/** Visual do link do formulário: tema, fundo, capa e fonte. */
export interface FormDesign {
  theme: "light" | "dark";
  /** #RRGGBB; vazio = padrão do tema. */
  background: string;
  backgroundImage: string;
  coverImage: string;
  /** Fonte do Google Fonts; vazio = a do sistema. */
  font: string;
}

export interface CaptureForm extends Owned {
  _id: string;
  name: string;
  description: string;
  publicId: string;
  isActive: boolean;
  fields: FormField[];
  successMessage: string;
  /** Link de agendamento oferecido ao terminar. */
  schedulingLinkId?: string;
  /** Aparência própria do link (vazio = identidade da produtora). */
  logo?: string;
  accentColor?: string;
  design?: FormDesign;
  createLead: boolean;
  funnelId?: string;
  stageId?: string;
  /** Regra da pergunta "Data do evento". */
  availability?: FormAvailability;
  responsesCount?: number;
  /** Preenchimentos que pararam no meio. */
  partialCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface FormAvailability {
  /** Antecedência mínima em dias (0 = sem limite). */
  minNoticeDays: number;
  /** Datas/períodos sem atendimento (YYYY-MM-DD, `to` inclusive). */
  blockedDates: { from: string; to: string }[];
  message: string;
}

export interface FormResponse {
  _id: string;
  formId: string;
  answers: Record<string, string | string[] | boolean>;
  contactId?: string;
  leadId?: string;
  /** partial = parou no meio (salvo a cada pergunta). Sem campo = completa. */
  status?: "partial" | "complete";
  lastStep?: number;
  stepsAnswered?: number;
  /** Histórico do preenchimento: cada pergunta respondida. */
  events?: { at: string; fieldKey: string; value: string }[];
  completedAt?: string;
  eventDate?: string;
  daysUntilEvent?: number;
  unavailable?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export type CardReceive = "installments" | "anticipation";

export interface CardFeeMemory {
  key: string;
  payment: string;
  receive: CardReceive;
  installments: number;
  rate: number;
}

export interface FinanceEntry extends Owned {
  _id: string;
  type: TransactionType;
  description: string;
  client: string;
  category: string;
  value: number;
  /** YYYY-MM-DD */
  date: string;
  status: FinanceStatus;
  payment: string;
  cashbox: string;
  bank: string;
  notes: string;
  installment?: { number: number; total: number };
  /** Liga as parcelas de uma mesma compra/venda parcelada. */
  installmentGroupId?: string;
  /** Origem externa (ex.: "contaazul") e id do registro lá. */
  externalSource?: string;
  externalId?: string;
  /** Juros do parcelamento/financiamento (R$): somam no total. */
  interest?: number;
  /** Taxa do cartão (MDR/antecipação) em R$: descontada do total. */
  cardFee?: number;
  /** Taxa do cartão em % do valor bruto. */
  cardFeeRate?: number;
  /** Líquido = valor + juros − taxa do cartão (calculado no servidor). */
  netAmount?: number;
  /** Venda no cartão: recebida mês a mês ou antecipada; em quantas vezes o cliente pagou. */
  cardPlan?: { receive: CardReceive; installments: number };
  /** Boleto da parcela: linha digitável e arquivo (PDF). */
  boletoCode?: string;
  boletoUrl?: string;
  recurringId?: string;
  leadId?: string;
  contactId?: string;
  companyId?: string;
  /** Já distribuída nas caixas de distribuição (só na listagem do mês). */
  distributed?: boolean;
  /** Data em que foi recebida/paga (YYYY-MM-DD); `date` é o vencimento. */
  paidAt?: string;
  /** Juros/multa cobrados por receber depois do vencimento (somam no recebido). */
  lateCharge?: LateCharge;
  /** Atraso perdoado: recebida depois do vencimento sem juros/multa. */
  lateChargeWaived?: boolean;
  /** A receber vencida: juros/multa se for paga hoje (só na listagem do mês). */
  projectedLateCharge?: LateCharge;
  createdAt: string;
  updatedAt: string;
}

/** Caixa de distribuição (Operacional, Imposto, Lucro...) com o saldo acumulado. */
export interface DistributionBucket {
  _id: string;
  name: string;
  percentage: number;
  color: string;
  order: number;
  received?: number;
  withdrawn?: number;
  balance?: number;
}

export interface BucketMovement extends Owned {
  _id: string;
  kind: "in" | "out";
  bucketId: string;
  bucketName: string;
  value: number;
  percentage?: number;
  date: string;
  description: string;
  groupId?: string;
  entryId?: string;
  cashbox: string;
  createdAt: string;
}

export interface FinanceMonthSummary {
  month: string;
  received: number;
  expenses: number;
  result: number;
  pending: number;
}

export interface ToolDocument<T = Record<string, unknown>> extends Owned {
  _id: string;
  tool: ToolKey;
  title: string;
  data: T;
  createdAt: string;
  updatedAt: string;
  /** Roteiros: pessoas da equipe com acesso e o que quem está logado pode fazer. */
  sharedWith?: { userId: string; level: "view" | "edit" }[];
  access?: "owner" | "edit" | "view";
  /** Só na listagem de propostas: resumo do link público. */
  share?: ProposalShareSummary | null;
  /** Propostas: modelo (aba Modelos), resumo para o cartão e se quem está logado pode editar. */
  isTemplate?: boolean;
  canEdit?: boolean;
  preview?: ProposalCardPreview;
}

export interface ProposalCardPreview {
  template: string;
  color: string;
  client: string;
  contact: string;
  heading: string;
  company: string;
  date: string;
  value: string;
  billing: string;
  packages: number;
  service: string;
}

export interface ProposalShareSummary {
  isActive: boolean;
  viewsCount: number;
  lastViewedAt: string | null;
  acceptedAt?: string | null;
}

/** Sessão de visualização do link público de uma proposta. */
export interface ProposalViewSession {
  _id: string;
  openedAt: string;
  lastSeenAt: string;
  durationSeconds: number;
  device: "mobile" | "tablet" | "desktop" | "unknown";
  os: string;
  browser: string;
}

export type ProposalEventType = "link_created" | "link_enabled" | "link_disabled" | "link_regenerated" | "viewed" | "accepted";

/** Item do histórico do link público (ações da equipe, aberturas e aceite do cliente). */
export interface ProposalEvent {
  _id: string;
  type: ProposalEventType;
  at: string;
  actorName: string;
  comment: string;
  device: ProposalViewSession["device"] | "";
  os: string;
  browser: string;
}

export interface ProposalAcceptance {
  at: string;
  name: string;
  comment?: string;
}

export interface ProposalShare {
  link: { token: string; isActive: boolean; createdAt: string } | null;
  stats: { views: number; totalSeconds: number; firstViewedAt: string | null; lastViewedAt: string | null };
  sessions: ProposalViewSession[];
  accepted?: ProposalAcceptance | null;
  events?: ProposalEvent[];
}

export interface BrandColor {
  name: string;
  hex: string;
}

export interface LateCharge {
  days: number;
  fee: number;
  interest: number;
  total: number;
}

/** Juros/multa por atraso de recebimentos (0 = não cobra). */
export interface LateChargeRules {
  /** Multa em % do valor. */
  lateFee: number;
  /** Juros ao mês em % (pro rata die). */
  monthlyInterest: number;
  graceDays: number;
}

export interface WeeklyReportSettings {
  enabled: boolean;
  recipients: string[];
  /** 0 = domingo ... 6 = sábado */
  weekday: number;
  /** Hora de Brasília (0–23). */
  hour: number;
  lastSentAt?: string;
}

export interface DemandReportSettings {
  enabled: boolean;
  recipients: string[];
  frequency: "daily" | "weekly" | "monthly";
  /** 0 = domingo ... 6 = sábado */
  weekday: number;
  /** 1–28 */
  monthday: number;
  hour: number;
  lastSentAt?: string;
}

export interface AppSettings {
  demandReport?: DemandReportSettings;
  finance?: LateChargeRules;
  weeklyReport?: WeeklyReportSettings;
  companyName: string;
  welcomeEyebrow: string;
  welcomeTitle: string;
  welcomeText: string;
  brand: {
    logo: string;
    colors: BrandColor[];
    defaultColor: string;
  };
}

export interface OptionItem {
  _id: string;
  list: string;
  value: string;
  label: string;
  order: number;
  color: string;
  meta: Record<string, unknown>;
}

export type CustomFieldEntity = "lead" | "contact" | "company" | "prospecting" | "budget";
export type CustomFieldType = "text" | "textarea" | "number" | "date" | "select" | "multiselect";

export interface CustomField {
  _id: string;
  entity: CustomFieldEntity;
  key: string;
  label: string;
  type: CustomFieldType;
  order: number;
  /** Só em negociações: vazio = todos os funis. */
  funnelId?: string;
}

export interface StoredFile extends Owned {
  _id: string;
  category: string;
  title: string;
  name: string;
  mimeType: string;
  size: number;
  /** Link do arquivo no Cloudinary. */
  url: string;
  publicId: string;
  resourceType: "image" | "raw";
  contactId?: string;
  companyId?: string;
  leadId?: string;
  notes: string;
  createdAt: string;
}

export interface ContractTemplate {
  _id: string;
  name: string;
  body: string;
  isDefault: boolean;
  updatedAt: string;
}

export interface ProfileTotals {
  wonCount: number;
  wonValue: number;
  openCount: number;
  openValue: number;
  received: number;
}

export interface ProfileComment extends LeadComment {
  leadId: string;
  leadName: string;
}

export interface ProfileHistory {
  nps: Pick<NPSRating, "_id" | "rating" | "comment" | "date" | "contactId">[];
  leads: Lead[];
  comments: ProfileComment[];
  entries: FinanceEntry[];
  files: StoredFile[];
  totals: ProfileTotals;
  /** Datas calculadas pelo sistema. */
  system?: { firstLeadAt: string | null; lastInteractionAt: string | null };
}

export interface ContactProfile extends ProfileHistory {
  contact: Contact;
  company: Pick<Company, "_id" | "name" | "logo"> | null;
  /** Todas as empresas vinculadas (a primeira é a principal). */
  companies?: Pick<Company, "_id" | "name" | "logo">[];
}

export interface CompanyProfile extends ProfileHistory {
  company: Company;
  contacts: Contact[];
}

export interface NPSSurvey {
  _id: string;
  name: string;
  question: string;
  commentPrompt: string;
  thankYouMessage: string;
  /** Mensagem enviada ao cliente; aceita {nome}, {link} e {pesquisa}. */
  messageTemplate?: string;
  /** Aparência da página de resposta. */
  logo?: string;
  accentColor?: string;
  isActive: boolean;
  createdAt: string;
}

export interface NPSRating {
  _id: string;
  surveyId: string;
  contactId: string;
  companyId?: string;
  leadId?: string;
  rating: number;
  comment: string;
  date: string;
  contactName?: string;
  surveyName?: string;
  companyName?: string;
}

export interface NPSSummary {
  score: number;
  promoters: number;
  passives: number;
  detractors: number;
}

export interface NPSInvite {
  _id: string;
  token: string;
  status: "pending" | "answered";
  surveyName: string;
  contactName: string;
  phone: string;
}

/** Formulário enviado numa negociação (código de 6 dígitos). */
export interface FormInvite {
  _id: string;
  code: string;
  formId: string;
  formName: string;
  status: "pending" | "submitted";
  sentAt: string;
  submittedAt?: string;
  answers: { label: string; value: string }[];
  /** Resposta gravada (quando já preenchido). */
  responseId?: string;
}

/** Resposta de formulário com as perguntas (negociação e perfil do contato). */
export interface FormResponseView {
  _id: string;
  formId: string;
  formName: string;
  leadId: string;
  leadName: string;
  contactId: string;
  /** Código do envio pela negociação (vazio = link público). */
  inviteCode: string;
  submittedAt: string;
  eventDate: string;
  daysUntilEvent?: number;
  unavailable: boolean;
  answers: { key: string; label: string; type: FormFieldType | ""; value: string | string[] | boolean; text: string }[];
}

/** Briefing (ferramenta) ligado ao contato pela negociação ou pelo nome do cliente. */
export interface LinkedBriefing {
  _id: string;
  title: string;
  updatedAt: string;
  clientName: string;
  projectName: string;
  leadId: string;
  leadName: string;
}

export interface PublicFormData {
  /** Link de agendamento oferecido no fim (vazio = não oferece). */
  schedulingSlug?: string;
  /** Identidade da produtora (logo e nome) no topo do formulário. */
  brand?: { logo: string; companyName: string; color: string; design?: FormDesign };
  name: string;
  description: string;
  fields: FormField[];
  successMessage: string;
  /** Só nos formulários enviados pela negociação. */
  status?: "pending" | "submitted";
  contactFirstName?: string;
  prefill?: Record<string, string | string[] | boolean>;
  /** Pergunta em que a pessoa parou (progresso salvo). */
  lastStep?: number;
  availability?: FormAvailability;
  answers?: { label: string; value: string }[];
}

export interface Birthday {
  _id: string;
  name: string;
  birthDate: string;
  phone?: string;
  photo?: string;
  /** Data do próximo aniversário (YYYY-MM-DD). */
  date: string;
  daysUntil: number;
  age: number;
}

/** Mensagem da "Conversa" de um espaço de notas (sem título; `system` = aviso automático, ex.: demanda concluída). */
export interface SpaceMessage {
  _id: string;
  spaceId: string;
  authorId?: string;
  authorName: string;
  authorAvatar?: string;
  kind: "message" | "system";
  /** Markdown simples: menções "@" são links [@Nome](/contatos/<id>). */
  text: string;
  meta?: { taskId?: string; projectId?: string; link?: string; event?: "start" | "stage" | "done" | "end" };
  createdAt: string;
}

/** Nota que vincula/menciona um registro (bloco "Anotações e atas"). */
export type RelatedNote = Note & { relation: "vinculo" | "mencao" | "relacionado"; isAta: boolean };

export interface RelatedNotes {
  notes: RelatedNote[];
  messages: { _id: string; spaceId: string; spaceName: string; authorName: string; text: string; createdAt: string }[];
}

export type RelatedRecordType = "contact" | "company" | "project" | "lead";

/** Espaço que recebe "✅ concluiu" das demandas do projeto. */
export interface CompletionSpace {
  spaceId: string;
  spaceName: string;
  mode: "default" | "custom" | "off";
}
