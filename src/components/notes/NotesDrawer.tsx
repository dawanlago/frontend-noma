import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineArrowTopRightOnSquare, HiOutlineXMark } from "react-icons/hi2";
import ChecklistTemplates, { loadChecklistTemplates, suggestedTemplate } from "@/components/notes/ChecklistTemplates";
import LeadMentions from "@/components/notes/LeadMentions";
import MentionTextarea from "@/components/notes/MentionTextarea";
import { MuralPost } from "@/components/notes/MuralPost";
import { SpaceSelector } from "@/components/notes/NotesMural";
import SpaceChat from "@/components/notes/SpaceChat";
import { withMentionLinks, type Mentionable } from "@/lib/mentionables";
import ParecerDemands from "@/components/notes/ParecerDemands";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspaceMode } from "@/contexts/WorkspaceModeContext";
import { apiError } from "@/lib/errors";
import { applyMentionTick, previewChecklistOnMentions, setTaskDone, setTaskStepDone, stepSyncMessage, syncableItems } from "@/lib/noteMentions";
import { resources } from "@/lib/resources";
import type { Note, NoteChecklistItem, NoteKind, NoteLeadMention, NoteMention, NoteSpace } from "@/types";

/*
 * "Diário de bordo": painel lateral aberto pelo botão flutuante em qualquer página.
 * No topo, o espaço (Produção | Comercial | personalizados) e as abas Mural | Conversa: tudo o que
 * aparece é só do espaço escolhido. Conversa = chat do espaço (mensagens curtas, sem título).
 * No Mural, em cima, as últimas publicações do espaço (como um chat: a mais nova embaixo);
 * embaixo, o compositor de nota/parecer (modelo de checklist, demandas com as etapas e,
 * no Comercial, negociações). Publicar cria a nota já compartilhada com o espaço; o servidor
 * leva o checklist às etapas das demandas mencionadas (mesma regra do editor completo).
 */

const FEED_LIMIT = 30;

interface Composer {
  kind: NoteKind;
  spaceId: string;
  content: string;
  checklist: NoteChecklistItem[];
  syncSteps: boolean;
}

const EMPTY: Composer = { kind: "nota", spaceId: "", content: "", checklist: [], syncSteps: true };

