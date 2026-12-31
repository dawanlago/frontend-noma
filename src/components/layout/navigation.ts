import type { ModuleKey } from "@/types";
import AccountBalanceWalletOutlined from "@mui/icons-material/AccountBalanceWalletOutlined";
import AssignmentOutlined from "@mui/icons-material/AssignmentOutlined";
import MovieCreationOutlined from "@mui/icons-material/MovieCreationOutlined";
import CalculateOutlined from "@mui/icons-material/CalculateOutlined";
import DescriptionOutlined from "@mui/icons-material/DescriptionOutlined";
import GavelOutlined from "@mui/icons-material/GavelOutlined";
import GroupOutlined from "@mui/icons-material/GroupOutlined";
import HomeOutlined from "@mui/icons-material/HomeOutlined";
import AutoAwesomeOutlined from "@mui/icons-material/AutoAwesomeOutlined";
import Inventory2Outlined from "@mui/icons-material/Inventory2Outlined";
import CalendarMonthOutlined from "@mui/icons-material/CalendarMonthOutlined";
import SentimentSatisfiedAltOutlined from "@mui/icons-material/SentimentSatisfiedAltOutlined";
import WhatsApp from "@mui/icons-material/WhatsApp";
import ForumOutlined from "@mui/icons-material/ForumOutlined";
import PeopleOutlined from "@mui/icons-material/PeopleOutlined";
import ReplayOutlined from "@mui/icons-material/ReplayOutlined";
import SettingsOutlined from "@mui/icons-material/SettingsOutlined";
import TravelExploreOutlined from "@mui/icons-material/TravelExploreOutlined";
import ViewKanbanOutlined from "@mui/icons-material/ViewKanbanOutlined";
import TaskAltOutlined from "@mui/icons-material/TaskAltOutlined";
import DashboardCustomizeOutlined from "@mui/icons-material/DashboardCustomizeOutlined";
import MenuBookOutlined from "@mui/icons-material/MenuBookOutlined";
import StickyNote2Outlined from "@mui/icons-material/StickyNote2Outlined";
import DynamicFormOutlined from "@mui/icons-material/DynamicFormOutlined";
import HandshakeOutlined from "@mui/icons-material/HandshakeOutlined";
import HandymanOutlined from "@mui/icons-material/HandymanOutlined";
import InsightsOutlined from "@mui/icons-material/InsightsOutlined";
import StorageOutlined from "@mui/icons-material/StorageOutlined";
import TrendingUpOutlined from "@mui/icons-material/TrendingUpOutlined";
import AccountTreeOutlined from "@mui/icons-material/AccountTreeOutlined";
import TimerOutlined from "@mui/icons-material/TimerOutlined";
import SpaceDashboardOutlined from "@mui/icons-material/SpaceDashboardOutlined";
import FlagOutlined from "@mui/icons-material/FlagOutlined";
import ViewTimelineOutlined from "@mui/icons-material/ViewTimelineOutlined";
import AdminPanelSettingsOutlined from "@mui/icons-material/AdminPanelSettingsOutlined";
import PrecisionManufacturingOutlined from "@mui/icons-material/PrecisionManufacturingOutlined";
import ContactPageOutlined from "@mui/icons-material/ContactPageOutlined";
import BuildOutlined from "@mui/icons-material/BuildOutlined";
import VideocamOutlined from "@mui/icons-material/VideocamOutlined";
import LocalShippingOutlined from "@mui/icons-material/LocalShippingOutlined";
import CollectionsOutlined from "@mui/icons-material/CollectionsOutlined";

/**
 * Espaço de trabalho escolhido no topo (Comercial | Operacional | Gestão): define o que aparece no menu.
 * "producao" é o nome antigo de "operacional" (ainda salvo em alguns navegadores): veja `toWorkspaceMode`.
 */
