import { useCallback, useEffect, useMemo, useState } from "react";
import { HiOutlineArrowRight, HiOutlineCalendarDays, HiOutlineChatBubbleLeftRight, HiOutlineClipboardDocumentCheck, HiOutlineDocumentText, HiOutlineFilm, HiOutlineFolderOpen, HiOutlineHandThumbUp, HiOutlineHome, HiOutlineUserGroup } from "react-icons/hi2";
import PortalLogo from "@/components/clientArea/PortalLogo";
import Modal from "@/components/ui/Modal";
import { alertDialog } from "@/components/ui/DialogHost";
import { showToast } from "@/components/ui/Toast";
import { coverGradient } from "@/lib/boards";
import { useAppearance } from "@/contexts/AppearanceContext";
import { formatDateOnly } from "@/utils/format";
import { portalApi, shortDateTime, type PublicAreaData } from "@/lib/clientArea";
import { PortalContext, usePortal, type PortalContextValue, type PortalTab } from "./PortalContext";
import PortalAgreements from "./PortalAgreements";
import PortalDeliveries from "./PortalDeliveries";
import PortalHome from "./PortalHome";
import PortalMeetings from "./PortalMeetings";
import PortalRecordings from "./PortalRecordings";
import PortalScripts from "./PortalScripts";
import PortalVideos from "./PortalVideos";

