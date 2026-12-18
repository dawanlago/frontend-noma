import { useEffect, useState } from "react";
import { HiCheck, HiOutlineEye, HiOutlineLockClosed } from "react-icons/hi2";
import {
  ALL_SECTIONS as ALL,
  PROJECT_SECTIONS,
  expandSections,
  type MemberAccess,
  type ProjectSection,
} from "@/lib/projects";
import Modal from "@/components/ui/Modal";

/** Seções que a pessoa vê (sem entrada = tudo). */
export function memberSections(
  access: MemberAccess[] | undefined,
  userId: string,
): ProjectSection[] {
  const saved = access?.find((item) => item.userId === userId)?.sections;
  return saved ? expandSections(saved) : ALL;
}

/** Nova lista de acesso com as seções desta pessoa (tudo marcado = sai da lista). */
export function withMemberSections(
  access: MemberAccess[] | undefined,
  userId: string,
  sections: ProjectSection[],
): MemberAccess[] {
  const rest = (access || []).filter((item) => item.userId !== userId);
  return sections.length === ALL.length
    ? rest
    : [...rest, { userId, sections }];
}

/**
 * Equipe → "O que vê": escolhe as seções do projeto que a pessoa da equipe enxerga
 * (cada ferramenta é liberada sozinha; sem "Todas as demandas", só as dela).
 */
export function MemberAccessButton({
  name,
  sections,
  onSave,
}: {
  name: string;
  sections: ProjectSection[];
  onSave: (sections: ProjectSection[]) => Promise<unknown> | void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ProjectSection[]>(sections);
  const [saving, setSaving] = useState(false);
  const limited = sections.length < ALL.length;

  useEffect(() => {
    if (open) setDraft(sections);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function save() {
    setSaving(true);
    try {
      await onSave(ALL.filter((section) => draft.includes(section)));
      setOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        className={`inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11.5px] font-semibold transition ${
          limited
            ? "bg-gold/10 text-gold hover:bg-gold/15"
            : "text-charcoal/45 hover:bg-charcoal/[0.05] hover:text-tan"
        }`}
        aria-label={`O que ${name} vê no projeto${limited ? " (acesso limitado)" : ""}`}
        title="Escolher o que esta pessoa vê no projeto"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {limited ? (
          <HiOutlineLockClosed className="h-3.5 w-3.5" />
        ) : (
          <HiOutlineEye className="h-3.5 w-3.5" />
        )}
        <span className="hidden sm:inline">
          {limited ? "Limitado" : "Vê tudo"}
        </span>
      </button>
      <Modal
        open={open}
        title={`O que ${name} vê`}
        description="Responsável, supervisão e administradores sempre veem tudo."
        onClose={() => setOpen(false)}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>
              Cancelar
            </button>
            <button type="button" className="btn-primary" onClick={() => void save()} disabled={saving}>
              {saving ? "Salvando…" : "Salvar"}
            </button>
          </>
        }
      >
                <div className="mb-1 flex gap-3 text-[11.5px] font-semibold text-tan">
                  <button type="button" className="hover:underline" onClick={() => setDraft(ALL)}>
                    Marcar tudo
                  </button>
                  <button type="button" className="hover:underline" onClick={() => setDraft([])}>
                    Desmarcar tudo
                  </button>
                </div>
                <ul className="space-y-0.5">
                  {PROJECT_SECTIONS.map((item) => {
                    const checked = draft.includes(item.value);
                    return (
                      <li key={item.value}>
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          className="flex w-full items-start gap-2.5 rounded-lg px-1.5 py-1.5 text-left hover:bg-charcoal/[0.04]"
                          onClick={() =>
                            setDraft((current) =>
                              checked
                                ? current.filter(
                                    (value) => value !== item.value,
                                  )
                                : [...current, item.value],
                            )
                          }
                        >
                          <span
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border-2 ${checked ? "border-tan bg-tan text-on-accent" : "border-charcoal/25"}`}
                            aria-hidden
                          >
                            {checked ? <HiCheck className="h-3 w-3" /> : null}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[13px] text-charcoal">
                              {item.label}
                            </span>
                            <span className="block text-[11px] text-charcoal/45">
                              {item.hint}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
      </Modal>
    </div>
  );
}
