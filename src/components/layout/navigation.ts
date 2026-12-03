import type { ModuleKey } from "@/types";
import AccountBalanceWalletOutlined from "@mui/icons-material/AccountBalanceWalletOutlined";
import AssignmentOutlined from "@mui/icons-material/AssignmentOutlined";
import MovieCreationOutlined from "@mui/icons-material/MovieCreationOutlined";
import BusinessOutlined from "@mui/icons-material/BusinessOutlined";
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
import StickyNote2Outlined from "@mui/icons-material/StickyNote2Outlined";
import DynamicFormOutlined from "@mui/icons-material/DynamicFormOutlined";
import HandshakeOutlined from "@mui/icons-material/HandshakeOutlined";
import HandymanOutlined from "@mui/icons-material/HandymanOutlined";
import InsightsOutlined from "@mui/icons-material/InsightsOutlined";
import StorageOutlined from "@mui/icons-material/StorageOutlined";
import TrendingUpOutlined from "@mui/icons-material/TrendingUpOutlined";
import AccountTreeOutlined from "@mui/icons-material/AccountTreeOutlined";

/** Menu do sistema: usado pelo menu lateral, pela busca do topo e pelo cabeçalho das páginas. */
export interface NavItem {
  href: string;
  label: string;
  icon: typeof HomeOutlined;
  module?: ModuleKey;
  adminOnly?: boolean;
}

export interface NavGroup {
  label: string;
  /** Ícone do grupo no menu compacto. */
  icon: typeof HomeOutlined;
  items: NavItem[];
}

/** Itens soltos no topo (sem grupo). */
export const topItems: NavItem[] = [
  { href: "/", label: "Início", icon: HomeOutlined },
  { href: "/assistente", label: "Assistente", icon: AutoAwesomeOutlined },
];

export const groups: NavGroup[] = [
  {
    label: "Rotina",
    icon: TaskAltOutlined,
    items: [
      { href: "/atividades", label: "Atividades", icon: TaskAltOutlined, module: "atividades" },
      { href: "/agenda", label: "Agenda", icon: CalendarMonthOutlined, module: "agenda" },
      { href: "/anotacoes", label: "Anotações", icon: StickyNote2Outlined, module: "anotacoes" },
    ],
  },
  {
    label: "Vendas",
    icon: TrendingUpOutlined,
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
    items: [
      { href: "/propostas", label: "Propostas", icon: DescriptionOutlined, module: "propostas" },
      { href: "/prospeccao", label: "Prospecção", icon: TravelExploreOutlined, module: "prospeccao" },
      { href: "/follow-up", label: "Follow-up", icon: ReplayOutlined, module: "followup" },
      { href: "/orcamento", label: "Orçamento", icon: CalculateOutlined, module: "orcamento" },
      { href: "/contratos", label: "Contratos", icon: GavelOutlined, module: "contratos" },
      { href: "/briefing", label: "Briefing", icon: AssignmentOutlined, module: "briefing" },
      { href: "/roteiros", label: "Roteiros", icon: MovieCreationOutlined, module: "briefing" },
    ],
  },
  {
    label: "Base de dados",
    icon: StorageOutlined,
    items: [
      { href: "/contatos", label: "Base geral", icon: PeopleOutlined, module: "base" },
      { href: "/empresas", label: "Empresas", icon: BusinessOutlined, module: "base" },
      { href: "/fornecedores", label: "Fornecedores e parceiros", icon: HandshakeOutlined, module: "base" },
    ],
  },
  {
    label: "Gestão",
    icon: InsightsOutlined,
    items: [
      { href: "/projetos", label: "Projetos", icon: AccountTreeOutlined, module: "projetos" },
      { href: "/financeiro", label: "Financeiro", icon: AccountBalanceWalletOutlined, module: "financeiro" },
      { href: "/produtos", label: "Produtos", icon: Inventory2Outlined, module: "produtos" },
    ],
  },
];

/** Atalhos do rodapé (ícones ao lado do usuário): ferramentas secundárias, fora dos grupos do menu. */
export const footerItems: NavItem[] = [
  { href: "/extensao-whatsapp", label: "Extensão WhatsApp", icon: WhatsApp, module: "crm" },
  { href: "/usuarios", label: "Usuários e acessos", icon: GroupOutlined, adminOnly: true },
  { href: "/configuracoes", label: "Configurações", icon: SettingsOutlined, module: "configuracoes" },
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

/** Todas as páginas do menu, na ordem em que aparecem. */
export const allNavItems: NavItem[] = [...topItems, ...groups.flatMap((group) => group.items), ...footerItems];

/** Item do menu (e o grupo dele) que corresponde à página aberta; o caminho mais específico vence. */
export function findNavContext(pathname: string): { item: NavItem; group?: NavGroup } | null {
  let best: { item: NavItem; group?: NavGroup } | null = null;
  const consider = (item: NavItem, group?: NavGroup) => {
    if (!isActivePath(pathname, item.href)) return;
    if (!best || item.href.length > best.item.href.length) best = { item, group };
  };
  topItems.forEach((item) => consider(item));
  groups.forEach((group) => group.items.forEach((item) => consider(item, group)));
  footerItems.forEach((item) => consider(item));
  return best;
}
