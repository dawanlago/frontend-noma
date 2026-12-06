import { forwardRef, useState, type InputHTMLAttributes, type ReactNode } from "react";
import Link from "next/link";
import { HiOutlineArrowLeft, HiOutlineEye, HiOutlineEyeSlash } from "react-icons/hi2";
import LogoMark, { LogoGlyph } from "@/components/ui/LogoMark";
import { APP_NAME } from "@/lib/constants";

const HIGHLIGHTS = ["Projetos e demandas", "Agenda e equipe", "Roteiros e briefings", "Comercial e financeiro"];

/** Classes compartilhadas pelos formulários das telas de acesso (login, esqueci, redefinir). */
// 16px no celular: o iPhone não dá zoom ao focar o campo.
export const authInputClass = "input-search noma-auth-input h-12 rounded-2xl px-4 text-base font-normal sm:text-[15px]";
export const authLabelClass = "grid gap-2 text-[13px] font-semibold text-charcoal";
export const authButtonClass = "btn-primary h-12 w-full text-[15px] shadow-[0_10px_30px_-12px_hsl(var(--c-tan)/0.7)]";

/** Bolinha girando para os botões em "Entrando…", "Enviando…". */
export function AuthSpinner() {
  return <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />;
}

/** Mensagem de erro dos formulários de acesso (lida pelo leitor de tela assim que aparece). */
export function AuthError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-xl border border-burgundy/20 bg-burgundy/10 px-3.5 py-2.5 text-[13.5px] leading-5 text-burgundy">
      {children}
    </p>
  );
}

/** Campo de senha com botão "mostrar/ocultar". */
export const AuthPasswordInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, "type">>(function AuthPasswordInput(
  { className = "", ...props },
  ref,
) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="relative block">
      <input ref={ref} {...props} type={visible ? "text" : "password"} className={`${authInputClass} pr-12 ${className}`} />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-charcoal/55 transition hover:bg-charcoal/[0.07] hover:text-charcoal focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40"
        aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
        aria-pressed={visible}
        aria-controls={props.id}
      >
        {visible ? <HiOutlineEyeSlash className="h-[18px] w-[18px]" /> : <HiOutlineEye className="h-[18px] w-[18px]" />}
      </button>
    </span>
  );
});

/** Lado da marca (só no computador): frase sobre o sistema e um cartão de demanda ilustrativo. */
function BrandSide() {
  return (
    <aside className="relative hidden overflow-hidden border-l border-charcoal/[0.06] lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-14">
      {/* Brilho âmbar e o "n" da marca ao fundo. */}
      <div aria-hidden className="pointer-events-none absolute -bottom-40 -right-40 h-[520px] w-[520px] rounded-full bg-tan/[0.16] blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -left-24 -top-32 h-80 w-80 rounded-full bg-tan/[0.06] blur-3xl" />
      <LogoGlyph size={420} className="pointer-events-none absolute -bottom-24 -right-16 text-tan/[0.07]" />

      <p className="label-caps relative">Para produtoras audiovisuais</p>

      <div className="relative max-w-[480px]">
        <h2 className="text-balance text-[40px] font-semibold leading-[1.08] tracking-tight text-charcoal xl:text-[46px]">
          Do briefing à entrega, <span className="text-tan">tudo no mesmo ritmo.</span>
        </h2>
        <p className="mt-5 max-w-[420px] text-[15px] leading-7 text-charcoal/60">
          O {APP_NAME} reúne projetos, demandas, agenda, roteiros, comercial e financeiro da produtora em um só lugar.
        </p>
        <ul className="mt-8 flex flex-wrap gap-2">
          {HIGHLIGHTS.map((item) => (
            <li key={item} className="rounded-full border border-charcoal/[0.08] bg-charcoal/[0.05] px-3.5 py-1.5 text-[12.5px] font-medium text-charcoal/75">
              {item}
            </li>
          ))}
        </ul>
      </div>

      {/* Cartão ilustrativo (decorativo). */}
      <div aria-hidden className="panel-glass relative max-w-[360px] p-5 backdrop-blur-sm">
        <div className="flex items-center justify-between gap-3">
          <span className="label-caps">Demanda</span>
          <span className="chip bg-tan/15 text-tan">Em edição</span>
        </div>
        <p className="mt-3 text-[15px] font-semibold text-charcoal">Reels · lançamento</p>
        <div className="mt-4 flex items-center gap-1.5">
          {["Roteiro", "Gravação", "Edição", "Entrega"].map((step, index) => (
            <span key={step} className="grid flex-1 gap-1.5">
              <span className={`h-1.5 rounded-full ${index < 3 ? "bg-tan" : "bg-charcoal/15"}`} />
              <span className="text-[11px] text-charcoal/55">{step}</span>
            </span>
          ))}
        </div>
      </div>
    </aside>
  );
}

