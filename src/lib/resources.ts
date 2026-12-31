import type { AgendaCheck, AgendaData, GoogleAgendaItem } from "@/lib/agenda";
import type { AssistantAction } from "@/lib/assistantActions";
import type { ObsidianImportResult } from "@/lib/obsidian";
import { api } from "./api";
import type { ImportBatch, ImportPayload, ImportRowResult, ImportSummary } from "./finance/importSheet";
import type {
  CardFeeMemory,
  CardReceive,
  UserRoleDef,
  AppNotification,
  AppSettings,
  BucketMovement,
  Booking,
  BusyItem,
  PublicSchedule,
  SchedulingLink,
  DistributionBucket,
  NotificationPrefs,
  ModuleKey,
  OrgKind,
  OrgSummary,
  OrgUsage,
  Birthday,
  CaptureForm,
  Company,
  CompanyProfile,
  Contact,
  ContactDuplicate,
  ContactProfile,
  DuplicateGroup,
  RelationItem,
  RelationKind,
  ContractTemplate,
  CustomField,
  FinanceEntry,
  FinanceMonthSummary,
  FormInvite,
  FormResponseView,
  LinkedBriefing,
  FormResponse,
  Funnel,
  Label,
  Lead,
  LeadStatus,
  Note,
  NoteListParams,
  ChecklistTemplate,
  DemandExtractMode,
  NoteDemandInput,
  NoteGroup,
  NotePermission,
  NoteLeadMention,
  NoteSpace,
  SpaceMessage,
  SpacesLive,
  RelatedNotes,
  RelatedRecordType,
  CompletionSpace,
  NPSInvite,
  NPSRating,
  NPSSummary,
  NPSSurvey,
  OptionItem,
  Product,
  ProposalAcceptance,
  ProposalShare,
  PublicFormData,
  StoredFile,
  Task,
  ToolDocument,
  ToolKey,
  User,
} from "@/types";

export interface ApiListResponse<T> {
  data: T[];
  meta?: Record<string, unknown>;
}

export interface ApiItemResponse<T> {
  data: T;
}

export interface DashboardData {
  leadsCount: number;
  openPipeline: number;
  wonValue: number;
  leadsDueToday: number;
  month: string;
  /** Resumo do CRM (negociações no alcance do usuário). */
  crm?: {
    openCount: number;
    openValue: number;
    wonMonthCount: number;
    wonMonthValue: number;
    lostMonthCount: number;
    /** % de ganhas sobre as fechadas no mês; null sem nenhuma fechada. */
    conversion: number | null;
    overdueActions: number;
  };
  /** null quando o usuário não tem acesso ao financeiro. */
  finance: {
    monthReceived: number;
    monthExpenses: number;
    monthResult: number;
    monthPending: number;
    /** Últimos 6 meses, o atual por último. */
    series?: { month: string; received: number; expenses: number; result: number }[];
  } | null;
  /** Valor ganho por dia da semana / semana do mês / mês do ano (gráfico "Resultado de vendas"). */
  salesSeries?: Record<"week" | "month" | "year", { key: string; label: string; value: number; count: number; current: boolean }[]>;
  documents: Partial<Record<ToolKey, number>>;
  birthdays: Birthday[];
  tasks: {
    pending: number;
    overdue: number;
    today?: number;
    preview: Task[];
  };
}

/** Parâmetros de listagem; o admin pode filtrar por `ownerId`. */
type ListParams = Record<string, string | undefined>;

function clean(params?: ListParams) {
  return Object.fromEntries(Object.entries(params || {}).filter(([, value]) => Boolean(value)));
}

async function listData<T>(path: string, params?: ListParams) {
  const { data } = await api.get<ApiListResponse<T>>(path, { params: clean(params) });
  return data.data;
}

async function getOne<T>(path: string, params?: ListParams) {
  const { data } = await api.get<ApiItemResponse<T>>(path, { params: clean(params) });
  return data.data;
}

