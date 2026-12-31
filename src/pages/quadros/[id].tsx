import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import BoardFrame from "@/components/whiteboard/BoardFrame";
import { useAsyncData } from "@/hooks/useAsyncData";
import { whiteboards } from "@/lib/whiteboard/api";

/** Quadro aberto: ocupa a tela toda, com as barras flutuando por cima. */
export default function BoardPage() {
  const router = useRouter();
  const id = typeof router.query.id === "string" ? router.query.id : "";
  const { data, error, isLoading } = useAsyncData(() => (id ? whiteboards.get(id) : Promise.resolve(null)), [id]);
  return (
    <div className="h-[calc(100dvh-3.5rem)] sm:h-[calc(100dvh-72px)]">
      <Head>
        <title>{`${data?.name || "Quadro"} | Noma`}</title>
      </Head>
      {data && data._id === id ? (
        <BoardFrame key={id} board={data} readOnly={!data.canEdit} />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-charcoal/60">
          {isLoading || !id ? (
            "Abrindo o quadro…"
          ) : (
            <>
              <p className="text-burgundy">{error || "Quadro não encontrado."}</p>
              <Link href="/quadros" className="btn-secondary">
                Ver os quadros
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}
