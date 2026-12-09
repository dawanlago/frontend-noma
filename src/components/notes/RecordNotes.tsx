import { useEffect, useState } from "react";
import Link from "next/link";
import { HiOutlineChatBubbleLeftRight } from "react-icons/hi2";
import MentionText from "@/components/notes/MentionText";
import { KindBadge, notePreview } from "@/components/notes/noteUi";
import { useAuth } from "@/contexts/AuthContext";
import { resources } from "@/lib/resources";
import type { CompletionSpace, NoteSpace, RelatedNotes, RelatedRecordType } from "@/types";
import { formatDateTime } from "@/utils/format";

/*
 * "Anotações e atas" na página do contato, empresa, projeto ou negociação: as notas, pareceres e atas
 * (e mensagens das conversas dos espaços) que vinculam ou mencionam o registro com "@" — ou algo ligado
 * a ele (ex.: a negociação/projeto do contato). Só o que a pessoa pode ver. Só aparece para quem usa
 * as Anotações; sem nada, mostra uma dica curta (ou nada, com `hideEmpty`).
 * No projeto, também escolhe o espaço que recebe "✅ fulano concluiu..." das demandas.
 */

const RELATION_LABEL: Record<string, string> = { vinculo: "Vinculada", mencao: "Mencionada", relacionado: "Relacionada" };

interface Props {
  type: RelatedRecordType;
  id: string;
  /** Sem registros: não mostra nada (ex.: dentro de outro cartão). */
  hideEmpty?: boolean;
  /** Visual sem cartão (para entrar numa seção existente). */
  bare?: boolean;
  title?: string;
}

function CompletionSpacePicker({ projectId }: { projectId: string }) {
  const [current, setCurrent] = useState<CompletionSpace | null>(null);
  const [spaces, setSpaces] = useState<NoteSpace[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([resources.notes.completionSpace.get(projectId), resources.notes.spaces.list()])
      .then(([value, list]) => {
        if (!alive) return;
        setCurrent(value);
        setSpaces(list);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [projectId]);

  if (!current) return null;
  const value = current.mode === "off" ? "none" : current.mode === "default" ? "" : current.spaceId;

  return (
    <label className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-charcoal/[0.04] px-3 py-2 text-[12.5px] text-charcoal/65">
      <span className="shrink-0">Avisar conclusões de demandas no espaço</span>
      <select
        className="min-w-0 flex-1 rounded-lg border border-charcoal/10 bg-surface px-2 py-1 text-[12.5px] text-charcoal"
        value={value}
        disabled={saving}
        onChange={(event) => {
          setSaving(true);
          resources.notes.completionSpace
            .set(projectId, event.target.value)
            .then(setCurrent)
            .catch(() => undefined)
            .finally(() => setSaving(false));
        }}
      >
        <option value="">Padrão (Espaço Produção)</option>
        {spaces.map((space) => (
          <option key={space._id} value={space._id}>
            {space.name}
          </option>
        ))}
        <option value="none">Não avisar</option>
      </select>
    </label>
  );
}

export default function RecordNotes({ type, id, hideEmpty, bare, title = "Anotações e atas" }: Props) {
  const { can } = useAuth();
  const allowed = can("anotacoes");
  const [data, setData] = useState<RelatedNotes | null>(null);

  useEffect(() => {
    if (!allowed || !id) return;
    let alive = true;
    resources.notes
      .related(type, id)
      .then((value) => alive && setData(value))
      .catch(() => alive && setData({ notes: [], messages: [] }));
    return () => {
      alive = false;
    };
  }, [allowed, type, id]);

  if (!allowed) return null;
  const notes = data?.notes || [];
  const messages = data?.messages || [];
  const total = notes.length + messages.length;
  if (hideEmpty && data && !total && type !== "project") return null;

  const historyParam = type === "project" ? `projeto=${id}` : type === "lead" ? `negociacao=${id}` : "";

  const body = (
    <>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className={bare ? "label-caps" : "text-[15px] font-semibold text-charcoal"}>
          {title}
          {total ? <span className="ml-1 font-normal text-charcoal/45">({total})</span> : null}
        </h2>
        {historyParam && notes.length ? (
          <Link href={`/anotacoes/pareceres?${historyParam}`} className="shrink-0 text-[12px] font-semibold text-tan hover:underline">
            Ver no histórico
          </Link>
        ) : null}
      </div>
      {!data ? (
        <div className="skeleton h-16 rounded-2xl" />
      ) : !total ? (
        <p className="rounded-2xl border border-dashed border-charcoal/10 px-4 py-4 text-center text-[12.5px] text-charcoal/45">
          Nenhuma nota ainda. Numa nota, ata ou conversa, digite <strong className="text-charcoal/70">@</strong> e escolha este registro para ele aparecer aqui.
        </p>
      ) : (
        <ul className="space-y-2">
          {notes.map((note) => {
            const preview = notePreview(note, 120);
            return (
              <li key={note._id}>
                <Link href={`/anotacoes/${note._id}`} className="flex items-start gap-3 rounded-2xl bg-charcoal/[0.04] px-3.5 py-2.5 transition hover:bg-charcoal/[0.07]">
                  {note.isAta ? <span className="chip shrink-0 bg-sage/20 text-[11px] text-charcoal/75">Ata</span> : <KindBadge kind={note.kind || "nota"} size="sm" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-semibold text-charcoal">{note.title || "Sem título"}</span>
                    {preview ? <span className="block truncate text-[12.5px] text-charcoal/55">{preview}</span> : null}
                    <span className="block truncate text-[11.5px] text-charcoal/40">
                      {note.ownerName || "—"} · {formatDateTime(note.createdAt || note.updatedAt)} · {RELATION_LABEL[note.relation] || ""}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
          {messages.map((message) => (
            <li key={message._id}>
              <Link
                href={`/anotacoes?espaco=${message.spaceId}&aba=conversa`}
                className="flex items-start gap-3 rounded-2xl bg-charcoal/[0.04] px-3.5 py-2.5 transition hover:bg-charcoal/[0.07]"
              >
                <span className="mt-0.5 shrink-0 text-tan">
                  <HiOutlineChatBubbleLeftRight className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 block text-[13px] text-charcoal/80">
                    <MentionText text={message.text} />
                  </span>
                  <span className="block truncate text-[11.5px] text-charcoal/40">
                    {message.authorName || "—"} · {formatDateTime(message.createdAt)} · Conversa {message.spaceName.replace(/^Espaço\s+/i, "")}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {type === "project" ? <CompletionSpacePicker projectId={id} /> : null}
    </>
  );

  return bare ? <div className="mt-5 border-t border-charcoal/[0.07] pt-4">{body}</div> : <section className="card p-5">{body}</section>;
}
