import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { HiOutlinePaperAirplane, HiOutlineTrash } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import MentionText from "@/components/notes/MentionText";
import MentionTextarea from "@/components/notes/MentionTextarea";
import { apiError } from "@/lib/errors";
import { withMentionLinks, type Mentionable } from "@/lib/mentionables";
import { resources } from "@/lib/resources";
import type { SpaceMessage } from "@/types";

/*
 * "Conversa" do espaço: mensagens curtas, sem título, em formato chat (a mais nova embaixo).
 * Atualiza a cada 10 s enquanto a aba está visível. "@" menciona pessoas (que recebem aviso direto),
 * contatos, empresas, projetos e negociações (a mensagem aparece no histórico do registro).
 * As mensagens ficam separadas das notas: não entram na lista de notas nem no mural.
 */

const POLL_MS = 10_000;

function timeLabel(iso: string) {
  const date = new Date(iso);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  const time = date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return sameDay ? time : `${date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} ${time}`;
}

interface Props {
  spaceId: string;
  spaceName?: string;
  currentUserId: string;
  isAdmin?: boolean;
  /** Altura cheia do contêiner (drawer); sem isso, altura fixa confortável. */
  fill?: boolean;
}

export default function SpaceChat({ spaceId, spaceName, currentUserId, isAdmin, fill }: Props) {
  const [messages, setMessages] = useState<SpaceMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasOlder, setHasOlder] = useState(false);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Mentionable[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const latest = useRef<string>("");

  const scrollToEnd = useCallback(() => {
    window.requestAnimationFrame(() => {
      if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
    });
  }, []);

  // Troca de espaço: carrega do zero.
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setMessages([]);
    setError("");
    latest.current = "";
    resources.notes.messages
      .list(spaceId)
      .then((list) => {
        if (!alive) return;
        setMessages(list);
        setHasOlder(list.length >= 50);
        latest.current = list[list.length - 1]?.createdAt || "";
        stickToBottom.current = true;
        scrollToEnd();
      })
      .catch((err) => alive && setError(apiError(err, "Não foi possível carregar a conversa.")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [spaceId, scrollToEnd]);

  // Novas mensagens a cada 10 s (só com a aba visível).
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const after = latest.current;
      resources.notes.messages
        .list(spaceId, after ? { after } : undefined)
        .then((list) => {
          if (!list.length) return;
          setMessages((current) => {
            const known = new Set(current.map((item) => item._id));
            const fresh = after ? list.filter((item) => !known.has(item._id)) : list;
            return after ? [...current, ...fresh] : fresh;
          });
          latest.current = list[list.length - 1].createdAt;
          if (stickToBottom.current) scrollToEnd();
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [spaceId, scrollToEnd]);

  async function loadOlder() {
    const first = messages[0];
    if (!first) return;
    const list = await resources.notes.messages.list(spaceId, { before: first.createdAt }).catch(() => []);
    setHasOlder(list.length >= 50);
    const el = listRef.current;
    const previousHeight = el?.scrollHeight || 0;
    setMessages((current) => [...list.filter((item) => !current.some((known) => known._id === item._id)), ...current]);
    window.requestAnimationFrame(() => {
      if (el) el.scrollTop = el.scrollHeight - previousHeight;
    });
  }

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError("");
    try {
      const message = await resources.notes.messages.create(spaceId, withMentionLinks(body, picked));
      setMessages((current) => [...current.filter((item) => item._id !== message._id), message]);
      latest.current = message.createdAt;
      setText("");
      setPicked([]);
      stickToBottom.current = true;
      scrollToEnd();
    } catch (err) {
      setError(apiError(err, "Não foi possível enviar."));
    } finally {
      setSending(false);
    }
  }

  async function removeMessage(message: SpaceMessage) {
    setMessages((current) => current.filter((item) => item._id !== message._id));
    try {
      await resources.notes.messages.remove(spaceId, message._id);
    } catch (err) {
      setMessages((current) => [...current, message].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      setError(apiError(err, "Não foi possível apagar."));
    }
  }

  return (
    <div className={`flex min-h-0 flex-col ${fill ? "flex-1" : ""}`}>
      <div
        ref={listRef}
        onScroll={(event) => {
          const el = event.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className={`min-h-0 space-y-1 overflow-y-auto pr-0.5 ${fill ? "flex-1" : "h-[420px] lg:h-auto lg:min-h-[320px] lg:flex-1"}`}
      >
        {hasOlder ? (
          <div className="flex justify-center pb-2">
            <button type="button" className="text-[12px] font-semibold text-tan hover:underline" onClick={() => void loadOlder()}>
              Carregar anteriores
            </button>
          </div>
        ) : null}
        {loading ? (
          <>
            <div className="skeleton h-12 w-2/3 rounded-2xl" />
            <div className="skeleton ml-auto h-12 w-1/2 rounded-2xl" />
          </>
        ) : messages.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-charcoal/10 px-4 py-6 text-center text-[12.5px] text-charcoal/45">
            Nenhuma mensagem{spaceName ? ` no ${spaceName}` : ""} ainda. Escreva uma atualização rápida — sem título. Use @ para mencionar alguém.
          </p>
        ) : (
          messages.map((message, index) => {
            if (message.kind === "system") {
              return (
                <div key={message._id} className="flex justify-center py-1">
                  {message.meta?.link ? (
                    <Link href={message.meta.link} className="max-w-full rounded-full bg-sage/15 px-3 py-1 text-center text-[12px] text-charcoal/75 transition hover:bg-sage/25">
                      {message.text} <span className="text-charcoal/40">· {timeLabel(message.createdAt)}</span>
                    </Link>
                  ) : (
                    <span className="max-w-full rounded-full bg-sage/15 px-3 py-1 text-center text-[12px] text-charcoal/75">{message.text}</span>
                  )}
                </div>
              );
            }
            const mine = message.authorId === currentUserId;
            const previous = messages[index - 1];
            const grouped =
              previous && previous.kind === "message" && previous.authorId === message.authorId && new Date(message.createdAt).getTime() - new Date(previous.createdAt).getTime() < 5 * 60_000;
            return (
              <div key={message._id} className={`group flex items-end gap-2 ${mine ? "flex-row-reverse" : ""} ${grouped ? "" : "pt-2"}`}>
                {!mine ? (
                  <span className={`shrink-0 ${grouped ? "invisible" : ""}`}>
                    <EntityAvatar name={message.authorName || "?"} image={message.authorAvatar} size={26} />
                  </span>
                ) : null}
                <div className={`min-w-0 max-w-[82%] rounded-2xl px-3 py-2 text-[13.5px] leading-snug ${mine ? "rounded-br-md bg-tan/15 text-charcoal" : "rounded-bl-md bg-charcoal/[0.05] text-charcoal"}`}>
                  {!mine && !grouped ? <p className="mb-0.5 text-[11.5px] font-semibold text-charcoal/60">{message.authorName || "—"}</p> : null}
                  <MentionText text={message.text} />
                  <p className="mt-0.5 text-right text-[10.5px] text-charcoal/40">{timeLabel(message.createdAt)}</p>
                </div>
                {mine || isAdmin ? (
                  <button
                    type="button"
                    className="mb-1 shrink-0 rounded p-1 text-charcoal/30 opacity-0 transition hover:text-burgundy focus:opacity-100 group-hover:opacity-100"
                    aria-label="Apagar mensagem"
                    onClick={() => void removeMessage(message)}
                  >
                    <HiOutlineTrash className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            );
          })
        )}
      </div>
      {error ? <p className="mt-2 text-[12px] text-burgundy">{error}</p> : null}
      <div className="mt-3 flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <MentionTextarea
            value={text}
            onChange={setText}
            picked={picked}
            onPick={setPicked}
            enterToSubmit
            dropUp
            onSubmit={() => void send()}
            rows={1}
            className="input-search max-h-32 min-h-[42px] resize-none rounded-2xl py-2.5"
            placeholder="Mensagem · @ menciona"
            aria-label="Mensagem da conversa"
          />
        </div>
        <button type="button" className="btn-primary h-[42px] w-[42px] shrink-0 justify-center rounded-full !p-0" aria-label="Enviar mensagem" disabled={!text.trim() || sending} onClick={() => void send()}>
          <HiOutlinePaperAirplane className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-1 text-[11px] text-charcoal/40">Enter envia · Shift+Enter quebra linha</p>
    </div>
  );
}
