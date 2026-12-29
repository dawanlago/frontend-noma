import { useState } from "react";
import { HiXMark } from "react-icons/hi2";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Lista de e-mails que recebem um relatório. */
export default function RecipientsField({ value, onChange }: { value: string[]; onChange: (value: string[]) => void }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");

  function add() {
    const next = email.trim().toLowerCase();
    if (!next) return;
    if (!EMAIL_RE.test(next)) return setError("E-mail inválido.");
    if (!value.includes(next)) onChange([...value, next]);
    setEmail("");
    setError("");
  }

  return (
    <div>
      {value.length ? (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {value.map((item) => (
            <span key={item} className="inline-flex items-center gap-1 rounded-full bg-tan/10 py-0.5 pl-2.5 pr-1 text-xs font-medium text-tan">
              {item}
              <button type="button" aria-label={`Remover ${item}`} className="rounded-full p-0.5 hover:bg-tan/20" onClick={() => onChange(value.filter((other) => other !== item))}>
                <HiXMark className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <div className="flex gap-2">
        <input
          className="input-search"
          type="email"
          aria-label="Adicionar e-mail"
          value={email}
          placeholder="nome@empresa.com"
          onChange={(e) => setEmail(e.target.value)}
          // Digitou e foi direto em Salvar: o e-mail entra na lista mesmo assim.
          onBlur={add}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="btn-secondary shrink-0" onClick={add}>
          Adicionar
        </button>
      </div>
      {error ? <p className="mt-1 text-xs text-burgundy">{error}</p> : null}
    </div>
  );
}
