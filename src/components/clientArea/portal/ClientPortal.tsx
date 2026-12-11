import { useCallback, useEffect, useMemo, useState } from "react";
import { HiOutlineChatBubbleLeftRight } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { alertDialog } from "@/components/ui/DialogHost";
import { showToast } from "@/components/ui/Toast";
import { portalApi, shortDateTime, type PublicAreaData } from "@/lib/clientArea";
import { PortalContext, usePortal, type PortalContextValue, type PortalTab } from "./PortalContext";
import PortalAgreements from "./PortalAgreements";
import PortalDeliveries from "./PortalDeliveries";
import PortalHome from "./PortalHome";
import PortalMeetings from "./PortalMeetings";
import PortalRecordings from "./PortalRecordings";
import PortalScripts from "./PortalScripts";
import PortalVideos from "./PortalVideos";

const TABS: { key: PortalTab; label: string; count?: keyof PublicAreaData["counts"] }[] = [
  { key: "inicio", label: "Início" },
  { key: "videos", label: "Vídeos" },
  { key: "roteiros", label: "Roteiros", count: "roteiros" },
  { key: "gravacoes", label: "Gravações", count: "gravacoes" },
  { key: "reunioes", label: "Reuniões", count: "reunioes" },
  { key: "entregas", label: "Entregas", count: "entregas" },
  { key: "combinados", label: "Combinados" },
];

interface Props {
  token: string;
  initial: PublicAreaData;
  /** Chamado quando o link deixa de valer (404) numa recarga. */
  onGone: (message: string) => void;
}

/** Área do cliente (link mágico): cabeçalho, abas com contadores e a janela de mensagem. */
export default function ClientPortal({ token, initial, onGone }: Props) {
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState<PortalTab>("inicio");
  const [focusId, setFocusId] = useState("");
  const [messageOpen, setMessageOpen] = useState(false);

  const reload = useCallback(async () => {
    try {
      setData(await portalApi.load(token));
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (status === 404) onGone((error as Error).message);
    }
  }, [token, onGone]);

  const run = useCallback(
    async (action: () => Promise<unknown>, success?: string) => {
      try {
        await action();
        if (success) showToast({ message: success });
        await reload();
        return true;
      } catch (error) {
        await alertDialog({ title: "Não deu certo", message: error instanceof Error ? error.message : "Tente de novo em instantes." });
        await reload();
        return false;
      }
    },
    [reload],
  );

  const go = useCallback((next: PortalTab, id?: string) => {
    setTab(next);
    setFocusId(id || "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);
  const clearFocus = useCallback(() => setFocusId(""), []);

  // Atualiza ao voltar para a aba (respostas da Noma, novas versões).
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  const value = useMemo<PortalContextValue>(
    () => ({ token, data, reload, run, go, focusId, clearFocus, openMessage: () => setMessageOpen(true) }),
    [token, data, reload, run, go, focusId, clearFocus],
  );

  return (
    <PortalContext.Provider value={value}>
      <div className="min-h-screen bg-canvas pb-24">
        <div className="mx-auto max-w-4xl px-4 pt-5 sm:pt-8">
          <header className="mb-4">
            <div className="flex items-center justify-between gap-3">
              <p className="eyebrow">Área do cliente</p>
              {data.brand.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={data.brand.logo} alt={data.brand.name || "Logo"} className="h-6 max-w-[120px] object-contain opacity-80" />
              ) : data.brand.name ? (
                <span className="text-xs font-semibold text-charcoal/60">{data.brand.name}</span>
              ) : null}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-charcoal sm:text-2xl">Olá, {data.area.name}</h1>
              {data.area.sigla ? <span className="chip bg-charcoal/[0.07] text-charcoal/70">{data.area.sigla}</span> : null}
              {data.counts.total ? (
                <button type="button" onClick={() => go("inicio")} className="chip bg-tan/15 text-tan">
                  {data.counts.total} {data.counts.total === 1 ? "item precisa" : "itens precisam"} de você
                </button>
              ) : (
                <span className="chip bg-sage/15 text-sage">Tudo em dia</span>
              )}
            </div>
            <p className="mt-1 text-sm text-charcoal/60">Aqui você acompanha seus vídeos, aprova roteiros, vê as datas de gravação e lê as atas das nossas reuniões.</p>
          </header>

          <nav className="sticky top-0 z-10 -mx-4 mb-4 bg-canvas/90 px-4 py-2 backdrop-blur">
            <div className="seg w-full sm:w-auto" role="tablist" aria-label="Seções">
              {TABS.map((item) => {
                const count = item.count ? data.counts[item.count] : 0;
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={tab === item.key}
                    className="seg-item inline-flex items-center gap-1.5"
                    onClick={() => go(item.key)}
                  >
                    {item.label}
                    {count ? (
                      <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-tan px-1 text-[10.5px] font-bold text-on-accent">
                        {count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </nav>

          <main>
            {tab === "inicio" ? <PortalHome /> : null}
            {tab === "videos" ? <PortalVideos /> : null}
            {tab === "roteiros" ? <PortalScripts /> : null}
            {tab === "gravacoes" ? <PortalRecordings /> : null}
            {tab === "reunioes" ? <PortalMeetings /> : null}
            {tab === "entregas" ? <PortalDeliveries /> : null}
            {tab === "combinados" ? <PortalAgreements /> : null}
          </main>
        </div>

        <button
          type="button"
          onClick={() => setMessageOpen(true)}
          className="btn-secondary fixed bottom-4 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap bg-surface shadow-soft"
        >
          <HiOutlineChatBubbleLeftRight className="h-4 w-4" /> Mandar uma mensagem
        </button>
        <MessageDialog open={messageOpen} onClose={() => setMessageOpen(false)} />
      </div>
    </PortalContext.Provider>
  );
}

function MessageDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { token, data, run } = usePortal();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!text.trim()) return;
    setBusy(true);
    if (await run(() => portalApi.sendMessage(token, text.trim()), "Mensagem enviada. A equipe responde no mesmo dia útil.")) setText("");
    setBusy(false);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Mandar uma mensagem"
      description="A equipe da Noma responde no mesmo dia útil, aqui na sua área."
      footer={
        <div className="flex w-full justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Fechar
          </button>
          <button type="button" className="btn-primary" disabled={!text.trim() || busy} onClick={send}>
            Enviar
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        {data.messages.length ? (
          <ul className="max-h-[40vh] space-y-2 overflow-y-auto">
            {data.messages.map((message) => (
              <li key={message.id} className={`flex ${message.from === "client" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${message.from === "client" ? "bg-tan/15 text-charcoal" : "bg-charcoal/[0.06] text-charcoal"}`}>
                  <p className="whitespace-pre-line break-words">{message.text}</p>
                  <p className="mt-0.5 text-[10.5px] text-charcoal/50">
                    {message.from === "client" ? "Você" : message.authorName || "Noma"} · {shortDateTime(message.at)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        <textarea className="input-search min-h-[110px]" placeholder="Escreva sua mensagem" value={text} onChange={(event) => setText(event.target.value)} maxLength={4000} />
      </div>
    </Modal>
  );
}

