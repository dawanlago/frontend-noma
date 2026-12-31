import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { HiOutlineTrash } from "react-icons/hi2";
import { LuBold, LuCode, LuHeading, LuItalic, LuLink, LuList, LuListOrdered } from "react-icons/lu";
import EntityAvatar from "@/components/base/Avatar";
import ChatMarkdown from "@/components/spaces/ChatMarkdown";
import MentionTextarea from "@/components/notes/MentionTextarea";
import { apiError } from "@/lib/errors";
import { playNotificationSound } from "@/lib/notificationSound";
import { withMentionLinks, type MentionKind, type Mentionable } from "@/lib/mentionables";
import { resources } from "@/lib/resources";
import type { SpaceMessage } from "@/types";

/*
 * "Conversa" do espaço: mensagens curtas, sem título, em formato chat (a mais nova embaixo).
 * Atualiza a cada 10 s enquanto a aba está visível. "@" menciona pessoas (que recebem aviso direto),
 * contatos, empresas, projetos e negociações (a mensagem aparece no histórico do registro).
 * As mensagens ficam separadas das notas: não entram na lista de notas nem no mural.
 */

const POLL_MS = 10_000;

/** "@" sugere pessoas da equipe, demandas e páginas (nunca clientes ou fornecedores). */
const CHAT_MENTION_KINDS: MentionKind[] = ["user", "task", "note", "board"];

type Format = "bold" | "italic" | "code" | "heading" | "list" | "ordered" | "link";

/** Aplica um estilo Markdown na seleção do campo (ou insere o marcador no cursor). */
export function applyFormat(value: string, start: number, end: number, format: Format): { value: string; start: number; end: number } {
  const selected = value.slice(start, end);
  const wrap = (left: string, right = left, placeholder = "texto") => {
    const inner = selected || placeholder;
    const next = value.slice(0, start) + left + inner + right + value.slice(end);
    return { value: next, start: start + left.length, end: start + left.length + inner.length };
  };
  if (format === "bold") return wrap("**");
  if (format === "italic") return wrap("_");
  if (format === "code") return wrap("`", "`", "código");
  if (format === "link") {
    const inner = selected || "texto";
    const next = `${value.slice(0, start)}[${inner}](https://)${value.slice(end)}`;
    const urlStart = start + inner.length + 3;
    return { value: next, start: urlStart, end: urlStart + 8 };
  }
  // Marcadores de linha: em cada linha da seleção.
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const lineEndIndex = value.indexOf("\n", end);
  const lineEnd = lineEndIndex === -1 ? value.length : lineEndIndex;
  const lines = value.slice(lineStart, lineEnd).split("\n");
  const strip = (line: string) => line.replace(/^(#{1,3}\s+|\s*[-*]\s+|\s*\d+[.)]\s+)/, "");
  const marked = lines.map((line, index) => {
    const bare = strip(line);
    if (format === "heading") return line.startsWith("# ") ? bare : `# ${bare}`;
    if (format === "list") return /^\s*[-*]\s+/.test(line) ? bare : `- ${bare}`;
    return /^\s*\d+[.)]\s+/.test(line) ? bare : `${index + 1}. ${bare}`;
  });
  const block = marked.join("\n");
  return { value: value.slice(0, lineStart) + block + value.slice(lineEnd), start: lineStart + block.length, end: lineStart + block.length };
}

const FORMAT_BUTTONS: { format: Format; label: string; icon: JSX.Element; shortcut?: string }[] = [
  { format: "bold", label: "Negrito", icon: <LuBold />, shortcut: "B" },
  { format: "italic", label: "Itálico", icon: <LuItalic />, shortcut: "I" },
  { format: "heading", label: "Título", icon: <LuHeading /> },
  { format: "list", label: "Lista", icon: <LuList /> },
  { format: "ordered", label: "Lista numerada", icon: <LuListOrdered /> },
  { format: "code", label: "Código", icon: <LuCode />, shortcut: "E" },
  { format: "link", label: "Link", icon: <LuLink />, shortcut: "K" },
];

const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** "Hoje · 29/12/2026", "Ontem · ..." ou o dia da semana. */
function dayLabel(iso: string) {
  const date = new Date(iso);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86_400_000);
  const name = days === 0 ? "Hoje" : days === 1 ? "Ontem" : date.toLocaleDateString("pt-BR", { weekday: "long" });
  return `${name[0].toUpperCase()}${name.slice(1)} · ${date.toLocaleDateString("pt-BR")}`;
}

