import type { ReactNode } from "react";
import Link from "next/link";
import LogoMark from "@/components/ui/LogoMark";
import { APP_NAME } from "@/lib/constants";

const HIGHLIGHTS = ["CRM e vendas", "Agenda e produção", "Contratos e briefing", "Financeiro"];

/** Classes compartilhadas pelos formulários das telas de acesso (login, esqueci, redefinir). */
export const authInputClass = "input-search h-11 font-normal";
export const authLabelClass = "grid gap-1.5 text-[13px] font-semibold text-charcoal";
export const authButtonClass = "btn-primary h-11 w-full text-sm";

/** Lado da marca (só no computador): logo, frase e um resumo do que o sistema reúne. */
function BrandSide() {
  return (
    <aside className="relative hidden flex-col justify-between overflow-hidden bg-beige/70 p-12 lg:flex xl:p-14">
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-tan/[0.07]" />
      <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-burgundy/[0.05]" />

      <div className="relative">
        <LogoMark size="md" withWordmark />
      </div>

      <div className="relative max-w-[460px]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-charcoal/45">Produtora audiovisual</p>
        <h2 className="mt-4 text-[38px] font-semibold leading-[1.1] tracking-tight text-charcoal xl:text-[44px]">
          Vendas, produção e caixa <span className="text-tan">no mesmo ritmo.</span>
        </h2>
        <p className="mt-5 text-[15px] leading-7 text-charcoal/60">
          O {APP_NAME} reúne vendas, agenda, contratos, briefing e financeiro da produtora em um só lugar.
        </p>
        <ul className="mt-8 flex flex-wrap gap-2">
          {HIGHLIGHTS.map((item) => (
            <li key={item} className="rounded-full border border-charcoal/[0.08] bg-surface px-3 py-1.5 text-[12.5px] font-medium text-charcoal/70">
              {item}
            </li>
          ))}
        </ul>
      </div>

      <p className="relative text-xs text-charcoal/40">© {new Date().getFullYear()} {APP_NAME}</p>
    </aside>
  );
}

/**
 * Moldura das telas de acesso: no computador, painel arredondado dividido em marca + formulário;
 * no celular, só o formulário em coluna única.
 */
export function AuthShell({ title, description, children, footer }: { title: string; description?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="noma-frame flex min-h-screen sm:p-3 lg:p-4">
      <div className="noma-panel grid flex-1 overflow-hidden lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <BrandSide />
        <main className="flex flex-col px-6 py-10 sm:px-12 sm:py-14">
          <div className="lg:hidden">
            <LogoMark size="md" withWordmark />
          </div>
          <div className="flex flex-1 items-center">
            <div className="mx-auto w-full max-w-[380px] py-10 lg:py-0">
              <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-charcoal">{title}</h1>
              {description ? <p className="mt-2 text-[15px] leading-6 text-charcoal/60">{description}</p> : null}
              <div className="mt-8">{children}</div>
              {footer ? <div className="mt-8 text-center text-sm">{footer}</div> : null}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

/** Telas de senha (esqueci / redefinir): mesma moldura do login, com volta ao login. */
export default function AuthCard({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <AuthShell
      title={title}
      description={description}
      footer={
        <Link href="/login" className="font-semibold text-tan hover:underline">
          ← Voltar ao login
        </Link>
      }
    >
      {children}
    </AuthShell>
  );
}
