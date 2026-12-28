import { useState } from "react";
import Link from "next/link";
import { HiOutlineArrowRight, HiOutlineCheckCircle } from "react-icons/hi2";
import { ACTION_LABELS, type AssistantAction } from "@/lib/assistantActions";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";

/** Registro que o Claude quer criar: a pessoa confere, confirma ou descarta. */
export default function ActionCard({ action, onChange }: { action: AssistantAction; onChange: (next: AssistantAction) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      onChange(await resources.assistant.confirm(action));
    } catch (err) {
      setError(apiError(err, "Não foi possível criar. Tente de novo."));
    } finally {
      setBusy(false);
    }
  }

  if (action.status === "dismissed") {
    return (
      <p className="text-xs text-charcoal/50">
        {ACTION_LABELS[action.kind]} “{action.title}” não foi criado(a).
      </p>
    );
  }
  const created = action.status === "created";
  return (
    <section className="rounded-xl border border-charcoal/10 bg-surface p-3.5" aria-label={`${ACTION_LABELS[action.kind]}: ${action.title}`}>
      <p className={`flex items-center gap-1.5 text-xs font-semibold ${created ? "text-sage" : "text-tan"}`}>
        {created ? <HiOutlineCheckCircle className="h-4 w-4" /> : null}
        {ACTION_LABELS[action.kind]} · {created ? "criado no sistema" : "confira antes de criar"}
      </p>
      <p className="mt-1 break-words text-sm font-semibold text-charcoal">{action.title}</p>
      <dl className="mt-2 grid max-h-72 gap-1.5 overflow-y-auto text-sm">
        {action.lines.map((item, index) => (
          <div key={index} className="grid gap-x-3 sm:grid-cols-[120px_minmax(0,1fr)]">
            <dt className="text-charcoal/50">{item.label}</dt>
            <dd className="whitespace-pre-wrap break-words text-charcoal">{item.value}</dd>
          </div>
        ))}
      </dl>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-burgundy">
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {created ? (
          action.link ? (
            <Link href={action.link} className="btn-secondary !py-1.5">
              Abrir <HiOutlineArrowRight className="h-4 w-4" />
            </Link>
          ) : null
        ) : (
          <>
            <button type="button" className="btn-primary !py-1.5" disabled={busy} onClick={() => void confirm()}>
              {busy ? "Criando..." : "Criar"}
            </button>
            <button type="button" className="btn-secondary !py-1.5" disabled={busy} onClick={() => onChange({ ...action, status: "dismissed" })}>
              Descartar
            </button>
          </>
        )}
      </div>
    </section>
  );
}
