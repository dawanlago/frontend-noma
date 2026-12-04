import { useCallback, useEffect, useState } from "react";
import { HiOutlineTrash } from "react-icons/hi2";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import { projectUpdatesApi, updateStamp, type ProjectUpdate } from "@/lib/projectUpdates";

interface DailyUpdatesProps {
  projectId: string;
  /** Com demanda: publica e lista só as atualizações dela. */
  taskId?: string;
  /** Quantas mostrar (o resto fica em "Ver mais"). */
  limit?: number;
  className?: string;
}

/** Atualização do dia: o que foi feito, travas e próximos passos (por projeto ou demanda). */
export default function DailyUpdates({ projectId, taskId, limit = 5, className = "" }: DailyUpdatesProps) {
  const { user, isAdmin } = useAuth();
  const [items, setItems] = useState<ProjectUpdate[] | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    if (!projectId) return;
    try {
      setItems(await projectUpdatesApi.list(projectId, taskId));
    } catch (err) {
      setItems([]);
      setError(apiError(err, "Não foi possível carregar as atualizações."));
    }
  }, [projectId, taskId]);

  useEffect(() => {
    setItems(null);
    setShowAll(false);
    setError("");
    void load();
  }, [load]);

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      const saved = await projectUpdatesApi.create(projectId, { text: text.trim(), ...(taskId ? { taskId } : {}) });
      setItems((current) => [saved, ...(current || [])]);
      setText("");
    } catch (err) {
      setError(apiError(err, "Não foi possível publicar a atualização."));
    } finally {
      setSending(false);
    }
  }

  async function remove(item: ProjectUpdate) {
    setError("");
    try {
      await projectUpdatesApi.remove(projectId, item._id);
      setItems((current) => (current || []).filter((entry) => entry._id !== item._id));
    } catch (err) {
      setError(apiError(err, "Não foi possível remover a atualização."));
    }
  }

  const visible = showAll ? items || [] : (items || []).slice(0, limit);

  return (
    <div className={className}>
      <form onSubmit={publish}>
        <textarea
          className="input-search min-h-[72px] resize-y"
          placeholder="O que foi feito hoje, travas e próximos passos"
          aria-label="Atualização do dia"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <div className="mt-2 flex justify-end">
          <button type="submit" className="btn-secondary !rounded-full" disabled={!text.trim() || sending}>
            {sending ? "Publicando…" : "Publicar atualização"}
          </button>
        </div>
      </form>

      {error ? <p className="mt-2 text-xs text-burgundy">{error}</p> : null}

      {items === null ? (
        <div className="skeleton mt-3 h-16" />
      ) : items.length ? (
        <ul className="mt-3 space-y-2">
          {visible.map((item) => (
            <li key={item._id} className="group rounded-xl border border-tan/15 bg-tan/[0.07] px-3 py-2.5">
              <div className="flex items-center gap-2">
                <p className="min-w-0 flex-1 truncate text-[11px] text-charcoal/50">
                  {updateStamp(item.createdAt)} · <span className="font-semibold text-charcoal/70">{item.userName || "Alguém"}</span>
                </p>
                {item.userId === user?._id || isAdmin ? (
                  <button
                    type="button"
                    className="btn-ghost !h-6 !w-6 opacity-0 transition hover:!text-burgundy focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                    aria-label="Remover atualização"
                    onClick={() => void remove(item)}
                  >
                    <HiOutlineTrash className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
              <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-charcoal">{item.text}</p>
            </li>
          ))}
          {items.length > limit ? (
            <li>
              <button type="button" className="text-xs font-semibold text-tan hover:underline" onClick={() => setShowAll((value) => !value)}>
                {showAll ? "Ver menos" : `Ver mais (${items.length - limit})`}
              </button>
            </li>
          ) : null}
        </ul>
      ) : (
        <p className="mt-3 text-xs text-charcoal/45">Nenhuma atualização ainda.</p>
      )}
    </div>
  );
}
