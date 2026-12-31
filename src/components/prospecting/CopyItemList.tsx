import { useState } from "react";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { HiOutlineEllipsisHorizontal, HiOutlinePlus } from "react-icons/hi2";
import { confirmDialog } from "@/components/ui/DialogHost";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import type { OptionItem } from "@/types";

interface CopyItemListProps {
  list: string;
  /** "área", "oportunidade"... usado nos textos. */
  noun: string;
  addLabel: string;
  placeholder: string;
  items: OptionItem[];
  selectedId?: string;
  onSelect: (id: string) => void;
  /** Nomes prontos para criar com um clique (ex.: nichos já usados na base). */
  suggestions?: string[];
}

/** Lista da esquerda: criar, escolher, renomear, reordenar e excluir, tudo no mesmo lugar. */
export default function CopyItemList({ list, noun, addLabel, placeholder, items, selectedId, onSelect, suggestions = [] }: CopyItemListProps) {
  const { upsertOption, dropOption, reload } = useWorkspace();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; label: string } | null>(null);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; item: OptionItem } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar."));
    } finally {
      setBusy(false);
    }
  }

  const add = (label: string) =>
    run(async () => {
      if (!label.trim()) return;
      const item = await resources.options.create({ list, label: label.trim() });
      upsertOption(item);
      setName("");
      setAdding(false);
      onSelect(item._id);
    });

  function saveRename() {
    const next = renaming;
    setRenaming(null);
    if (!next?.label.trim() || next.label.trim() === items.find((item) => item._id === next.id)?.label) return;
    void run(async () => upsertOption(await resources.options.update(next.id, { label: next.label.trim() })));
  }

  async function remove(item: OptionItem) {
    if (!(await confirmDialog({ title: `Excluir "${item.label}"?`, message: "Os textos escritos para este item também são apagados.", confirmLabel: "Excluir", danger: true }))) return;
    void run(async () => {
      await resources.options.remove(item._id);
      dropOption(item._id);
    });
  }

  function move(item: OptionItem, delta: number) {
    const ids = items.map((other) => other._id);
    const from = ids.indexOf(item._id);
    const to = from + delta;
    if (to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    void run(async () => {
      await resources.options.reorder(list, ids);
      await reload("options");
    });
  }

  const index = menu ? items.findIndex((item) => item._id === menu.item._id) : -1;

  return (
    <div className="card p-2.5">
      {adding ? (
        <form
          className="mb-2 rounded-2xl bg-charcoal/[0.05] p-2.5"
          onSubmit={(event) => {
            event.preventDefault();
            void add(name);
          }}
        >
          <input
            className="input-search"
            value={name}
            autoFocus
            maxLength={80}
            placeholder={placeholder}
            aria-label={`Nome da ${noun}`}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setAdding(false);
            }}
          />
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" className="px-3 text-sm font-medium text-charcoal/60 hover:text-charcoal" onClick={() => setAdding(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary !py-1.5" disabled={busy || !name.trim()}>
              Criar
            </button>
          </div>
          {suggestions.length ? (
            <div className="mt-2 border-t border-charcoal/[0.08] pt-2">
              <p className="mb-1.5 text-xs text-charcoal/50">Nichos da sua base de contatos</p>
              <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                {suggestions.map((label) => (
                  <button
                    key={label}
                    type="button"
                    disabled={busy}
                    className="rounded-full border border-charcoal/10 px-2.5 py-1 text-xs text-charcoal/75 transition hover:border-charcoal/25 hover:text-charcoal"
                    onClick={() => void add(label)}
                  >
                    + {label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </form>
      ) : (
        <button
          type="button"
          className="mb-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold text-tan transition hover:bg-tan/[0.08]"
          onClick={() => {
            setError("");
            setAdding(true);
          }}
        >
          <HiOutlinePlus className="h-4 w-4" /> {addLabel}
        </button>
      )}
      {error ? <p role="alert" className="px-3 pb-2 text-xs font-medium text-burgundy">{error}</p> : null}

      <ul className="max-lg:max-h-56 max-lg:overflow-y-auto">
        {items.map((item) => {
          const active = item._id === selectedId;
          if (renaming?.id === item._id) {
            return (
              <li key={item._id} className="p-1">
                <input
                  className="input-search !py-1.5"
                  value={renaming.label}
                  autoFocus
                  maxLength={80}
                  aria-label="Novo nome"
                  onChange={(event) => setRenaming({ id: item._id, label: event.target.value })}
                  onBlur={saveRename}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                    if (event.key === "Escape") setRenaming(null);
                  }}
                />
              </li>
            );
          }
          return (
            <li key={item._id} className={`group flex items-center rounded-xl transition ${active ? "bg-charcoal/[0.1]" : "hover:bg-charcoal/[0.05]"}`}>
              <button
                type="button"
                aria-current={active || undefined}
                className={`min-w-0 flex-1 truncate py-2 pl-3 text-left text-sm ${active ? "font-semibold text-charcoal" : "text-charcoal/70"}`}
                onClick={() => onSelect(item._id)}
              >
                {item.label}
              </button>
              <button
                type="button"
                className={`btn-ghost h-8 w-8 shrink-0 ${active ? "" : "lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100"}`}
                aria-label={`Opções de ${item.label}`}
                aria-haspopup="menu"
                onClick={(event) => setMenu({ anchor: event.currentTarget, item })}
              >
                <HiOutlineEllipsisHorizontal className="h-4 w-4" />
              </button>
            </li>
          );
        })}
      </ul>
      {!items.length && !adding ? <p className="px-3 pb-3 pt-1 text-sm text-charcoal/50">Nada cadastrado ainda.</p> : null}

      <Menu anchorEl={menu?.anchor} open={Boolean(menu)} onClose={() => setMenu(null)}>
        <MenuItem
          onClick={() => {
            if (menu) setRenaming({ id: menu.item._id, label: menu.item.label });
            setMenu(null);
          }}
        >
          Renomear
        </MenuItem>
        <MenuItem
          disabled={index <= 0}
          onClick={() => {
            if (menu) move(menu.item, -1);
            setMenu(null);
          }}
        >
          Mover para cima
        </MenuItem>
        <MenuItem
          disabled={index < 0 || index === items.length - 1}
          onClick={() => {
            if (menu) move(menu.item, 1);
            setMenu(null);
          }}
        >
          Mover para baixo
        </MenuItem>
        <MenuItem
          sx={{ color: "error.main" }}
          onClick={() => {
            if (menu) void remove(menu.item);
            setMenu(null);
          }}
        >
          Excluir
        </MenuItem>
      </Menu>
    </div>
  );
}
