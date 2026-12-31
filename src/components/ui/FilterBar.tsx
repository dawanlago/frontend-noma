import { useState, type ReactNode } from "react";
import Drawer from "@mui/material/Drawer";
import Popover from "@mui/material/Popover";
import useMediaQuery from "@mui/material/useMediaQuery";
import { HiOutlineAdjustmentsHorizontal, HiOutlineMagnifyingGlass, HiOutlineXMark } from "react-icons/hi2";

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
  /**
   * No celular (< 640px), guarda os filtros (`children`) atrás de um botão "Filtros" que abre uma
   * folha de baixo para cima; a busca continua visível e os filtros ativos aparecem como chips.
   */
  mobileSheet?: boolean;
  /** Do tablet para cima, guarda os filtros atrás de um botão "Filtros" (a busca e os ativos continuam visíveis). */
  popover?: boolean;
  /** Fica na linha da busca, à direita (só com `popover`). */
  trailing?: ReactNode;
  /** Ação do "Limpar" da folha de filtros. Padrão: remove todos os chips (menos a busca). */
  onClear?: () => void;
}

const SEARCH_KEY = "search";

/** Barra de filtros padrão: busca + filtros em linha, e abaixo o contador com os filtros ativos removíveis. */
export default function FilterBar({ children, search, count, chips = [], aside, mobileSheet, popover, trailing, onClear }: FilterBarProps) {
  const isPhone = useMediaQuery("(max-width:639.95px)");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const sheet = Boolean(mobileSheet && children && isPhone);
  const activeFilters = chips.filter((chip) => chip.key !== SEARCH_KEY);
  // No modo folha, a busca já está visível no campo: o chip dela seria repetido.
  const shownChips = sheet || popover ? activeFilters : chips;
  const clear = onClear || (() => activeFilters.forEach((chip) => chip.onRemove()));

  const searchField = search ? (
    <label className={`relative block w-full min-w-0 ${sheet ? "flex-1" : "lg:w-auto lg:min-w-[16rem] lg:max-w-xl lg:flex-1"}`}>
      <span className="sr-only">{search.placeholder}</span>
      <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" />
      <input
        className="input-search h-10 rounded-full border-charcoal/[0.06] bg-charcoal/[0.07] pl-10 focus:bg-charcoal/[0.09]"
        placeholder={search.placeholder}
        value={search.value}
        onChange={(event) => search.onChange(event.target.value)}
      />
    </label>
  ) : null;

  const chipList = shownChips.map((chip) => (
    <span
      key={chip.key}
      className={`inline-flex max-w-full items-center gap-1 rounded-full border border-charcoal/10 bg-charcoal/[0.04] py-0.5 pl-2.5 pr-1 text-xs font-medium text-charcoal/75 ${sheet ? "shrink-0" : ""}`}
    >
      <span className={`truncate ${sheet ? "max-w-[12rem]" : ""}`}>{chip.label}</span>
      <button
        type="button"
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-charcoal/45 transition hover:bg-charcoal/[0.06] hover:text-charcoal"
        aria-label={`Remover filtro ${chip.label}`}
        onClick={chip.onRemove}
      >
        <HiOutlineXMark className="h-3.5 w-3.5" />
      </button>
    </span>
  ));

  if (sheet) {
    return (
      <div className="mb-3">
        <div className="flex items-center gap-2">
          {searchField}
          <button
            type="button"
            className={`pill h-10 shrink-0 ${activeFilters.length ? "is-active" : ""}`}
            aria-haspopup="dialog"
            onClick={() => setSheetOpen(true)}
          >
            <HiOutlineAdjustmentsHorizontal className="h-4 w-4" />
            Filtros
            {activeFilters.length ? (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-tan px-1 text-[11px] font-bold text-on-accent">
                {activeFilters.length}
              </span>
            ) : null}
          </button>
        </div>
        {shownChips.length ? (
          <div className="-mx-3 mt-2 flex items-center gap-1.5 overflow-x-auto px-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {chipList}
            {shownChips.length > 1 ? (
              <button type="button" className="ml-1 shrink-0 text-xs font-semibold text-tan" onClick={clear}>
                Limpar
              </button>
            ) : null}
          </div>
        ) : null}

        <Drawer
          anchor="bottom"
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          slotProps={{
            paper: {
              sx: {
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
                maxHeight: "85vh",
                paddingBottom: "env(safe-area-inset-bottom, 0px)",
              },
            },
          }}
        >
          <div role="dialog" aria-label="Filtros" className="flex min-h-0 flex-col">
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-charcoal/20" aria-hidden />
            <header className="flex items-center justify-between gap-3 px-5 pb-2 pt-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-charcoal">Filtros</h2>
                {count ? <p className="truncate text-xs text-charcoal/55">{count}</p> : null}
              </div>
              <button type="button" className="btn-ghost -mr-2" aria-label="Fechar filtros" onClick={() => setSheetOpen(false)}>
                <HiOutlineXMark className="h-5 w-5" />
              </button>
            </header>
            <div className="grid min-h-0 grid-cols-1 gap-2.5 overflow-y-auto px-5 py-2 [&_.MuiOutlinedInput-notchedOutline]:border-charcoal/[0.06] [&_.MuiOutlinedInput-root]:h-11 [&_.MuiOutlinedInput-root]:rounded-full [&_.MuiOutlinedInput-root]:bg-charcoal/[0.07] [&_.MuiSelect-select]:pl-4">
              {children}
            </div>
            <footer className="flex items-center gap-2 px-5 pb-4 pt-3">
              <button type="button" className="btn-secondary flex-1" onClick={clear} disabled={!activeFilters.length}>
                Limpar
              </button>
              <button type="button" className="btn-primary flex-1" onClick={() => setSheetOpen(false)}>
                Ver resultados
              </button>
            </footer>
          </div>
        </Drawer>
      </div>
    );
  }

  if (popover) {
    return (
      <div className="mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[14rem] max-w-md flex-1">{searchField}</div>
          <button
            type="button"
            className={`pill h-10 shrink-0 ${activeFilters.length ? "is-active" : ""}`}
            aria-haspopup="dialog"
            aria-expanded={Boolean(anchor)}
            onClick={(event) => setAnchor(event.currentTarget)}
          >
            <HiOutlineAdjustmentsHorizontal className="h-4 w-4" />
            Filtros
            {activeFilters.length ? <span className="tabular-nums">· {activeFilters.length}</span> : null}
          </button>
          {trailing ? <div className="ml-auto min-w-0">{trailing}</div> : null}
        </div>
        {activeFilters.length || count ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {count ? <span className="mr-1 text-xs text-charcoal/55">{count}</span> : null}
            {chipList}
            {activeFilters.length > 1 ? (
              <button type="button" className="ml-1 text-xs font-semibold text-tan hover:underline" onClick={clear}>
                Limpar
              </button>
            ) : null}
          </div>
        ) : null}
        <Popover
          open={Boolean(anchor)}
          anchorEl={anchor}
          onClose={() => setAnchor(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
          transformOrigin={{ vertical: -8, horizontal: "left" }}
          slotProps={{ paper: { sx: { width: 300, borderRadius: "20px" } } }}
        >
          <div role="dialog" aria-label="Filtros" className="grid gap-2.5 p-4 [&>*]:!w-full [&>*]:!min-w-0">
            {children}
            <div className="mt-1 flex justify-end gap-2">
              <button type="button" className="px-3 text-sm font-medium text-charcoal/60 hover:text-charcoal disabled:opacity-40" disabled={!activeFilters.length} onClick={clear}>
                Limpar
              </button>
              <button type="button" className="btn-secondary" onClick={() => setAnchor(null)}>
                Pronto
              </button>
            </div>
          </div>
        </Popover>
      </div>
    );
  }

  return (
    <div className="mb-4">
      <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
        {searchField}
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
          {chipList}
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
