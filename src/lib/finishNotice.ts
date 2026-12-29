import { api } from "./api";

/** Por onde avisar ao concluir uma demanda. */
export type NoticeChannel = "system" | "email" | "whatsapp";

/** Quem avisar ao concluir (canais vazios = ninguém; sem valor = aviso padrão). */
export interface FinishNotice {
  channels: NoticeChannel[];
  userIds: string[];
  emails: string[];
  phones: string[];
}

export interface CompletionSpaceOption {
  _id: string;
  name: string;
}

/** Predefinição de aviso, compartilhada com a equipe ("space": "" = o do projeto, "none" = não avisar). */
export interface NoticePreset {
  _id: string;
  name: string;
  notice: FinishNotice;
  space: string;
  createdBy: string;
}

export interface FinishOptions {
  people: { _id: string; name: string; avatarUrl: string; whatsapp: boolean }[];
  /** Quem recebe quando ninguém escolhe. */
  defaultIds: string[];
  channels: { email: boolean; whatsapp: boolean };
  spaces: CompletionSpaceOption[];
  /** Espaço que recebe a conclusão hoje (null = nenhum). */
  space: CompletionSpaceOption | null;
  /** Padrão guardado no quadro. */
  notice: FinishNotice | null;
  presets: NoticePreset[];
  /** Administração: apaga predefinições de qualquer pessoa. */
  canManagePresets: boolean;
}

/** Espaços para escolher (inclui o do quadro, mesmo sem participar dele). */
export function spaceChoices(options: Pick<FinishOptions, "spaces" | "space">): CompletionSpaceOption[] {
  const { space, spaces } = options;
  return space && !spaces.some((item) => item._id === space._id) ? [...spaces, space] : spaces;
}

export const finishApi = {
  options: async (params: { taskId?: string; projectId?: string }) => (await api.get<{ data: FinishOptions }>("/finish-options", { params })).data.data,
  savePreset: async (payload: { name: string; notice: FinishNotice; space: string }) => (await api.post<{ data: NoticePreset }>("/finish-presets", payload)).data.data,
  removePreset: async (id: string) => {
    await api.delete(`/finish-presets/${id}`);
  },
  spaces: async () => (await api.get<{ data: CompletionSpaceOption[] }>("/completion-spaces")).data.data,
};

/** Rascunho do formulário "Quem avisar". */
export interface NoticeDraft {
  mode: "default" | "custom" | "none";
  channels: NoticeChannel[];
  userIds: string[];
  emails: string;
  phones: string;
}

export function noticeDraft(notice: FinishNotice | null, options: Pick<FinishOptions, "defaultIds">): NoticeDraft {
  if (!notice) return { mode: "default", channels: ["system"], userIds: options.defaultIds, emails: "", phones: "" };
  return {
    mode: notice.channels.length ? "custom" : "none",
    channels: notice.channels.length ? notice.channels : ["system"],
    userIds: notice.channels.length ? notice.userIds : options.defaultIds,
    emails: notice.emails.join(", "),
    phones: notice.phones.join(", "),
  };
}

const split = (value: string) => value.split(/[,;\n]+/).map((item) => item.trim()).filter(Boolean);

/** O que enviar (null = padrão) ou a mensagem do que falta. */
export function noticeFromDraft(draft: NoticeDraft): { notice: FinishNotice | null } | { error: string } {
  if (draft.mode === "default") return { notice: null };
  if (draft.mode === "none") return { notice: { channels: [], userIds: [], emails: [], phones: [] } };
  if (!draft.channels.length) return { error: "Marque por onde avisar: sistema, e-mail ou WhatsApp." };
  const emails = draft.channels.includes("email") ? split(draft.emails) : [];
  const phones = draft.channels.includes("whatsapp") ? split(draft.phones) : [];
  const badEmail = emails.find((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
  if (badEmail) return { error: `E-mail inválido: ${badEmail}` };
  const badPhone = phones.find((phone) => {
    const digits = phone.replace(/\D/g, "").length;
    return digits < 10 || digits > 15;
  });
  if (badPhone) return { error: `Número inválido: ${badPhone}. Use DDD + número.` };
  if (emails.length > 5 || phones.length > 5) return { error: "Até 5 contatos de fora por aviso." };
  if (!draft.userIds.length && !emails.length && !phones.length) return { error: "Escolha quem vai receber o aviso." };
  return { notice: { channels: draft.channels, userIds: draft.userIds, emails, phones } };
}