/** Título a partir da primeira linha do texto. */
function titleFrom(content: string, kind: NoteKind) {
  const first = content.trim().split("\n")[0]?.replace(/^[#>*\-\s]+/, "").trim() || "";
  if (!first) return kind === "parecer" ? "Parecer" : "Atualização do dia";
  return first.length > 80 ? `${first.slice(0, 77)}...` : first;
}

export default function NotesDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const { spaceMode: mode } = useWorkspaceMode();
  const currentUserId = user?._id || "";
  const [spaces, setSpaces] = useState<NoteSpace[]>([]);
  const [feed, setFeed] = useState<Note[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [composer, setComposer] = useState<Composer>(EMPTY);
  const [mentions, setMentions] = useState<NoteMention[]>([]);
  const [leads, setLeads] = useState<NoteLeadMention[]>([]);
  const [newItem, setNewItem] = useState("");
  const [picked, setPicked] = useState<Mentionable[]>([]);
  const [tab, setTab] = useState<"mural" | "conversa">("mural");
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const feedRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const memberSpaces = spaces.filter((space) => space.isMember || space.canManage);
  const currentSpace = spaces.find((space) => space._id === composer.spaceId);
  const isParecer = composer.kind === "parecer";
  const isComercial = (currentSpace?.mode || mode) === "comercial";

  // Mural só do espaço escolhido (cada espaço tem o seu).
  const loadFeed = useCallback(async (spaceId: string) => {
    if (!spaceId) return;
    setLoadingFeed(true);
    try {
      const list = await resources.notes.list({ shared: "1", sort: "recent", limit: FEED_LIMIT, spaceId });
      setFeed(list.reverse());
    } catch {
      setFeed([]);
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    if (open && composer.spaceId) void loadFeed(composer.spaceId);
  }, [open, composer.spaceId, loadFeed]);

  useEffect(() => {
    if (!open) return;
    setNow(Date.now());
    resources.notes.spaces
      .list()
      .then(setSpaces)
      .catch(() => setSpaces([]));
    window.setTimeout(() => textRef.current?.focus(), 80);
  }, [open]);

  // Espaço padrão: o da área escolhida no topo (Comercial | Produção).
  useEffect(() => {
    if (composer.spaceId || !memberSpaces.length) return;
    const spaceId = memberSpaces.find((space) => space.mode === mode)?._id || memberSpaces[0]._id;
    setComposer((current) => ({ ...current, spaceId }));
  }, [memberSpaces, mode, composer.spaceId]);

  // Como num chat: a conversa abre no fim.
  useEffect(() => {
    if (open && feedRef.current) feedRef.current.scrollTop = feedRef.current.scrollHeight;
  }, [open, feed]);

  // Esc fecha (menos quando um diálogo está aberto por cima, ex.: "Usar modelo").
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector(".MuiDialog-root, .MuiPopover-root, .MuiMenu-root")) return;
      onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const set = (changes: Partial<Composer>) => setComposer((current) => ({ ...current, ...changes }));

  async function changeKind(kind: NoteKind) {
    set({ kind });
    if (kind !== "parecer" || composer.checklist.length) return;
    const template = suggestedTemplate(await loadChecklistTemplates(), composer.spaceId, currentSpace?.mode || mode);
    if (template) setComposer((current) => (current.checklist.length ? current : { ...current, checklist: template.items.map((text) => ({ text, done: false })) }));
  }

  /** Prévia nas demandas: o servidor aplica de verdade ao publicar. */
  function preview(items: NoteChecklistItem[], force: boolean, only?: string) {
    if (!composer.syncSteps) return;
    const ops = syncableItems(items).map((item) => ({ text: item.text, done: item.done, force: force || item.done }));
    if (!ops.length) return;
    setMentions((current) => {
      const target = only ? current.filter((mention) => mention._id === only) : current;
      const next = previewChecklistOnMentions(target, ops);
      return current.map((mention) => next.find((item) => item._id === mention._id) || mention);
    });
  }

  function toggleItem(index: number) {
    const item = composer.checklist[index];
    if (!item) return;
    const next = { ...item, done: !item.done };
    set({ checklist: composer.checklist.map((entry, i) => (i === index ? next : entry)) });
    preview([next], true);
  }

  function addItem() {
    const text = newItem.trim();
    if (!text) return;
    const item = { text, done: false };
    set({ checklist: [...composer.checklist, item] });
    preview([item], false);
    setNewItem("");
  }

  function addMention(mention: NoteMention) {
    setMentions((current) => [...current.filter((item) => item._id !== mention._id), mention]);
    if (composer.syncSteps) {
      const ops = syncableItems(composer.checklist).map((item) => ({ text: item.text, done: item.done, force: item.done }));
      setMentions((current) => current.map((item) => (item._id === mention._id ? previewChecklistOnMentions([item], ops)[0] : item)));
    }
  }

  async function tickDemand(taskId: string, stepId: string | undefined, done: boolean) {
    if (stepId) await setTaskStepDone(taskId, stepId, done);
    else await setTaskDone(taskId, done);
    setMentions((current) => applyMentionTick(current, taskId, stepId, done));
  }

  /** Limpa o compositor (o próximo parecer já vem com o modelo do espaço). */
  async function reset() {
    setComposer((current) => ({ ...EMPTY, kind: current.kind, spaceId: current.spaceId, checklist: [] }));
    setMentions([]);
    setLeads([]);
    setNewItem("");
    setPicked([]);
    if (composer.kind !== "parecer") return;
    const template = suggestedTemplate(await loadChecklistTemplates(), composer.spaceId, currentSpace?.mode || mode);
    if (template) setComposer((current) => (current.checklist.length || current.kind !== "parecer" ? current : { ...current, checklist: template.items.map((text) => ({ text, done: false })) }));
  }

  const hasContent = Boolean(composer.content.trim() || (isParecer && composer.checklist.some((item) => item.done)) || mentions.length || leads.length);

  async function create() {
    return resources.notes.create({
      title: titleFrom(composer.content, composer.kind),
      content: withMentionLinks(composer.content, picked),
      kind: composer.kind,
      spaceId: composer.spaceId || undefined,
      shared: Boolean(composer.spaceId),
      checklist: isParecer ? composer.checklist : [],
      syncSteps: composer.syncSteps,
      links: {
        ...(isParecer && mentions.length ? { taskIds: mentions.map((mention) => mention._id) } : {}),
        ...(leads.length ? { leadIds: leads.map((lead) => lead._id) } : {}),
      },
    });
  }

  async function publish() {
    if (!hasContent || publishing) return;
    setPublishing(true);
    setError("");
    setNotice("");
    try {
      const note = await create();
      setFeed((current) => [...current.filter((item) => item._id !== note._id), note]);
      setNotice([composer.spaceId ? `Publicado no ${currentSpace?.name || "espaço"}.` : "Salvo nas suas anotações.", stepSyncMessage(note.stepSync)].filter(Boolean).join(" "));
      void reset();
    } catch (err) {
      setError(apiError(err, "Não foi possível publicar."));
    } finally {
      setPublishing(false);
    }
  }

  /** Continua no editor completo (cria a nota se já tem algo escrito). */
  async function openFull() {
    if (!hasContent) {
      onClose();
      void router.push(`/anotacoes/nova?${new URLSearchParams({ ...(isParecer ? { tipo: "parecer" } : {}), ...(composer.spaceId ? { espaco: composer.spaceId } : {}) })}`);
      return;
    }
    setPublishing(true);
    setError("");
    try {
      const note = await create();
      void reset();
      onClose();
      void router.push(`/anotacoes/${note._id}`);
    } catch (err) {
      setError(apiError(err, "Não foi possível abrir no editor."));
    } finally {
      setPublishing(false);
    }
  }

  if (!open) return null;

  const doneCount = composer.checklist.filter((item) => item.done).length;

  return (
    <aside
      role="dialog"
      aria-label="Diário de bordo"
      className="fixed inset-0 z-[1250] flex flex-col border-charcoal/[0.08] bg-surface text-charcoal shadow-lift sm:inset-y-0 sm:left-auto sm:right-0 sm:w-[420px] sm:border-l"
    >
      <header className="flex shrink-0 items-center gap-2 border-b border-charcoal/[0.08] px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-semibold text-charcoal">Diário de bordo</h2>
          <p className="truncate text-[11.5px] text-charcoal/50">Sem sair da página</p>
        </div>
        <Link href="/anotacoes" onClick={onClose} className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-semibold text-tan hover:underline">
          Abrir em Anotações <HiOutlineArrowTopRightOnSquare className="h-3.5 w-3.5" />
        </Link>
        <button type="button" className="shrink-0 rounded-lg p-1.5 text-charcoal/50 transition hover:bg-charcoal/[0.06] hover:text-charcoal" aria-label="Fechar o Diário de bordo" onClick={onClose}>
          <HiOutlineXMark className="h-5 w-5" />
        </button>
      </header>

      <div className="shrink-0 space-y-2 border-b border-charcoal/[0.08] px-4 py-2.5">
        <SpaceSelector spaces={memberSpaces} value={composer.spaceId} onChange={(spaceId) => set({ spaceId })} />
        <div className="seg w-full" role="tablist" aria-label="Mural ou conversa">
          {(
            [
              ["mural", "Mural"],
              ["conversa", "Conversa"],
            ] as const
          ).map(([value, label]) => (
            <button key={value} type="button" role="tab" aria-selected={tab === value} className="seg-item flex-1 px-3 py-1 text-[12.5px]" onClick={() => setTab(value)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "conversa" && composer.spaceId ? (
        <div className="flex min-h-0 flex-1 flex-col px-4 pb-4 pt-3">
          <SpaceChat key={composer.spaceId} spaceId={composer.spaceId} spaceName={currentSpace?.name.replace(/^Espaço\s+/i, "")} currentUserId={currentUserId} isAdmin={user?.role === "admin"} readOnly={currentSpace?.canWrite === false} fill />
        </div>
      ) : (
      <>
      <div ref={feedRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-3">
        {loadingFeed && !feed.length ? (
          <>
            <div className="skeleton h-20 rounded-2xl" />
            <div className="skeleton ml-8 h-20 rounded-2xl" />
          </>
        ) : feed.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-charcoal/10 px-4 py-6 text-center text-[12.5px] text-charcoal/45">
            Nada no mural do {currentSpace?.name || "espaço"} ainda. O que você publicar aqui aparece para este espaço.
          </p>
        ) : (
          feed.map((note) => (
            <MuralPost key={note._id} note={note} spaces={spaces} currentUserId={currentUserId} now={now} className={note.ownerId === currentUserId ? "ml-8 bg-tan/10 hover:bg-tan/15" : "mr-8"} />
          ))
        )}
      </div>

      <div className="max-h-[70%] shrink-0 overflow-y-auto border-t border-charcoal/[0.08] bg-charcoal/[0.02] px-4 pb-4 pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="seg" role="radiogroup" aria-label="Tipo">
            {(["nota", "parecer"] as NoteKind[]).map((kind) => (
              <button key={kind} type="button" role="radio" aria-checked={composer.kind === kind} className="seg-item px-3 py-1 text-[12.5px]" onClick={() => void changeKind(kind)}>
                {kind === "nota" ? "Nota" : "Parecer"}
              </button>
            ))}
          </div>
        </div>

        {isParecer ? (
          <div className="mt-3 rounded-2xl border border-tan/20 bg-tan/10 p-3">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <p className="whitespace-nowrap text-[12px] text-charcoal/60">
                Checklist · {doneCount} de {composer.checklist.length}
              </p>
              <ChecklistTemplates checklist={composer.checklist} spaceId={composer.spaceId} onApply={(checklist) => {
                set({ checklist });
                preview(checklist, false);
              }} />
            </div>
            {composer.checklist.length ? (
              <div className="mt-2 space-y-1">
                {composer.checklist.map((item, index) => (
                  <label key={`${item.text}-${index}`} className="flex cursor-pointer items-center gap-2.5 rounded-lg bg-charcoal/[0.04] px-2.5 py-1.5 text-[13px]">
                    <input type="checkbox" className="h-4 w-4 shrink-0 accent-tan" checked={item.done} onChange={() => toggleItem(index)} />
                    <span className={`min-w-0 flex-1 ${item.done ? "text-charcoal/45 line-through" : "text-charcoal"}`}>{item.text}</span>
                    <button
                      type="button"
                      className="shrink-0 rounded p-0.5 text-charcoal/35 hover:text-burgundy"
                      aria-label={`Remover ${item.text}`}
                      onClick={(event) => {
                        event.preventDefault();
                        set({ checklist: composer.checklist.filter((_, i) => i !== index) });
                      }}
                    >
                      <HiOutlineXMark className="h-3.5 w-3.5" />
                    </button>
                  </label>
                ))}
              </div>
            ) : null}
            <form
              className="mt-2 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                addItem();
              }}
            >
              <input className="input-search rounded-xl py-1.5" value={newItem} placeholder="Novo item" onChange={(event) => setNewItem(event.target.value)} />
              <button type="submit" className="btn-secondary shrink-0 rounded-full px-3 py-1.5 text-[12.5px]" disabled={!newItem.trim()}>
                + Item
              </button>
            </form>
            <ParecerDemands
              mentions={mentions}
              canEdit
              onAdd={addMention}
              onRemove={(taskId) => setMentions((current) => current.filter((item) => item._id !== taskId))}
              onTick={tickDemand}
              syncSteps={composer.syncSteps}
              onSyncStepsChange={(syncSteps) => {
                set({ syncSteps });
                if (syncSteps) {
                  const ops = syncableItems(composer.checklist).map((item) => ({ text: item.text, done: item.done, force: item.done }));
                  setMentions((current) => previewChecklistOnMentions(current, ops));
                }
              }}
            />
          </div>
        ) : null}

        {isComercial ? (
          <div className="mt-3">
            <LeadMentions compact mentions={leads} canEdit onAdd={(lead) => setLeads((current) => [...current.filter((item) => item._id !== lead._id), lead])} onRemove={(id) => setLeads((current) => current.filter((item) => item._id !== id))} />
          </div>
        ) : null}

        <div className="mt-3">
          <MentionTextarea
            ref={textRef}
            className="input-search min-h-[76px] resize-y rounded-xl"
            value={composer.content}
            picked={picked}
            onPick={setPicked}
            dropUp
            placeholder={isParecer ? "Parecer: o que foi avaliado, ajustes e próximo passo · @ menciona" : "O que foi feito, travas e próximos passos · @ menciona"}
            aria-label="Texto da publicação"
            onChange={(content) => set({ content })}
            onSubmit={() => void publish()}
          />
        </div>
        {error ? <p className="mt-2 text-[12px] text-burgundy">{error}</p> : null}
        {notice ? <p className="mt-2 text-[12px] text-charcoal/60">{notice}</p> : null}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <button type="button" className="text-[12.5px] font-semibold text-tan hover:underline disabled:opacity-50" disabled={publishing} onClick={() => void openFull()}>
            Continuar no editor completo
          </button>
          <button type="button" className="btn-primary shrink-0 rounded-full px-5" disabled={!hasContent || publishing} onClick={() => void publish()}>
            {publishing ? "Publicando..." : "Publicar"}
          </button>
        </div>
        <p className="mt-1.5 text-[11px] text-charcoal/40">
          {composer.spaceId ? `Fica visível para o ${currentSpace?.name || "espaço"}.` : "Sem espaço: só você vê."} Ctrl/⌘ + Enter publica.
        </p>
      </div>
      </>
      )}
    </aside>
  );
}
