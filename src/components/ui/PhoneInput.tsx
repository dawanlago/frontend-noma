import { useEffect, useRef, useState, type InputHTMLAttributes, type Ref } from "react";
import { BRAZIL, OTHER, PHONE_COUNTRIES, joinPhone, splitPhone } from "@/lib/phone";

interface PhoneInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> {
  value: string;
  onChange: (value: string) => void;
  inputRef?: Ref<HTMLInputElement>;
}

/**
 * Telefone com o país (DDI) ao lado. Brasil é o padrão e mantém a máscara de sempre; os outros são
 * guardados com "+DDI". Colar "+351 912…" escolhe o país sozinho.
 */
export default function PhoneInput({ value, onChange, inputRef, className = "input-search", placeholder, disabled, ...rest }: PhoneInputProps) {
  const [country, setCountry] = useState(() => splitPhone(value).country);
  const emitted = useRef(value);

  // Valor trocado de fora (outro contato, formulário carregado): reconhece o país de novo.
  useEffect(() => {
    if (value === emitted.current) return;
    emitted.current = value;
    setCountry(splitPhone(value).country);
  }, [value]);

  const code = PHONE_COUNTRIES.find((item) => item.id === country)?.code || "";
  const number = country === BRAZIL ? (value.startsWith("+") ? splitPhone(value).number : value) : country === OTHER ? value : value.replace(`+${code}`, "").trim();

  function emit(next: string) {
    emitted.current = next;
    onChange(next);
  }

  function type(text: string) {
    // "+" digitado ou colado num país já escolhido: o DDI vem junto do número.
    if (text.trim().startsWith("+") && country !== OTHER) {
      const parsed = splitPhone(text);
      setCountry(parsed.country);
      emit(parsed.number.replace(/\D/g, "") ? joinPhone(parsed.country, parsed.number) : "");
      return;
    }
    emit(joinPhone(country, text));
  }

  function pick(next: string) {
    const digits = country === OTHER ? "" : number;
    setCountry(next);
    emit(digits ? joinPhone(next, digits) : "");
  }

  // O campo vem antes do país na página para o rótulo (<label>) focar o número.
  return (
    <span className="flex items-stretch gap-2">
      <input {...rest} ref={inputRef} type="tel" inputMode="tel" disabled={disabled} className={`${className} order-2 min-w-0 flex-1`} value={number} placeholder={country === BRAZIL ? placeholder || "(00) 00000-0000" : country === OTHER ? "+DDI e número" : "Número com código de área"} onChange={(event) => type(event.target.value)} />
      <span className={`relative order-1 min-w-[72px] shrink-0 ${disabled ? "opacity-60" : ""}`}>
        <span className={`${className} pointer-events-none flex h-full items-center gap-1.5 whitespace-nowrap !px-2.5`} aria-hidden>
          {country === OTHER ? "Outro" : `+${code}`}
          <span className="ml-auto text-[9px] opacity-60">▼</span>
        </span>
        <select
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          aria-label="País do telefone (DDI)"
          title="País do telefone (DDI)"
          value={country}
          disabled={disabled}
          onChange={(event) => pick(event.target.value)}
        >
          {PHONE_COUNTRIES.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} (+{item.code})
            </option>
          ))}
          <option value={OTHER}>Outro país</option>
        </select>
      </span>
    </span>
  );
}
