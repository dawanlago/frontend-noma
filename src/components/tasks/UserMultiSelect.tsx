import { useEffect, useMemo, useRef, useState } from "react";
import { HiCheck, HiOutlinePlus, HiOutlineXMark } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import type { User } from "@/types";

interface UserMultiSelectProps {
  users: Pick<User, "_id" | "name" | "avatarUrl">[];
  value: string[];
  onChange: (ids: string[]) => void;
  /** Ids que não aparecem para escolher (ex.: o responsável). */
  exclude?: string[];
  addLabel?: string;
  disabled?: boolean;
}

function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Escolhe várias pessoas: chips com foto + lista com busca. */
export default function UserMultiSelect({ users, value, onChange, exclude = [], addLabel = "Adicionar pessoa", disabled }: UserMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const byId = useMemo(() => new Map(users.map((user) => [user._id, user])), [users]);
  const selected = value.filter((id) => !exclude.includes(id));
  const options = users.filter((user) => !exclude.includes(user._id) && (!query || normalize(user.name).includes(normalize(query))));

  function toggle(id: string) {
    onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id]);
  }

  return (
    <div ref={rootRef} className="relative">
      <div className="flex flex-wrap items-center gap-1.5">
        {selected.map((id) => {
          const user = byId.get(id);
          const name = user?.name || "Usuário";
          return (
            <span key={id} className="inline-flex items-center gap-1.5 rounded-full border border-charcoal/[0.08] bg-surface py-0.5 pl-0.5 pr-1.5 text-xs font-medium text-charcoal">
              <EntityAvatar name={name} image={user?.avatarUrl} size={22} />
              <span className="max-w-[9rem] truncate">{name}</span>
              {!disabled ? (
                <button
                  type="button"
                  className="flex h-4 w-4 items-center justify-center rounded-full text-charcoal/45 hover:bg-burgundy/[0.1] hover:text-burgundy"
                  aria-label={`Remover ${name}`}
                  onClick={() => toggle(id)}
                >
                  <HiOutlineXMark className="h-3 w-3" />
                </button>
              ) : null}
            </span>
          );
        })}
        {!disabled ? (
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-charcoal/[0.18] px-2.5 py-1 text-xs font-semibold text-charcoal/60 transition hover:border-tan hover:text-tan"
            aria-expanded={open}
            onClick={() => {
              setOpen((current) => !current);
              setQuery("");
            }}
          >
            <HiOutlinePlus className="h-3.5 w-3.5" /> {addLabel}
          </button>
        ) : null}
        {disabled && !selected.length ? <span className="text-xs text-charcoal/45">Ninguém</span> : null}
      </div>
      {open ? (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-full min-w-[15rem] max-w-sm overflow-hidden rounded-xl border border-charcoal/[0.1] bg-surface shadow-lift">
          <div className="border-b border-charcoal/[0.06] p-2">
            <input
              className="input-search !py-1.5"
              placeholder="Buscar pessoa"
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <ul className="max-h-60 overflow-y-auto py-1" role="listbox" aria-multiselectable>
            {options.map((user) => {
              const checked = value.includes(user._id);
              return (
                <li key={user._id} role="option" aria-selected={checked}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm text-charcoal hover:bg-beige"
                    onClick={() => toggle(user._id)}
                  >
                    <EntityAvatar name={user.name} image={user.avatarUrl} size={24} />
                    <span className="min-w-0 flex-1 truncate">{user.name}</span>
                    {checked ? <HiCheck className="h-4 w-4 shrink-0 text-tan" /> : null}
                  </button>
                </li>
              );
            })}
            {!options.length ? <li className="px-3 py-2 text-xs text-charcoal/50">Ninguém encontrado.</li> : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