/**
 * Moldura das telas de acesso: fundo com brilho âmbar; no computador, painel de vidro dividido em
 * formulário + marca; no celular, logo e formulário centralizados num cartão de vidro.
 */
export function AuthShell({ title, description, children, footer }: { title: string; description?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="noma-auth noma-backdrop flex min-h-[100dvh] p-3 sm:p-4">
      <div className="noma-auth-frame grid w-full flex-1 overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <main className="flex flex-col items-center justify-center px-1 py-8 sm:px-8 lg:px-12 lg:py-12">
          <div className="w-full max-w-[400px]">
            <div className="mb-8 flex justify-center lg:mb-12 lg:justify-start">
              <LogoMark size="lg" />
            </div>
            <div className="panel-glass p-6 sm:p-8 lg:border-0 lg:bg-none lg:p-0 lg:shadow-none">
              <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-charcoal sm:text-[30px]">{title}</h1>
              {description ? <p className="mt-2 text-[14.5px] leading-6 text-charcoal/60">{description}</p> : null}
              <div className="mt-7">{children}</div>
              {footer ? <div className="mt-7 text-center text-sm">{footer}</div> : null}
            </div>
            <p className="mt-8 text-center text-xs text-charcoal/45 lg:text-left">
              © {new Date().getFullYear()} {APP_NAME} · Gestão para produtoras audiovisuais
            </p>
          </div>
        </main>
        <BrandSide />
      </div>

      {/* Preenchimento automático do navegador: mesmo visual dos campos (sem o amarelo padrão). */}
      <style jsx global>{`
        @media (min-width: 1024px) {
          .noma-auth .noma-auth-frame {
            background-image: var(--panel-bg);
            border: 1px solid var(--panel-border);
            border-radius: 1.75rem;
            box-shadow: var(--panel-shadow);
          }
        }
        .noma-auth .noma-auth-input:-webkit-autofill,
        .noma-auth .noma-auth-input:-webkit-autofill:hover,
        .noma-auth .noma-auth-input:-webkit-autofill:focus,
        .noma-auth .noma-auth-input:autofill {
          -webkit-text-fill-color: hsl(var(--c-ink));
          caret-color: hsl(var(--c-ink));
          -webkit-box-shadow: 0 0 0 1000px hsl(var(--c-surface)) inset;
          box-shadow: 0 0 0 1000px hsl(var(--c-surface)) inset;
          transition: background-color 600000s 0s, color 600000s 0s;
        }
        .noma-auth .noma-auth-input:-webkit-autofill:focus {
          -webkit-box-shadow: 0 0 0 1000px hsl(var(--c-surface)) inset, 0 0 0 3px hsl(var(--c-tan) / 0.2);
          box-shadow: 0 0 0 1000px hsl(var(--c-surface)) inset, 0 0 0 3px hsl(var(--c-tan) / 0.2);
        }
      `}</style>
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
        <Link href="/login" className="inline-flex items-center gap-1.5 font-semibold text-tan hover:underline">
          <HiOutlineArrowLeft className="h-4 w-4" /> Voltar ao login
        </Link>
      }
    >
      {children}
    </AuthShell>
  );
}
