import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/router";
import Drawer from "@mui/material/Drawer";
import Tooltip from "@mui/material/Tooltip";
import KeyboardDoubleArrowLeft from "@mui/icons-material/KeyboardDoubleArrowLeft";
import KeyboardDoubleArrowRight from "@mui/icons-material/KeyboardDoubleArrowRight";
import { HiOutlineMagnifyingGlass, HiXMark } from "react-icons/hi2";
import { LOGO_DARK_THEME, LOGO_RED } from "@/components/ui/LogoMark";
import { useAuth } from "@/contexts/AuthContext";
import { useCompanyName } from "@/contexts/WorkspaceContext";
import { useWorkspaceMode } from "@/contexts/WorkspaceModeContext";
import { DRAWER_WIDTH } from "@/theme";
import { allNavItems, findNavContext, footerItems, groups, inWorkspace, isActivePath, matchesNavSearch, normalize, topItems, type NavGroup, type NavItem } from "./navigation";
import WorkspaceSwitch from "./WorkspaceSwitch";

/** Largura do menu compacto (só ícones). */
export const RAIL_WIDTH = 68;
/** Largura do menu expandido dentro do painel. */
const PANEL_MENU_WIDTH = 236;
// "v2": o menu passou a abrir expandido (como nos modelos); quem recolhia volta a ver expandido uma vez.
const COMPACT_KEY = "noma:menu-compact-v2";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  /** Sem o menu fixo no computador: só a gaveta, aberta pelo ☰. */
  drawerOnly?: boolean;
}

function useAllowed() {
  const { isAdmin, can } = useAuth();
  return (item: NavItem) => (!item.adminOnly || isAdmin) && (!item.module || can(item.module));
}

/** Itens do menu no espaço escolhido (Comercial | Operacional | Gestão), já filtrados pelas permissões. */
function useMenu() {
  const allowed = useAllowed();
  const { mode } = useWorkspaceMode();
  const { org } = useAuth();
  // Conta pessoal (pessoa física): sem Comercial | Operacional | Gestão — o menu mostra tudo o que está
  // ligado, cada página uma vez (a mesma página pode estar em mais de um espaço).
  const personal = org?.kind === "pessoal";
  const seen = new Set<string>();
  const visible = (item: NavItem, group?: NavGroup) => {
    if (!allowed(item) || !(personal || inWorkspace(item, mode, group))) return false;
    if (seen.has(item.href)) return false;
    seen.add(item.href);
    return true;
  };
  const top = topItems.filter((item) => visible(item));
  const menuGroups = groups
    .map((group) => ({ ...group, items: group.items.filter((item) => visible(item, group)) }))
    .filter((group) => group.items.length);
  return { allowed, top, groups: menuGroups, footer: footerItems.filter((item) => visible(item)) };
}

/** Item ativo = a entrada mais específica do menu para a página (Visão geral não acende Projetos). */
function useIsActive() {
  const router = useRouter();
  const current = findNavContext(router.pathname)?.item.href;
  return (item: NavItem) => (current ? current === item.href : isActivePath(router.pathname, item.href));
}

function NavLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  const Icon = item.icon;
  const row = useRef<HTMLLIElement>(null);
  // Menu mais alto que a tela: a página aberta sempre aparece nele (rola só o menu, não a página).
  useEffect(() => {
    const menu = active ? row.current?.closest("nav") : null;
    if (!menu || !row.current) return;
    const box = menu.getBoundingClientRect();
    const at = row.current.getBoundingClientRect();
    if (at.bottom > box.bottom - 8) menu.scrollTop += at.bottom - box.bottom + 48;
    else if (at.top < box.top) menu.scrollTop -= box.top - at.top + 48;
  }, [active]);
  return (
    <li ref={row}>
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={`group flex min-h-[38px] items-center gap-3 rounded-xl px-3 py-1.5 text-[13.5px] leading-tight transition-colors duration-150 ${
          active
            ? "bg-charcoal/[0.11] font-semibold text-charcoal shadow-[inset_0_1px_0_hsl(var(--c-ink)/0.06)]"
            : "font-medium text-charcoal/65 hover:bg-charcoal/[0.06] hover:text-charcoal"
        }`}
      >
        <Icon sx={{ fontSize: 18 }} className={active ? "text-charcoal" : "text-charcoal/50 transition-colors group-hover:text-charcoal/80"} />
        <span className="min-w-0">{item.label}</span>
      </Link>
    </li>
  );
}

