import { FormEvent, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import AuthCard, { AuthError, AuthPasswordInput, AuthSpinner, authButtonClass, authLabelClass } from "@/components/auth/AuthCard";
import { api } from "@/lib/api";
import { apiError } from "@/lib/errors";
import { MIN_PASSWORD, newPasswordError } from "@/lib/password";

/** Página aberta pelo link do e-mail: cria a senha nova. */
export default function ResetPasswordPage() {
  const router = useRouter();
  const token = typeof router.query.token === "string" ? router.query.token : "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const invalid = newPasswordError(password, confirm);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.post("/auth/reset-password", { token, password });
      setDone(true);
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar a senha. Tente novamente."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Head>
        <title>Nova senha | Noma</title>
      </Head>
      <AuthCard title={done ? "Senha alterada" : "Criar nova senha"} description={done ? undefined : `Escolha uma senha com pelo menos ${MIN_PASSWORD} caracteres.`}>
        {done ? (
          <div>
            <p role="status" className="text-sm text-charcoal/70">Pronto! Já pode entrar com a senha nova.</p>
            <Link href="/login" className={`${authButtonClass} mt-6`}>
              Ir para o login
            </Link>
          </div>
        ) : router.isReady && !token ? (
          <p className="text-sm text-charcoal/70">
            Link inválido. Peça um novo em{" "}
            <Link href="/esqueci-senha" className="font-semibold text-tan hover:underline">
              Esqueci a senha
            </Link>
            .
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="grid gap-5" aria-busy={busy}>
            <label className={authLabelClass}>
              Nova senha
              <AuthPasswordInput
                id="new-password"
                required
                autoFocus
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <label className={authLabelClass}>
              Repita a nova senha
              <AuthPasswordInput
                id="confirm-password"
                required
                autoComplete="new-password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
              />
            </label>
            {error ? <AuthError>{error}</AuthError> : null}
            <button type="submit" className={authButtonClass} disabled={busy}>
              {busy ? (
                <>
                  <AuthSpinner /> Salvando…
                </>
              ) : (
                "Salvar nova senha"
              )}
            </button>
          </form>
        )}
      </AuthCard>
    </>
  );
}
