import { FormEvent, useState } from "react";
import Head from "next/head";
import AuthCard, { AuthError, AuthSpinner, authButtonClass, authInputClass, authLabelClass } from "@/components/auth/AuthCard";
import { api } from "@/lib/api";
import { apiError } from "@/lib/errors";

/** "Esqueci a senha": pede o e-mail e manda o link de redefinição. */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post("/auth/forgot-password", { email });
      setSent(true);
    } catch (err) {
      setError(apiError(err, "Não foi possível enviar o e-mail. Tente novamente."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Head>
        <title>Esqueci a senha | Noma</title>
      </Head>
      <AuthCard
        title={sent ? "Confira o seu e-mail" : "Esqueci a senha"}
        description={sent ? undefined : "Informe o e-mail da sua conta. Enviamos um link para você criar uma senha nova."}
      >
        {sent ? (
          <p role="status" className="text-[15px] leading-7 text-charcoal/70">
            Se existir uma conta com <strong className="text-charcoal">{email}</strong>, o link para criar uma senha nova chega em instantes. Ele vale por 1
            hora. Não achou? Olhe a caixa de spam.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="grid gap-5" aria-busy={busy}>
            <label className={authLabelClass}>
              E-mail
              <input
                className={authInputClass}
                type="email"
                required
                autoFocus
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="seu@e-mail.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            {error ? <AuthError>{error}</AuthError> : null}
            <button type="submit" className={authButtonClass} disabled={busy}>
              {busy ? (
                <>
                  <AuthSpinner /> Enviando…
                </>
              ) : (
                "Enviar link"
              )}
            </button>
          </form>
        )}
      </AuthCard>
    </>
  );
}
