import { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Typography from "@mui/material/Typography";
import AddRounded from "@mui/icons-material/AddRounded";
import InstallDesktopOutlined from "@mui/icons-material/InstallDesktopOutlined";
import LockOutlined from "@mui/icons-material/LockOutlined";
import NotificationsActiveOutlined from "@mui/icons-material/NotificationsActiveOutlined";
import LogoutRounded from "@mui/icons-material/LogoutRounded";
import MenuRounded from "@mui/icons-material/MenuRounded";
import ListItemText from "@mui/material/ListItemText";
import type { ReactNode } from "react";
import {
  HiOutlineArrowTrendingDown,
  HiOutlineArrowTrendingUp,
  HiOutlineBriefcase,
  HiOutlineBuildingOffice2,
  HiOutlineCheckCircle,
  HiOutlineUser,
} from "react-icons/hi2";
import type { ModuleKey } from "@/types";
import { LOGO_DARK_THEME, LOGO_RED } from "@/components/ui/LogoMark";
import AppearancePicker from "./AppearancePicker";
import NavSearch from "./NavSearch";
import NotificationBell from "./NotificationBell";
import OrgSwitcher from "./OrgSwitcher";
import WorkspaceSwitch from "./WorkspaceSwitch";
import RunningTimerPill from "@/components/time/RunningTimerPill";
import { useAuth } from "@/contexts/AuthContext";
import dynamic from "next/dynamic";
import { showToast } from "@/components/ui/Toast";
import { emitCreated } from "@/lib/createdEvents";
import { formToPayload } from "@/lib/crm/model";
import { resources } from "@/lib/resources";
import { USER_ROLE_LABELS } from "@/lib/constants";
import { getInitials } from "@/utils/format";

// Modais do "Criar" e da conta: carregados só quando abrem (fora do pacote de todas as páginas).
const ChangePasswordDialog = dynamic(() => import("@/components/auth/ChangePasswordDialog"), { ssr: false });
const NotificationPrefsDialog = dynamic(() => import("./NotificationPrefsDialog"), { ssr: false });
const CompanyForm = dynamic(() => import("@/components/base/CompanyForm"), { ssr: false });
const ContactForm = dynamic(() => import("@/components/base/ContactForm"), { ssr: false });
const LeadModal = dynamic(() => import("@/components/crm/LeadModal"), { ssr: false });
const TaskCreateModal = dynamic(() => import("@/components/tasks/TaskCreateModal"), { ssr: false });

/** Cadastros que abrem por cima da página atual (o "Criar" é só um atalho: ninguém sai de onde está). */
type QuickCreate = "task" | "lead" | "contact" | "company";

interface CreateItem {
  label: string;
  hint: string;
  href: string;
  /** Abre o formulário aqui mesmo em vez de ir para a página. */
  quick?: QuickCreate;
  module: ModuleKey;
  icon: ReactNode;
  /** Começa um novo grupo no menu. */
  divider?: boolean;
}

const CREATE_ITEMS: CreateItem[] = [
  { label: "Negociação", hint: "Nova negociação no funil", href: "/crm?novo=1", quick: "lead", module: "crm", icon: <HiOutlineBriefcase /> },
  { label: "Contato", hint: "Pessoa da base", href: "/contatos?novo=contato", quick: "contact", module: "base", icon: <HiOutlineUser /> },
  { label: "Empresa", hint: "Cliente, fornecedor ou parceiro", href: "/contatos?novo=empresa", quick: "company", module: "base", icon: <HiOutlineBuildingOffice2 /> },
  { label: "Atividade", hint: "Tarefa do checklist", href: "/atividades?novo=1", quick: "task", module: "atividades", icon: <HiOutlineCheckCircle /> },
  { label: "Entrada", hint: "Valor recebido ou a receber", href: "/financeiro?novo=entrada", module: "financeiro", icon: <HiOutlineArrowTrendingUp />, divider: true },
  { label: "Despesa", hint: "Custo pago ou previsto", href: "/financeiro?novo=despesa", module: "financeiro", icon: <HiOutlineArrowTrendingDown /> },
];

interface TopBarProps {
  onMenuClick: () => void;
  /** Mostra o ☰ também no computador (telas sem o menu lateral). */
  menuAlways?: boolean;
}

export default function TopBar({ onMenuClick, menuAlways }: TopBarProps) {
  const router = useRouter();
  const { user, logout, can } = useAuth();
  const [userAnchor, setUserAnchor] = useState<null | HTMLElement>(null);
  const [createAnchor, setCreateAnchor] = useState<null | HTMLElement>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [quick, setQuick] = useState<QuickCreate | null>(null);
  const createItems = CREATE_ITEMS.filter((item) => can(item.module));

  function handleLogout() {
    logout();
    void router.replace("/login");
  }

  return (
    // Sempre numa linha: as laterais dividem o espaço (o seletor fica no centro quando cabe); a da direita
    // nunca encolhe abaixo do conteúdo e a da esquerda corta o nome da empresa. Nas telas médias a busca vira
    // lupa e o "Criar" fica só com o "+". No desktop fica presa ao topo enquanto a página rola (fundo igual
    // à moldura, que é fixa na janela, para o conteúdo passar por baixo sem emenda).
    <header className="relative z-[1100] flex h-14 shrink-0 flex-nowrap items-center gap-1.5 px-2 sm:h-[72px] sm:gap-2 sm:px-5 lg:sticky lg:top-0 lg:h-[var(--app-top)] lg:px-8 noma-topbar">
      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-3">
        <IconButton onClick={onMenuClick} sx={{ display: menuAlways ? undefined : { lg: "none" }, p: { xs: 0.75, sm: 1 } }} aria-label="Abrir menu">
          <MenuRounded />
        </IconButton>
        {/* No celular a logo fica menor para sobrar espaço para o seletor de empresa. */}
        <Link href="/" aria-label="Início" className="hidden shrink-0 items-center min-[340px]:flex">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO_DARK_THEME} alt="noma" className="noma-only-dark h-[12px] w-auto sm:h-5 md:max-lg:h-4" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO_RED} alt="noma" className="noma-only-light h-[12px] w-auto sm:h-5 md:max-lg:h-4" />
        </Link>
        {/* No celular o seletor de empresa fica centralizado entre a logo e o "+" (mesma folga dos dois lados). */}
        <div className="flex min-w-0 flex-1 justify-center md:flex-initial md:justify-start">
          <OrgSwitcher />
        </div>
      </div>

      <WorkspaceSwitch className="hidden shrink-0 md:inline-flex" />

      <div className="flex shrink-0 items-center justify-end gap-0.5 sm:gap-1.5 md:min-w-max md:flex-1 md:basis-0 xl:gap-2">
        <RunningTimerPill />
        <NavSearch />

        {createItems.length ? (
          <button
            type="button"
            className="btn-primary h-9 w-9 shrink-0 gap-1 px-0 sm:h-10 sm:w-10 xl:w-auto xl:px-5"
            aria-haspopup="menu"
            aria-expanded={Boolean(createAnchor)}
            aria-label="Criar"
            onClick={(event) => setCreateAnchor(event.currentTarget)}
          >
            <AddRounded sx={{ fontSize: 18 }} />
            <span className="hidden xl:inline">Criar</span>
          </button>
        ) : null}

        <NotificationBell />

        <IconButton onClick={(event) => setUserAnchor(event.currentTarget)} aria-label="Sua conta" sx={{ p: { xs: 0.25, sm: 0.5 } }}>
          <Avatar
            sx={{
              width: 32,
              height: 32,
              fontSize: 12,
              fontWeight: 700,
              bgcolor: "hsl(var(--c-ink) / 0.1)",
              color: "hsl(var(--c-ink))",
              border: "1px solid hsl(var(--c-ink) / 0.18)",
            }}
          >
            {getInitials(user?.name)}
          </Avatar>
        </IconButton>
      </div>

      <Menu
        anchorEl={createAnchor}
        open={Boolean(createAnchor)}
        onClose={() => setCreateAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { width: 260, mt: 0.75 } } }}
      >
        {createItems.flatMap((item, index) => [
          item.divider && index > 0 ? <Divider key={`${item.label}-divider`} /> : null,
          <MenuItem
            key={item.label}
            onClick={() => {
              setCreateAnchor(null);
              if (item.quick) setQuick(item.quick);
              else void router.push(item.href);
            }}
          >
            <ListItemIcon sx={{ fontSize: 18, color: "text.secondary" }}>{item.icon}</ListItemIcon>
            <ListItemText
              primary={item.label}
              secondary={item.hint}
              slotProps={{ primary: { sx: { fontWeight: 600, fontSize: 14 } }, secondary: { sx: { fontSize: 12 } } }}
            />
          </MenuItem>,
        ])}
      </Menu>

      <Menu
        anchorEl={userAnchor}
        open={Boolean(userAnchor)}
        onClose={() => setUserAnchor(null)}
        slotProps={{ paper: { sx: { width: 260 } } }}
      >
        <Box sx={{ px: 2, py: 1.5 }}>
          <Typography sx={{ fontWeight: 700 }}>{user?.name}</Typography>
          <Typography variant="body2" color="text.secondary">{user?.email}</Typography>
          <Typography variant="caption" color="primary" sx={{ mt: 0.75, display: "block" }}>
            {user?.roleName || (user?.role ? USER_ROLE_LABELS[user.role] : "Administrador")}
          </Typography>
        </Box>
        <Divider />
        <AppearancePicker />
        <Divider />
        <MenuItem
          onClick={() => {
            setUserAnchor(null);
            setPasswordOpen(true);
          }}
        >
          <ListItemIcon>
            <LockOutlined fontSize="small" />
          </ListItemIcon>
          Alterar senha
        </MenuItem>
        <MenuItem
          onClick={() => {
            setUserAnchor(null);
            setPrefsOpen(true);
          }}
        >
          <ListItemIcon>
            <NotificationsActiveOutlined fontSize="small" />
          </ListItemIcon>
          Lembretes e avisos
        </MenuItem>
        <MenuItem
          onClick={() => {
            setUserAnchor(null);
            void router.push("/instalar");
          }}
        >
          <ListItemIcon>
            <InstallDesktopOutlined fontSize="small" />
          </ListItemIcon>
          Instalar no computador
        </MenuItem>
        <MenuItem onClick={handleLogout}>
          <ListItemIcon>
            <LogoutRounded fontSize="small" color="error" />
          </ListItemIcon>
          Sair
        </MenuItem>
      </Menu>

      {/* Criar → abre por cima da página atual; ao salvar, fica aqui e mostra o atalho para o item novo. */}
      {quick === "task" ? (
      <TaskCreateModal
        open
        onClose={() => setQuick(null)}
        onCreated={(task) => {
          setQuick(null);
          emitCreated("task", task);
          showToast({
            message: task.projectId ? "Demanda criada" : "Atividade criada",
            action: { label: task.projectId ? "Ver demanda" : "Ver atividade", href: `/atividades?tarefa=${task._id}` },
          });
        }}
      />
      ) : null}
      {quick === "lead" ? (
        <LeadModal
          open
          lead={null}
          onClose={() => setQuick(null)}
          onSave={async (form) => {
            const saved = await resources.leads.create(formToPayload(form));
            setQuick(null);
            emitCreated("lead", { ...saved, ownerName: saved.ownerName || user?.name });
            showToast({ message: "Negociação criada", action: { label: "Ver negociação", href: `/crm/${saved._id}` } });
          }}
        />
      ) : null}
      {quick === "contact" ? (
      <ContactForm
        open
        contact={null}
        onClose={() => setQuick(null)}
        onSaved={(contact) => {
          setQuick(null);
          emitCreated("contact", contact);
          showToast({ message: "Contato criado", action: { label: "Ver contato", href: `/contatos/${contact._id}` } });
        }}
      />
      ) : null}
      {quick === "company" ? (
      <CompanyForm
        open
        company={null}
        onClose={() => setQuick(null)}
        onSaved={(company) => {
          setQuick(null);
          emitCreated("company", company);
          showToast({ message: "Empresa criada", action: { label: "Ver empresa", href: `/empresas/${company._id}` } });
        }}
      />
      ) : null}

      {passwordOpen ? <ChangePasswordDialog open onClose={() => setPasswordOpen(false)} /> : null}
      {prefsOpen ? <NotificationPrefsDialog open onClose={() => setPrefsOpen(false)} /> : null}
    </header>
  );
}