async function create<T>(path: string, payload: unknown) {
  const { data } = await api.post<ApiItemResponse<T>>(path, payload);
  return data.data;
}

async function update<T>(path: string, payload: unknown) {
  const { data } = await api.patch<ApiItemResponse<T>>(path, payload);
  return data.data;
}

async function remove(path: string, params?: ListParams) {
  await api.delete(path, { params: clean(params) });
}

function crud<T>(path: string) {
  return {
    list: (params?: ListParams) => listData<T>(path, params),
    get: (id: string) => getOne<T>(`${path}/${id}`),
    create: (payload: Partial<T>) => create<T>(path, payload),
    update: (id: string, payload: Partial<T>) => update<T>(`${path}/${id}`, payload),
    remove: (id: string) => remove(`${path}/${id}`),
  };
}

function toolDocuments<T>(tool: ToolKey) {
  const path = `/tools/${tool}/documents`;
  return {
    /** A listagem não traz `data`. */
    list: (params?: ListParams) => listData<Omit<ToolDocument<T>, "data">>(path, params),
    get: (id: string) => getOne<ToolDocument<T>>(`${path}/${id}`),
    create: (payload: { title: string; data: T }) => create<ToolDocument<T>>(path, payload),
    update: (id: string, payload: { title?: string; data?: T }) => update<ToolDocument<T>>(`${path}/${id}`, payload),
    /** `asTemplate` (propostas): guarda a cópia como modelo, sem os dados do cliente. */
    duplicate: (id: string, options: { asTemplate?: boolean; title?: string } = {}) => create<ToolDocument<T>>(`${path}/${id}/duplicate`, options),
    remove: (id: string) => remove(`${path}/${id}`),
  };
}

export function isInviteCode(id: string) {
  return /^\d{6}$/.test(id);
}

export interface DistributionPayload {
  date: string;
  description: string;
  cashbox: string;
  entryId?: string;
  items: { bucketId: string; value: number; percentage?: number }[];
}

export type FinanceEntryPayload = Partial<FinanceEntry> & {
  recurring?: boolean;
  /** Só na criação: divide o valor (e os juros) em N parcelas mensais. */
  installments?: number;
  /** Só na criação: vencimento e valor bruto de cada parcela (editados no formulário). */
  schedule?: { date: string; value: number }[];
};

export interface InstallmentsPayload {
  description: string;
  client?: string;
  category: string;
  payment: string;
  cashbox: string;
  bank: string;
  notes?: string;
  leadId?: string;
  contactId?: string;
  companyId?: string;
  /** Primeira parcela (ou à vista) já recebida. */
  firstReceived?: boolean;
  installments: { value: number; date: string }[];
  /** Taxa total do cartão (R$), dividida entre as parcelas proporcionalmente. */
  cardFee?: number;
  cardFeeRate?: number;
  cardPlan?: { receive: CardReceive; installments: number };
}
export interface GoogleStatus {
  /** Integração ligada no servidor. */
  configured: boolean;
  connected: boolean;
  email: string;
}

export type UserPayload = Partial<User> & { password?: string };

export type ContactPayload = Partial<Contact> & { allowDuplicate?: boolean };

/** Contato já existente informado pela API quando o cadastro esbarra em telefone/e-mail repetido (409). */
export function duplicateOf(err: unknown): ContactDuplicate | null {
  const response = (err as { response?: { status?: number; data?: { field?: "phone" | "email"; duplicate?: ContactDuplicate } } }).response;
  const duplicate = response?.status === 409 ? response.data?.duplicate : null;
  return duplicate ? { ...duplicate, field: response?.data?.field } : null;
}

export type LeadPayload = Partial<Omit<Lead, "nextActionDate" | "valueSetAt" | "offeredValue" | "closedValue">> & {
  nextActionDate?: string | null;
  valueSetAt?: string | null;
  offeredValue?: number | null;
  closedValue?: number | null;
};

