import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/router";
import Collapse from "@mui/material/Collapse";
import Drawer from "@mui/material/Drawer";
import Tooltip from "@mui/material/Tooltip";
import KeyboardDoubleArrowLeft from "@mui/icons-material/KeyboardDoubleArrowLeft";
import KeyboardDoubleArrowRight from "@mui/icons-material/KeyboardDoubleArrowRight";
import { HiChevronDown, HiOutlineMagnifyingGlass, HiXMark } from "react-icons/hi2";
import { LOGO_DARK_THEME, LOGO_RED } from "@/components/ui/LogoMark";
import { useAppearance } from "@/contexts/AppearanceContext";
import { useAuth } from "@/contexts/AuthContext";
import { useCompanyName } from "@/contexts/WorkspaceContext";
import { USER_ROLE_LABELS } from "@/lib/constants";
import { getInitials } from "@/utils/format";
import { DRAWER_WIDTH } from "@/theme";
import { allNavItems, footerItems, groups, isActivePath, normalize, topItems, type NavItem } from "./navigation";

/** Largura do menu compacto (só ícones). */
export const RAIL_WIDTH = 60;
const COMPACT_KEY = "noma:menu-compact";
const OPEN_GROUPS_KEY = "noma:menu-open-groups";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

function useAllowed() {
  const { isAdmin, can } = useAuth();
  return (item: NavItem) => (!item.adminOnly || isAdmin) && (!item.module || can(item.module));
}

function NavLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  const Icon = item.icon;
  return (
    <li>
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={`group flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors duration-150 ${
          active
            ? "bg-surface font-semibold text-charcoal shadow-[0_0_0_1px_hsl(var(--c-ink)/0.07)]"
            : "font-medium text-charcoal/60 hover:bg-charcoal/[0.05] hover:text-charcoal"
        }`}
      >
        <Icon sx={{ fontSize: 17 }} className={active ? "text-tan" : "text-charcoal/40 transition-colors group-hover:text-charcoal/70"} />
        <span className="truncate">{item.label}</span>
      </Link>
    </li>
  );
}

