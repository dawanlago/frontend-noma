import { useState } from "react";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { HiChevronDown } from "react-icons/hi2";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { resources } from "@/lib/resources";
import type { ModuleKey } from "@/types";

interface OwnerFilterProps {
  value: string;
  onChange: (ownerId: string) => void;
  /** Módulo da tela: o filtro aparece para quem vê os registros de todos nele (sem módulo, só admin). */
  module?: ModuleKey;
}

/** Vê os registros de todos (admin ou nível "todos" no módulo)? */
function useSeesAll(module?: ModuleKey) {
  const { isAdmin, seesAll } = useAuth();
  return module ? seesAll(module) : isAdmin;
}

/** Nome do usuário filtrado (para o chip de filtro ativo). */
export function useOwnerName(ownerId: string, module?: ModuleKey) {
  const isAdmin = useSeesAll(module);
  const { data: users } = useAsyncData(() => (isAdmin ? resources.users.list() : Promise.resolve([])), [isAdmin]);
  return (users || []).find((item) => item._id === ownerId)?.name || "";
}

/** Filtro por usuário, visível só para quem vê os registros de todos (os demais veem apenas os próprios). */
export default function OwnerFilter({ value, onChange, module }: OwnerFilterProps) {
  const isAdmin = useSeesAll(module);
  const { data: users } = useAsyncData(() => (isAdmin ? resources.users.list() : Promise.resolve([])), [isAdmin]);

  if (!isAdmin) return null;

  return (
    <div className="w-full sm:w-52">
      <Select
        value={value}
        onChange={onChange}
        placeholder="Todos os usuários"
        options={[
          { value: "", label: "Todos os usuários" },
          ...(users || []).map((item) => ({ value: item._id, label: item.name })),
        ]}
      />
    </div>
  );
}

/** O mesmo filtro em pílula pequena, para o cabeçalho de um cartão. */
export function OwnerPill({ value, onChange, module }: OwnerFilterProps) {
  const isAdmin = useSeesAll(module);
  const { data: users } = useAsyncData(() => (isAdmin ? resources.users.list() : Promise.resolve([])), [isAdmin]);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  if (!isAdmin) return null;
  const name = (users || []).find((item) => item._id === value)?.name || "";
  const pick = (id: string) => {
    setAnchor(null);
    onChange(id);
  };
  return (
    <>
      <button
        type="button"
        className="pill max-w-full gap-1 px-2.5 py-1 text-[12px]"
        aria-haspopup="menu"
        aria-label={`Ver dados de: ${name || "todos os usuários"}`}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        <span className="min-w-0 truncate">{name ? name.split(" ")[0] : "Todos"}</span>
        <HiChevronDown className="h-3 w-3 shrink-0" />
      </button>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        <MenuItem selected={!value} onClick={() => pick("")}>
          Todos os usuários
        </MenuItem>
        {(users || []).map((item) => (
          <MenuItem key={item._id} selected={item._id === value} onClick={() => pick(item._id)}>
            {item.name}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
