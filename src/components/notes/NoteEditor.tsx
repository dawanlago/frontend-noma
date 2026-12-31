import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/router";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import type { EditorView } from "@tiptap/pm/view";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import {
  LuAtSign,
  LuBold,
  LuChevronDown,
  LuCode,
  LuHeading1,
  LuHeading2,
  LuHeading3,
  LuItalic,
  LuLink,
  LuList,
  LuListChecks,
  LuListOrdered,
  LuMinus,
  LuPilcrow,
  LuSquareCode,
  LuStrikethrough,
  LuTextQuote,
  LuUnderline,
} from "react-icons/lu";
import { isGone, useMentionNames } from "@/hooks/useMentionNames";
import { MENTION_KIND_LABEL, searchMentionables, type MentionKind, type Mentionable } from "@/lib/mentionables";
import { URL_BEFORE_CURSOR, isUrl, linkNode, pastedContent, shortLinkName } from "@/lib/noteText";
import type { BoardRef } from "@/lib/whiteboard/types";
import { MentionNames, mentionNamesKey, refOfHref } from "./mentionNamesPlugin";
import styles from "./NoteEditor.module.css";

/*
 * Editor das anotações (estilo Notion) que lê e grava Markdown.
 * Quebras de linha simples viram quebras de verdade, então as anotações antigas
 * (texto puro) abrem como estavam. "/" no começo de uma linha abre o menu de blocos.
 * "@" (ou "#") menciona notas, quadros, pessoas, contatos, empresas, projetos e negociações: vira o link
 * [@Nome](/contatos/<id>), que o servidor indexa (histórico do registro) e usa para avisar quem foi mencionado.
 * Notas e quadros aparecem sempre com o nome atual ("apagado" quando não existem mais).
 * Colar traz só o texto; endereços digitados ou colados viram um nome curto com o link completo.
 * Só roda no navegador: a página carrega com next/dynamic (ssr: false).
 */

export interface NoteEditorProps {
  /** Markdown inicial; para trocar de conteúdo, troque a `key` do componente. */
  content: string;
  editable: boolean;
  onChange: (markdown: string) => void;
  /** Ao sair do editor (salva na hora o que estiver pendente). */
  onBlur?: () => void;
  /** "full" = barra completa com ícones; "simple" = pílulas B, Título, Lista, Tarefa, Link (página inteira). */
  toolbar?: "full" | "simple";
  placeholder?: string;
}

interface Block {
  key: string;
  label: string;
  hint: string;
  icon: ReactNode;
  /** Palavras para a busca do menu "/". */
  terms: string;
  run: (editor: Editor) => void;
}

const BLOCKS: Block[] = [
  { key: "p", label: "Texto", hint: "Parágrafo comum", icon: <LuPilcrow />, terms: "texto paragrafo", run: (e) => e.chain().setParagraph().run() },
  { key: "h1", label: "Título 1", hint: "Título grande", icon: <LuHeading1 />, terms: "titulo 1 h1 heading", run: (e) => e.chain().setHeading({ level: 1 }).run() },
  { key: "h2", label: "Título 2", hint: "Título médio", icon: <LuHeading2 />, terms: "titulo 2 h2 subtitulo", run: (e) => e.chain().setHeading({ level: 2 }).run() },
  { key: "h3", label: "Título 3", hint: "Título pequeno", icon: <LuHeading3 />, terms: "titulo 3 h3", run: (e) => e.chain().setHeading({ level: 3 }).run() },
  { key: "ul", label: "Lista", hint: "Lista com marcadores", icon: <LuList />, terms: "lista marcadores bullet", run: (e) => e.chain().toggleBulletList().run() },
  { key: "ol", label: "Lista numerada", hint: "1, 2, 3...", icon: <LuListOrdered />, terms: "lista numerada numeros ordenada", run: (e) => e.chain().toggleOrderedList().run() },
  { key: "task", label: "Checklist", hint: "Tarefas com caixa de seleção", icon: <LuListChecks />, terms: "checklist tarefas todo caixa", run: (e) => e.chain().toggleTaskList().run() },
  { key: "quote", label: "Citação", hint: "Destaque um trecho", icon: <LuTextQuote />, terms: "citacao quote destaque", run: (e) => e.chain().toggleBlockquote().run() },
  { key: "code", label: "Código", hint: "Bloco de código", icon: <LuSquareCode />, terms: "codigo code bloco", run: (e) => e.chain().toggleCodeBlock().run() },
  { key: "hr", label: "Divisória", hint: "Linha horizontal", icon: <LuMinus />, terms: "divisoria linha separador hr", run: (e) => e.chain().setHorizontalRule().run() },
];