/** Menu completo (com nomes): gaveta no celular e menu expandido no computador. */
function MenuBody({ onNavigate, onCompact }: { onNavigate?: () => void; onCompact?: () => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const allowed = useAllowed();
  const companyName = useCompanyName();
  const { mode } = useAppearance();
  const [search, setSearch] = useState("");
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const isDrawer = !onCompact;

  const visibleGroups = groups.map((group) => ({ ...group, items: group.items.filter(allowed) })).filter((group) => group.items.length);
  const activeGroup = visibleGroups.find((group) => group.items.some((item) => isActivePath(router.pathname, item.href)))?.label;

  // Lembra os grupos abertos; o grupo da página atual sempre abre.
  useEffect(() => {
    let saved: string[] = [];
    try {
      saved = JSON.parse(window.localStorage.getItem(OPEN_GROUPS_KEY) || "[]");
    } catch {
      saved = [];
    }
    setOpenGroups(activeGroup && !saved.includes(activeGroup) ? [...saved, activeGroup] : saved);
  }, [activeGroup]);

  function toggle(label: string) {
    setOpenGroups((current) => {
      const next = current.includes(label) ? current.filter((item) => item !== label) : [...current, label];
      try {
        window.localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify(next));
      } catch {
        /* sem armazenamento: segue só em memória */
      }
      return next;
    });
  }

  const term = normalize(search.trim());
  const searchResults = term ? allNavItems.filter(allowed).filter((item) => normalize(item.label).includes(term)) : [];

  return (
    <div className="noma-frame flex h-full flex-col text-charcoal">
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-4">
        <Link href="/" onClick={onNavigate} className="flex min-w-0 items-center gap-2.5" aria-label="Início">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={mode === "dark" ? LOGO_DARK_THEME : LOGO_RED} alt="Noma" className="h-6 w-auto" />
        </Link>
        {onCompact ? (
          <Tooltip title="Recolher menu (só ícones)" placement="right">
            <button
              type="button"
              onClick={onCompact}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-charcoal/40 hover:bg-charcoal/[0.05] hover:text-charcoal"
              aria-label="Recolher menu"
            >
              <KeyboardDoubleArrowLeft sx={{ fontSize: 18 }} />
            </button>
          </Tooltip>
        ) : (
          <button
            type="button"
            onClick={onNavigate}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-charcoal/50 hover:bg-charcoal/[0.05] lg:hidden"
            aria-label="Fechar navegação"
          >
            <HiXMark className="h-5 w-5" />
          </button>
        )}
      </div>

      <p className="-mt-1 truncate px-4 pb-3 text-[11px] text-charcoal/45">{companyName}</p>

      {isDrawer ? (
        <div className="px-3 pb-3">
          <label className="relative block">
            <span className="sr-only">Buscar no menu</span>
            <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/35" />
            <input
              className="h-9 w-full rounded-lg border border-charcoal/10 bg-surface pl-9 pr-3 text-[13px] text-charcoal placeholder:text-charcoal/40 transition focus:border-tan focus:outline-none focus:ring-[3px] focus:ring-tan/15"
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
      ) : null}

      <nav className="noma-scroll flex-1 overflow-y-auto px-3 pb-3">
        {term ? (
          <ul className="space-y-0.5">
            {searchResults.length ? (
              searchResults.map((item) => (
                <NavLink
                  key={item.href}
                  item={item}
                  active={isActivePath(router.pathname, item.href)}
                  onNavigate={() => {
                    setSearch("");
                    onNavigate?.();
                  }}
                />
              ))
            ) : (
              <li className="px-3 py-2 text-[13px] text-charcoal/45">Nada encontrado.</li>
            )}
          </ul>
        ) : (
          <>
            <ul className="space-y-0.5">
              {topItems.filter(allowed).map((item) => (
                <NavLink key={item.href} item={item} active={isActivePath(router.pathname, item.href)} onNavigate={onNavigate} />
              ))}
            </ul>
            {visibleGroups.map((group) => {
              const expanded = openGroups.includes(group.label);
              return (
                <div key={group.label} className="mt-4">
                  <button
                    type="button"
                    onClick={() => toggle(group.label)}
                    aria-expanded={expanded}
                    className="group flex w-full items-center justify-between px-2.5 pb-1 text-left"
                  >
                    <span
                      className={`text-[10.5px] font-semibold uppercase tracking-[0.14em] transition-colors ${
                        group.label === activeGroup ? "text-charcoal/75" : "text-charcoal/40 group-hover:text-charcoal/70"
                      }`}
                    >
                      {group.label}
                    </span>
                    <HiChevronDown
                      className={`h-3.5 w-3.5 text-charcoal/30 transition-transform duration-200 group-hover:text-charcoal/60 ${expanded ? "" : "-rotate-90"}`}
                    />
                  </button>
                  <Collapse
                    in={expanded}
                    timeout={320}
                    easing={{ enter: "cubic-bezier(0.16, 1, 0.3, 1)", exit: "cubic-bezier(0.16, 1, 0.3, 1)" }}
                    unmountOnExit
                  >
                    <ul className="space-y-0.5">
                      {group.items.map((item) => (
                        <NavLink key={item.href} item={item} active={isActivePath(router.pathname, item.href)} onNavigate={onNavigate} />
                      ))}
                    </ul>
                  </Collapse>
                </div>
              );
            })}
          </>
        )}
      </nav>

      <div className="p-3">
        <ul className="mb-2 space-y-0.5">
          {footerItems.filter(allowed).map((item) => (
            <NavLink key={item.href} item={item} active={isActivePath(router.pathname, item.href)} onNavigate={onNavigate} />
          ))}
        </ul>
        <div className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-tan/10 text-[10.5px] font-semibold text-tan">
            {getInitials(user?.name)}
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[12.5px] font-semibold">{user?.name || "Noma"}</span>
            <span className="block truncate text-[11px] text-charcoal/50">{user?.role ? USER_ROLE_LABELS[user.role] : "Equipe"}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

type Flyout = { key: string; top: number } | null;

/**
 * Menu compacto: trilho só com ícones, sobre a moldura do app. Ao passar o mouse num grupo,
 * as páginas dele abrem ao lado.
 */
function RailBody({ onExpand }: { onExpand: () => void }) {
  const router = useRouter();
  const allowed = useAllowed();
  const [flyout, setFlyout] = useState<Flyout>(null);
  const closeTimer = useRef<number | null>(null);

  const visibleGroups = groups.map((group) => ({ ...group, items: group.items.filter(allowed) })).filter((group) => group.items.length);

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
    setFlyout({ key, top: element.getBoundingClientRect().top });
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
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  const railButton = (active: boolean, open: boolean) =>
    `relative flex h-9 w-9 items-center justify-center rounded-lg transition-colors duration-150 ${
      active
        ? "bg-surface text-tan shadow-[0_0_0_1px_hsl(var(--c-ink)/0.07)]"
        : open
          ? "bg-charcoal/[0.06] text-charcoal"
          : "text-charcoal/45 hover:bg-charcoal/[0.05] hover:text-charcoal"
    }`;

  const group = flyout ? visibleGroups.find((item) => item.label === flyout.key) : undefined;

  return (
    <div className="noma-frame flex h-full flex-col items-center pb-3 text-charcoal">
      <Link href="/" aria-label="Início" className="flex h-14 w-full shrink-0 items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/favicon.png" alt="Noma" className="h-7 w-7 rounded-lg" />
      </Link>

      <nav className="noma-scroll flex w-full flex-1 flex-col items-center gap-1 overflow-y-auto pt-1" aria-label="Menu">
        {topItems.filter(allowed).map((item) => {
          const Icon = item.icon;
          const active = isActivePath(router.pathname, item.href);
          return (
            <Tooltip key={item.href} title={item.label} placement="right">
              <Link href={item.href} aria-label={item.label} aria-current={active ? "page" : undefined} className={railButton(active, false)}>
                <Icon sx={{ fontSize: 19 }} />
              </Link>
            </Tooltip>
          );
        })}
        <span className="my-1.5 h-px w-5 bg-charcoal/[0.1]" aria-hidden />
        {visibleGroups.map((item) => {
          const Icon = item.icon;
          const active = item.items.some((link) => isActivePath(router.pathname, link.href));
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
              <Icon sx={{ fontSize: 19 }} />
            </button>
          );
        })}
      </nav>

      <div className="flex flex-col items-center gap-1 pt-2">
        {footerItems.filter(allowed).map((item) => {
          const Icon = item.icon;
          const active = isActivePath(router.pathname, item.href);
          return (
            <Tooltip key={item.href} title={item.label} placement="right">
              <Link href={item.href} aria-label={item.label} className={railButton(active, false)}>
                <Icon sx={{ fontSize: 19 }} />
              </Link>
            </Tooltip>
          );
        })}
        <Tooltip title="Expandir menu" placement="right">
          <button type="button" aria-label="Expandir menu" className={railButton(false, false)} onClick={onExpand}>
            <KeyboardDoubleArrowRight sx={{ fontSize: 19 }} />
          </button>
        </Tooltip>
      </div>

      {flyout && group && typeof document !== "undefined"
        ? createPortal(
            <div
              role="menu"
              onMouseEnter={cancelClose}
              onMouseLeave={scheduleClose}
              className="noma-flyout fixed z-[1300] w-56 rounded-xl border border-charcoal/[0.08] bg-surface p-1.5 text-charcoal shadow-soft"
              style={{ left: RAIL_WIDTH + 4, top: Math.max(8, Math.min(flyout.top - 8, window.innerHeight - 360)) }}
            >
              <p className="px-2.5 pb-1 pt-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-charcoal/45">{group.label}</p>
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <NavLink key={item.href} item={item} active={isActivePath(router.pathname, item.href)} onNavigate={close} />
                ))}
              </ul>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

/** Menu compacto por padrão; a escolha fica salva neste navegador. */
function useCompactMenu(): [boolean, (value: boolean) => void] {
  const [compact, setCompact] = useState(true);
  useEffect(() => {
    try {
      setCompact(window.localStorage.getItem(COMPACT_KEY) !== "0");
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

export default function Sidebar({ open, onClose }: SidebarProps) {
  const [compact, setCompact] = useCompactMenu();
  const width = compact ? RAIL_WIDTH : DRAWER_WIDTH;
  return (
    <>
      <Drawer
        variant="temporary"
        open={open}
        onClose={onClose}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: "block", lg: "none" },
          [`& .MuiDrawer-paper`]: { width: DRAWER_WIDTH, boxSizing: "border-box", border: 0, bgcolor: "transparent" },
        }}
      >
        <MenuBody onNavigate={onClose} />
      </Drawer>
      <Drawer
        variant="permanent"
        sx={{
          display: { xs: "none", lg: "block" },
          width,
          flexShrink: 0,
          transition: "width 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
          [`& .MuiDrawer-paper`]: {
            width,
            boxSizing: "border-box",
            border: 0,
            bgcolor: "transparent",
            overflowX: "hidden",
            transition: "width 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
          },
        }}
        open
      >
        {compact ? <RailBody onExpand={() => setCompact(false)} /> : <MenuBody onCompact={() => setCompact(true)} />}
      </Drawer>
    </>
  );
}
