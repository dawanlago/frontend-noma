export type ActionKind = "tarefa" | "roteiro" | "lancamento" | "negociacao";

/** Criação proposta (ou feita) pelo Claude no Assistente. */
export interface AssistantAction {
  id: string;
  kind: ActionKind;
  title: string;
  lines: { label: string; value: string }[];
  input: Record<string, unknown>;
  /** "dismissed" só existe nesta tela: a pessoa descartou a proposta. */
  status: "pending" | "created" | "dismissed";
  link?: string;
}

export const ACTION_LABELS: Record<ActionKind, string> = {
  tarefa: "Tarefa",
  roteiro: "Roteiro",
  lancamento: "Lançamento financeiro",
  negociacao: "Negociação",
};

const STATUS_NOTE: Record<AssistantAction["status"], string> = {
  pending: "aguardando a pessoa confirmar",
  created: "criado no sistema",
  dismissed: "descartado pela pessoa",
};

/** Situação das criações que vai junto no histórico, para o Claude saber o que foi feito. */
export function actionNote(actions?: AssistantAction[]) {
  if (!actions?.length) return "";
  return `\n\n[${actions
    .map((item) => `${ACTION_LABELS[item.kind]} "${item.title}": ${STATUS_NOTE[item.status]}. Pedido: ${JSON.stringify(item.input).slice(0, 1500)}`)
    .join("\n")}]`;
}
