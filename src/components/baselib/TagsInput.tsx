import { useId, useState } from "react";
import CloseRounded from "@mui/icons-material/CloseRounded";

interface TagsInputProps {
  value: string[];
  onChange: (value: string[]) => void;
  /** Etiquetas já usadas em outros registros (sugestões). */
  suggestions?: string[];
}

const key = (tag: string) =>
  tag
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Etiquetas livres: digite e tecle Enter (ou vírgula); clique no × para tirar. */
export default function TagsInput({ value, onChange, suggestions = [] }: TagsInputProps) {
  const [draft, setDraft] = useState("");
  const listId = useId();

  function add(raw: string) {
    const tag = raw.trim().replace(/^#+/, "").replace(/\s+/g, " ").slice(0, 40);
    setDraft("");
    if (!tag || value.some((item) => key(item) === key(tag))) return;
    onChange([...value, tag]);
  }

  const available = suggestions.filter((tag) => !value.some((item) => key(item) === key(tag)));

  return (
    <div>
      {value.length ? (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {value.map((tag) => (
            <span key={tag} className="chip inline-flex items-center gap-1 bg-tan/10 text-tan">
              #{tag}
              <button type="button" aria-label={`Remover ${tag}`} className="-mr-1 rounded-full hover:text-charcoal" onClick={() => onChange(value.filter((item) => item !== tag))}>
                <CloseRounded sx={{ fontSize: 14 }} />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <input
        className="input-search"
        value={draft}
        list={listId}
        placeholder="Ex.: luz natural, depoimento, drone (Enter para adicionar)"
        onChange={(event) => {
          const next = event.target.value;
          if (next.endsWith(",")) add(next.slice(0, -1));
          else setDraft(next);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            add(draft);
          } else if (event.key === "Backspace" && !draft && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => add(draft)}
      />
      <datalist id={listId}>
        {available.slice(0, 50).map((tag) => (
          <option key={tag} value={tag} />
        ))}
      </datalist>
    </div>
  );
}
