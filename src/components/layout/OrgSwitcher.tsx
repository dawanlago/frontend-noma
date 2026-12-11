import { useState } from "react";
import { useRouter } from "next/router";
import Divider from "@mui/material/Divider";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { HiCheck, HiChevronDown, HiOutlineCog6Tooth } from "react-icons/hi2";
import { useAuth } from "@/contexts/AuthContext";
import { useCompanyName } from "@/contexts/WorkspaceContext";
import type { OrgSummary } from "@/types";
import { getInitials } from "@/utils/format";

export function OrgBadge({
  org,
  size = 28,
  round = false,
  className = "",
}: {
  org: Pick<OrgSummary, "name" | "logo" | "color">;
  size?: number;
  round?: boolean;
  className?: string;
}) {
  const shape = `${round ? "rounded-full" : "rounded-md"} ${className}`;
  return org.logo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={org.logo} alt="" className={`shrink-0 bg-surface object-contain ${shape}`} style={{ width: size, height: size }} />
  ) : (
    <span
      className={`flex shrink-0 items-center justify-center font-bold text-white ${shape}`}
      style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.4)), backgroundColor: org.color || "hsl(var(--c-tan))" }}
    >
      {getInitials(org.name)}
    </span>
  );
}

/** Empresa ativa no topo; quem tem mais de uma (ou é administrador geral) troca por aqui. */
export default function OrgSwitcher() {
  const router = useRouter();
  const { user, org, switchOrg } = useAuth();
  const companyName = useCompanyName();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const orgs = user?.orgs || [];
  const canSwitch = orgs.length > 1 || user?.isSuperAdmin;
  const name = org?.name || companyName;

  const badge = { name, logo: org?.logo || "", color: org?.color || "" };

  if (!canSwitch)
    return (
      <span className="flex min-w-0 max-w-[min(240px,42vw)] items-center gap-1.5 sm:max-w-[260px]">
        <OrgBadge org={badge} size={22} round />
        <span className="truncate text-[13px] font-medium text-charcoal/70">{name}</span>
      </span>
    );

  return (
    <>
      {/* Chip com borda, avatar e seta: deixa claro que é um botão para trocar de empresa. */}
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        aria-label={`Empresa: ${name}. Trocar de empresa`}
        title="Trocar de empresa"
        onClick={(event) => setAnchor(event.currentTarget)}
        className={`group flex h-9 min-w-0 max-w-[min(240px,48vw)] items-center gap-1 rounded-full border py-1 pl-1 pr-1.5 min-[400px]:gap-1.5 text-left transition sm:max-w-[260px] sm:pr-2.5 ${
          anchor ? "border-charcoal/25 bg-charcoal/[0.09]" : "border-charcoal/[0.14] bg-charcoal/[0.04] hover:border-charcoal/25 hover:bg-charcoal/[0.08]"
        }`}
      >
        {/* Em telas bem estreitas o avatar sai para sobrar espaço para o nome. */}
        <OrgBadge org={badge} size={26} round className="hidden min-[400px]:flex" />
        {/* Telas médias (768–1023px): só o avatar, para o topo caber numa linha. */}
        <span className="min-w-0 truncate pl-1.5 text-[12.5px] font-semibold min-[400px]:pl-0 sm:text-[13px] text-charcoal/85 group-hover:text-charcoal md:max-lg:hidden">{name}</span>
        <HiChevronDown className={`h-3.5 w-3.5 shrink-0 text-charcoal/55 transition-transform ${anchor ? "rotate-180" : ""}`} />
      </button>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { width: 280, mt: 0.5 } } }}>
        <p className="px-4 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-charcoal/45">Empresas</p>
        {orgs.map((item) => {
          const active = item._id === user?.orgId;
          return (
            <MenuItem
              key={item._id}
              selected={active}
              onClick={() => {
                setAnchor(null);
                if (!active) switchOrg(item._id);
              }}
            >
              <span className="flex w-full items-center gap-3">
                <OrgBadge org={item} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.name}</span>
                {active ? <HiCheck className="h-4 w-4 text-tan" /> : null}
              </span>
            </MenuItem>
          );
        })}
        {user?.isSuperAdmin ? <Divider /> : null}
        {user?.isSuperAdmin ? (
          <MenuItem
            onClick={() => {
              setAnchor(null);
              void router.push("/configuracoes/empresas");
            }}
          >
            <span className="flex items-center gap-3 text-sm text-charcoal/70">
              <HiOutlineCog6Tooth className="h-5 w-5" /> Gerenciar empresas
            </span>
          </MenuItem>
        ) : null}
      </Menu>
    </>
  );
}
