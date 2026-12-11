import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import type { Note, NoteKind, NoteSpace, User } from "@/types";

/* Peças comuns das telas de notas: selo Nota/Parecer, interruptor de compartilhar, resumo do texto e o modal de espaço. */

export const KIND_LABEL: Record<NoteKind, string> = { nota: "Nota", parecer: "Parecer", documento: "Documento" };

/** Letra do tipo na árvore dos Espaços (N, P, D). */
export const KIND_LETTER: Record<NoteKind, string> = { nota: "N", parecer: "P", documento: "D" };

/** Selo quadrado do tipo: "Nota" discreto, "Parecer" dourado, "Doc" contornado. */
export function KindBadge({ kind, size = "md" }: { kind: NoteKind; size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-9 w-9 text-[9px]" : "h-11 w-11 text-[10px]";
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-xl font-semibold tracking-tight ${box} ${
        kind === "parecer" ? "bg-tan text-surface" : kind === "documento" ? "border border-tan/40 text-tan" : "bg-charcoal/[0.08] text-charcoal/70"
      }`}
    >
      {kind === "documento" ? "Doc" : size === "sm" && kind === "parecer" ? "Parec." : KIND_LABEL[kind] || "Nota"}
    </span>
  );
}

/** Interruptor (ligado = compartilhado com o grupo). */
export function Toggle({
  checked,
  onChange,
  disabled,
  label,
  title,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={title}
      disabled={disabled}
      onClick={(event: MouseEvent) => {
        event.stopPropagation();
        onChange(!checked);
      }}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40 disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? "bg-tan" : "bg-charcoal/15"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-surface shadow-soft transition-transform duration-200 ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`}
      />
    </button>
  );
}

/** Opção de um seletor em pílula (Nota/Parecer, espaços). */
export function PillOption({ active, onClick, disabled, children }: { active: boolean; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-full px-4 py-2 text-[13px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
        active ? "bg-charcoal text-surface shadow-soft" : "bg-charcoal/[0.06] text-charcoal/70 hover:bg-charcoal/10 hover:text-charcoal"
      }`}
    >
      {children}
    </button>
  );
}

/** Texto corrido a partir do Markdown (para a prévia das listas). */
export function notePreview(note: Pick<Note, "content" | "checklist" | "kind">, max = 90) {
  const plain = (note.content || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]\s+\[[ xX]\]|[-*+]|\d+\.)\s*/gm, "")
    .replace(/[*_~`]/g, "")
    .replace(/\\([\\`*_{}[\]()#+\-.!])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  let text = plain;
  if (!text && note.kind === "parecer" && note.checklist?.length) {
    const done = note.checklist.filter((item) => item.done).length;
    text = `Checklist: ${done} de ${note.checklist.length} conferidos`;
  }
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** "03/12" */
export function shortDate(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

export const peopleLabel = (count: number) => `${count} ${count === 1 ? "pessoa" : "pessoas"}`;

/**
 * Criar um espaço ou gerenciar um existente (nome e membros). Quem cria entra sempre;
 * os padrão (Produção/Comercial) não podem ser excluídos.
 */
export function SpaceModal({
  open,
  space,
  users,
  currentUserId,
  onClose,
  onSaved,
  onDeleted,
}: {
  open: boolean;
  /** Vazio = novo espaço. */
  space?: NoteSpace | null;
  users: User[];
  currentUserId: string;
  onClose: () => void;
  onSaved: (space: NoteSpace) => void;
  onDeleted?: (id: string) => void;
}) {
  const [name, setName] = useState("");
  const [members, setMembers] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(space?.name || "");
    setMembers(space ? space.memberIds : currentUserId ? [currentUserId] : []);
    setError("");
  }, [open, space, currentUserId]);

  const activeUsers = users.filter((user) => user.isActive !== false);
  const readOnly = Boolean(space && !space.canManage);

  async function save() {
    if (!name.trim()) {
      setError("Informe o nome do espaço.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const saved = space
        ? await resources.notes.spaces.update(space._id, { name: name.trim(), memberIds: members })
        : await resources.notes.spaces.create({ name: name.trim(), memberIds: members });
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar o espaço."));
    } finally {
      setSaving(false);
    }
  }

  async function removeSpace() {
    if (!space) return;
    const ok = await confirmDialog({
      title: `Excluir "${space.name}"?`,
      message: "As notas do espaço não são apagadas: ficam sem espaço e deixam de ser compartilhadas.",
      confirmLabel: "Excluir",
      danger: true,
    });
    if (!ok) return;
    try {
      await resources.notes.spaces.remove(space._id);
      onDeleted?.(space._id);
      onClose();
    } catch (err) {
      setError(apiError(err, "Não foi possível excluir o espaço."));
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={space ? space.name : "Novo espaço"}
      description={
        readOnly
          ? "Só quem criou o espaço ou um administrador altera os membros."
          : "Os membros veem as notas do espaço que estiverem com o compartilhamento ligado."
      }
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          {space && space.canManage && !space.mode ? (
            <button type="button" className="text-[13px] font-semibold text-burgundy hover:underline" onClick={() => void removeSpace()}>
              Excluir espaço
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>
              {readOnly ? "Fechar" : "Cancelar"}
            </button>
            {readOnly ? null : (
              <button type="button" className="btn-primary" disabled={saving} onClick={() => void save()}>
                {saving ? "Salvando..." : space ? "Salvar" : "Criar espaço"}
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <label className="block">
          <span className="label-caps mb-1.5 block">Nome</span>
          <input
            className="input-search"
            value={name}
            disabled={readOnly}
            autoFocus={!space}
            placeholder="Ex.: Pós-produção"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div>
          <p className="label-caps mb-1.5">Membros · {peopleLabel(members.length)}</p>
          <div className="max-h-72 space-y-1 overflow-y-auto rounded-xl border border-charcoal/[0.08] p-1.5">
            {activeUsers.length === 0 ? <p className="px-2 py-1.5 text-xs text-charcoal/45">Nenhum usuário.</p> : null}
            {activeUsers.map((user) => {
              const checked = members.includes(user._id);
              return (
                <label key={user._id} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] hover:bg-charcoal/[0.04]">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-tan"
                    checked={checked}
                    disabled={readOnly}
                    onChange={() => setMembers((current) => (checked ? current.filter((id) => id !== user._id) : [...current, user._id]))}
                  />
                  <span className="min-w-0 flex-1 truncate text-charcoal">{user.name}</span>
                  {user._id === currentUserId ? <span className="text-[11px] text-charcoal/40">você</span> : null}
                </label>
              );
            })}
          </div>
        </div>
        {error ? <p className="text-sm text-burgundy">{error}</p> : null}
      </div>
    </Modal>
  );
}