const EDITOR_MENTIONS: MentionKind[] = ["note", "board", "user", "contact", "company", "project", "lead"];

const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

interface SlashState {
  from: number;
  to: number;
  query: string;
  top: number;
  left: number;
}

/** "/termo" logo antes do cursor (no começo da linha ou depois de um espaço). */
function findSlash(editor: Editor, wrapper: HTMLElement | null): SlashState | null {
  const { selection } = editor.state;
  const { $from, empty } = selection;
  if (!empty || !wrapper || $from.parent.type.spec.code) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, "￼");
  const match = /(?:^|\s)\/([\p{L}\d]{0,20})$/u.exec(before);
  if (!match) return null;
  const coords = editor.view.coordsAtPos($from.pos);
  const box = wrapper.getBoundingClientRect();
  return {
    from: $from.pos - match[1].length - 1,
    to: $from.pos,
    query: match[1],
    top: coords.bottom - box.top + 6,
    left: Math.max(0, Math.min(coords.left - box.left, box.width - 260)),
  };
}

/** "@termo" logo antes do cursor (menção). */
function findMention(editor: Editor, wrapper: HTMLElement | null): SlashState | null {
  const { selection } = editor.state;
  const { $from, empty } = selection;
  if (!empty || !wrapper || $from.parent.type.spec.code) return null;
  // Já dentro de um link (menção pronta): não reabre.
  if (editor.isActive("link")) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, "￼");
  const match = /(?:^|\s)[@#]([\p{L}\d][\p{L}\d .'-]{0,30})?$/u.exec(before);
  if (!match) return null;
  const query = match[1] || "";
  if (/\s{2,}$/.test(query)) return null;
  const coords = editor.view.coordsAtPos($from.pos);
  const box = wrapper.getBoundingClientRect();
  return {
    from: $from.pos - query.length - 1,
    to: $from.pos,
    query,
    top: coords.bottom - box.top + 6,
    left: Math.max(0, Math.min(coords.left - box.left, box.width - 280)),
  };
}

const refsIn = (markdown: string): BoardRef[] =>
  [...new Map([...markdown.matchAll(/\]\((\/(?:anotacoes|quadros)\/[a-f0-9]{24})\)/g)].map((match) => [match[1], refOfHref(match[1])!])).values()];

/** Endereço digitado antes do cursor vira o nome curto do site, guardando o link completo. */
function shortenLink(view: EditorView, pos: number, after: string) {
  const { state } = view;
  const $pos = state.doc.resolve(pos);
  const mark = state.schema.marks.link;
  if (!mark || $pos.parent.type.spec.code || mark.isInSet($pos.marks())) return false;
  const match = URL_BEFORE_CURSOR.exec($pos.parent.textBetween(0, $pos.parentOffset, undefined, "\ufffc"));
  if (!match) return false;
  const url = match[1];
  const link = state.schema.text(shortLinkName(url), [mark.create({ href: /^https?:/i.test(url) ? url : `https://${url}` })]);
  const tr = state.tr.replaceWith(pos - url.length, pos, after ? [link, state.schema.text(after)] : [link]);
  view.dispatch(tr.setStoredMarks([]));
  return true;
}

function ToolButton({ label, active, onClick, children }: { label: string; active?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`flex h-8 w-8 items-center justify-center rounded-md text-[15px] transition ${
        active ? "bg-ink text-surface" : "text-charcoal/60 hover:bg-beige hover:text-charcoal"
      }`}
    >
      {children}
    </button>
  );
}

