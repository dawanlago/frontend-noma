import { useEffect, useRef, useState } from "react";

interface InlineTitleProps {
  value: string;
  /** Salva o novo nome (rejeita = volta ao nome anterior). */
  onSave: (title: string) => Promise<unknown>;
  className?: string;
  inputClassName?: string;
  /** Chamado ao entrar no modo de edição (ex.: selecionar a demanda). */
  onStart?: () => void;
  label?: string;
  maxLength?: number;
}

/**
 * Nome editável no lugar: clique no nome → campo; Enter (ou sair do campo) salva, Esc cancela.
 * Os eventos não sobem para o cartão (clique/duplo clique/arrastar do cartão continuam iguais).
 */
export default function InlineTitle({ value, onSave, className = "", inputClassName = "", onStart, label = "Renomear demanda", maxLength = 200 }: InlineTitleProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [shown, setShown] = useState(value);
  const [error, setError] = useState(false);
  const cancelled = useRef(false);

  useEffect(() => {
    if (!editing) {
      setDraft(value);
      setShown(value);
    }
  }, [value, editing]);

  async function commit() {
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    const next = draft.replace(/\s+/g, " ").trim();
    setEditing(false);
    if (!next || next === value) {
      setDraft(value);
      return;
    }
    setShown(next);
    setError(false);
    try {
      await onSave(next);
    } catch {
      setShown(value);
      setDraft(value);
      setError(true);
    }
  }

  if (editing) {
    return (
      <input
        autoFocus
        aria-label={label}
        maxLength={maxLength}
        value={draft}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setDraft(event.target.value)}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            cancelled.current = true;
            setDraft(value);
            setEditing(false);
          }
        }}
        onBlur={() => void commit()}
        className={`input-search !rounded-lg !px-2 !py-1 ${inputClassName}`}
      />
    );
  }

  return (
    <span
      role="button"
      tabIndex={0}
      title="Clique para renomear"
      aria-label={`${label}: ${shown}`}
      onClick={(event) => {
        event.stopPropagation();
        onStart?.();
        cancelled.current = false;
        setEditing(true);
      }}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === "F2") {
          event.preventDefault();
          event.stopPropagation();
          cancelled.current = false;
          setEditing(true);
        }
      }}
      className={`cursor-text rounded-md decoration-charcoal/30 decoration-dotted underline-offset-2 hover:underline ${error ? "text-burgundy" : ""} ${className}`}
    >
      {shown}
    </span>
  );
}
