import { FormEvent, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useAuth } from "@/contexts/AuthContext";
import { AuthShell, authButtonClass, authInputClass, authLabelClass } from "@/components/auth/AuthCard";

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      await login(email, password);
      await router.replace("/");
    } catch (submitError) {
      const message =
        (submitError as { response?: { data?: { error?: string } } }).response?.data
          ?.error || "Não foi possível entrar. Tente novamente.";
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <Head>
        <title>Entrar | Noma</title>
      </Head>
      <AuthShell title="Entrar" description="Continue a operação comercial de onde parou.">
        <form onSubmit={handleSubmit} className="grid gap-5">
          <label className={authLabelClass}>
            E-mail
            <input
              className={authInputClass}
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="seu@e-mail.com"
              autoComplete="email"
              required
            />
          </label>
          <div className={authLabelClass}>
            <span className="flex items-center justify-between gap-3">
              <label htmlFor="login-password">Senha</label>
              <Link href="/esqueci-senha" className="text-[13px] font-semibold text-tan hover:underline">
                Esqueci a senha
              </Link>
            </span>
            <input
              id="login-password"
              className={authInputClass}
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
            />
          </div>
          {error ? (
            <p role="alert" className="rounded-lg bg-burgundy/10 px-3 py-2 text-sm text-burgundy">
              {error}
            </p>
          ) : null}
          <button type="submit" className={`${authButtonClass} mt-1`} disabled={isSubmitting}>
            {isSubmitting ? "Entrando..." : "Entrar no painel"}
          </button>
        </form>
      </AuthShell>
    </>
  );
}