export type WorkspaceMode = "comercial" | "operacional" | "gestao";
export const WORKSPACE_MODES: { value: WorkspaceMode; label: string }[] = [
  { value: "comercial", label: "Comercial" },
  { value: "operacional", label: "Operacional" },
  { value: "gestao", label: "Gestão" },
];

/** Aceita o valor salvo antigo ("producao") e devolve o espaço atual (null se não reconhecer). */
export function toWorkspaceMode(value: unknown): WorkspaceMode | null {
  if (value === "producao") return "operacional";
  return value === "comercial" || value === "operacional" || value === "gestao" ? value : null;
}

/**
 * Espaço de notas que corresponde ao espaço do topo (os espaços de notas ainda usam "producao" | "comercial"):
 * Operacional → "producao"; Comercial e Gestão → "comercial".
 */
export function noteSpaceMode(mode: WorkspaceMode): "producao" | "comercial" {
  return mode === "operacional" ? "producao" : "comercial";
}

/** Menu do sistema: usado pelo menu lateral, pela busca do topo e pelo cabeçalho das páginas. */
export interface NavItem {
  href: string;
  label: string;
  icon: typeof HomeOutlined;
  module?: ModuleKey;
  adminOnly?: boolean;
  /** Espaços em que o item aparece no menu (sem isso: em todos). */
  modes?: WorkspaceMode[];
  /** Outros nomes que a busca "Ir para..." também encontra (ex.: o nome antigo). */
  keywords?: string[];
}

export interface NavGroup {
  label: string;
  /** Ícone do grupo no menu compacto. */
  icon: typeof HomeOutlined;
  items: NavItem[];
  /** Espaços em que o grupo aparece (sem isso: vale o de cada item). */
  modes?: WorkspaceMode[];
}

/** Itens soltos no topo (sem grupo). */
export const topItems: NavItem[] = [
  { href: "/", label: "Início", icon: HomeOutlined },
  { href: "/meu-painel", label: "Meu painel", icon: SpaceDashboardOutlined },
  { href: "/assistente", label: "Assistente", icon: AutoAwesomeOutlined },
];

/*
 * Uma página pode aparecer em mais de um espaço (ex.: Orçamento em Comercial e Gestão): cada entrada
 * repetida tem o mesmo href e o seu próprio `modes`. A busca e a conta pessoal mostram cada página uma vez.
 */
