import { forwardRef, useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { HiOutlineXMark } from "react-icons/hi2";

interface DateInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange" | "defaultValue"> {
  /** "date" (AAAA-MM-DD) ou "time" (HH:MM). */
  type?: "date" | "time";
  value: string;
  /** Recebe só valores completos ou "" (campo limpo); nunca um meio-termo enquanto a pessoa digita. */
  onChange: (value: string) => void;
  /** Texto do botão de limpar (leitores de tela e dica). */
  clearLabel?: string;
  /** Esconde o botão de limpar (campo obrigatório). */
  noClear?: boolean;
}

/** Data completa e plausível: evita gravar "0002-12-05" enquanto o ano ainda está sendo digitado. */
function isComplete(type: "date" | "time", value: string) {
  if (type === "time") return /^\d{2}:\d{2}(:\d{2})?$/.test(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  return year >= 1900 && year <= 2999;
}

/**
 * Campo de data/hora nativo que pode ser apagado e redigitado: guarda o rascunho enquanto a pessoa
 * digita (o valor de fora não "volta" no meio da edição), só avisa quando a data fica completa e tem
 * o botão "Limpar data" — no iPhone o seletor nativo não tem como esvaziar o campo.
 */
const DateInput = forwardRef<HTMLInputElement, DateInputProps>(function DateInput(
  { type = "date", value, onChange, clearLabel, noClear, className = "", disabled, onBlur, onFocus, ...rest },
  forwardedRef,
) {
  const [draft, setDraft] = useState(value || "");
  const focused = useRef(false);
  const inner = useRef<HTMLInputElement | null>(null);

  // Valor novo de fora (salvou, trocou de atividade): só substitui o rascunho fora da edição.
  useEffect(() => {
    if (!focused.current) setDraft(value || "");
  }, [value]);

  function setRef(node: HTMLInputElement | null) {
    inner.current = node;
    if (typeof forwardedRef === "function") forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  }

  function clear() {
    setDraft("");
    // O campo nativo pode ter partes digitadas pela metade: zera de verdade.
    if (inner.current) inner.current.value = "";
    if (value) onChange("");
  }

  const label = clearLabel || (type === "time" ? "Limpar hora" : "Limpar data");
  const showClear = !noClear && !disabled && Boolean(draft || value);

  return (
    <div className="relative min-w-0">
      <input
        {...rest}
        ref={setRef}
        type={type}
        disabled={disabled}
        className={`${className} ${showClear ? "!pr-14" : ""}`}
        value={draft}
        onFocus={(event) => {
          focused.current = true;
          onFocus?.(event);
        }}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          if (next === "") {
            // Vazio por estar pela metade (ex.: apagou só o dia) não limpa o valor salvo.
            if (!event.target.validity?.badInput && value) onChange("");
            return;
          }
          if (isComplete(type, next) && next !== value) onChange(next);
        }}
        onBlur={(event) => {
          focused.current = false;
          if (event.target.validity?.badInput) event.target.value = value || "";
          // Saiu com a data pela metade: volta ao último valor válido.
          if (draft !== (value || "") && !(draft === "" && !value) && !isComplete(type, draft)) setDraft(value || "");
          onBlur?.(event);
        }}
      />
      {showClear ? (
        <button
          type="button"
          aria-label={label}
          title={label}
          onClick={clear}
          className="absolute right-8 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-charcoal/45 transition hover:bg-charcoal/[0.08] hover:text-charcoal [@media(hover:none)]:right-2"
        >
          <HiOutlineXMark className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
});

export default DateInput;
