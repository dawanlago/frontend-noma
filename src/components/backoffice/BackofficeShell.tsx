import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  HiOutlineArrowRightOnRectangle,
  HiOutlineBanknotes,
  HiOutlineBuildingOffice2,
  HiOutlineChartBarSquare,
  HiOutlineCog6Tooth,
  HiOutlineGift,
  HiOutlineSquares2X2,
  HiOutlineUsers,
} from "react-icons/hi2";
import { AuthError, AuthPasswordInput, AuthShell, AuthSpinner, authButtonClass, authInputClass, authLabelClass } from "@/components/auth/AuthCard";
import LogoMark from "@/components/ui/LogoMark";
import { SESSION_EVENT, backofficeApi, readToken, saveToken, type BoAccount } from "@/lib/backoffice";
import { apiError } from "@/lib/errors";
import { getInitials } from "@/utils/format";

const NAV = [
  { href: "/backoffice", label: "Painel", icon: HiOutlineSquares2X2 },
  { href: "/backoffice/contas", label: "Contas", icon: HiOutlineBuildingOffice2 },
  { href: "/backoffice/usuarios", label: "Usuários", icon: HiOutlineUsers },
  { href: "/backoffice/cobrancas", label: "Cobranças", icon: HiOutlineBanknotes },
  { href: "/backoffice/cortesias", label: "Cortesias", icon: HiOutlineGift },
  { href: "/backoffice/relatorios", label: "Relatórios", icon: HiOutlineChartBarSquare },
  { href: "/backoffice/ajustes", label: "Ajustes", icon: HiOutlineCog6Tooth },
];

function LoginForm({ onSession }: { onSession: (token: string, account: BoAccount, password: string) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [forgot, setForgot] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (forgot) {
        await backofficeApi.forgot(email);
        setSent(true);
      } else {
        const session = await backofficeApi.login(email, password);
        onSession(session.token, session.account, password);
      }
    } catch (err) {
      setError(apiError(err, "Não foi possível continuar. Tente de novo."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Backoffice" description={forgot ? "Enviamos um link para criar uma nova senha." : "Área da equipe Noma: usuários, cobranças e cortesias."}>
      <form onSubmit={submit} className="grid gap-5" aria-busy={busy}>
        <label className={authLabelClass}>
          E-mail
          <input
            className={authInputClass}
            type="email"
            autoCapitalize="none"
            spellCheck={false}
            autoComplete="email"
            placeholder="seu@e-mail.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        {forgot ? null : (
          <div className={authLabelClass}>
            <label htmlFor="bo-password">Senha</label>
            <AuthPasswordInput id="bo-password" autoComplete="current-password" placeholder="••••••" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </div>
        )}
        {error ? <AuthError>{error}</AuthError> : null}
        {sent ? (
          <p role="status" className="rounded-xl border border-sage/30 bg-sage/10 px-3.5 py-2.5 text-[13.5px] leading-5 text-charcoal">
            Se este e-mail tiver acesso, o link chega em instantes. Ele vale por 60 minutos.
          </p>
        ) : (
          <button type="submit" className={authButtonClass} disabled={busy}>
            {busy ? <AuthSpinner /> : null}
            {forgot ? "Enviar link" : "Entrar"}
          </button>
        )}
        <button
          type="button"
          className="text-[13px] font-semibold text-tan hover:underline"
          onClick={() => {
            setForgot(!forgot);
            setSent(false);
            setError("");
          }}
        >
          {forgot ? "Voltar ao login" : "Esqueci a senha"}
        </button>
      </form>
    </AuthShell>
  );
}

/** Nova senha + confirmação (primeiro acesso e link do e-mail). */
export function NewPasswordForm({ submitLabel, askCurrent, onSubmit }: { submitLabel: string; askCurrent?: boolean; onSubmit: (password: string, current: string) => Promise<void> }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password.length < 8) return setError("A senha precisa ter pelo menos 8 caracteres.");
    if (password !== repeat) return setError("As duas senhas não são iguais.");
    setError("");
    setBusy(true);
    try {
      await onSubmit(password, current);
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar a senha."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5" aria-busy={busy}>
      {askCurrent ? (
        <div className={authLabelClass}>
          <label htmlFor="bo-current">Senha temporária</label>
          <AuthPasswordInput id="bo-current" autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} required />
        </div>
      ) : null}
      <div className={authLabelClass}>
        <label htmlFor="bo-new">Nova senha</label>
        <AuthPasswordInput id="bo-new" autoComplete="new-password" placeholder="Pelo menos 8 caracteres" value={password} onChange={(event) => setPassword(event.target.value)} required />
      </div>
      <div className={authLabelClass}>
        <label htmlFor="bo-repeat">Repita a nova senha</label>
        <AuthPasswordInput id="bo-repeat" autoComplete="new-password" value={repeat} onChange={(event) => setRepeat(event.target.value)} required />
      </div>
      {error ? <AuthError>{error}</AuthError> : null}
      <button type="submit" className={authButtonClass} disabled={busy}>
        {busy ? <AuthSpinner /> : null}
        {submitLabel}
      </button>
    </form>
  );
}