export const groups: NavGroup[] = [
  {
    label: "Rotina",
    icon: TaskAltOutlined,
    items: [
      { href: "/atividades", label: "Atividades", icon: TaskAltOutlined, module: "atividades" },
      { href: "/agenda", label: "Agenda", icon: CalendarMonthOutlined, module: "agenda" },
      {
        href: "/anotacoes",
        label: "Espaços",
        icon: StickyNote2Outlined,
        module: "anotacoes",
        keywords: ["Anotações", "Notas", "Notas e pareceres", "Mural", "Conversa"],
      },
      { href: "/diario", label: "Diário de bordo", icon: MenuBookOutlined, module: "anotacoes", keywords: ["Diário", "Meu dia", "Histórico do diário"] },
      { href: "/quadros", label: "Quadros", icon: DashboardCustomizeOutlined, module: "anotacoes", keywords: ["Quadro", "Mapa mental", "Organograma", "Miro"] },
    ],
  },
  {
    label: "Operacional",
    icon: PrecisionManufacturingOutlined,
    modes: ["operacional"],
    items: [
      { href: "/projetos", label: "Projetos", icon: AccountTreeOutlined, module: "projetos" },
      { href: "/roteiros", label: "Roteiros", icon: MovieCreationOutlined, module: "roteiros" },
      { href: "/briefing", label: "Briefing", icon: AssignmentOutlined, module: "briefing" },
      { href: "/registro-de-tempo", label: "Registro de tempo", icon: TimerOutlined },
      {
        href: "/projetos/visao-geral",
        label: "Visão geral",
        icon: ViewTimelineOutlined,
        module: "projetos",
        keywords: ["Demandas", "Visão geral das demandas"],
      },
      {
        href: "/projetos/entregas",
        label: "Dashboard de entregas",
        icon: LocalShippingOutlined,
        module: "projetos",
        keywords: ["Entregas", "Atrasos", "Alterações", "Métricas", "Relatório"],
      },
      {
        href: "/area-do-cliente",
        label: "Área do cliente",
        icon: ContactPageOutlined,
        module: "projetos",
        keywords: ["Portal do cliente", "Link do cliente", "Aprovações", "Gravações", "Entregas"],
      },
    ],
  },
  {
    label: "Vendas",
    icon: TrendingUpOutlined,
    modes: ["comercial"],
    items: [
      { href: "/crm", label: "CRM", icon: ViewKanbanOutlined, module: "crm" },
      { href: "/whatsapp", label: "WhatsApp", icon: ForumOutlined, module: "crm" },
      { href: "/formularios", label: "Formulários", icon: DynamicFormOutlined, module: "formularios" },
      { href: "/nps", label: "NPS", icon: SentimentSatisfiedAltOutlined, module: "nps" },
    ],
  },
  {
    label: "Ferramentas",
    icon: HandymanOutlined,
    modes: ["comercial"],
    items: [
      { href: "/propostas", label: "Propostas", icon: DescriptionOutlined, module: "propostas" },
      { href: "/prospeccao", label: "Prospecção", icon: TravelExploreOutlined, module: "prospeccao" },
      { href: "/follow-up", label: "Follow-up", icon: ReplayOutlined, module: "followup" },
      { href: "/orcamento", label: "Orçamento", icon: CalculateOutlined, module: "orcamento" },
      { href: "/contratos", label: "Contratos", icon: GavelOutlined, module: "contratos" },
    ],
  },
  {
    label: "Gestão",
    icon: InsightsOutlined,
    modes: ["gestao"],
    items: [
      { href: "/financeiro", label: "Financeiro", icon: AccountBalanceWalletOutlined, module: "financeiro" },
      { href: "/planejamento", label: "Planejamento", icon: FlagOutlined, module: "planejamento" },
      { href: "/orcamento", label: "Orçamento", icon: CalculateOutlined, module: "orcamento" },
      { href: "/contratos", label: "Contratos", icon: GavelOutlined, module: "contratos" },
    ],
  },
  {
    label: "Base de dados",
    icon: StorageOutlined,
    items: [
      {
        href: "/contatos",
        label: "Contatos e empresas",
        icon: PeopleOutlined,
        module: "base",
        modes: ["comercial", "gestao"],
        keywords: ["Base geral", "Base de dados", "Empresas", "Clientes", "Leads", "Pessoas"],
      },
      { href: "/fornecedores", label: "Fornecedores e parceiros", icon: HandshakeOutlined, module: "base", modes: ["operacional", "gestao"] },
      {
        href: "/ferramentas",
        label: "Ferramentas de uso",
        icon: BuildOutlined,
        module: "base",
        modes: ["operacional", "gestao"],
        keywords: ["Base de ferramentas", "Assinaturas", "Softwares", "Programas"],
      },
      {
        href: "/inventario",
        label: "Inventário",
        icon: VideocamOutlined,
        module: "base",
        modes: ["operacional", "gestao"],
        keywords: ["Equipamentos", "Patrimônio", "Câmeras", "Lentes", "Aluguel de equipamento"],
      },
      {
        href: "/referencias",
        label: "Banco de referências",
        icon: CollectionsOutlined,
        module: "base",
        modes: ["operacional"],
        keywords: ["Referências", "Inspirações", "Moodboard"],
      },
    ],
  },
  {
    label: "Administração",
    icon: AdminPanelSettingsOutlined,
    modes: ["gestao"],
    items: [
      { href: "/produtos", label: "Produtos", icon: Inventory2Outlined, module: "produtos" },
      { href: "/usuarios", label: "Usuários e acessos", icon: GroupOutlined, adminOnly: true },
      { href: "/configuracoes", label: "Configurações", icon: SettingsOutlined, module: "configuracoes" },
    ],
  },
];

