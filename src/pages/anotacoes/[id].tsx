import { useEffect } from "react";
import { useRouter } from "next/router";

/*
 * Endereços antigos das páginas (/anotacoes/<id> e /anotacoes/nova?espaco=&tipo=), usados nos avisos e
 * nos links das atividades: abrem a página no painel central dos Espaços (/anotacoes?pagina=<id>).
 */
export default function NoteRedirect() {
  const router = useRouter();
  useEffect(() => {
    if (!router.isReady) return;
    const id = typeof router.query.id === "string" ? router.query.id : "";
    const query: Record<string, string> = {};
    if (id === "nova") {
      query.nova = "1";
      if (typeof router.query.espaco === "string") query.espaco = router.query.espaco;
      if (typeof router.query.tipo === "string") query.tipo = router.query.tipo;
    } else if (id) query.pagina = id;
    void router.replace({ pathname: "/anotacoes", query });
  }, [router.isReady]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="skeleton mt-6 h-[420px] rounded-3xl" />;
}
