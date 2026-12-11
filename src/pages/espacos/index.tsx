import { useEffect } from "react";
import { useRouter } from "next/router";

/** /espacos leva aos Espaços (que continuam em /anotacoes, endereço dos avisos e links antigos). */
export default function EspacosRedirect() {
  const router = useRouter();
  useEffect(() => {
    if (router.isReady) void router.replace({ pathname: "/anotacoes", query: router.query });
  }, [router.isReady]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="skeleton mt-6 h-[420px] rounded-3xl" />;
}