/** Aviso automático: faixa com o que aconteceu, a hora e o atalho para abrir. */
function NoticeStrip({ message }: { message: SpaceMessage }) {
  // Os avisos antigos já trazem o ✅ no texto.
  const text = message.text.replace(/^✅\s*/, "");
  const icon = message.meta?.event === "start" ? "●" : message.meta?.event === "stage" ? "▶" : message.meta?.event === "end" ? "■" : message.meta?.event === "done" || text !== message.text ? "✓" : "•";
  const body = (
    <>
      <span className="w-3 shrink-0 text-center text-[11px] text-sage" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 flex-1 break-words">
        <ChatMarkdown text={text} />
      </span>
      <span className="shrink-0 text-[11.5px] text-charcoal/50">
        {timeLabel(message.createdAt)}
        {message.meta?.link ? " · abrir" : ""}
      </span>
    </>
  );
  const className = "my-1 flex items-center gap-2.5 rounded-lg bg-sage/15 px-3 py-1.5 text-[12.5px] text-charcoal/85";
  return message.meta?.link ? (
    <Link href={message.meta.link} className={`${className} transition hover:bg-sage/25`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

interface Props {
  spaceId: string;
  spaceName?: string;
  currentUserId: string;
  isAdmin?: boolean;
  /** Altura cheia do contêiner (drawer); sem isso, altura fixa confortável. */
  fill?: boolean;
  /** Texto da busca: mostra só as mensagens encontradas. */
  search?: string;
  /** A conversa foi lida até agora (zera o contador do espaço). */
  onRead?: () => void;
  /** "Só leitura" no espaço: lê a conversa, mas não escreve. */
  readOnly?: boolean;
}

export default function SpaceChat({ spaceId, spaceName, currentUserId, isAdmin, fill, readOnly, search = "", onRead }: Props) {
  const query = search.trim();
  const onReadRef = useRef(onRead);
  onReadRef.current = onRead;
  const [showFormat, setShowFormat] = useState(false);
  const markRead = useCallback(() => {
    if (document.hidden) return;
    void resources.notes.markRead(spaceId).then(() => onReadRef.current?.()).catch(() => undefined);
  }, [spaceId]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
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
      .list(spaceId, query ? { q: query } : undefined)
      .then((list) => {
        if (!alive) return;
        setMessages(list);
        setHasOlder(list.length >= 50);
        latest.current = list[list.length - 1]?.createdAt || "";
        stickToBottom.current = true;
        scrollToEnd();
        if (!query) markRead();
      })
      .catch((err) => alive && setError(apiError(err, "Não foi possível carregar a conversa.")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [spaceId, scrollToEnd, query, markRead]);

  // Novas mensagens a cada 10 s (só com a aba visível).
  useEffect(() => {
    if (query) return;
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
          markRead();
          // Mensagem nova de outra pessoa (depois da carga inicial): toca o aviso.
          if (after && list.some((item) => item.kind === "message" && item.authorId !== currentUserId)) playNotificationSound();
          if (stickToBottom.current) scrollToEnd();
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [spaceId, scrollToEnd, currentUserId, query, markRead]);

  async function loadOlder() {
    const first = messages[0];
    if (!first) return;
    const list = await resources.notes.messages.list(spaceId, { before: first.createdAt, ...(query ? { q: query } : {}) }).catch(() => []);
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

  function format(kind: Format) {
    const el = inputRef.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    const next = applyFormat(text, start, end, kind);
    setText(next.value);
    window.requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(next.start, next.end);
    });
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
            {query ? "Nada encontrado nesta conversa." : null}
            {query ? null : "Nenhuma mensagem"}{query ? null : spaceName ? ` no ${spaceName}` : ""}{query ? null : " ainda. Escreva uma atualização rápida. Use @ para mencionar alguém."}
          </p>
        ) : (
          messages.map((message, index) => {
            const previous = messages[index - 1];
            const newDay = !previous || new Date(previous.createdAt).toDateString() !== new Date(message.createdAt).toDateString();
            const separator = newDay ? <p className="py-2 text-center text-[11.5px] text-charcoal/45">{dayLabel(message.createdAt)}</p> : null;
            if (message.kind === "system") {
              return (
                <div key={message._id}>
                  {separator}
                  <NoticeStrip message={message} />
                </div>
              );
            }
            const mine = message.authorId === currentUserId;
            const grouped =
              previous && !newDay && previous.kind === "message" && previous.authorId === message.authorId && new Date(message.createdAt).getTime() - new Date(previous.createdAt).getTime() < 5 * 60_000;
            return (
              <div key={message._id}>
                {separator}
                <div className={`group flex items-start gap-2.5 rounded-lg px-1 hover:bg-charcoal/[0.03] ${grouped ? "py-0.5" : "pb-0.5 pt-2"}`}>
                  <span className={`shrink-0 ${grouped ? "invisible h-0" : ""}`}>
                    <EntityAvatar name={message.authorName || "?"} image={message.authorAvatar} size={28} />
                  </span>
                  <div className="min-w-0 flex-1 text-[13.5px] leading-snug text-charcoal">
                    {grouped ? null : (
                      <p className="mb-0.5 text-[12px] font-semibold text-charcoal">
                        {mine ? "Você" : message.authorName || "—"} <span className="font-normal text-charcoal/45">· {timeLabel(message.createdAt)}</span>
                      </p>
                    )}
                    <ChatMarkdown text={message.text} />
                  </div>
                  {mine || isAdmin ? (
                    <button
                      type="button"
                      className="shrink-0 rounded p-1 text-charcoal/30 opacity-0 transition hover:text-burgundy focus:opacity-100 group-hover:opacity-100"
                      aria-label="Apagar mensagem"
                      onClick={() => void removeMessage(message)}
                    >
                      <HiOutlineTrash className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>
      {error ? <p className="mt-2 text-[12px] text-burgundy">{error}</p> : null}
      {readOnly ? (
        <p className="mt-3 rounded-2xl bg-charcoal/[0.04] px-4 py-3 text-center text-[12.5px] text-charcoal/55">Você tem acesso só de leitura neste espaço: pode ler a conversa, mas não escrever.</p>
      ) : (
        <>
          <div className={`mt-3 items-center gap-0.5 overflow-x-auto ${showFormat ? "flex" : "hidden"}`} role="toolbar" aria-label="Formatação da mensagem">
            {FORMAT_BUTTONS.map((item) => (
              <button
                key={item.format}
                type="button"
                className="shrink-0 rounded-md p-1.5 text-[14px] text-charcoal/45 transition hover:bg-charcoal/[0.06] hover:text-charcoal"
                aria-label={item.label}
                title={item.shortcut ? `${item.label} (Ctrl/⌘+${item.shortcut})` : item.label}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => format(item.format)}
              >
                {item.icon}
              </button>
            ))}
          </div>
          <div className="mt-2 flex items-end gap-1.5 rounded-2xl border border-charcoal/12 bg-surface p-1.5 focus-within:border-tan/60">
            <button
              type="button"
              className={`flex h-[36px] w-[34px] shrink-0 items-center justify-center rounded-lg text-[13px] font-semibold transition ${showFormat ? "bg-charcoal/10 text-charcoal" : "text-charcoal/45 hover:text-charcoal"}`}
              aria-label="Formatação"
              aria-pressed={showFormat}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setShowFormat((open) => !open)}
            >
              Aa
            </button>
            <div className="min-w-0 flex-1">
              <MentionTextarea
                ref={inputRef}
                value={text}
                onChange={setText}
                picked={picked}
                onPick={setPicked}
                kinds={CHAT_MENTION_KINDS}
                enterToSubmit
                dropUp
                onSubmit={() => void send()}
                onKeyDown={(event) => {
                  if (!(event.metaKey || event.ctrlKey)) return;
                  const shortcut = FORMAT_BUTTONS.find((item) => item.shortcut && item.shortcut.toLowerCase() === event.key.toLowerCase());
                  if (shortcut) {
                    event.preventDefault();
                    format(shortcut.format);
                  }
                }}
                rows={1}
                className="block max-h-40 min-h-[36px] w-full resize-none bg-transparent px-1 py-2 text-[13.5px] leading-5 text-charcoal outline-none placeholder:text-charcoal/40"
                placeholder="Mensagem · @ para mencionar"
                aria-label="Mensagem da conversa"
              />
            </div>
            <button type="button" className="btn-primary h-[36px] shrink-0 rounded-full px-4 text-[13px]" disabled={!text.trim() || sending} onClick={() => void send()}>
              Enviar
            </button>
          </div>
        </>
      )}
    </div>
  );
}