function Toolbar({ editor, simple }: { editor: Editor; simple?: boolean }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [href, setHref] = useState("");
  const [styleAnchor, setStyleAnchor] = useState<HTMLElement | null>(null);
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive("bold"),
      italic: current.isActive("italic"),
      underline: current.isActive("underline"),
      strike: current.isActive("strike"),
      code: current.isActive("code"),
      h1: current.isActive("heading", { level: 1 }),
      h2: current.isActive("heading", { level: 2 }),
      h3: current.isActive("heading", { level: 3 }),
      ul: current.isActive("bulletList"),
      ol: current.isActive("orderedList"),
      task: current.isActive("taskList"),
      quote: current.isActive("blockquote"),
      codeBlock: current.isActive("codeBlock"),
      link: current.isActive("link"),
    }),
  });
  const chain = () => editor.chain().focus();

  function openLink() {
    setHref((editor.getAttributes("link").href as string | undefined) || "");
    setLinkOpen(true);
  }

  function applyLink() {
    const value = href.trim();
    if (!value) chain().extendMarkRange("link").unsetLink().run();
    else {
      const url = /^(https?:|mailto:|tel:|\/)/i.test(value) ? value : `https://${value}`;
      // Sem texto selecionado, o link entra com o nome curto.
      if (editor.state.selection.empty && !editor.isActive("link")) chain().insertContent([linkNode(url), { type: "text", text: " " }]).run();
      else chain().extendMarkRange("link").setLink({ href: url }).run();
    }
    setLinkOpen(false);
  }

  const linkForm = linkOpen ? (
    <form
      className="flex w-full items-center gap-2 px-1 pb-1 pt-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        applyLink();
      }}
    >
      <input
        className="input-search !py-1.5"
        autoFocus
        value={href}
        placeholder="Cole o endereço (vazio remove o link)"
        onChange={(event) => setHref(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setLinkOpen(false);
        }}
      />
      <button type="submit" className="btn-secondary shrink-0 !py-1.5">
        Aplicar
      </button>
    </form>
  ) : null;

  if (simple) {
    const styles: { label: string; active: boolean; className: string; run: () => void }[] = [
      { label: "Título", active: state.h1 || state.h2, className: "text-[17px] font-semibold", run: () => chain().setHeading({ level: 2 }).run() },
      { label: "Subtítulo", active: state.h3, className: "text-[15px] font-semibold", run: () => chain().setHeading({ level: 3 }).run() },
      { label: "Texto", active: !state.h1 && !state.h2 && !state.h3, className: "text-[14px]", run: () => chain().setParagraph().run() },
    ];
    return (
      <div className="sticky top-0 z-10 mb-4 flex flex-wrap items-center gap-0.5 rounded-xl border border-charcoal/[0.07] bg-surface px-1.5 py-1" role="toolbar" aria-label="Formatação">
        <button
          type="button"
          className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-[13px] font-medium text-charcoal/75 transition hover:bg-beige hover:text-charcoal"
          aria-haspopup="menu"
          aria-expanded={Boolean(styleAnchor)}
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => setStyleAnchor(event.currentTarget)}
        >
          {styles.find((item) => item.active)?.label} <LuChevronDown className="h-3.5 w-3.5" />
        </button>
        <Menu anchorEl={styleAnchor} open={Boolean(styleAnchor)} onClose={() => setStyleAnchor(null)} disableRestoreFocus>
          {styles.map((item) => (
            <MenuItem
              key={item.label}
              selected={item.active}
              className={`!${item.className.split(" ").join(" !")}`}
              onClick={() => {
                setStyleAnchor(null);
                item.run();
              }}
            >
              {item.label}
            </MenuItem>
          ))}
        </Menu>
        <span className="mx-1 h-5 w-px bg-charcoal/10" />
        <ToolButton label="Negrito (⌘/Ctrl+B)" active={state.bold} onClick={() => chain().toggleBold().run()}>
          <LuBold />
        </ToolButton>
        <ToolButton label="Itálico (⌘/Ctrl+I)" active={state.italic} onClick={() => chain().toggleItalic().run()}>
          <LuItalic />
        </ToolButton>
        <ToolButton label="Sublinhado (⌘/Ctrl+U)" active={state.underline} onClick={() => chain().toggleUnderline().run()}>
          <LuUnderline />
        </ToolButton>
        <ToolButton label="Riscado" active={state.strike} onClick={() => chain().toggleStrike().run()}>
          <LuStrikethrough />
        </ToolButton>
        <span className="mx-1 h-5 w-px bg-charcoal/10" />
        <ToolButton label="Lista com marcadores" active={state.ul} onClick={() => chain().toggleBulletList().run()}>
          <LuList />
        </ToolButton>
        <ToolButton label="Lista numerada" active={state.ol} onClick={() => chain().toggleOrderedList().run()}>
          <LuListOrdered />
        </ToolButton>
        <ToolButton label="Tarefas" active={state.task} onClick={() => chain().toggleTaskList().run()}>
          <LuListChecks />
        </ToolButton>
        <span className="mx-1 h-5 w-px bg-charcoal/10" />
        <ToolButton label="Link" active={state.link || linkOpen} onClick={() => (linkOpen ? setLinkOpen(false) : openLink())}>
          <LuLink />
        </ToolButton>
        <ToolButton
          label="Mencionar nota ou quadro"
          onClick={() => {
            const { $from } = editor.state.selection;
            const before = $from.parent.textBetween(0, $from.parentOffset, undefined, " ");
            chain().insertContent(before && !/\s$/.test(before) ? " @" : "@").run();
          }}
        >
          <LuAtSign />
        </ToolButton>
        {linkForm}
      </div>
    );
  }

  return (
    <div className="sticky top-0 z-10 -mx-2 mb-3 flex flex-wrap items-center gap-0.5 rounded-xl border border-charcoal/[0.06] bg-surface px-1.5 py-1">
      <ToolButton label="Título 1" active={state.h1} onClick={() => chain().toggleHeading({ level: 1 }).run()}>
        <LuHeading1 />
      </ToolButton>
      <ToolButton label="Título 2" active={state.h2} onClick={() => chain().toggleHeading({ level: 2 }).run()}>
        <LuHeading2 />
      </ToolButton>
      <ToolButton label="Título 3" active={state.h3} onClick={() => chain().toggleHeading({ level: 3 }).run()}>
        <LuHeading3 />
      </ToolButton>
      <span className="mx-1 h-5 w-px bg-charcoal/10" />
      <ToolButton label="Negrito (Ctrl+B)" active={state.bold} onClick={() => chain().toggleBold().run()}>
        <LuBold />
      </ToolButton>
      <ToolButton label="Itálico (Ctrl+I)" active={state.italic} onClick={() => chain().toggleItalic().run()}>
        <LuItalic />
      </ToolButton>
      <ToolButton label="Riscado" active={state.strike} onClick={() => chain().toggleStrike().run()}>
        <LuStrikethrough />
      </ToolButton>
      <ToolButton label="Código" active={state.code} onClick={() => chain().toggleCode().run()}>
        <LuCode />
      </ToolButton>
      <ToolButton label="Link" active={state.link || linkOpen} onClick={() => (linkOpen ? setLinkOpen(false) : openLink())}>
        <LuLink />
      </ToolButton>
      <span className="mx-1 h-5 w-px bg-charcoal/10" />
      <ToolButton label="Lista" active={state.ul} onClick={() => chain().toggleBulletList().run()}>
        <LuList />
      </ToolButton>
      <ToolButton label="Lista numerada" active={state.ol} onClick={() => chain().toggleOrderedList().run()}>
        <LuListOrdered />
      </ToolButton>
      <ToolButton label="Checklist" active={state.task} onClick={() => chain().toggleTaskList().run()}>
        <LuListChecks />
      </ToolButton>
      <ToolButton label="Citação" active={state.quote} onClick={() => chain().toggleBlockquote().run()}>
        <LuTextQuote />
      </ToolButton>
      <ToolButton label="Bloco de código" active={state.codeBlock} onClick={() => chain().toggleCodeBlock().run()}>
        <LuSquareCode />
      </ToolButton>
      <ToolButton label="Divisória" onClick={() => chain().setHorizontalRule().run()}>
        <LuMinus />
      </ToolButton>
      {linkForm}
    </div>
  );
}

