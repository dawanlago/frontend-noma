import type { ReactNode } from "react";
import { useRouter } from "next/router";
import { findNavContext } from "@/components/layout/navigation";

interface ListHeaderProps {
  title: ReactNode;
  /** Uma linha curta abaixo do título (opcional). */
  description?: ReactNode;
  /** Elementos ao lado do título (ex.: seletor de visualização). */
  aside?: ReactNode;
  actions?: ReactNode;
  /** Texto pequeno acima do título. Por padrão é a seção do menu (ex.: "Vendas"). */
  eyebrow?: string;
}

/**
 * Cabeçalho do painel de cada página: ícone da página, a seção do menu acima do título e as
 * ações à direita, separados do conteúdo por uma linha.
 */
export default function ListHeader({ title, description, aside, actions, eyebrow }: ListHeaderProps) {
  const router = useRouter();
  const context = findNavContext(router.pathname);
  const Icon = context?.item.icon;
  const section = context?.group?.label || eyebrow || (context ? "Noma" : undefined);

  return (
    <header className="-mx-3 -mt-4 mb-5 flex flex-col gap-3 border-b border-charcoal/[0.06] px-3 py-3.5 sm:-mx-6 sm:-mt-5 sm:px-6 md:flex-row md:items-center md:justify-between lg:-mx-7 lg:px-7">
      {/* Ícone, seção + título e o controle ao lado (ex.: seletor de funil) na mesma linha de centro. */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex min-w-0 items-center gap-3">
          {Icon ? (
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-charcoal/[0.07] bg-beige text-tan"
              aria-hidden
            >
              <Icon sx={{ fontSize: 20 }} />
            </span>
          ) : null}
          <div className="min-w-0">
            {section ? <p className="truncate text-[11.5px] font-medium leading-4 text-charcoal/45">{section}</p> : null}
            <h1 className="min-w-0 break-words text-[15px] font-semibold leading-5 tracking-tight text-charcoal">{title}</h1>
            {description ? <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-charcoal/55">{description}</p> : null}
          </div>
        </div>
        {aside ? <div className="flex min-w-0 max-w-full items-center gap-2 sm:border-l sm:border-charcoal/[0.08] sm:pl-4">{aside}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 md:shrink-0 md:justify-end">{actions}</div> : null}
    </header>
  );
}
