import { useState } from "react";
import { useRouter } from "next/router";
import Divider from "@mui/material/Divider";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { HiCheck, HiOutlineCog6Tooth, HiOutlinePlus } from "react-icons/hi2";
import { OrgBadge } from "@/components/layout/OrgSwitcher";
import { useAuth } from "@/contexts/AuthContext";
import type { OrgSummary } from "@/types";
import { getInitials } from "@/utils/format";
import HubCard from "./HubCard";

const VISIBLE = 3;

function OrgCircle({ org, active, onClick, index }: { org: OrgSummary; active: boolean; onClick: () => void; index: number }) {
  return (
    <button
      type="button"
      title={active ? `${org.name} (atual)` : `Trocar para ${org.name}`}
      onClick={onClick}
      style={{ zIndex: VISIBLE - index }}
      className={`relative -ml-2 flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border-2 border-surface text-[11px] font-bold transition first:ml-0 hover:-translate-y-0.5 ${
        active ? "bg-tan text-on-accent ring-2 ring-tan/40" : "bg-beige text-charcoal/75"
      }`}
    >
      {org.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={org.logo} alt="" className="h-full w-full bg-surface object-contain p-1" />
      ) : (
        getInitials(org.name)
      )}
    </button>
  );
}

/** "CRMs e espaços": as empresas da pessoa; clicar troca a empresa ativa. */
export default function SpacesCard() {
  const router = useRouter();
  const { user, org, switchOrg } = useAuth();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const orgs = user?.orgs || [];
  // A empresa ativa primeiro.
  const ordered = [...orgs].sort((a, b) => Number(b._id === user?.orgId) - Number(a._id === user?.orgId));
  const extra = Math.max(0, ordered.length - VISIBLE);
  const pick = (id: string) => {
    setAnchor(null);
    if (id !== user?.orgId) switchOrg(id);
  };

  return (
    <HubCard
      title="CRMs e espaços"
      action={
        <button type="button" className="btn-ghost !h-8 !w-8" aria-label="Trocar ou adicionar empresa" onClick={(event) => setAnchor(event.currentTarget)}>
          <HiOutlinePlus className="h-4 w-4" />
        </button>
      }
    >
      <div className="flex items-center">
        {ordered.length ? (
          ordered.slice(0, VISIBLE).map((item, index) => (
            <OrgCircle key={item._id} org={item} index={index} active={item._id === user?.orgId} onClick={() => pick(item._id)} />
          ))
        ) : org ? (
          <OrgBadge org={org} size={40} />
        ) : null}
        {extra ? (
          <button type="button" onClick={(event) => setAnchor(event.currentTarget)} className="ml-2 text-[12.5px] font-semibold text-charcoal/50 hover:text-charcoal">
            +{extra}
          </button>
        ) : null}
        <span className="ml-3 min-w-0 truncate text-[12.5px] text-charcoal/55">{org?.name}</span>
      </div>

      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { width: 280, mt: 0.5 } } }}>
        <p className="px-4 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-charcoal/45">Empresas</p>
        {ordered.map((item) => (
          <MenuItem key={item._id} selected={item._id === user?.orgId} onClick={() => pick(item._id)}>
            <span className="flex w-full items-center gap-3">
              <OrgBadge org={item} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.name}</span>
              {item._id === user?.orgId ? <HiCheck className="h-4 w-4 text-tan" /> : null}
            </span>
          </MenuItem>
        ))}
        {user?.isSuperAdmin ? <Divider /> : null}
        {user?.isSuperAdmin ? (
          <MenuItem
            onClick={() => {
              setAnchor(null);
              void router.push("/configuracoes/empresas");
            }}
          >
            <span className="flex items-center gap-3 text-sm text-charcoal/70">
              <HiOutlineCog6Tooth className="h-4 w-4" /> Gerenciar empresas
            </span>
          </MenuItem>
        ) : null}
      </Menu>
    </HubCard>
  );
}
