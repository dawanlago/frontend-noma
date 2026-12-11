import { useEffect } from "react";
import { useRouter } from "next/router";

/** /espacos/:id → /anotacoes/:id (mesmo apelido da lista). */
export default function EspacosPageRedirect() {
  const router = useRouter();
  useEffect(() => {
    if (!router.isReady) return;
    const { id, ...query } = router.query;
    void router.replace({ pathname: `/anotacoes/${String(id || "")}`, query });
  }, [router]);
  return null;
}
