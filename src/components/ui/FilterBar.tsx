import type { ReactNode } from "react";
import { HiOutlineMagnifyingGlass, HiOutlineXMark } from "react-icons/hi2";

export interface FilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

interface FilterBarProps {
  /** Filtros (selects, pílulas...). */
  children?: ReactNode;
  search?: { value: string; onChange: (value: string) => void; placeholder: string };
  /** Resumo do resultado, ex.: "12 negociações". */
  count?: ReactNode;
  chips?: FilterChip[];
  /** Resumo à direita da linha do contador (ex.: total na mesa). */
  aside?: ReactNode;
}

/** Barra de filtros padrão: busca + filtros em linha, e abaixo o contador com os filtros ativos removíveis. */
export default function FilterBar({ children, search, count, chips = [], aside }: FilterBarProps) {
  return (
    <div className="mb-4">
      <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
        {search ? (
          <label className="relative block w-full min-w-0 lg:w-auto lg:min-w-[16rem] lg:max-w-xl lg:flex-1">
            <span className="sr-only">{search.placeholder}</span>
            <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" />
            <input
              className="input-search h-10 rounded-full border-charcoal/[0.06] bg-charcoal/[0.07] pl-10 focus:bg-charcoal/[0.09]"
              placeholder={search.placeholder}
              value={search.value}
              onChange={(event) => search.onChange(event.target.value)}
            />
          </label>
        ) : null}
        {children ? (
          // No celular, 2 filtros por linha; no computador os filtros entram na mesma linha da busca
          // (display: contents), na largura do texto (com mínimo e máximo), e quebram de linha só quando
          // não cabem. O "!" vence a largura 100% (fullWidth) e o min-width 0 dos selects do MUI.
          // Selects em pílula, como nos modelos.
          <div className="grid w-full min-w-0 grid-cols-2 gap-2 [&_.MuiOutlinedInput-notchedOutline]:border-charcoal/[0.06] [&_.MuiOutlinedInput-root]:h-10 [&_.MuiOutlinedInput-root]:rounded-full [&_.MuiOutlinedInput-root]:bg-charcoal/[0.07] [&_.MuiSelect-select]:pl-4 lg:contents lg:[&>*]:!w-auto lg:[&>*]:!min-w-[10rem] lg:[&>*]:!max-w-[16rem] lg:[&>*]:flex-none">
            {children}
          </div>
        ) : null}
      </div>
      {count || chips.length || aside ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {count ? <span className="rounded-full bg-charcoal/[0.07] px-2.5 py-1 text-xs font-semibold text-charcoal/70">{count}</span> : null}
          {chips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-charcoal/10 bg-charcoal/[0.04] py-0.5 pl-2.5 pr-1 text-xs font-medium text-charcoal/75"
            >
              <span className="truncate">{chip.label}</span>
              <button
                type="button"
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-charcoal/45 transition hover:bg-charcoal/[0.06] hover:text-charcoal"
                aria-label={`Remover filtro ${chip.label}`}
                onClick={chip.onRemove}
              >
                <HiOutlineXMark className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
          {chips.length > 1 ? (
            <button
              type="button"
              className="ml-1 text-xs font-semibold text-tan hover:underline"
              onClick={() => chips.forEach((chip) => chip.onRemove())}
            >
              Limpar tudo
            </button>
          ) : null}
          {aside ? <div className="w-full sm:ml-auto sm:w-auto">{aside}</div> : null}
        </div>
      ) : null}
    </div>
  );
}