function SectionLabel({ children }: { children: string }) {
  return <p className="px-3 pb-1.5 pt-4 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-charcoal/50">{children}</p>;
}

/** Menu completo (com nomes): gaveta no celular e menu expandido dentro do painel no computador. */
function MenuBody({ onNavigate, onCompact }: { onNavigate?: () => void; onCompact?: () => void }) {
  const router = useRouter();
  const menu = useMenu();
  const { org } = useAuth();
  const companyName = useCompanyName();
  const [search, setSearch] = useState("");
  const isDrawer = !onCompact;

  const term = normalize(search.trim());
  const searchResults = term ? allNavItems.filter(menu.allowed).filter((item) => matchesNavSearch(item, term)) : [];
  const isActive = useIsActive();

  return (
    <div className={`flex min-h-0 flex-auto flex-col text-charcoal ${isDrawer ? "noma-backdrop h-full" : ""}`}>
      {isDrawer ? (
        <>
          <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-4">
            <Link href="/" onClick={onNavigate} className="flex min-w-0 items-center gap-2.5" aria-label="Início">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={LOGO_DARK_THEME} alt="noma" className="noma-only-dark h-[18px] w-auto" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={LOGO_RED} alt="noma" className="noma-only-light h-[18px] w-auto" />
            </Link>
            <button
              type="button"
              onClick={onNavigate}
              className="flex h-9 w-9 items-center justify-center rounded-full text-charcoal/60 hover:bg-charcoal/[0.07]"
              aria-label="Fechar navegação"
            >
              <HiXMark className="h-5 w-5" />
            </button>
          </div>
          <p className="-mt-1 truncate px-4 pb-3 text-[12px] text-charcoal/55">{companyName}</p>
          {org?.kind === "pessoal" ? null : (
            <div className="px-3 pb-3">
              <WorkspaceSwitch size="sm" className="flex w-full" />
            </div>
          )}
          <div className="px-3 pb-2">
            <label className="relative block">
              <span className="sr-only">Buscar no menu</span>
              <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" />
              <input
                className="h-10 w-full rounded-full border border-charcoal/[0.06] bg-charcoal/[0.07] pl-9 pr-3 text-[13px] text-charcoal placeholder:text-charcoal/50 transition focus:border-tan/60 focus:outline-none focus:ring-[3px] focus:ring-tan/15"
                placeholder="Ir para..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && searchResults[0]) {
                    setSearch("");
                    void router.push(searchResults[0].href);
                    onNavigate?.();
                  }
                  if (event.key === "Escape") {
                    setSearch("");
                    event.currentTarget.blur();
                  }
                }}
              />
            </label>
          </div>
        </>
      ) : null}

      <nav className={`noma-scroll min-h-0 flex-auto overflow-y-auto px-2.5 pb-2 ${isDrawer ? "" : "pt-2.5"}`} aria-label="Menu">
        {term ? (
          <ul className="space-y-0.5">
            {searchResults.length ? (
              searchResults.map((item) => (
                <NavLink
                  key={item.href}
                  item={item}
                  active={isActive(item)}
                  onNavigate={() => {
                    setSearch("");
                    onNavigate?.();
                  }}
                />
              ))
            ) : (
              <li className="px-3 py-2 text-[13px] text-charcoal/55">Nada encontrado.</li>
            )}
          </ul>
        ) : (
          <>
            <ul className="space-y-0.5">
              {menu.top.map((item) => (
                <NavLink key={item.href} item={item} active={isActive(item)} onNavigate={onNavigate} />
              ))}
            </ul>
            {menu.groups.map((group) => (
              <div key={group.label}>
                <SectionLabel>{group.label}</SectionLabel>
                <ul className="space-y-0.5">
                  {group.items.map((item) => (
                    <NavLink key={item.href} item={item} active={isActive(item)} onNavigate={onNavigate} />
                  ))}
                </ul>
              </div>
            ))}
          </>
        )}
      </nav>

      <div className="shrink-0 px-2.5 pb-2.5">
        <ul className="space-y-0.5 border-t border-charcoal/[0.07] pt-2">
          {menu.footer.map((item) => (
            <NavLink key={item.href} item={item} active={isActive(item)} onNavigate={onNavigate} />
          ))}
        </ul>
        {onCompact ? (
          <button
            type="button"
            onClick={onCompact}
            className="mt-1 flex min-h-[34px] w-full items-center gap-3 rounded-xl px-3 text-[12.5px] font-medium text-charcoal/55 transition hover:bg-charcoal/[0.06] hover:text-charcoal"
          >
            <KeyboardDoubleArrowLeft sx={{ fontSize: 18 }} />
            Recolher menu
          </button>
        ) : null}
      </div>
    </div>
  );
}

