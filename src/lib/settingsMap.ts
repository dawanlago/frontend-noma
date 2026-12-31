import type { IconType } from "react-icons";
import {
  HiOutlineAdjustmentsHorizontal,
  HiOutlineBanknotes,
  HiOutlineBuildingOffice2,
  HiOutlineCalendarDays,
  HiOutlineChartBar,
  HiOutlineChatBubbleLeftRight,
  HiOutlineCheckBadge,
  HiOutlineClipboardDocumentList,
  HiOutlineCodeBracket,
  HiOutlineDocumentText,
  HiOutlineFaceSmile,
  HiOutlineFlag,
  HiOutlineFunnel,
  HiOutlineListBullet,
  HiOutlinePaintBrush,
  HiOutlinePencilSquare,
  HiOutlinePuzzlePiece,
  HiOutlineReceiptPercent,
  HiOutlineSparkles,
  HiOutlineTag,
  HiOutlineUserGroup,
} from "react-icons/hi2";
import { normalize } from "@/components/layout/navigation";
import type { ModuleKey } from "@/types";
import { OPTION_LISTS } from "./options";

export interface SettingsItem {
  href: string;
  title: string;
  /** Uma linha curta: o que dá para mudar ali. */
  hint: string;
  icon: IconType;
  /** Outros nomes que a pessoa pode digitar na busca. */
  keywords?: string[];
  adminOnly?: boolean;
  superOnly?: boolean;
  /** Ajuste que fica em outra tela do sistema: exige acesso a ela. */
  module?: ModuleKey;
  /** Nome da tela em que o ajuste fica, quando não é em Configurações. */
  place?: string;
}

export interface SettingsGroup {
  id: string;
  title: string;
  items: SettingsItem[];
  /** Listas de opções do assunto (atalho direto para cada uma). */
  lists: { key: string; title: string; description: string; href: string }[];
}

/** Listas que têm tela própria, com os textos de cada item. */
const LIST_PAGES: Record<string, string> = {
  prospectSegment: "/configuracoes/prospeccao?aba=areas",
  prospectOpportunity: "/configuracoes/prospeccao?aba=oportunidades",
  prospectGoal: "/configuracoes/prospeccao?aba=objetivos",
};

const listsOf = (...areas: string[]) =>
  OPTION_LISTS.filter((list) => areas.includes(list.area)).map((list) => ({
    key: list.key,
    title: list.title,
    description: list.description,
    href: LIST_PAGES[list.key] || `/configuracoes/opcoes?lista=${list.key}`,
  }));

