import { useEffect, useState, useSyncExternalStore } from "react";
import Head from "next/head";
import { HiOutlineArrowDownTray, HiOutlineCheckCircle, HiOutlineComputerDesktop, HiOutlineSignalSlash } from "react-icons/hi2";
import PageHeader from "@/components/ui/PageHeader";
import { useAuth } from "@/contexts/AuthContext";
import { getInstallState, promptInstall, subscribeInstall } from "@/lib/offline/install";
import { prepareOffline } from "@/lib/offline/prepare";

const MANUAL = [
  { title: "Chrome ou Edge", text: "Clique no ícone de instalar, no fim da barra de endereço. Se ele não aparecer, abra o menu ⋮ e procure “Instalar”." },
  { title: "Safari no Mac", text: "Abra o menu Arquivo e escolha “Adicionar ao Dock”." },
  { title: "iPhone ou iPad", text: "Toque em Compartilhar e depois em “Adicionar à Tela de Início”." },
];

const OFFLINE_OK = [
  "Consultar atividades, agenda, projetos, anotações, roteiros e negociações já baixados",
  "Criar e editar atividade e anotação",
  "Editar roteiro que já existe",
  "Concluir ou reabrir atividade",
  "Escrever na conversa dos espaços",
];
const OFFLINE_NO = ["Editar negociações e projetos, e criar roteiros", "Financeiro, propostas e relatórios", "Assistente, WhatsApp e envio de arquivos"];

/** Instalar o Noma como programa e baixar os dados para usar sem internet. */
export default function InstallPage() {
  const { user } = useAuth();
  const state = useSyncExternalStore(subscribeInstall, getInstallState, () => "manual" as const);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [savedAt, setSavedAt] = useState("");
  const [message, setMessage] = useState("");
  const userId = user?._id || "";

  useEffect(() => {
    if (userId) setSavedAt(localStorage.getItem(`noma:offline-em:${userId}`) || "");
  }, [userId]);

  async function prepare() {
    if (!navigator.onLine) {
      setMessage("Conecte-se à internet para baixar os dados.");
      return;
    }
    setMessage("");
    setProgress({ done: 0, total: 1 });
    try {
      const { failed } = await prepareOffline(userId, (done, total) => setProgress({ done, total }));
      setSavedAt(localStorage.getItem(`noma:offline-em:${userId}`) || "");
      setMessage(failed ? `${failed === 1 ? "1 item não foi baixado" : `${failed} itens não foram baixados`}. Tente de novo.` : "");
    } catch {
      setMessage("Não foi possível baixar agora. Tente de novo.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      <Head>
        <title>Instalar no computador | Noma</title>
      </Head>
      <PageHeader title="Instalar no computador" description="Abra o Noma como um programa, com ícone próprio, e leve seus dados para quando faltar internet." />
      <div className="grid max-w-3xl gap-5">
        <section className="card p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-base font-semibold text-charcoal">
            <HiOutlineComputerDesktop className="h-5 w-5 text-tan" /> Programa
          </h2>
          {state === "installed" ? (
            <p className="mt-3 flex items-center gap-2 text-sm text-sage">
              <HiOutlineCheckCircle className="h-5 w-5" /> O Noma já está instalado neste aparelho.
            </p>
          ) : state === "ready" ? (
            <button type="button" className="btn-primary mt-4" onClick={() => void promptInstall()}>
              <HiOutlineArrowDownTray className="h-4 w-4" /> Instalar o Noma
            </button>
          ) : (
            <dl className="mt-3 grid gap-3 text-sm">
              {MANUAL.map((item) => (
                <div key={item.title}>
                  <dt className="font-semibold text-charcoal">{item.title}</dt>
                  <dd className="text-charcoal/65">{item.text}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        <section className="card p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-base font-semibold text-charcoal">
            <HiOutlineSignalSlash className="h-5 w-5 text-tan" /> Usar sem internet
          </h2>
          <p className="mt-1 text-sm text-charcoal/65">Baixe antes de sair. O que você fizer sem internet é enviado quando a conexão voltar.</p>
          <div className="mt-4 grid gap-5 text-sm sm:grid-cols-2">
            <div>
              <h3 className="font-semibold text-charcoal">Funciona sem internet</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-charcoal/70">
                {OFFLINE_OK.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-charcoal">Precisa de internet</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-charcoal/70">
                {OFFLINE_NO.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="button" className="btn-secondary" disabled={Boolean(progress)} onClick={() => void prepare()}>
              <HiOutlineArrowDownTray className="h-4 w-4" />
              {progress ? `Baixando ${progress.done} de ${progress.total}...` : savedAt ? "Baixar de novo" : "Baixar meus dados"}
            </button>
            {savedAt && !progress ? (
              <span className="text-xs text-charcoal/55">Baixado em {new Date(savedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
            ) : null}
          </div>
          {message ? (
            <p role="alert" className="mt-3 text-sm text-burgundy">
              {message}
            </p>
          ) : null}
          <p className="mt-4 text-xs text-charcoal/50">Os dados ficam guardados neste navegador e são apagados quando você sai da conta. Evite baixar em computador compartilhado.</p>
        </section>
      </div>
    </>
  );
}
