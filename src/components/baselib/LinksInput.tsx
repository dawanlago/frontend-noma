import { useRef, useState } from "react";
import AddRounded from "@mui/icons-material/AddRounded";
import AttachFileRounded from "@mui/icons-material/AttachFileRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import type { LinkItem } from "@/lib/baseLibrary";
import { uploadToCloudinary } from "@/lib/upload";

interface LinksInputProps {
  value: LinkItem[];
  onChange: (value: LinkItem[]) => void;
}

/** Lista de links/anexos (nome + endereço), ex.: fatura, manual, pasta no Drive. */
export default function LinksInput({ value, onChange }: LinksInputProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function attach(file?: File) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const asset = await uploadToCloudinary(file, "arquivos", { fileName: file.name });
      onChange([...value, { label: file.name, url: asset.url }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível enviar o arquivo.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const update = (index: number, patch: Partial<LinkItem>) => onChange(value.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  return (
    <div className="space-y-2">
      {value.map((item, index) => (
        <div key={index} className="flex min-w-0 flex-col gap-2 sm:flex-row">
          <input
            className="input-search sm:w-40"
            placeholder="Nome (ex.: Fatura)"
            value={item.label}
            onChange={(event) => update(index, { label: event.target.value })}
          />
          <div className="flex min-w-0 flex-1 gap-2">
            <input
              className="input-search min-w-0 flex-1"
              placeholder="https://"
              value={item.url}
              onChange={(event) => update(index, { url: event.target.value })}
            />
            <button
              type="button"
              className="btn-ghost h-10 w-10 shrink-0 px-0"
              aria-label="Remover link"
              onClick={() => onChange(value.filter((_, i) => i !== index))}
            >
              <CloseRounded sx={{ fontSize: 18 }} />
            </button>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-1">
        <button type="button" className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-sm font-semibold text-tan transition hover:bg-charcoal/[0.05] disabled:opacity-60" onClick={() => onChange([...value, { label: "", url: "" }])}>
          <AddRounded sx={{ fontSize: 18 }} />
          Adicionar link
        </button>
        <button type="button" className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-sm font-semibold text-tan transition hover:bg-charcoal/[0.05] disabled:opacity-60" disabled={busy} onClick={() => fileRef.current?.click()}>
          <AttachFileRounded sx={{ fontSize: 18 }} />
          {busy ? "Enviando..." : "Anexar arquivo"}
        </button>
      </div>
      {error ? <p className="text-xs text-burgundy">{error}</p> : null}
      <input ref={fileRef} type="file" className="hidden" onChange={(event) => void attach(event.target.files?.[0])} />
    </div>
  );
}
