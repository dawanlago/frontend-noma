import { useEffect, useState } from "react";
import { HiOutlineArrowsPointingOut } from "react-icons/hi2";
import MentionTextarea from "@/components/notes/MentionTextarea";
import MuralExpanded from "@/components/notes/MuralExpanded";
import { MuralPost, spaceLabel } from "@/components/notes/MuralPost";
import SpaceChat from "@/components/notes/SpaceChat";
import { withMentionLinks, type Mentionable } from "@/lib/mentionables";
import type { Note, NoteSpace } from "@/types";

/*
 * Painel do espaço nas anotações: escolhe o espaço (Produção | Comercial | personalizados) e mostra
 * só o que é dele — o Mural (notas e pareceres compartilhados com o espaço, mais novos primeiro, com a
 * caixa "Publicar no mural") ou a Conversa (mensagens curtas, sem título).
 * Cada espaço tem o seu mural: nada de outro espaço aparece aqui.
 */

export type SpacePanelTab = "mural" | "conversa";

interface Props {
  notes: Note[];
  spaces: NoteSpace[];
  currentUserId: string;
  isAdmin?: boolean;
  /** Espaço exibido (controlado pela página). */
  spaceId: string;
  onSpaceChange: (spaceId: string) => void;
  tab: SpacePanelTab;
  onTabChange: (tab: SpacePanelTab) => void;
  /** Esconde as abas Mural/Conversa (no celular a página já tem as abas). */
  hideTabs?: boolean;
  loading?: boolean;
  onPublish: (content: string, spaceId: string) => Promise<void>;
  limit?: number;
  /** Painel direito dos Espaços: sem o seletor de espaço (o espaço vem da árvore) e sem moldura de cartão. */
  embedded?: boolean;
}

export function SpaceSelector({ spaces, value, onChange, label = "Espaço" }: { spaces: NoteSpace[]; value: string; onChange: (id: string) => void; label?: string }) {
  return (
    <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-0.5" role="radiogroup" aria-label={label}>
      {spaces.map((space) => {
        const active = space._id === value;
        return (
          <button
            key={space._id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(space._id)}
            className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
              active ? "bg-charcoal text-surface shadow-soft" : "bg-charcoal/[0.05] text-charcoal/60 hover:bg-charcoal/[0.09] hover:text-charcoal"
            }`}
          >
            {spaceLabel(space)}
          </button>
        );
      })}
    </div>
  );
}

export default function NotesMural({ notes, spaces, currentUserId, isAdmin, spaceId, onSpaceChange, tab, onTabChange, hideTabs, loading, onPublish, limit = 30, embedded }: Props) {
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Mentionable[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [expanded, setExpanded] = useState(false);

  // "há 5 min" atualiza sozinho.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const memberSpaces = spaces.filter((space) => space.isMember || space.canManage);
  const space = spaces.find((item) => item._id === spaceId);
  // Só leitura no espaço: vê o mural e a conversa, mas não publica.
  const readOnly = space?.canWrite === false;
  const canPost = memberSpaces.some((item) => item._id === spaceId) && !readOnly;
  const feed = notes
    .filter((note) => note.shared && note.spaceId === spaceId)
    .sort((a, b) => (b.createdAt || b.updatedAt).localeCompare(a.createdAt || a.updatedAt))
    .slice(0, limit);

  async function publish() {
    const content = text.trim();
    if (!content || !spaceId) return;
    setPublishing(true);
    try {
      await onPublish(withMentionLinks(content, picked), spaceId);
      setText("");
      setPicked([]);
    } finally {
      setPublishing(false);
    }
  }

  return (
    <section className={embedded ? "flex min-h-0 flex-1 flex-col" : "card flex min-h-0 flex-1 flex-col rounded-3xl p-4 sm:p-5"}>
      <header className="mb-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-[16px] font-semibold text-charcoal">{space?.name || "Espaço"}</h2>
            <span className="text-[12px] text-charcoal/45">{tab === "mural" ? "Mural: notas e pareceres compartilhados" : "Conversa: atualizações rápidas, sem título"}</span>
          </div>
          {tab === "mural" ? (
            <button type="button" className="btn-secondary shrink-0 rounded-full px-3 py-1.5 text-[12.5px]" onClick={() => setExpanded(true)} aria-label="Expandir o mural">
              <HiOutlineArrowsPointingOut className="h-4 w-4" /> <span className="hidden sm:inline">Expandir</span>
            </button>
          ) : null}
        </div>
        {embedded ? null : <SpaceSelector spaces={spaces} value={spaceId} onChange={onSpaceChange} />}
        {!hideTabs ? (
          <div className="seg hidden w-full lg:flex" role="tablist" aria-label="Mural ou conversa">
            {(
              [
                ["mural", "Mural"],
                ["conversa", "Conversa"],
              ] as const
            ).map(([value, label]) => (
              <button key={value} type="button" role="tab" aria-selected={tab === value} className="seg-item flex-1 px-3 py-1.5 text-[12.5px]" onClick={() => onTabChange(value)}>
                {label}
              </button>
            ))}
          </div>
        ) : null}
      </header>

      {tab === "conversa" && spaceId ? (
        <SpaceChat key={spaceId} spaceId={spaceId} spaceName={space ? spaceLabel(space) : ""} currentUserId={currentUserId} isAdmin={isAdmin} readOnly={readOnly} fill={embedded} />
      ) : (
        <>
          {canPost ? (
            <div className="rounded-2xl bg-charcoal/[0.04] p-3">
              <MentionTextarea
                className="input-search min-h-[64px] resize-y rounded-xl"
                value={text}
                onChange={setText}
                picked={picked}
                onPick={setPicked}
                onSubmit={() => void publish()}
                placeholder={`Publicar no mural do ${space ? spaceLabel(space) : "espaço"} · @ menciona`}
                aria-label="Publicar no mural"
              />
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-[11.5px] text-charcoal/45">Visível para {space?.name || "o espaço"}</span>
                <button type="button" className="btn-primary shrink-0 rounded-full px-4" disabled={!text.trim() || !spaceId || publishing} onClick={() => void publish()}>
                  {publishing ? "Publicando..." : "Publicar"}
                </button>
              </div>
            </div>
          ) : readOnly ? (
            <p className="rounded-2xl bg-charcoal/[0.04] px-4 py-3 text-center text-[12.5px] text-charcoal/55">Você tem acesso só de leitura neste espaço: pode ver o mural, mas não publicar.</p>
          ) : null}

          <div className="mt-4 min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
            {loading ? (
              <>
                <div className="skeleton h-20 rounded-2xl" />
                <div className="skeleton h-20 rounded-2xl" />
                <div className="skeleton h-20 rounded-2xl" />
              </>
            ) : feed.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-charcoal/10 px-4 py-6 text-center text-[12.5px] text-charcoal/40">
                Nada no mural do {space ? spaceLabel(space) : "espaço"} ainda. Notas e pareceres compartilhados com este espaço aparecem aqui.
              </p>
            ) : (
              feed.map((note) => <MuralPost key={note._id} note={note} spaces={spaces} currentUserId={currentUserId} now={now} />)
            )}
          </div>
        </>
      )}
      <MuralExpanded open={expanded} onClose={() => setExpanded(false)} spaces={spaces} currentUserId={currentUserId} initialSpaceId={spaceId} />
    </section>
  );
}