type Flyout = { key: string; top: number; left: number } | null;

/**
 * Menu compacto: trilho só com ícones dentro do painel. Ao passar o mouse num grupo, as páginas
 * dele abrem ao lado.
 */
function RailBody({ onExpand }: { onExpand: () => void }) {
  const router = useRouter();
  const menu = useMenu();
  const isActive = useIsActive();
  const [flyout, setFlyout] = useState<Flyout>(null);
  const closeTimer = useRef<number | null>(null);

  function cancelClose() {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }
  function scheduleClose() {
    cancelClose();
    closeTimer.current = window.setTimeout(() => setFlyout(null), 160);
  }
  function openAt(key: string, element: HTMLElement) {
    cancelClose();
    const rect = element.getBoundingClientRect();
    setFlyout({ key, top: rect.top, left: rect.right + 10 });
  }
  function close() {
    cancelClose();
    setFlyout(null);
  }

  useEffect(
    () => () => {
      if (closeTimer.current) window.clearTimeout(closeTimer.current);
    },
    [],
  );
  useEffect(() => {
    setFlyout(null);
  }, [router.pathname]);
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setFlyout(null);
    }
    function handleScroll() {
      setFlyout(null);
    }
    window.addEventListener("keydown", handleKey);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  const railButton = (active: boolean, open: boolean) =>
    `relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors duration-150 ${
      active
        ? "bg-charcoal/[0.11] text-charcoal shadow-[inset_0_1px_0_hsl(var(--c-ink)/0.06)]"
        : open
          ? "bg-charcoal/[0.08] text-charcoal"
          : "text-charcoal/55 hover:bg-charcoal/[0.06] hover:text-charcoal"
    }`;

  const group = flyout ? menu.groups.find((item) => item.label === flyout.key) : undefined;

  return (
    <div className="flex min-h-0 flex-auto flex-col items-center py-2.5 text-charcoal">
      <nav className="noma-scroll flex min-h-0 w-full flex-auto flex-col items-center gap-1 overflow-y-auto" aria-label="Menu">
        {menu.top.map((item) => {
          const Icon = item.icon;
          const active = isActive(item);
          return (
            <Tooltip key={item.href} title={item.label} placement="right">
              <Link href={item.href} aria-label={item.label} aria-current={active ? "page" : undefined} className={railButton(active, false)}>
                <Icon sx={{ fontSize: 20 }} />
              </Link>
            </Tooltip>
          );
        })}
        <span className="my-1.5 h-px w-6 bg-charcoal/[0.1]" aria-hidden />
        {menu.groups.map((item) => {
          const Icon = item.icon;
          const active = item.items.some((link) => isActive(link));
          const open = flyout?.key === item.label;
          return (
            <button
              key={item.label}
              type="button"
              aria-label={item.label}
              aria-haspopup="menu"
              aria-expanded={open}
              className={railButton(active, open)}
              onMouseEnter={(event) => openAt(item.label, event.currentTarget)}
              onMouseLeave={scheduleClose}
              onFocus={(event) => openAt(item.label, event.currentTarget)}
              onClick={(event) => (open ? setFlyout(null) : openAt(item.label, event.currentTarget))}
            >
              <Icon sx={{ fontSize: 20 }} />
            </button>
          );
        })}
      </nav>

      <div className="flex flex-col items-center gap-1 border-t border-charcoal/[0.07] pt-2">
        {menu.footer.map((item) => {
          const Icon = item.icon;
          const active = isActive(item);
          return (
            <Tooltip key={item.href} title={item.label} placement="right">
              <Link href={item.href} aria-label={item.label} className={railButton(active, false)}>
                <Icon sx={{ fontSize: 20 }} />
              </Link>
            </Tooltip>
          );
        })}
        <Tooltip title="Expandir menu" placement="right">
          <button type="button" aria-label="Expandir menu" className={railButton(false, false)} onClick={onExpand}>
            <KeyboardDoubleArrowRight sx={{ fontSize: 20 }} />
          </button>
        </Tooltip>
      </div>

      {flyout && group && typeof document !== "undefined"
        ? createPortal(
            <div
              role="menu"
              onMouseEnter={cancelClose}
              onMouseLeave={scheduleClose}
              className="noma-flyout fixed z-[1300] w-60 rounded-2xl border border-charcoal/[0.08] bg-surface p-1.5 text-charcoal shadow-lift"
              style={{ left: flyout.left, top: Math.max(8, Math.min(flyout.top - 8, window.innerHeight - 360)) }}
            >
              <p className="px-3 pb-1 pt-1.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-charcoal/55">{group.label}</p>
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <NavLink key={item.href} item={item} active={isActive(item)} onNavigate={close} />
                ))}
              </ul>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