/** Sessão já conferida: ao trocar de tela, abre direto (e confere de novo em segundo plano). */
let verified: BoAccount | null = null;

/** Moldura do backoffice: cuida da sessão (login e primeira senha) e do menu. */
export default function BackofficeShell({ title, description, actions, children }: { title: string; description?: string; actions?: ReactNode; children: ReactNode }) {
  const router = useRouter();
  const [account, setAccountState] = useState<BoAccount | null>(verified);
  const [ready, setReady] = useState(Boolean(verified));
  const [offline, setOffline] = useState(false);
  // Senha recém-digitada no login: o primeiro acesso não precisa pedir a temporária de novo.
  const [typed, setTyped] = useState("");

  const setAccount = useCallback((next: BoAccount | null) => {
    verified = next;
    setAccountState(next);
  }, []);

  const check = useCallback(() => {
    setOffline(false);
    if (!readToken()) {
      setAccount(null);
      setReady(true);
      return;
    }
    backofficeApi
      .me()
      .then(setAccount)
      .catch((err) => setOffline(!verified && (!err.response || err.response.status >= 500)))
      .finally(() => setReady(true));
  }, [setAccount]);

  useEffect(() => {
    check();
    const drop = () => setAccount(null);
    window.addEventListener(SESSION_EVENT, drop);
    return () => window.removeEventListener(SESSION_EVENT, drop);
  }, [check, setAccount]);

  const head = (
    <Head>
      <title>{`${title} | Backoffice Noma`}</title>
      <meta name="robots" content="noindex,nofollow" />
    </Head>
  );

  if (!ready || offline) {
    return (
      <div className="noma-backdrop flex min-h-[100dvh] flex-col items-center justify-center gap-5 text-charcoal/60">
        {head}
        <LogoMark size="lg" />
        {offline ? (
          <>
            <p className="text-sm">O servidor não respondeu.</p>
            <button type="button" className="btn-secondary" onClick={check}>
              Tentar de novo
            </button>
          </>
        ) : (
          <AuthSpinner />
        )}
      </div>
    );
  }

  if (!account) {
    return (
      <>
        {head}
        <LoginForm
          onSession={(token, next, password) => {
            saveToken(token);
            setTyped(next.mustChangePassword ? password : "");
            setAccount(next);
          }}
        />
      </>
    );
  }

  if (account.mustChangePassword) {
    return (
      <>
        {head}
        <AuthShell title={`Olá, ${account.name}!`} description="Este é o seu primeiro acesso. Crie a sua senha para entrar no backoffice.">
          <NewPasswordForm
            submitLabel="Salvar e entrar"
            askCurrent={!typed}
            onSubmit={async (password, current) => {
              const session = await backofficeApi.changePassword(typed || current, password);
              saveToken(session.token);
              setTyped("");
              setAccount(session.account);
            }}
          />
        </AuthShell>
      </>
    );
  }

  const logout = () => {
    saveToken(null);
    setAccount(null);
  };

  return (
    <div className="noma-backdrop min-h-[100dvh] p-3 sm:p-4 lg:flex lg:gap-4">
      {head}
      <aside className="noma-sidepanel mb-3 rounded-3xl p-3 lg:sticky lg:top-4 lg:mb-0 lg:flex lg:h-[calc(100dvh-2rem)] lg:w-[232px] lg:shrink-0 lg:flex-col lg:p-4">
        <div className="flex items-center justify-between gap-3 px-1 lg:mb-7 lg:px-2 lg:pt-2">
          <Link href="/backoffice" className="flex items-center gap-2.5" aria-label="Painel do backoffice">
            <LogoMark size="sm" />
            <span className="chip bg-tan/15 text-tan">Backoffice</span>
          </Link>
          <button type="button" className="btn-ghost lg:hidden" aria-label="Sair" onClick={logout}>
            <HiOutlineArrowRightOnRectangle className="h-5 w-5" />
          </button>
        </div>
        <nav aria-label="Backoffice" className="mt-3 flex gap-1 overflow-x-auto [scrollbar-width:none] lg:mt-0 lg:flex-col">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = router.pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13.5px] font-semibold transition ${active ? "bg-charcoal/[0.1] text-charcoal" : "text-charcoal/65 hover:bg-charcoal/[0.05] hover:text-charcoal"}`}
              >
                <Icon className={`h-[18px] w-[18px] ${active ? "text-tan" : ""}`} aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto hidden items-center gap-2.5 border-t border-charcoal/[0.08] px-1 pt-4 lg:flex">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tan/15 text-xs font-semibold text-tan">{getInitials(account.name)}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-charcoal">{account.name}</span>
            <span className="block truncate text-[11.5px] text-charcoal/55">{account.email}</span>
          </span>
          <button type="button" className="btn-ghost shrink-0" aria-label="Sair" title="Sair" onClick={logout}>
            <HiOutlineArrowRightOnRectangle className="h-5 w-5" />
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-1 py-2 sm:px-3 lg:px-4 lg:py-4">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-charcoal sm:text-[28px]">{title}</h1>
            {description ? <p className="mt-1 text-sm text-charcoal/60">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
        {children}
      </main>
    </div>
  );
}