/** Atalhos do rodapé (ícones ao lado do usuário): ferramentas secundárias, fora dos grupos do menu. */
export const footerItems: NavItem[] = [
  { href: "/extensao-whatsapp", label: "Extensão WhatsApp", icon: WhatsApp, module: "crm", modes: ["comercial"] },
  // Em Gestão estes dois ficam no grupo Administração.
  { href: "/usuarios", label: "Usuários e acessos", icon: GroupOutlined, adminOnly: true, modes: ["comercial", "operacional"] },
  { href: "/configuracoes", label: "Configurações", icon: SettingsOutlined, module: "configuracoes", modes: ["comercial", "operacional"] },
];

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Todas as páginas do menu, na ordem em que aparecem (cada página uma vez). */
export const allNavItems: NavItem[] = (() => {
  const seen = new Set<string>();
  return [...topItems, ...groups.flatMap((group) => group.items), ...footerItems].filter((item) => {
    if (seen.has(item.href)) return false;
    seen.add(item.href);
    return true;
  });
})();

/** A página bate com o termo da busca (nome ou outros nomes)? `term` já normalizado. */
export function matchesNavSearch(item: NavItem, term: string): boolean {
  return [item.label, ...(item.keywords || [])].some((value) => normalize(value).includes(term));
}

/** Páginas sem item próprio no menu → o item que fica aceso (a ficha da empresa vive em Contatos e empresas). */
const NAV_ALIASES: [string, string][] = [
  ["/empresas", "/contatos"],
];

/** Item do menu (e o grupo dele) que corresponde à página aberta; o caminho mais específico vence. */
export function findNavContext(pathname: string, mode?: WorkspaceMode): { item: NavItem; group?: NavGroup } | null {
  const alias = NAV_ALIASES.find(([from]) => isActivePath(pathname, from));
  if (alias) return findNavContext(alias[1], mode);
  let best: { item: NavItem; group?: NavGroup } | null = null;
  const consider = (item: NavItem, group?: NavGroup) => {
    if (!isActivePath(pathname, item.href)) return;
    if (!best || item.href.length > best.item.href.length) best = { item, group };
    // Mesma página em dois espaços: fica a entrada do espaço escolhido (ex.: o grupo certo no cabeçalho).
    else if (mode && item.href === best.item.href && !inWorkspace(best.item, mode, best.group) && inWorkspace(item, mode, group)) best = { item, group };
  };
  topItems.forEach((item) => consider(item));
  groups.forEach((group) => group.items.forEach((item) => consider(item, group)));
  footerItems.forEach((item) => consider(item));
  return best;
}

/** O item (do grupo) aparece no espaço escolhido? */
export function inWorkspace(item: NavItem, mode: WorkspaceMode, group?: NavGroup): boolean {
  const modes = item.modes || group?.modes;
  return !modes || modes.includes(mode);
}

const ALL_MODES: WorkspaceMode[] = WORKSPACE_MODES.map((item) => item.value);

/** Espaços a que a página aberta pertence (null: página fora do menu, vale para todos). */
export function workspacesForPath(pathname: string): WorkspaceMode[] | null {
  const context = findNavContext(pathname);
  if (!context) return null;
  const href = context.item.href;
  const modes = new Set<WorkspaceMode>();
  const add = (item: NavItem, group?: NavGroup) => {
    if (item.href !== href) return;
    (item.modes || group?.modes || ALL_MODES).forEach((mode) => modes.add(mode));
  };
  topItems.forEach((item) => add(item));
  groups.forEach((group) => group.items.forEach((item) => add(item, group)));
  footerItems.forEach((item) => add(item));
  return ALL_MODES.filter((mode) => modes.has(mode));
}
