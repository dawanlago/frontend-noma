import { useEffect, useState } from "react";
import Link from "next/link";
import { KindBadge, notePreview } from "@/components/notes/noteUi";
import { useAuth } from "@/contexts/AuthContext";
import { resources } from "@/lib/resources";
import type { Note } from "@/types";
import { formatDateTime } from "@/utils/format";

/*
 * Na página da negociação: as notas e pareceres (das Anotações) que mencionam ou vinculam a negociação.
 * Só aparece para quem usa as Anotações e quando há algum registro.
 */
export default function LeadNotes({ leadId }: { leadId: string }) {
  const { can } = useAuth();
  const allowed = can("anotacoes");
  const [notes, setNotes] = useState<Note[]>([]);

  useEffect(() => {
    if (!allowed || !leadId) return;
    let alive = true;
    resources.notes
      .list({ leadId, sort: "recent", limit: 20 })
      .then((list) => alive && setNotes(list))
      .catch(() => alive && setNotes([]));
    return () => {
      alive = false;
    };
  }, [allowed, leadId]);

  if (!allowed || !notes.length) return null;

  return (
    <div className="mt-5 border-t border-charcoal/[0.07] pt-4">
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <p className="label-caps">Nas anotações ({notes.length})</p>
        <Link href={`/anotacoes/pareceres?negociacao=${leadId}`} className="text-[12px] font-semibold text-tan hover:underline">
          Ver no histórico
        </Link>
      </div>
      <ul className="space-y-2">
        {notes.map((note) => {
          const preview = notePreview(note, 120);
          return (
            <li key={note._id}>
              <Link href={`/anotacoes/${note._id}`} className="flex items-start gap-3 rounded-2xl bg-charcoal/[0.04] px-3.5 py-2.5 transition hover:bg-charcoal/[0.07]">
                <KindBadge kind={note.kind || "nota"} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold text-charcoal">{note.title || "Sem título"}</span>
                  {preview ? <span className="block truncate text-[12.5px] text-charcoal/55">{preview}</span> : null}
                  <span className="block text-[11.5px] text-charcoal/40">
                    {note.ownerName || "—"} · {formatDateTime(note.createdAt || note.updatedAt)}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
