import type { ReactNode } from "react";
import { alertDialog } from "@/components/ui/DialogHost";
import { showToast } from "@/components/ui/Toast";
import { apiError } from "@/lib/errors";
import type { AreaDetail } from "@/lib/clientArea";

export async function copyText(text: string, message = "Link copiado") {
  try {
    await navigator.clipboard.writeText(text);
    showToast({ message });
  } catch {
    void alertDialog({ title: "Copie o link", message: text });
  }
}

export interface SectionProps {
  areaId: string;
  detail: AreaDetail;
  reload: () => Promise<void>;
}

/** Roda a chamada, mostra o erro e recarrega a área. */
export async function attempt(action: () => Promise<unknown>, reload: () => Promise<void>, success?: string) {
  try {
    await action();
    if (success) showToast({ message: success });
    await reload();
    return true;
  } catch (err) {
    void alertDialog({ title: "Não foi possível salvar", message: apiError(err, "Tente de novo em instantes.") });
    return false;
  }
}

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label-caps">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

/** Lista de checkboxes (vídeos/roteiros ligados a uma gravação). */
export function CheckList({ items, value, onChange, empty }: { items: { id: string; label: string; sublabel?: string }[]; value: string[]; onChange: (next: string[]) => void; empty: string }) {
  if (!items.length) return <p className="text-xs text-charcoal/55">{empty}</p>;
  return (
    <ul className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-charcoal/[0.1] p-2">
      {items.map((item) => {
        const checked = value.includes(item.id);
        return (
          <li key={item.id}>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-sm text-charcoal hover:bg-charcoal/[0.05]">
              <input type="checkbox" checked={checked} onChange={() => onChange(checked ? value.filter((id) => id !== item.id) : [...value, item.id])} />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.sublabel ? <span className="truncate text-xs text-charcoal/50">{item.sublabel}</span> : null}
            </label>
          </li>
        );
      })}
    </ul>
  );
}
