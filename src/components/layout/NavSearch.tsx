import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { HiOutlineMagnifyingGlass } from "react-icons/hi2";
import { useAuth } from "@/contexts/AuthContext";
import { allNavItems, normalize, type NavItem } from "./navigation";

/** Busca "Ir para..." do topo: acha qualquer página do menu. ⌘K / Ctrl+K foca o campo. */
export default function NavSearch() {
  const router = useRouter();
  const { isAdmin, can } = useAuth();
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const allowed = (item: NavItem) => (!item.adminOnly || isAdmin) && (!item.module || can(item.module));
  const term = normalize(value.trim());
  const results = term ? allNavItems.filter(allowed).filter((item) => normalize(item.label).includes(term)).slice(0, 8) : [];

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        const input = inputRef.current;
        if (!input || input.offsetParent === null) return;
        event.preventDefault();
        input.focus();
        input.select();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  useEffect(() => setIndex(0), [term]);

  function go(item: NavItem) {
    setValue("");
    inputRef.current?.blur();
    void router.push(item.href);
  }

  return (
    <div className="relative hidden w-48 lg:block xl:w-64">
      <label className="relative block">
        <span className="sr-only">Ir para uma página</span>
        <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/35" />
        <input
          ref={inputRef}
          className="h-10 w-full rounded-full border border-charcoal/[0.06] bg-charcoal/[0.07] pl-9 pr-11 text-[13px] text-charcoal placeholder:text-charcoal/50 transition focus:border-tan/60 focus:bg-charcoal/[0.09] focus:outline-none focus:ring-[3px] focus:ring-tan/15"
          placeholder="Ir para..."
          value={value}
          role="combobox"
          aria-expanded={focused && Boolean(term)}
          aria-controls="noma-nav-search-results"
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 120)}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setIndex((current) => Math.min(current + 1, Math.max(results.length - 1, 0)));
            }
            if (event.key === "ArrowUp") {
              event.preventDefault();
              setIndex((current) => Math.max(current - 1, 0));
            }
            if (event.key === "Enter" && results[index]) go(results[index]);
            if (event.key === "Escape") {
              setValue("");
              event.currentTarget.blur();
            }
          }}
        />
        <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-charcoal/10 px-1.5 py-px font-sans text-[10px] text-charcoal/40 lg:block">
          ⌘K
        </kbd>
      </label>
      {focused && term ? (
        <ul
          id="noma-nav-search-results"
          role="listbox"
          className="absolute right-0 top-full z-[1300] mt-2 w-full min-w-[240px] rounded-2xl border border-charcoal/[0.08] bg-surface p-1.5 shadow-lift"
        >
          {results.length ? (
            results.map((item, position) => {
              const Icon = item.icon;
              return (
                <li key={item.href} role="option" aria-selected={position === index}>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setIndex(position)}
                    onClick={() => go(item)}
                    className={`flex h-9 w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-[13px] font-medium ${
                      position === index ? "bg-beige text-charcoal" : "text-charcoal/70"
                    }`}
                  >
                    <Icon sx={{ fontSize: 17 }} className="text-charcoal/45" />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })
          ) : (
            <li className="px-2.5 py-2 text-[13px] text-charcoal/45">Nada encontrado.</li>
          )}
        </ul>
      ) : null}
    </div>
  );
}