/** Menu expandido por padrão (como nos modelos); recolher fica salvo neste navegador. */
function useCompactMenu(): [boolean, (value: boolean) => void] {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    try {
      setCompact(window.localStorage.getItem(COMPACT_KEY) === "1");
    } catch {
      /* sem armazenamento: fica o padrão */
    }
  }, []);
  function update(value: boolean) {
    setCompact(value);
    try {
      window.localStorage.setItem(COMPACT_KEY, value ? "1" : "0");
    } catch {
      /* sem armazenamento: segue só em memória */
    }
  }
  return [compact, update];
}

export default function Sidebar({ open, onClose, drawerOnly }: SidebarProps) {
  const [compact, setCompact] = useCompactMenu();
  const width = compact ? RAIL_WIDTH : PANEL_MENU_WIDTH;
  return (
    <>
      <Drawer
        variant="temporary"
        open={open}
        onClose={onClose}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: drawerOnly ? "block" : { xs: "block", lg: "none" },
          [`& .MuiDrawer-paper`]: { width: Math.min(DRAWER_WIDTH + 32, 320), maxWidth: "86vw", boxSizing: "border-box", border: 0, bgcolor: "var(--frame-bg)" },
        }}
      >
        <MenuBody onNavigate={onClose} />
      </Drawer>
      {drawerOnly ? null : (
      /* No computador o menu fica dentro do painel, preso ao rolar a página. */
      <aside
        className="noma-sidepanel sticky top-[calc(var(--app-top)+0.75rem)] hidden max-h-[calc(100vh-7.625rem)] shrink-0 self-start overflow-hidden rounded-[22px] lg:flex lg:flex-col"
        style={{ width, transition: "width 0.3s cubic-bezier(0.16, 1, 0.3, 1)" }}
      >
        {compact ? <RailBody onExpand={() => setCompact(false)} /> : <MenuBody onCompact={() => setCompact(true)} />}
      </aside>
      )}
    </>
  );
}