export default function NoteEditor({ content, editable, onChange, onBlur, toolbar = "full", placeholder }: NoteEditorProps) {
  const router = useRouter();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [refs, setRefs] = useState(() => refsIn(content));
  const nameOf = useMentionNames(refs);
  const openRef = useRef<(href: string) => void>(() => undefined);
  openRef.current = (href) => void router.push(href);
  const goneRef = useRef(isGone);
  const [slash, setSlash] = useState<SlashState | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [mention, setMention] = useState<SlashState | null>(null);
  const [mentionItems, setMentionItems] = useState<Mentionable[]>([]);
  const [mentionIndex, setMentionIndex] = useState(0);
  const mentionRequest = useRef(0);
  const mentionDismissedRef = useRef<number | null>(null);
  /** Posição do "/" que foi dispensado com Esc (não reabre até digitar outro). */
  const dismissedRef = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onBlurRef = useRef(onBlur);
  onBlurRef.current = onBlur;

  const items = useMemo(() => {
    if (!slash) return [];
    const query = normalize(slash.query);
    return BLOCKS.filter((block) => !query || normalize(`${block.label} ${block.terms}`).includes(query));
  }, [slash]);

  useEffect(() => {
    if (!mention) {
      setMentionItems([]);
      return;
    }
    const id = ++mentionRequest.current;
    void searchMentionables(mention.query, EDITOR_MENTIONS, 10).then((list) => {
      if (id !== mentionRequest.current) return;
      setMentionItems(list);
      setMentionIndex(0);
    });
  }, [mention?.query]); // eslint-disable-line react-hooks/exhaustive-deps

  // O teclado do editor consulta o menu por ref (os handlers são criados uma vez só).
  const menuRef = useRef({ slash, items, activeIndex, mention, mentionItems, mentionIndex });
  menuRef.current = { slash, items, activeIndex, mention, mentionItems, mentionIndex };

  function refreshMention(editor: Editor) {
    const next = findMention(editor, wrapperRef.current);
    if (next && mentionDismissedRef.current === next.from) return setMention(null);
    if (!next) mentionDismissedRef.current = null;
    setMention(next);
  }

  function insertMention(editor: Editor, item: Mentionable) {
    const current = menuRef.current.mention;
    if (!current) return;
    editor
      .chain()
      .focus()
      .deleteRange({ from: current.from, to: current.to })
      .insertContent([
        { type: "text", text: `@${item.label}`, marks: [{ type: "link", attrs: { href: item.href } }] },
        { type: "text", text: " " },
      ])
      .unsetMark("link")
      .run();
    setMention(null);
  }

  function refreshSlash(editor: Editor) {
    const next = findSlash(editor, wrapperRef.current);
    if (next && dismissedRef.current === next.from) return setSlash(null);
    if (!next) dismissedRef.current = null;
    const current = menuRef.current.slash;
    if (next && (!current || current.query !== next.query)) setActiveIndex(0);
    setSlash(next);
  }

  function insertBlock(editor: Editor, block: Block) {
    const current = menuRef.current.slash;
    if (!current) return;
    editor.chain().focus().deleteRange({ from: current.from, to: current.to }).run();
    block.run(editor);
    editor.commands.focus();
    setSlash(null);
  }

  const editor = useEditor({
    immediatelyRender: false,
    editable,
    content,
    contentType: "markdown",
    extensions: [
      StarterKit.configure({
        // O link automático é nosso: troca o endereço por um nome curto.
        link: { openOnClick: false, autolink: false, linkOnPaste: false, defaultProtocol: "https" },
      }),
      MentionNames,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: placeholder || 'Escreva livremente... digite "/" para inserir títulos, listas, checklist e mais.' }),
      Markdown.configure({ markedOptions: { gfm: true, breaks: true } }),
    ],
    editorProps: {
      attributes: { class: "focus:outline-none" },
      handleClick: (_view, _pos, event) => {
        const href = (event.target as HTMLElement).closest("a")?.getAttribute("href") || "";
        if (event.button !== 0 || !href) return false;
        if (href.startsWith("/") && !href.startsWith("//")) {
          const ref = refOfHref(href);
          if (!ref || !goneRef.current(ref.id)) openRef.current(href);
          return true;
        }
        if (/^(https?:|mailto:)/i.test(href)) window.open(href, "_blank", "noopener,noreferrer");
        return true;
      },
      handlePaste: (_view, event) => {
        const current = editorRef.current;
        const data = event.clipboardData;
        // Trecho copiado daqui mesmo mantém menções e listas; no bloco de código, o padrão já é texto puro.
        if (!current || !data || data.getData("text/html").includes("data-pm-slice") || current.isActive("codeBlock")) return false;
        const text = data.getData("text/plain");
        if (!text) return true;
        if (isUrl(text) && !current.state.selection.empty) current.chain().focus().setLink({ href: /^https?:/i.test(text.trim()) ? text.trim() : `https://${text.trim()}` }).run();
        else current.chain().focus().insertContent(pastedContent(text)).run();
        return true;
      },
      handleTextInput: (view, from, _to, text) => (text === " " ? shortenLink(view, from, " ") : false),
      handleKeyDown: (view, event) => {
        const { mention: mentionOpen, mentionItems: people, mentionIndex: personIndex } = menuRef.current;
        if (mentionOpen && people.length) {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            const delta = event.key === "ArrowDown" ? 1 : -1;
            setMentionIndex((personIndex + delta + people.length) % people.length);
            return true;
          }
          if (event.key === "Enter" || event.key === "Tab") {
            if (editorRef.current) insertMention(editorRef.current, people[personIndex] || people[0]);
            return true;
          }
          if (event.key === "Escape") {
            mentionDismissedRef.current = mentionOpen.from;
            setMention(null);
            return true;
          }
        }
        const { slash: open, items: list, activeIndex: index } = menuRef.current;
        if (event.key === "Enter" && !(open && list.length)) shortenLink(view, view.state.selection.from, "");
        if (!open || !list.length) return false;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          const delta = event.key === "ArrowDown" ? 1 : -1;
          setActiveIndex((index + delta + list.length) % list.length);
          return true;
        }
        if (event.key === "Enter" || event.key === "Tab") {
          if (editorRef.current) insertBlock(editorRef.current, list[index] || list[0]);
          return true;
        }
        if (event.key === "Escape") {
          dismissedRef.current = open.from;
          setSlash(null);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: current }) => {
      const markdown = current.getMarkdown();
      onChangeRef.current(markdown);
      setRefs((known) => {
        const next = refsIn(markdown);
        return next.map((ref) => ref.id).join() === known.map((ref) => ref.id).join() ? known : next;
      });
      refreshSlash(current);
      refreshMention(current);
    },
    onSelectionUpdate: ({ editor: current }) => {
      refreshSlash(current);
      refreshMention(current);
    },
    onBlur: () => {
      // Dá tempo de clicar numa opção do menu antes de fechar.
      window.setTimeout(() => {
        setSlash(null);
        setMention(null);
      }, 150);
      onBlurRef.current?.();
    },
  });
  const editorRef = useRef<Editor | null>(null);
  editorRef.current = editor;

  // Nomes atuais das notas e dos quadros mencionados (só na tela: o texto salvo não muda).
  const names = refs.map((ref) => `${ref.id}:${nameOf(ref.id)}:${isGone(ref.id) ? "x" : ""}`).join("|");
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const labels = Object.fromEntries(refs.map((ref) => [ref.id, { name: nameOf(ref.id), gone: isGone(ref.id) }]));
    editor.view.dispatch(editor.state.tr.setMeta(mentionNamesKey, labels).setMeta("addToHistory", false));
  }, [editor, names]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (editor && editor.isEditable !== editable) editor.setEditable(editable);
  }, [editor, editable]);

  if (!editor) return <div className="skeleton min-h-[420px] flex-1" />;

  return (
    <div ref={wrapperRef} className="relative flex flex-1 flex-col">
      {editable ? <Toolbar editor={editor} simple={toolbar === "simple"} /> : null}
      <EditorContent editor={editor} className={`${styles.content} flex-1`} />
      {slash && items.length ? (
        <div
          role="listbox"
          aria-label="Inserir bloco"
          className="absolute z-20 max-h-72 w-64 overflow-y-auto rounded-xl border border-charcoal/10 bg-surface p-1 shadow-soft"
          style={{ top: slash.top, left: slash.left }}
        >
          {items.map((block, index) => (
            <button
              key={block.key}
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => insertBlock(editor, block)}
              className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left ${index === activeIndex ? "bg-beige" : ""}`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-charcoal/10 text-charcoal/70">{block.icon}</span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-charcoal">{block.label}</span>
                <span className="block truncate text-xs text-charcoal/45">{block.hint}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
      {mention && mentionItems.length ? (
        <div
          role="listbox"
          aria-label="Mencionar"
          className="absolute z-20 max-h-72 w-72 overflow-y-auto rounded-xl border border-charcoal/10 bg-surface p-1 shadow-soft"
          style={{ top: mention.top, left: mention.left }}
        >
          <p className="px-2.5 pb-1 pt-1.5 text-[11.5px] text-charcoal/45">Buscar nota, quadro, pessoa ou cliente</p>
          {mentionItems.map((item, index) => (
            <button
              key={item.href}
              type="button"
              role="option"
              aria-selected={index === mentionIndex}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setMentionIndex(index)}
              onClick={() => insertMention(editor, item)}
              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] ${index === mentionIndex ? "bg-beige" : ""}`}
            >
              <span className="min-w-0 flex-1 truncate font-medium text-charcoal">{item.label}</span>
              <span className="shrink-0 text-[11.5px] text-charcoal/45">{MENTION_KIND_LABEL[item.kind]}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
