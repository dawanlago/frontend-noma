import { useCallback, useEffect, useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import ClientPortal from "@/components/clientArea/portal/ClientPortal";
import { portalApi, type PublicAreaData } from "@/lib/clientArea";

/** Área do cliente pelo link mágico (sem login): /cliente/<token>. */
export default function ClientAreaPage() {
  const router = useRouter();
  const token = typeof router.query.token === "string" ? router.query.token : "";
  const [data, setData] = useState<PublicAreaData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    portalApi
      .load(token)
      .then((result) => {
        setData(result);
        setError("");
      })
      .catch((err: Error) => setError(err.message));
  }, [token]);

  const onGone = useCallback((message: string) => {
    setData(null);
    setError(message);
  }, []);

  return (
    <>
      <Head>
        <title>{data ? `Área do cliente — ${data.area.name}` : "Área do cliente"}</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      </Head>
      {data ? (
        <ClientPortal token={token} initial={data} onGone={onGone} />
      ) : (
        <div className="flex min-h-screen items-center justify-center bg-canvas px-6">
          <div className="card max-w-sm p-6 text-center">
            <p className="eyebrow">Área do cliente</p>
            <p className="mt-2 text-sm text-charcoal/70">{error || "Carregando…"}</p>
          </div>
        </div>
      )}
    </>
  );
}
