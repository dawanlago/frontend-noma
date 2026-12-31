import { useEffect } from "react";
import { useRouter } from "next/router";

/** Empresas agora ficam em "Contatos e empresas"; o endereço antigo leva para lá já filtrado. */
export default function CompaniesRedirect() {
  const router = useRouter();
  useEffect(() => {
    if (router.isReady) void router.replace({ pathname: "/contatos", query: { ...router.query, tipo: "empresa" } });
    // Só na chegada.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);
  return null;
}
