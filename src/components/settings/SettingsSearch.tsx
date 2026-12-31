import { useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineMagnifyingGlass, HiOutlineXMark } from "react-icons/hi2";
import { searchSettings, type SettingsGroup } from "@/lib/settingsMap";

interface SettingsSearchProps {
  groups: SettingsGroup[];
  autoFocus?: boolean;
  /** Mostrado quando não há busca. */
  children: ReactNode;
}

/** Campo "O que você quer ajustar?": enquanto há texto, o resultado ocupa o lugar do conteúdo. */
export default function SettingsSearch({ groups, autoFocus, children }: SettingsSearchProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const hits = useMemo(() => searchSettings(groups, query), [groups, query]);
  const searching = Boolean(query.trim());

  function handleKey(event: KeyboardEvent) {
    if (event.key === "Escape") setQuery("");
    if (event.key === "Enter" && hits[0]) {
      event.preventDefault();
      void router.push(hits[0].href);
    }
  }

  return (
    <>
      <div className="relative mb-6 max-w-xl">
        <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" />
        <input
          className="input-search h-11 rounded-full border-charcoal/[0.06] bg-charcoal/[0.07] !pl-11 !pr-11"
          value={query}
          autoFocus={autoFocus}
          placeholder="O que você quer ajustar? Ex.: juros, nicho, logo"
          aria-label="Buscar um ajuste"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleKey}
        />
        {query ? (
          <button type="button" className="btn-ghost absolute right-1.5 top-1/2 h-8 w-8 -translate-y-1/2" aria-label="Limpar busca" onClick={() => setQuery("")}>
            <HiOutlineXMark className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      {!searching ? (
        children
      ) : hits.length ? (
        <ul className="card divide-y divide-charcoal/[0.06] overflow-hidden" aria-label="Ajustes encontrados">
          {hits.map((hit) => (
            <li key={`${hit.group}:${hit.key}`}>
              <Link href={hit.href} className="flex items-center justify-between gap-4 px-5 py-3 transition hover:bg-charcoal/[0.04]">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-charcoal">{hit.title}</span>
                  <span className="block truncate text-[12.5px] text-charcoal/55">{hit.hint}</span>
                </span>
                <span className="shrink-0 text-xs text-charcoal/45 max-sm:hidden">{hit.group}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="card px-5 py-6 text-sm text-charcoal/60">Nada encontrado para “{query.trim()}”. Tente outra palavra, como “etapa”, “categoria” ou “aviso”.</p>
      )}
    </>
  );
}
