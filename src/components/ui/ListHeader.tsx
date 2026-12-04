import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { findNavContext } from "@/components/layout/navigation";

export interface ListHeaderBack {
  href: string;
  /** Texto depois da seta, ex.: "Painel" → "← Painel". */
  label: string;
}

interface ListHeaderProps {
  title: ReactNode;
  /** Uma linha curta abaixo do título (opcional). */
  description?: ReactNode;
  /** Elementos ao lado do título (ex.: seletor de funil). */
  aside?: ReactNode;
  actions?: ReactNode;
  /** Texto pequeno acima do título. Por padrão é a seção do menu (ex.: "Vendas"). */
  eyebrow?: string;
  /** Link "← Voltar" (pílula de contorno) no fim das ações. */
  back?: ListHeaderBack;
  /**
   * Cabeçalho compacto no celular (< 640px). Quando informado, no celular aparece uma linha só com o
   * título, `aside` e `actions` daqui, e `below` em largura total logo abaixo; o cabeçalho completo
   * continua igual do tablet para cima.
   */
  mobile?: { aside?: ReactNode; actions?: ReactNode; below?: ReactNode };
}

/**
 * Cabeçalho de cada página, como nos modelos: a seção do menu pequena e esmaecida acima de um título
 * grande, uma descrição curta e as ações à direita (com o "← Voltar" por último, se houver).
 */
export default function ListHeader({ title, description, aside, actions, eyebrow, back, mobile }: ListHeaderProps) {
  const router = useRouter();
  const context = findNavContext(router.pathname);
  const section = eyebrow || context?.group?.label || undefined;

  return (
    <>
    {mobile ? (
      <header className="mb-3 sm:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="shrink-0 text-[22px] font-semibold leading-tight tracking-tight text-charcoal">{title}</h1>
          <div className="flex min-w-0 flex-1 items-center">{mobile.aside}</div>
          {mobile.actions ? <div className="flex shrink-0 items-center gap-1">{mobile.actions}</div> : null}
        </div>
        {mobile.below ? <div className="mt-3">{mobile.below}</div> : null}
      </header>
    ) : null}
    <header className={`mb-6 flex-col gap-4 md:flex-row md:items-start md:justify-between ${mobile ? "hidden sm:flex" : "flex"}`}>
      <div className="min-w-0 md:flex-1">
        {section ? <p className="truncate text-[12px] font-medium leading-4 text-charcoal/55">{section}</p> : null}
        {/* Título e o controle ao lado (ex.: seletor de funil) na mesma linha. */}
        <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="min-w-0 break-words text-[26px] font-semibold leading-tight tracking-tight text-charcoal sm:text-[30px]">{title}</h1>
          {aside ? <div className="flex min-w-0 max-w-full items-center gap-2">{aside}</div> : null}
        </div>
        {description ? <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-charcoal/60">{description}</p> : null}
      </div>
      {actions || back ? (
        <div className="flex flex-wrap items-center gap-2 md:max-w-[70%] md:flex-none md:justify-end md:pt-1">
          {actions}
          {back ? (
            <Link href={back.href} className="btn-secondary">
              <span aria-hidden>←</span> {back.label}
            </Link>
          ) : null}
        </div>
      ) : null}
    </header>
    </>
  );
}
