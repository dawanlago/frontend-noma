import { useEffect, useState } from "react";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { HiOutlinePlus, HiOutlineXMark } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import EntityPicker from "@/components/base/EntityPicker";
import { RECURRENCES, type Recurrence } from "@/lib/projectBoard";
import { resources } from "@/lib/resources";
import type { Company, Contact, User } from "@/types";

/** Chips de recorrência: Sem recorrência / Mensal / Trimestral / Semestral / Anual. */
export function RecurrenceChips({ value, onChange }: { value: Recurrence; onChange: (value: Recurrence) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Recorrência">
      {RECURRENCES.map((item) => (
        <button key={item.value} type="button" role="radio" aria-checked={value === item.value} className="pill" onClick={() => onChange(item.value)}>
          {item.label}
        </button>
      ))}
    </div>
  );
}

/** Cliente do projeto: busca contatos e empresas no mesmo campo. */
export function ClientPicker({
  contactId,
  companyId,
  onChange,
  placeholder = "Buscar contato ou empresa",
}: {
  contactId?: string;
  companyId?: string;
  onChange: (value: { contactId: string; companyId: string; name: string }) => void;
  placeholder?: string;
}) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    Promise.all([resources.contacts.list(), resources.companies.list()])
      .then(([contactList, companyList]) => {
        if (!alive) return;
        setContacts(contactList);
        setCompanies(companyList);
      })
      .catch(() => undefined)
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const items = [
    ...companies.map((company) => ({ id: `company:${company._id}`, label: company.name, sublabel: "Empresa", image: company.logo })),
    ...contacts.map((contact) => ({ id: `contact:${contact._id}`, label: contact.name, sublabel: contact.phone || contact.email || "Contato", image: contact.photo })),
  ];
  const value = companyId ? `company:${companyId}` : contactId ? `contact:${contactId}` : "";

  return (
    <EntityPicker
      items={items}
      value={value}
      loading={loading}
      placeholder={placeholder}
      onChange={(id) => {
        const [kind, raw] = id ? id.split(":") : ["", ""];
        const label = items.find((item) => item.id === id)?.label || "";
        if (kind === "company") {
          const company = companies.find((item) => item._id === raw);
          onChange({ companyId: raw, contactId: "", name: company?.name || label });
        } else if (kind === "contact") {
          onChange({ contactId: raw, companyId: "", name: label });
        } else onChange({ contactId: "", companyId: "", name: "" });
      }}
    />
  );
}

/** Equipe do projeto: chips das pessoas (clique no × remove) e "+" para adicionar. */
export function TeamChips({ users, value, onChange }: { users: User[]; value: string[]; onChange: (ids: string[]) => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const selected = value.map((id) => users.find((user) => user._id === id)).filter((user): user is User => Boolean(user));
  const available = users.filter((user) => !value.includes(user._id));
  return (
    <div className="flex flex-wrap items-center gap-2">
      {selected.map((user) => (
        <span key={user._id} className="pill is-active !pr-1.5">
          <EntityAvatar name={user.name} image={user.avatarUrl} size={20} />
          {user.name}
          <button
            type="button"
            aria-label={`Tirar ${user.name} da equipe`}
            className="flex h-5 w-5 items-center justify-center rounded-full opacity-60 hover:opacity-100"
            onClick={() => onChange(value.filter((id) => id !== user._id))}
          >
            <HiOutlineXMark className="h-3.5 w-3.5" />
          </button>
        </span>
      ))}
      {!selected.length ? <span className="text-[12.5px] text-charcoal/50">Ninguém na equipe ainda.</span> : null}
      <button
        type="button"
        aria-label="Adicionar pessoa à equipe"
        aria-haspopup="menu"
        disabled={!available.length}
        onClick={(event) => setAnchor(event.currentTarget)}
        className="flex h-9 w-9 items-center justify-center rounded-full border border-dashed border-gold/70 text-gold transition hover:bg-gold/10 disabled:opacity-40"
      >
        <HiOutlinePlus className="h-4 w-4" />
      </button>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        {available.map((user) => (
          <MenuItem
            key={user._id}
            onClick={() => {
              setAnchor(null);
              onChange([...value, user._id]);
            }}
          >
            <span className="flex items-center gap-2 text-[13px]">
              <EntityAvatar name={user.name} image={user.avatarUrl} size={22} />
              {user.name}
            </span>
          </MenuItem>
        ))}
      </Menu>
    </div>
  );
}