export const resources = {
  dashboard: (params?: ListParams) => getOne<DashboardData>("/dashboard", params),
  settings: {
    get: () => getOne<AppSettings>("/settings"),
    update: (payload: Partial<AppSettings>) => update<AppSettings>("/settings", payload),
  },
  options: {
    list: (lists?: string[]) => listData<OptionItem>("/options", { lists: lists?.join(",") }),
    create: (payload: Pick<OptionItem, "list" | "label"> & Partial<Pick<OptionItem, "color" | "meta">>) =>
      create<OptionItem>("/options", payload),
    update: (id: string, payload: Partial<Pick<OptionItem, "label" | "color" | "meta">>) =>
      update<OptionItem>(`/options/${id}`, payload),
    remove: (id: string) => remove(`/options/${id}`),
    reorder: async (list: string, ids: string[]) => {
      await api.put("/options/reorder", { list, ids });
    },
  },
  orgs: {
    list: () => listData<OrgSummary>("/orgs"),
    create: (payload: { name: string; logo?: string; color?: string; copyFrom?: string; kind?: OrgKind; modules?: ModuleKey[] }) => create<OrgSummary>("/orgs", payload),
    update: (id: string, payload: Partial<Pick<OrgSummary, "name" | "logo" | "color" | "isActive" | "kind" | "modules">>) => update<OrgSummary>(`/orgs/${id}`, payload),
    usage: (id: string) => api.get<{ data: OrgUsage }>(`/orgs/${id}/usage`).then((response) => response.data.data),
    remove: (id: string, payload: { confirmName: string; confirmMembers?: boolean }) => api.delete(`/orgs/${id}`, { data: payload }),
  },
  customFields: crud<CustomField>("/custom-fields"),
  users: {
    ...crud<User>("/users"),
    create: (payload: UserPayload) => create<User>("/users", payload),
    update: (id: string, payload: UserPayload) => update<User>(`/users/${id}`, payload),
  },
  roles: {
    /** `scope: "managed"` = funções de todas as empresas que o administrador gerencia. */
    list: (params?: { scope?: "managed" }) => listData<UserRoleDef>("/roles", params),
    create: (payload: Pick<UserRoleDef, "name" | "description" | "base" | "access">) => create<UserRoleDef>("/roles", payload),
    update: (id: string, payload: Partial<Pick<UserRoleDef, "name" | "description" | "base" | "access">>) => update<UserRoleDef>(`/roles/${id}`, payload),
    /** `reassignTo` = função para quem ainda usa esta. */
    remove: (id: string, reassignTo?: string) => remove(`/roles/${id}`, reassignTo ? { reassignTo } : undefined),
  },
  contacts: {
    ...crud<Contact>("/contacts"),
    /** `allowDuplicate` salva mesmo havendo outro contato com o mesmo telefone/e-mail (senão a API responde 409). */
    create: (payload: ContactPayload) => create<Contact>("/contacts", payload),
    update: (id: string, payload: ContactPayload) => update<Contact>(`/contacts/${id}`, payload),
    /** Cria o contato ou, se já existir um com o mesmo telefone/e-mail, devolve o que já existe. */
    createOrReuse: async (payload: ContactPayload) => {
      try {
        return await create<Contact>("/contacts", payload);
      } catch (err) {
        const existing = duplicateOf(err);
        if (!existing) throw err;
        return getOne<Contact>(`/contacts/${existing._id}`);
      }
    },
    profile: (id: string) => getOne<ContactProfile>(`/contacts/${id}/profile`),
    formResponses: (id: string) => getOne<{ responses: FormResponseView[]; briefings: LinkedBriefing[] }>(`/contacts/${id}/form-responses`),
    duplicates: () => listData<DuplicateGroup>("/contacts/duplicates"),
    /** Mescla `fromId` neste contato (o outro é excluído). */
    merge: (id: string, fromId: string) => create<Contact>(`/contacts/${id}/merge`, { fromId }),
  },
  relations: {
    list: (kind: RelationKind, id: string) => listData<RelationItem>("/relations", { kind, id }),
    create: (payload: { from: { kind: RelationKind; id: string }; to: { kind: RelationKind; id: string }; type: string; note?: string }) =>
      create<{ _id: string }>("/relations", payload),
    remove: (id: string) => remove(`/relations/${id}`),
  },
  companies: {
    ...crud<Company>("/companies"),
    profile: (id: string) => getOne<CompanyProfile>(`/companies/${id}/profile`),
  },
  products: crud<Product>("/products"),
  labels: crud<Label>("/labels"),
  funnels: {
    ...crud<Funnel>("/funnels"),
    reorder: async (ids: string[]) => {
      await api.put("/funnels/reorder", { ids });
    },
  },
  leads: {
    list: (params?: ListParams) => listData<Lead>("/leads", params),
    get: (id: string) => getOne<Lead>(`/leads/${id}`),
    create: (payload: LeadPayload) => create<Lead>("/leads", payload),
    update: (id: string, payload: LeadPayload) => update<Lead>(`/leads/${id}`, payload),
    remove: (id: string) => remove(`/leads/${id}`),
    /** Perder a negociação exige o motivo (`loss`). */
    setStatus: (id: string, status: LeadStatus, loss?: { lostReason: string; lostNote?: string }) =>
      create<Lead>(`/leads/${id}/status`, { status, ...loss }),
    addComment: (id: string, text: string) => create<Lead>(`/leads/${id}/comments`, { text }),
    updateComment: (id: string, commentId: string, text: string) =>
      update<Lead>(`/leads/${id}/comments/${commentId}`, { text }),
    formInvites: (id: string) => listData<FormInvite>(`/leads/${id}/form-invites`),
    formResponses: (id: string) => listData<FormResponseView>(`/leads/${id}/form-responses`),
    sendForm: (id: string, formId: string) => create<FormInvite>(`/leads/${id}/form-invites`, { formId }),
    removeComment: async (id: string, commentId: string) => {
      const { data } = await api.delete<ApiItemResponse<Lead>>(`/leads/${id}/comments/${commentId}`);
      return data.data;
    },
  },
  tasks: crud<Task>("/tasks"),
  /** Agenda própria ou, com `team`, a da equipe (o servidor recusa quem não pode). */
  agenda: (scope?: "team") => getOne<AgendaData>("/agenda", { scope }),
  /** Eventos do Google Agenda de quem conectou a conta (dos outros, só "Ocupado"). */
  agendaGoogle: (from: string, to: string, scope?: "team") => getOne<GoogleAgendaItem[]>("/agenda/google", { from, to, scope }),
  agendaRules: {
    /** Conflitos e agendas fechadas de quem vai participar, com um horário livre por perto. */
    check: (payload: { date: string; time: string; duration: number; userIds: string[]; ignoreId?: string }) => create<AgendaCheck>("/agenda/check", payload),
    close: (dates: string[]) => create<{ dates: string[] }>("/agenda/closures", { dates }),
    reopen: (dates: string[]) => create<{ ok: boolean }>("/agenda/closures/reopen", { dates }),
  },
  google: {
    status: () => getOne<GoogleStatus>("/google/status"),
    connectUrl: async () => (await getOne<{ url: string }>("/google/connect")).url,
    disconnect: () => remove("/google"),
  },
  notes: {
    /** Filtros opcionais: espaço ("none" = sem espaço), tipo, busca e os do histórico/mural (ver NoteListParams). */
    list: (params?: NoteListParams) => listData<Note>("/notes", params as ListParams),
    /** Modelos de checklist dos pareceres. */
    checklistTemplates: crud<ChecklistTemplate>("/checklist-templates"),
    get: (id: string) => getOne<Note>(`/notes/${id}`),
    /** Negociações em aberto para mencionar numa nota (alcance do CRM da pessoa). */
    searchLeads: (q = "") => listData<NoteLeadMention>("/notes/leads", q ? { q } : undefined),
    /** Notas do Obsidian: envia os arquivos e, no fim, liga os [[links]] entre elas. */
    obsidian: {
      import: async (payload: { vault: string; files: { path: string; content: string }[]; spaceId?: string; shared?: boolean }) =>
        (await api.post<ApiItemResponse<ObsidianImportResult>>("/notes/obsidian/import", payload)).data.data,
      link: async (vault: string) => (await api.post<ApiItemResponse<{ linked: number }>>("/notes/obsidian/links", { vault })).data.data,
    },
    /** Notas criadas hoje que a pessoa vê (para o painel). */
    today: (spaceId?: string) => listData<Note>("/notes/today", spaceId ? { spaceId } : undefined),
    spaces: crud<NoteSpace & { resetMembers?: boolean }>("/note-spaces"),
    /** Pessoas do espaço: adicionar, trocar o papel (Pode editar / Só leitura), remover e convidar por e-mail. */
    spaceMembers: {
      add: (spaceId: string, userId: string, role: "editor" | "viewer" = "editor") => create<NoteSpace>(`/note-spaces/${spaceId}/members`, { userId, role }),
      setRole: (spaceId: string, userId: string, role: "editor" | "viewer") => update<NoteSpace>(`/note-spaces/${spaceId}/members/${userId}`, { role }),
      remove: async (spaceId: string, userId: string) => (await api.delete<ApiItemResponse<NoteSpace>>(`/note-spaces/${spaceId}/members/${userId}`)).data.data,
      invite: async (spaceId: string, email: string) =>
        (await api.post<ApiItemResponse<NoteSpace> & { meta?: { added: boolean; emailSent: boolean } }>(`/note-spaces/${spaceId}/invites`, { email })).data,
      cancelInvite: async (spaceId: string, inviteId: string) => (await api.delete<ApiItemResponse<NoteSpace>>(`/note-spaces/${spaceId}/invites/${inviteId}`)).data.data,
    },
    /** Conversa do espaço: ?after= traz só as novas (polling), ?before= as anteriores. */
    messages: {
      list: (spaceId: string, params?: { after?: string; before?: string; q?: string }) => listData<SpaceMessage>(`/note-spaces/${spaceId}/messages`, params),
      create: (spaceId: string, text: string) => create<SpaceMessage>(`/note-spaces/${spaceId}/messages`, { text }),
      remove: (spaceId: string, id: string) => remove(`/note-spaces/${spaceId}/messages/${id}`),
    },
    /** Não lidas por conversa e presença de quem divide um espaço comigo. */
    live: () => getOne<SpacesLive>("/note-spaces/live"),
    markRead: async (spaceId: string) => {
      await api.post(`/note-spaces/${spaceId}/read`);
    },
    setFavorite: async (userId: string, on: boolean) => {
      await api.put(`/presence/favorites/${userId}`, { on });
    },
    /** Sai sem deixar rascunho: apaga a nota só se ela estiver mesmo em branco. */
    discardBlank: async (id: string) => {
      await api.delete(`/notes/${id}`, { params: { blank: "1" } });
    },
    /** Notas, pareceres e mensagens que vinculam ou mencionam o registro (só o que a pessoa pode ver). */
    related: (type: RelatedRecordType, id: string) => getOne<RelatedNotes>("/notes/related", { type, id }),
    completionSpace: {
      get: (projectId: string) => getOne<CompletionSpace>(`/projects/${projectId}/completion-space`),
      /** "" = padrão (Espaço Produção); "none" = não avisar. */
      set: async (projectId: string, spaceId: string) => (await api.put<ApiItemResponse<CompletionSpace>>(`/projects/${projectId}/completion-space`, { spaceId })).data.data,
    },
    create: (payload: Partial<Note>) => create<Note>("/notes", payload),
    update: (id: string, payload: Partial<Note>) => update<Note>(`/notes/${id}`, payload),
    remove: (id: string) => remove(`/notes/${id}`),
    /** Move para outro grupo (vazio = sem grupo). */
    move: async (id: string, groupId: string) => {
      const { data } = await api.put<ApiItemResponse<Note>>(`/notes/${id}/group`, { groupId });
      return data.data;
    },
    /** Adiciona ou troca a permissão de alguém. */
    share: (id: string, userId: string, permission: NotePermission = "view") => create<Note>(`/notes/${id}/share`, { userId, permission }),
    unshare: async (id: string, userId: string) => {
      await api.delete(`/notes/${id}/share/${userId}`);
    },
    groups: crud<NoteGroup>("/note-groups"),
    /** Separa as demandas da ata (guarda a lista na anotação). "local" é grátis; "ai" usa o Claude. */
    extractDemands: async (id: string, mode: DemandExtractMode = "local") => {
      const { data } = await api.post<ApiItemResponse<Note>>(`/notes/${id}/demands/extract`, { mode }, { timeout: mode === "ai" ? 150_000 : 30_000 });
      return data.data;
    },
    /** Se dá para refinar as demandas com o Claude (chave da Anthropic configurada). */
    demandsAiAvailable: async () => {
      const { data } = await api.get<ApiItemResponse<{ available: boolean }>>("/notes/demands/ai-available");
      return data.data.available;
    },
    /** Cadastra a demanda como atividade. */
    registerDemand: async (id: string, demandId: string, payload: NoteDemandInput) => {
      const { data } = await api.post<ApiItemResponse<{ note: Note; task: Task }>>(`/notes/${id}/demands/${demandId}/register`, payload);
      return data.data;
    },
    dismissDemand: async (id: string, demandId: string) => {
      const { data } = await api.delete<ApiItemResponse<Note>>(`/notes/${id}/demands/${demandId}`);
      return data.data;
    },
  },
  nps: {
    surveys: crud<NPSSurvey>("/nps/surveys"),
    ratings: async (params?: ListParams) => {
      const { data } = await api.get<ApiListResponse<NPSRating>>("/nps/ratings", { params: clean(params) });
      return { ratings: data.data, summary: data.meta as unknown as NPSSummary };
    },
    removeRating: (id: string) => remove(`/nps/ratings/${id}`),
    invite: (payload: { surveyId: string; contactId: string; leadId?: string }) => create<NPSInvite>("/nps/invites", payload),
  },
  assistant: {
    /** Pergunta ao assistente (a última mensagem); as anteriores vão como histórico. */
    chat: async (messages: { role: "user" | "assistant"; content: string }[]) => {
      const { data } = await api.post<ApiItemResponse<{ reply: string; sources: string[]; actions?: AssistantAction[] }>>("/assistant/chat", { messages });
      return data.data;
    },
    /** Confirma uma criação proposta pelo Claude. */
    confirm: async (action: Pick<AssistantAction, "kind" | "input">) => {
      const { data } = await api.post<ApiItemResponse<AssistantAction>>("/assistant/actions", { kind: action.kind, input: action.input });
      return data.data;
    },
  },
  notifications: {
    list: () => getOne<{ items: AppNotification[]; unread: number }>("/notifications"),
    read: async (ids?: string[]) => {
      await api.post("/notifications/read", ids ? { ids } : {});
    },
    prefs: () => getOne<NotificationPrefs>("/notifications/prefs"),
    updatePrefs: (payload: Partial<NotificationPrefs>) => update<NotificationPrefs>("/notifications/prefs", payload),
  },
  weeklyReport: {
    /** Envia o relatório agora (para mim ou para os destinatários configurados). */
    test: async (toMe: boolean) => {
      await api.post("/settings/weekly-report/test", { toMe });
    },
  },
  demandReport: {
    /** Manda o relatório de demandas para quem está logado. */
    test: async () => {
      await api.post("/settings/demand-report/test");
    },
  },
  scheduling: {
    links: () => listData<SchedulingLink>("/scheduling/links"),
    createLink: (payload: Partial<SchedulingLink>) => create<SchedulingLink>("/scheduling/links", payload),
    updateLink: (id: string, payload: Partial<SchedulingLink>) => update<SchedulingLink>(`/scheduling/links/${id}`, payload),
    removeLink: (id: string) => remove(`/scheduling/links/${id}`),
    bookings: () => listData<Booking>("/scheduling/bookings"),
    cancelBooking: (id: string) => create<Booking>(`/scheduling/bookings/${id}/cancel`, {}),
    /** O que já está ocupado na agenda de quem está logado (para escolher horário). */
    busy: (date: string, days = 1) => getOne<{ google: string; items: BusyItem[] }>("/scheduling/busy", { date, days: String(days) }),
  },
  publicSchedule: {
    get: (slug: string, from?: string, days = 14) => getOne<PublicSchedule>(`/public/schedule/${slug}`, { from, days: String(days) }),
    book: (slug: string, payload: { start: string; name: string; email: string; phone: string; notes: string }) =>
      create<{ start: string; end: string; title: string; location: string }>(`/public/schedule/${slug}/book`, payload),
  },
  publicNps: {
    get: (token: string) =>
      getOne<{ status: "pending" | "answered"; contactFirstName: string; survey: Pick<NPSSurvey, "name" | "question" | "commentPrompt" | "thankYouMessage" | "logo" | "accentColor"> }>(
        `/public/nps/${token}`,
      ),
    respond: (token: string, rating: number, comment: string) => create<{ ok: boolean }>(`/public/nps/${token}`, { rating, comment }),
  },
  forms: {
    ...crud<CaptureForm>("/forms"),
    responses: (id: string) => listData<FormResponse>(`/forms/${id}/responses`),
    removeResponse: (id: string, responseId: string) => remove(`/forms/${id}/responses/${responseId}`),
  },
  publicForms: {
    /** Código de 6 dígitos = formulário enviado pela negociação; senão, link público do formulário. */
    get: (id: string) => getOne<PublicFormData>(isInviteCode(id) ? `/public/form-invites/${id}` : `/public/forms/${id}`),
    submit: (id: string, answers: Record<string, unknown>, website = "", sessionId = "") =>
      create<{ message: string }>(isInviteCode(id) ? `/public/form-invites/${id}` : `/public/forms/${id}/responses`, {
        answers,
        website,
        sessionId,
      }),
    /** Salva o que já foi respondido (a cada pergunta); `step` = pergunta em que a pessoa está. */
    saveProgress: (id: string, payload: { sessionId: string; answers: Record<string, unknown>; step: number; website?: string }) =>
      create<{ status: string }>(isInviteCode(id) ? `/public/form-invites/${id}/progress` : `/public/forms/${id}/progress`, payload),
    /** Progresso salvo desta sessão do navegador (null = nada salvo). */
    progress: (id: string, sessionId: string) =>
      getOne<{ answers: Record<string, string | string[] | boolean>; lastStep: number; status: "partial" | "complete" } | null>(
        `/public/forms/${id}/progress/${sessionId}`,
      ),
  },
  finance: {
    entries: async (month: string, params?: ListParams) => {
      const { data } = await api.get<ApiListResponse<FinanceEntry>>("/finance/entries", {
        params: clean({ ...params, month }),
      });
      return { entries: data.data, goal: Number(data.meta?.goal) || 0 };
    },
    yearEntries: (year: string, params?: ListParams) => listData<FinanceEntry>("/finance/entries", { ...params, year }),
    /** Lançamentos (parcelas) ligados a uma negociação. */
    leadEntries: (leadId: string) => listData<FinanceEntry>("/finance/entries", { leadId }),
    /** Parcelas de uma mesma compra/venda parcelada. */
    groupEntries: (groupId: string) => listData<FinanceEntry>("/finance/entries", { groupId }),
    createInstallments: (payload: InstallmentsPayload) => create<FinanceEntry[]>("/finance/installments", payload),
    /** Últimas taxas de cartão usadas (para pré-preencher). */
    cardFees: () => listData<CardFeeMemory>("/finance/card-fees"),
    /** Importação de planilha: `dryRun` só analisa (prévia); sem ele, cria os lançamentos num lote. */
    importPreview: (payload: ImportPayload) => create<{ results: ImportRowResult[] }>("/finance/import", { ...payload, dryRun: true }),
    importEntries: (payload: ImportPayload) => create<ImportSummary>("/finance/import", payload),
    imports: () => listData<ImportBatch>("/finance/imports"),
    undoImport: async (batchId: string) => {
      const { data } = await api.delete<ApiItemResponse<{ deleted: number }>>(`/finance/import/${batchId}`);
      return data.data;
    },
    createEntry: (payload: FinanceEntryPayload) => create<FinanceEntry>("/finance/entries", payload),
    updateEntry: (id: string, payload: FinanceEntryPayload) => update<FinanceEntry>(`/finance/entries/${id}`, payload),
    /** `scope: "series"` encerra a recorrência; sem ele, só pula o mês. */
    removeEntry: (id: string, scope?: "series" | "installments") => remove(`/finance/entries/${id}`, { scope }),
    summary: (year: string, params?: ListParams) =>
      getOne<{ year: string; months: FinanceMonthSummary[] }>("/finance/summary", { ...params, year }),
    distribution: (params?: ListParams) =>
      getOne<{ buckets: DistributionBucket[]; movements: BucketMovement[]; undistributed?: FinanceEntry[] }>("/finance/distribution", params),
    saveBuckets: async (buckets: (Pick<DistributionBucket, "name" | "percentage" | "color"> & { _id?: string })[]) => {
      const { data } = await api.put<ApiItemResponse<DistributionBucket[]>>("/finance/distribution/buckets", { buckets });
      return data.data;
    },
    distribute: (payload: DistributionPayload) => create<BucketMovement[]>("/finance/distributions", payload),
    withdraw: (payload: { bucketId: string; value: number; date: string; description: string; cashbox: string }) =>
      create<BucketMovement>("/finance/bucket-movements", payload),
    removeMovement: (id: string) => remove(`/finance/bucket-movements/${id}`),
    setGoal: async (month: string, value: number, cashbox = "") => {
      const { data } = await api.put<ApiItemResponse<{ value: number }>>(`/finance/goals/${month}`, { value, cashbox });
      return data.data;
    },
  },
  tools: {
    proposals: toolDocuments("proposal"),
    contracts: toolDocuments("contract"),
    budgets: toolDocuments("budget"),
    briefings: toolDocuments("briefing"),
    scripts: toolDocuments("script"),
    /** Link público da proposta (/p/<token>) e as visualizações do cliente. */
    proposalShare: {
      get: (id: string) => getOne<ProposalShare>(`/tools/proposal/documents/${id}/share`),
      create: (id: string, regenerate = false) => create<ProposalShare>(`/tools/proposal/documents/${id}/share`, { regenerate }),
      disable: async (id: string) => {
        const { data } = await api.delete<ApiItemResponse<ProposalShare>>(`/tools/proposal/documents/${id}/share`);
        return data.data;
      },
    },
  },
  /** Proposta aberta pelo cliente no link público (sem login). */
  publicProposals: {
    get: (token: string) =>
      getOne<{ title: string; data: Record<string, unknown>; accepted: ProposalAcceptance | null }>(`/public/proposals/${token}`),
    accept: (token: string, payload: { name: string; comment?: string }) =>
      create<ProposalAcceptance>(`/public/proposals/${token}/accept`, payload),
  },
  contractTemplates: crud<ContractTemplate>("/contract-templates"),
  files: {
    list: (params?: ListParams) => listData<StoredFile>("/files", params),
    register: (payload: Partial<StoredFile>) => create<StoredFile>("/files", payload),
    update: (id: string, payload: Partial<StoredFile>) => update<StoredFile>(`/files/${id}`, payload),
    remove: (id: string) => remove(`/files/${id}`),
  },
};