const TABS: { key: PortalTab; label: string; icon: typeof HiOutlineHome; count?: keyof PublicAreaData["counts"] }[] = [
  { key: "inicio", label: "Início", icon: HiOutlineHome },
  { key: "videos", label: "Vídeos", icon: HiOutlineFilm },
  { key: "roteiros", label: "Roteiros", icon: HiOutlineDocumentText, count: "roteiros" },
  { key: "gravacoes", label: "Gravações", icon: HiOutlineCalendarDays, count: "gravacoes" },
  { key: "reunioes", label: "Reuniões", icon: HiOutlineUserGroup, count: "reunioes" },
  { key: "entregas", label: "Entregas", icon: HiOutlineFolderOpen, count: "entregas" },
  { key: "combinados", label: "Combinados", icon: HiOutlineHandThumbUp },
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

  const waiting = data.counts.total;
  const unread = data.unreadReplies || 0;
  const { look } = data.area;
  const side = look.menu === "lateral";
  const { setOverride } = useAppearance();
  useEffect(() => {
    setOverride({ mode: look.theme === "claro" ? "light" : "dark", accent: look.accent, custom: look.custom || undefined });
    return () => setOverride(null);
  }, [look.theme, look.accent, look.custom, setOverride]);

  return (
    <PortalContext.Provider value={value}>
      <div className="min-h-screen bg-canvas pb-24">
        <div className={`mx-auto ${side ? "max-w-6xl" : "max-w-5xl"} px-4 pt-5 sm:pt-8`}>
          <div className={`mb-3 flex min-h-7 items-center gap-3 ${look.logoPosition === "centro" ? "justify-center" : look.logoPosition === "esquerda" ? "flex-row-reverse justify-between" : "justify-between"}`}>
            {look.logoPosition === "centro" && look.logo !== "nenhuma" ? null : (
              <p className="flex items-center gap-2 text-[13px] font-semibold text-charcoal/70">
                {data.area.sigla ? <span className="rounded-md bg-tan/15 px-1.5 py-0.5 text-[11.5px] font-bold tracking-wide text-tan">{data.area.sigla}</span> : null}
                Área do cliente
              </p>
            )}
            <PortalLogo look={look} brand={data.brand} />
          </div>
          {look.coverSize === "sem" ? (
            <header className="pb-1 pt-2">
              <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-charcoal sm:text-[38px]">{data.area.name}</h1>
              <PortalDates className="text-charcoal/65" />
            </header>
          ) : (
            <header
              className={`relative flex items-end overflow-hidden rounded-3xl ${look.coverSize === "compacta" ? "min-h-[120px]" : "min-h-[190px] sm:min-h-[260px]"}`}
              style={data.area.cover ? undefined : { backgroundImage: coverGradient(data.area.id) }}
            >
              {data.area.cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={data.area.cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
              ) : null}
              {/* Escurece a base para o nome ficar legível sobre qualquer foto. */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" aria-hidden />
              <div className="relative p-5 text-white sm:p-7">
                <h1 className="text-[28px] font-semibold leading-tight tracking-tight sm:text-[38px]">{data.area.name}</h1>
                <PortalDates className="text-white/85" />
              </div>
            </header>
          )}

          {waiting ? (
            <button type="button" onClick={() => go("inicio")} className="mt-3 flex w-full items-center gap-3.5 rounded-2xl border border-tan/30 bg-tan/[0.08] px-4 py-3.5 text-left transition hover:bg-tan/[0.14]">
              <HiOutlineClipboardDocumentCheck className="h-6 w-6 shrink-0 text-tan" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-semibold text-charcoal">
                  {waiting === 1 ? "1 item aguarda" : `${waiting} itens aguardam`} o seu retorno
                </span>
                <span className="block text-[12.5px] text-charcoal/65">Revise para que a produção continue sem atrasos.</span>
              </span>
              <HiOutlineArrowRight className="h-5 w-5 shrink-0 text-tan" aria-hidden />
            </button>
          ) : null}

          <div className={side ? "lg:mt-5 lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8" : ""}>
          <nav className={`sticky top-0 z-10 -mx-4 mb-5 mt-3 border-b border-charcoal/[0.09] bg-canvas/95 px-4 backdrop-blur ${side ? "lg:top-6 lg:mx-0 lg:mb-0 lg:mt-0 lg:self-start lg:border-0 lg:px-0" : ""}`}>
            <div className={`flex gap-1 overflow-x-auto [scrollbar-width:none] ${side ? "lg:flex-col lg:overflow-visible" : ""}`} role="tablist" aria-label="Seções">
              {TABS.map((item) => {
                const count = item.count ? data.counts[item.count] : 0;
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-3.5 text-[13.5px] font-semibold transition focus:outline-none focus-visible:bg-charcoal/[0.06] ${active ? "border-tan text-charcoal" : "border-transparent text-charcoal/60 hover:text-charcoal"} ${side ? `lg:mb-0 lg:gap-2.5 lg:rounded-xl lg:border-b-0 lg:py-2.5 ${active ? "lg:bg-charcoal/[0.09]" : ""}` : ""}`}
                    onClick={() => go(item.key)}
                  >
                    <item.icon className="h-[17px] w-[17px]" aria-hidden />
                    {item.label}
                    {count ? <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-tan px-1 text-[10.5px] font-bold text-on-accent">{count}</span> : null}
                  </button>
                );
              })}
            </div>
          </nav>

          <main className="min-w-0">
            {tab === "inicio" ? <PortalHome /> : null}
            {tab === "videos" ? <PortalVideos /> : null}
            {tab === "roteiros" ? <PortalScripts /> : null}
            {tab === "gravacoes" ? <PortalRecordings /> : null}
            {tab === "reunioes" ? <PortalMeetings /> : null}
            {tab === "entregas" ? <PortalDeliveries /> : null}
            {tab === "combinados" ? <PortalAgreements /> : null}
          </main>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMessageOpen(true)}
          className="btn-secondary fixed bottom-4 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap bg-surface shadow-soft"
        >
          <HiOutlineChatBubbleLeftRight className="h-4 w-4" /> {unread ? (unread === 1 ? "A Noma respondeu" : `${unread} respostas da Noma`) : "Mandar uma mensagem"}
          {unread ? <span className="h-2.5 w-2.5 rounded-full bg-tan" aria-hidden /> : null}
        </button>
        <MessageDialog open={messageOpen} onClose={() => setMessageOpen(false)} />
      </div>
    </PortalContext.Provider>
  );
}

function PortalDates({ className }: { className: string }) {
  const { startDate, deliveryDate } = usePortal().data.area;
  if (!startDate && !deliveryDate) return null;
  return (
    <p className={`mt-1.5 flex flex-wrap gap-x-5 text-[13px] ${className}`}>
      {startDate ? <span>Início em {formatDateOnly(startDate)}</span> : null}
      {deliveryDate ? <span>Entrega em {formatDateOnly(deliveryDate)}</span> : null}
    </p>
  );
}

function MessageDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { token, data, run, reload } = usePortal();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const unread = data.unreadReplies || 0;

  // Abriu a conversa: as respostas da equipe contam como lidas.
  useEffect(() => {
    if (!open || !unread) return;
    void portalApi
      .readMessages(token)
      .then(reload)
      .catch(() => undefined);
  }, [open, unread, token, reload]);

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

