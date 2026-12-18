import { useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { AuthShell, authButtonClass } from "@/components/auth/AuthCard";
import { NewPasswordForm } from "@/components/backoffice/BackofficeShell";
import { backofficeApi } from "@/lib/backoffice";

export default function BackofficeResetPassword() {
  const router = useRouter();
  const [done, setDone] = useState(false);
  const token = typeof router.query.token === "string" ? router.query.token : "";
  return (
    <>
      <Head>
        <title>Nova senha | Backoffice Noma</title>
        <meta name="robots" content="noindex,nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <AuthShell title={done ? "Senha salva" : "Nova senha"} description={done ? "Entre no backoffice com a nova senha." : "Crie a senha que você vai usar no backoffice."}>
        {done ? (
          <Link href="/backoffice" className={authButtonClass}>
            Ir para o backoffice
          </Link>
        ) : (
          <NewPasswordForm
            submitLabel="Salvar senha"
            onSubmit={async (password) => {
              await backofficeApi.reset(token, password);
              setDone(true);
            }}
          />
        )}
      </AuthShell>
    </>
  );
}
