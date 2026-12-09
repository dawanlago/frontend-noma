import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type TextareaHTMLAttributes } from "react";
import { MENTION_KIND_LABEL, searchMentionables, type MentionKind, type Mentionable } from "@/lib/mentionables";

/*
 * Campo de texto com menções: digitar "@" (ou "#") sugere pessoas, contatos, empresas, projetos e
 * negociações. A escolha entra no texto como "@Nome" e fica em `picked`; ao enviar, use
 * withMentionLinks(texto, picked) para gravar os links (o servidor indexa e avisa quem foi mencionado).
 */

interface Props extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange" | "onSubmit"> {
  value: string;
  onChange: (value: string) => void;
  picked: Mentionable[];
  onPick: (picked: Mentionable[]) => void;
  kinds?: MentionKind[];
  /** Enter envia (Shift+Enter quebra linha), como num chat. Sem isso, Ctrl/⌘+Enter envia. */
  enterToSubmit?: boolean;
  onSubmit?: () => void;
  /** Abre a lista para cima (compositor no rodapé). */
  dropUp?: boolean;
}

interface Trigger {
  start: number;
  query: string;
}

/** "@termo" logo antes do cursor (no começo ou depois de espaço/quebra). */
function findTrigger(text: string, caret: number): Trigger | null {
  const before = text.slice(0, caret);
  const match = /(?:^|[\s(])[@#]([\p{L}\d][\p{L}\d .'-]{0,30})?$/u.exec(before);
  if (!match) return null;
  const query = match[1] || "";
  // "@Ana Paula " com dois espaços ou terminando em espaço longo: fecha.
  if (/\s{2,}$/.test(query)) return null;
  return { start: caret - query.length - 1, query };
}

const MentionTextarea = forwardRef<HTMLTextAreaElement, Props>(function MentionTextarea(
  { value, onChange, picked, onPick, kinds, enterToSubmit, onSubmit, dropUp, className = "", ...rest },
  forwardedRef,
) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(forwardedRef, () => ref.current as HTMLTextAreaElement);
  const [trigger, setTrigger] = useState<Trigger | null>(null);
  const [options, setOptions] = useState<Mentionable[]>([]);
  const [active, setActive] = useState(0);
  const request = useRef(0);

  useEffect(() => {
    if (!trigger) {
      setOptions([]);
      return;
    }
    const id = ++request.current;
    void searchMentionables(trigger.query, kinds).then((list) => {
      if (id !== request.current) return;
      setOptions(list);
      setActive(0);
    });
  }, [trigger?.query, kinds]); // eslint-disable-line react-hooks/exhaustive-deps

  function refresh(text: string, caret: number) {
    setTrigger(findTrigger(text, caret));
  }

  function choose(option: Mentionable) {
    const el = ref.current;
    if (!el || !trigger) return;
    // Fim do "@termo" (não o cursor: com digitação rápida ele pode estar desatualizado).
    const end = trigger.start + 1 + trigger.query.length;
    const token = `@${option.label} `;
    const next = value.slice(0, trigger.start) + token + value.slice(end);
    onChange(next);
    onPick([...picked.filter((item) => item.href !== option.href), option]);
    setTrigger(null);
    const position = trigger.start + token.length;
    window.requestAnimationFrame(() => {
      el.focus();
      if (el.value === next) el.setSelectionRange(position, position);
    });
  }

  const open = Boolean(trigger) && options.length > 0;

  return (
    <div className="relative">
      <textarea
        {...rest}
        ref={ref}
        value={value}
        className={className}
        aria-autocomplete="list"
        onChange={(event) => {
          onChange(event.target.value);
          refresh(event.target.value, event.target.selectionStart ?? event.target.value.length);
        }}
        onClick={(event) => refresh(value, event.currentTarget.selectionStart ?? value.length)}
        onBlur={(event) => {
          window.setTimeout(() => setTrigger(null), 150);
          rest.onBlur?.(event);
        }}
        onKeyDown={(event) => {
          if (open) {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const delta = event.key === "ArrowDown" ? 1 : -1;
              setActive((current) => (current + delta + options.length) % options.length);
              return;
            }
            if (event.key === "Enter" || event.key === "Tab") {
              event.preventDefault();
              choose(options[active] || options[0]);
              return;
            }
            if (event.key === "Escape") {
              event.preventDefault();
              setTrigger(null);
              return;
            }
          }
          if (event.key === "Enter" && onSubmit) {
            const submit = enterToSubmit ? !event.shiftKey && !event.nativeEvent.isComposing : event.metaKey || event.ctrlKey;
            if (submit) {
              event.preventDefault();
              onSubmit();
              return;
            }
          }
          rest.onKeyDown?.(event);
        }}
      />
      {open ? (
        <div
          role="listbox"
          aria-label="Mencionar"
          className={`absolute left-0 right-0 z-30 max-h-64 overflow-y-auto rounded-xl border border-charcoal/10 bg-surface p-1 shadow-soft ${dropUp ? "bottom-full mb-1" : "top-full mt-1"}`}
        >
          {options.map((option, index) => (
            <button
              key={option.href}
              type="button"
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(index)}
              onClick={() => choose(option)}
              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] ${index === active ? "bg-charcoal/[0.06]" : ""}`}
            >
              <span className="w-[74px] shrink-0 text-[10.5px] font-semibold uppercase tracking-wide text-charcoal/40">{MENTION_KIND_LABEL[option.kind]}</span>
              <span className="min-w-0 flex-1 truncate text-charcoal">{option.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
});

export default MentionTextarea;
