import { Fragment, type ReactNode } from "react";
import Link from "next/link";

/*
 * Hierarquia de texto nas mensagens da conversa (Markdown simples, como no Notion):
 * # / ## / ### títulos, **negrito**, _itálico_ (ou *itálico*), ~~riscado~~, `código`, blocos ```código```,
 * listas "- " e "1. ", citação "> ", links [texto](https://...) e endereços soltos.
 * Monta só elementos React (nada de HTML cru): o texto é sempre escapado pelo React e só links
 * http(s) ou internos ("/...") viram link — qualquer outro esquema (javascript:, data:...) fica como texto.
 * As menções "[@Nome](/usuarios/<id>)" aparecem destacadas, como antes.
 */

type InlineRule = { re: RegExp; render: (match: RegExpExecArray, key: string) => ReactNode };

const SAFE_URL = /^(https?:\/\/|mailto:)/i;

function renderLink(label: string, href: string, key: string): ReactNode {
  if (href.startsWith("/") && !href.startsWith("//")) {
    if (href.startsWith("/usuarios/")) {
      return (
        <span key={key} className="font-semibold text-tan">
          {label}
        </span>
      );
    }
    return (
      <Link key={key} href={href} className="font-semibold text-tan hover:underline" onClick={(event) => event.stopPropagation()}>
        {label}
      </Link>
    );
  }
  if (SAFE_URL.test(href)) {
    return (
      <a key={key} href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-tan underline underline-offset-2 hover:opacity-80" onClick={(event) => event.stopPropagation()}>
        {label}
      </a>
    );
  }
  return <Fragment key={key}>{label}</Fragment>;
}

const RULES: InlineRule[] = [
  {
    re: /`([^`\n]+)`/,
    render: (m, key) => (
      <code key={key} className="rounded bg-charcoal/[0.08] px-1 py-px font-mono text-[0.92em]">
        {m[1]}
      </code>
    ),
  },
  { re: /\[([^\]\n]+)\]\(([^)\s]+)\)/, render: (m, key) => renderLink(m[1], m[2], key) },
  {
    re: /\*\*([^*\n]+?)\*\*/,
    render: (m, key) => (
      <strong key={key} className="font-semibold">
        {inline(m[1], key)}
      </strong>
    ),
  },
  { re: /~~([^~\n]+?)~~/, render: (m, key) => <s key={key}>{inline(m[1], key)}</s> },
  { re: /(?<![\p{L}\p{N}_])_([^_\n]+?)_(?![\p{L}\p{N}_])/u, render: (m, key) => <em key={key}>{inline(m[1], key)}</em> },
  { re: /(?<![\p{L}\p{N}*])\*([^*\n]+?)\*(?![\p{L}\p{N}*])/u, render: (m, key) => <em key={key}>{inline(m[1], key)}</em> },
  { re: /\bhttps?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/, render: (m, key) => renderLink(m[0], m[0], key) },
];

/** Texto de uma linha com os estilos de trecho (o primeiro que aparece ganha; o resto segue recursivo). */
export function inline(text: string, keyPrefix = "i"): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let n = 0;
  while (rest) {
    let best: { index: number; match: RegExpExecArray; rule: InlineRule } | null = null;
    for (const rule of RULES) {
      const match = rule.re.exec(rest);
      if (match && (!best || match.index < best.index)) best = { index: match.index, match, rule };
    }
    if (!best) {
      out.push(rest);
      break;
    }
    if (best.index > 0) out.push(rest.slice(0, best.index));
    out.push(best.rule.render(best.match, `${keyPrefix}-${n++}`));
    rest = rest.slice(best.index + best.match[0].length);
  }
  return out;
}

type Block =
  | { type: "heading"; level: 1 | 2 | 3; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[]; start: number }
  | { type: "quote"; lines: string[] }
  | { type: "code"; text: string }
  | { type: "p"; lines: string[] };

export function parseBlocks(text: string): Block[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !/^\s*```/.test(lines[i])) body.push(lines[i++]);
      i += 1;
      blocks.push({ type: "code", text: body.join("\n") });
      continue;
    }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length as 1 | 2 | 3, text: heading[2] });
      i += 1;
      continue;
    }
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*•]\s+/, ""));
      blocks.push({ type: "ul", items });
      continue;
    }
    const ordered = /^\s*(\d{1,3})[.)]\s+/.exec(line);
    if (ordered) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d{1,3}[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d{1,3}[.)]\s+/, ""));
      blocks.push({ type: "ol", items, start: Number(ordered[1]) || 1 });
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quoted: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) quoted.push(lines[i++].replace(/^>\s?/, ""));
      blocks.push({ type: "quote", lines: quoted });
      continue;
    }
    if (!line.trim()) {
      i += 1;
      continue;
    }
    const paragraph: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|\s*[-*•]\s+|\s*\d{1,3}[.)]\s+|>|\s*```)/.test(lines[i])) paragraph.push(lines[i++]);
    blocks.push({ type: "p", lines: paragraph });
  }
  return blocks;
}

const HEADING_CLASS = { 1: "text-[17px] font-semibold", 2: "text-[15.5px] font-semibold", 3: "text-[14px] font-semibold uppercase tracking-wide text-charcoal/75" } as const;

export default function ChatMarkdown({ text, className = "" }: { text: string; className?: string }) {
  const blocks = parseBlocks(text);
  return (
    <div className={`min-w-0 space-y-1.5 break-words ${className}`}>
      {blocks.map((block, index) => {
        const key = `b${index}`;
        if (block.type === "heading") {
          return (
            <p key={key} role="heading" aria-level={block.level} className={`leading-snug ${HEADING_CLASS[block.level]}`}>
              {inline(block.text, key)}
            </p>
          );
        }
        if (block.type === "ul") {
          return (
            <ul key={key} className="list-disc space-y-0.5 pl-5">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{inline(item, `${key}-${itemIndex}`)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === "ol") {
          return (
            <ol key={key} start={block.start} className="list-decimal space-y-0.5 pl-5">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{inline(item, `${key}-${itemIndex}`)}</li>
              ))}
            </ol>
          );
        }
        if (block.type === "quote") {
          return (
            <blockquote key={key} className="border-l-2 border-tan/50 pl-3 text-charcoal/75">
              {block.lines.map((line, lineIndex) => (
                <Fragment key={lineIndex}>
                  {lineIndex ? <br /> : null}
                  {inline(line, `${key}-${lineIndex}`)}
                </Fragment>
              ))}
            </blockquote>
          );
        }
        if (block.type === "code") {
          return (
            <pre key={key} className="overflow-x-auto rounded-lg bg-charcoal/[0.08] px-3 py-2 font-mono text-[12px] leading-relaxed">
              {block.text}
            </pre>
          );
        }
        return (
          <p key={key} className="leading-snug">
            {block.lines.map((line, lineIndex) => (
              <Fragment key={lineIndex}>
                {lineIndex ? <br /> : null}
                {inline(line, `${key}-${lineIndex}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