/** Todos os ajustes do sistema, por assunto. A tela de Configurações, o menu lateral e a busca saem daqui. */
export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    id: "empresa",
    title: "Empresa e equipe",
    items: [
      { href: "/configuracoes/geral#produtora", title: "Nome e marca", hint: "Nome da produtora, logo e cores dos documentos", icon: HiOutlinePaintBrush, keywords: ["identidade visual", "logotipo", "cor", "geral"] },
      { href: "/usuarios", title: "Usuários e acessos", hint: "Quem entra no sistema e o que cada um vê", icon: HiOutlineUserGroup, adminOnly: true, keywords: ["equipe", "permissão", "convidar", "senha", "função", "cargo"] },
      { href: "/configuracoes/empresas", title: "Empresas do grupo", hint: "Criar e editar as contas de cada empresa", icon: HiOutlineBuildingOffice2, superOnly: true, keywords: ["crm novo", "conta", "módulos", "pessoa física"] },
    ],
    lists: [],
  },
  {
    id: "vendas",
    title: "Vendas",
    items: [
      { href: "/configuracoes/funis", title: "Funis e etapas", hint: "Etapas do CRM, ordem e responsável", icon: HiOutlineFunnel, keywords: ["crm", "coluna", "microetapa", "pipeline"] },
      { href: "/configuracoes/etiquetas", title: "Etiquetas", hint: "Nome e cor das etiquetas das negociações", icon: HiOutlineTag, keywords: ["tag", "cor"] },
      { href: "/configuracoes/prospeccao", title: "Mensagens da prospecção", hint: "Áreas e nichos, oportunidades e objetivos", icon: HiOutlineChatBubbleLeftRight, keywords: ["segmento", "nicho", "área", "abordagem", "texto pronto"] },
      { href: "/formularios", title: "Formulários", hint: "Perguntas enviadas aos clientes", icon: HiOutlineClipboardDocumentList, module: "formularios", place: "Formulários", keywords: ["briefing", "typeform"] },
      { href: "/nps", title: "Pesquisas NPS", hint: "Pesquisa de satisfação", icon: HiOutlineFaceSmile, module: "nps", place: "NPS", keywords: ["satisfação", "nota"] },
    ],
    lists: listsOf("CRM", "Prospecção"),
  },
  {
    id: "financeiro",
    title: "Financeiro e contratos",
    items: [
      { href: "/configuracoes/geral#juros", title: "Juros e multa por atraso", hint: "Percentuais e dias de carência", icon: HiOutlineReceiptPercent, keywords: ["atraso", "carência", "cobrança"] },
      { href: "/financeiro", title: "Meta do mês e distribuição", hint: "Quanto faturar e como dividir o que entra", icon: HiOutlineFlag, module: "financeiro", place: "Financeiro", keywords: ["meta", "divisão", "lucro", "conta azul"] },
      { href: "/configuracoes/contratos", title: "Modelos de contrato", hint: "Texto do contrato padrão e outros modelos", icon: HiOutlineDocumentText, keywords: ["cláusula", "contrato base"] },
    ],
    lists: listsOf("Financeiro", "Produtos", "Orçamento"),
  },
  {
    id: "rotina",
    title: "Rotina e produção",
    items: [
      { href: "/projetos", title: "Ao concluir uma demanda", hint: "Quem avisar e para onde vai o cartão: no ⋯ do quadro", icon: HiOutlineCheckBadge, module: "projetos", place: "Projetos", keywords: ["finalizar", "aviso", "predefinição", "etapa final"] },
      { href: "/agenda?agendamento=1", title: "Link de agendamento", hint: "Horários livres para o cliente marcar reunião", icon: HiOutlineCalendarDays, module: "agenda", place: "Agenda", keywords: ["calendly", "horário", "google agenda", "reunião"] },
    ],
    lists: listsOf("Rotina", "Briefing"),
  },
  {
    id: "cadastros",
    title: "Cadastros e campos",
    items: [
      { href: "/configuracoes/campos", title: "Campos personalizados", hint: "Campos extras em negociações, contatos e outros", icon: HiOutlineAdjustmentsHorizontal, keywords: ["campo novo", "pergunta"] },
      { href: "/configuracoes/opcoes", title: "Todas as listas de opções", hint: "O que aparece nos campos de seleção", icon: HiOutlineListBullet, keywords: ["seleção", "categoria"] },
    ],
    lists: listsOf("Base de dados"),
  },
  {
    id: "avisos",
    title: "E-mails e conexões",
    items: [
      { href: "/configuracoes/relatorio", title: "Relatórios por e-mail", hint: "Dia, horário e quem recebe", icon: HiOutlineChartBar, keywords: ["relatório de demandas", "relatório semanal", "envio", "horário"] },
      { href: "/configuracoes/integracoes#zapi", title: "WhatsApp", hint: "Conexão com a Z-API", icon: HiOutlinePuzzlePiece, adminOnly: true, keywords: ["integração", "zapi", "número"] },
      { href: "/configuracoes/integracoes#assinafy", title: "Assinatura de contratos", hint: "Conexão com a Assinafy", icon: HiOutlinePencilSquare, adminOnly: true, keywords: ["integração", "assinafy", "assinar"] },
      { href: "/configuracoes/integracoes#anthropic", title: "Claude", hint: "Chave e o que ele pode criar", icon: HiOutlineSparkles, adminOnly: true, keywords: ["integração", "inteligência artificial", "ia", "assistente", "anthropic"] },
      { href: "/financeiro", title: "Conta Azul", hint: "Botão no topo do Financeiro", icon: HiOutlineBanknotes, adminOnly: true, module: "financeiro", place: "Financeiro", keywords: ["integração", "contabilidade"] },
      { href: "/configuracoes/automacao", title: "Automação e API", hint: "Tokens para outros sistemas enviarem leads", icon: HiOutlineCodeBracket, adminOnly: true, keywords: ["integração", "make", "json", "token"] },
    ],
    lists: [],
  },
];

/** Grupos só com o que a pessoa pode abrir. */
export function visibleSettings(access: { isAdmin: boolean; isSuper: boolean; can: (module: ModuleKey) => boolean }): SettingsGroup[] {
  return SETTINGS_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => (!item.adminOnly || access.isAdmin) && (!item.superOnly || access.isSuper) && (!item.module || access.can(item.module)),
    ),
  })).filter((group) => group.items.length || group.lists.length);
}

export interface SettingsHit {
  key: string;
  href: string;
  title: string;
  hint: string;
  group: string;
}

/** Busca por nome, descrição ou apelido; quem bate no título vem primeiro. */
export function searchSettings(groups: SettingsGroup[], query: string): SettingsHit[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits: (SettingsHit & { score: number })[] = [];
  const consider = (hit: SettingsHit, extra: string[]) => {
    const title = normalize(hit.title);
    const all = normalize([hit.title, hit.hint, hit.group, ...extra].join(" "));
    if (!words.every((word) => all.includes(word))) return;
    hits.push({ ...hit, score: words.every((word) => title.includes(word)) ? 0 : 1 });
  };
  groups.forEach((group) => {
    group.items.forEach((item) => consider({ key: item.title, href: item.href, title: item.title, hint: item.hint, group: group.title }, item.keywords || []));
    group.lists.forEach((list) => consider({ key: list.key, href: list.href, title: list.title, hint: list.description, group: `${group.title} · lista` }, []));
  });
  return hits.sort((a, b) => a.score - b.score);
}
