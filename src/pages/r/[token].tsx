import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { Lightbox } from "@/components/scripts/SceneImages";
import { fetchPublicScript, PublicScriptError, type PublicScriptResponse } from "@/lib/scripts/api";
import { sceneTimecodes } from "@/lib/scripts/format";
import { normalize, titleOf, totalDuration, type ScriptData, type ScriptImage } from "@/lib/scripts/model";

/** Intervalo da consulta enquanto a aba está visível. */
const POLL_MS = 15_000;

function ago(date: string, now: number) {
  const diff = Math.max(0, now - new Date(date).getTime()) / 1000;
  if (diff < 45) return "agora mesmo";
  if (diff < 3600) {
    const min = Math.max(1, Math.round(diff / 60));
    return `há ${min} min`;
  }
  if (diff < 86400) return `há ${Math.floor(diff / 3600)}h`;
  const days = Math.floor(diff / 86400);
  if (days < 30) return `há ${days} ${days === 1 ? "dia" : "dias"}`;
  return `em ${new Date(date).toLocaleDateString("pt-BR")}`;
}

function Paragraphs({ text, className = "" }: { text: string; className?: string }) {
  return <p className={`whitespace-pre-line break-words ${className}`}>{text.trim()}</p>;
}

/** Página pública (sem login, só leitura) do roteiro: sempre a versão salva mais recente, atualizando sozinha. */
export default function PublicScriptPage() {
  const router = useRouter();
  const token = typeof router.query.token === "string" ? router.query.token : "";
  const [state, setState] = useState<{ data: ScriptData; updatedAt: string; brand: NonNullable<PublicScriptResponse["brand"]> } | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [justUpdated, setJustUpdated] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [viewer, setViewer] = useState<{ scene: number; index: number } | null>(null);
  const versionRef = useRef("");
  const inFlight = useRef(false);
  const backoffUntil = useRef(0);
  const lastFetch = useRef(0);

  const load = useCallback(async () => {
    if (!token || inFlight.current || Date.now() < backoffUntil.current) return;
    inFlight.current = true;
    lastFetch.current = Date.now();
    setRefreshing(true);
    try {
      const response = await fetchPublicScript(token, versionRef.current || undefined);
      setNow(Date.now());
      if (response.unchanged || !response.script) return;
      const hadVersion = Boolean(versionRef.current);
      versionRef.current = response.version;
      setState({
        data: normalize(response.script as Partial<ScriptData>),
        updatedAt: response.updatedAt,
        brand: response.brand || { name: "", logo: "", color: "" },
      });
      setError("");
      if (hadVersion) {
        setJustUpdated(true);
        window.setTimeout(() => setJustUpdated(false), 4000);
      }
    } catch (err) {
      if (err instanceof PublicScriptError && err.status === 429) {
        backoffUntil.current = Date.now() + 60_000;
      } else if (err instanceof PublicScriptError && err.status === 404) {
        // Link desativado ou trocado: some o conteúdo.
        versionRef.current = "";
        setState(null);
        setError(err.message);
      } else if (!versionRef.current) {
        setError(err instanceof Error ? err.message : "Não foi possível carregar o roteiro.");
      }
    } finally {
      inFlight.current = false;
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  // Consulta periódica só com a aba visível; ao voltar para a aba, atualiza na hora.
  useEffect(() => {
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    const tick = window.setInterval(() => setNow(Date.now()), 20_000);
    // Foco e troca de aba disparam juntos: no máximo uma consulta a cada 5s por esse caminho.
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastFetch.current > 5000) void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [load]);

  const data = state?.data;
  const times = useMemo(() => (data ? sceneTimecodes(data) : []), [data]);
  const total = useMemo(() => (data ? totalDuration(data.scenes) : null), [data]);
  const accent = state?.brand.color || "hsl(var(--c-tan))";
  const title = data ? titleOf(data) : "Roteiro";
  const viewerImages: ScriptImage[] = viewer && data ? data.scenes[viewer.scene]?.images || [] : [];

  return (
    <>
      <Head>
        <title>{data ? `Roteiro — ${title}` : "Roteiro"}</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      </Head>
      {data && state && total ? (
        <div className="min-h-screen bg-beige pb-16">
          <header className="sticky top-0 z-10 border-b border-charcoal/[0.08] bg-surface/90 backdrop-blur">
            <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                {state.brand.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={state.brand.logo} alt={state.brand.name || "Logo"} className="h-7 max-w-[140px] object-contain" />
                ) : state.brand.name ? (
                  <span className="truncate text-sm font-semibold text-charcoal">{state.brand.name}</span>
                ) : null}
              </div>
              <p
                className={`flex shrink-0 items-center gap-2 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  justUpdated ? "bg-sage/15 text-sage" : "text-charcoal/60"
                }`}
                aria-live="polite"
              >
                <span className="relative flex h-2 w-2">
                  <span className={`absolute inline-flex h-full w-full rounded-full bg-sage opacity-60 ${refreshing || justUpdated ? "animate-ping" : ""}`} />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-sage" />
                </span>
                {justUpdated ? "Roteiro atualizado" : `Atualizado ${ago(state.updatedAt, now)}`}
              </p>
            </div>
          </header>

          <main className="mx-auto max-w-3xl px-4 pt-6 sm:pt-10">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: accent }}>
              Roteiro
            </p>
            <h1 className="mt-1 text-2xl font-semibold leading-tight text-charcoal sm:text-3xl">{title}</h1>
            <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                data.client.trim() ? ["Cliente", data.client.trim()] : null,
                data.format.trim() ? ["Formato", data.format.trim()] : null,
                ["Cenas", String(data.scenes.length)],
                ["Duração", total.label],
              ]
                .filter((item): item is string[] => Boolean(item))
                .map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-charcoal/[0.08] bg-surface px-3 py-2.5">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-charcoal/45">{label}</dt>
                    <dd className="mt-0.5 truncate text-sm font-semibold text-charcoal" title={value}>
                      {value}
                    </dd>
                  </div>
                ))}
            </dl>

            <ol className="mt-8 space-y-4">
              {data.scenes.map((scene, index) => {
                const tag = [scene.duration.trim(), times[index]].filter(Boolean).join(" · ");
                return (
                  <li key={scene.id} className="overflow-hidden rounded-2xl border border-charcoal/[0.08] bg-surface" style={{ borderLeft: `4px solid ${accent}` }}>
                    <div className="flex items-baseline justify-between gap-3 px-4 pt-4 sm:px-5">
                      <h2 className="text-sm font-bold text-charcoal">Cena {index + 1}</h2>
                      {tag ? <span className="text-xs font-semibold tabular-nums text-charcoal/50">{tag}</span> : null}
                    </div>
                    <div className="space-y-3 px-4 pb-4 pt-2 sm:px-5">
                      {scene.description.trim() ? (
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-charcoal/45">Imagem / ação</p>
                          <Paragraphs text={scene.description} className="mt-0.5 text-[15px] leading-relaxed text-charcoal/85" />
                        </div>
                      ) : null}
                      {scene.audio.trim() ? (
                        <div className="rounded-xl bg-charcoal/[0.035] px-3 py-2.5">
                          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-charcoal/45">Áudio / fala</p>
                          <Paragraphs text={scene.audio} className="mt-0.5 text-base font-medium leading-relaxed text-charcoal" />
                        </div>
                      ) : null}
                      {scene.notes.trim() ? (
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-charcoal/45">Observações</p>
                          <Paragraphs text={scene.notes} className="mt-0.5 text-sm text-charcoal/60" />
                        </div>
                      ) : null}
                      {scene.images.length ? (
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-charcoal/45">Referências ({scene.images.length})</p>
                          <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {scene.images.map((image, n) => (
                              <figure key={image.id} className="min-w-0">
                                <button
                                  type="button"
                                  className="block w-full overflow-hidden rounded-lg border border-charcoal/10 bg-charcoal/[0.04] focus:outline-none focus-visible:ring-2 focus-visible:ring-tan"
                                  aria-label={`Ampliar ${image.caption || `referência ${n + 1}`} da cena ${index + 1}`}
                                  onClick={() => setViewer({ scene: index, index: n })}
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={image.url} alt={image.caption || `Cena ${index + 1} — referência ${n + 1}`} loading="lazy" className="aspect-[16/10] w-full object-cover transition hover:scale-[1.02]" />
                                </button>
                                {image.caption.trim() ? <figcaption className="mt-1 text-xs leading-snug text-charcoal/55">{image.caption}</figcaption> : null}
                              </figure>
                            ))}
                          </div>
                        </div>
                      ) : null}
                      {!scene.description.trim() && !scene.audio.trim() && !scene.notes.trim() && !scene.images.length ? (
                        <p className="text-sm text-charcoal/40">Cena ainda sem conteúdo.</p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
            {!data.scenes.length ? <p className="mt-8 text-sm text-charcoal/55">Este roteiro ainda não tem cenas.</p> : null}

            {data.notes.trim() ? (
              <section className="mt-6 rounded-2xl border border-charcoal/[0.08] bg-surface px-4 py-4 sm:px-5">
                <h2 className="text-[10px] font-bold uppercase tracking-[0.14em] text-charcoal/45">Observações gerais</h2>
                <Paragraphs text={data.notes} className="mt-1 text-sm leading-relaxed text-charcoal/80" />
              </section>
            ) : null}

            <p className="mt-10 text-center text-xs text-charcoal/40">
              Somente leitura · esta página se atualiza sozinha a cada alteração salva
              {state.brand.name ? ` · ${state.brand.name}` : ""}
            </p>
          </main>
          {viewer ? (
            <Lightbox
              images={viewerImages}
              index={viewer.index}
              onIndex={(index) => setViewer(index === null ? null : { scene: viewer.scene, index })}
              sceneLabel={`Cena ${viewer.scene + 1}`}
            />
          ) : null}
        </div>
      ) : (
        <div className="flex min-h-screen items-center justify-center bg-beige px-4 py-12">
          <div className="card w-full max-w-md p-7 text-center sm:p-8">
            {error ? (
              <>
                <h1 className="text-xl font-semibold text-charcoal">Roteiro indisponível</h1>
                <p className="mt-2 text-sm text-charcoal/55">{error}</p>
                <p className="mt-1 text-sm text-charcoal/55">Peça um novo link a quem enviou.</p>
              </>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-tan/20 border-t-tan" />
                <p className="text-sm text-charcoal/55">Carregando roteiro…</p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
