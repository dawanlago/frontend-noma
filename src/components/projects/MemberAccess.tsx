import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HiCheck, HiOutlineEye, HiOutlineLockClosed } from "react-icons/hi2";
import {
  PROJECT_SECTIONS,
  type MemberAccess,
  type ProjectSection,
} from "@/lib/projects";

const ALL: ProjectSection[] = PROJECT_SECTIONS.map((item) => item.value);

/** Seções que a pessoa vê (sem entrada = tudo). */
export function memberSections(
  access: MemberAccess[] | undefined,
  userId: string,
): ProjectSection[] {
  return access?.find((item) => item.userId === userId)?.sections || ALL;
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
 * (financeiro, documentos e arquivos, informações, todas as demandas ou só as dela, atualizações).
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
  const box = useRef<HTMLDivElement>(null);
  const limited = sections.length < ALL.length;

  useEffect(() => {
    if (!open) return;
    setDraft(sections);
    box.current?.focus();
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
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
      {open
        ? createPortal(
            <>
              <div
                className="fixed inset-0 z-[60] bg-charcoal/30"
                aria-hidden
                onClick={() => setOpen(false)}
              />
              <div
                ref={box}
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-label={`O que ${name} vê`}
                className="fixed left-1/2 top-1/2 z-[61] w-[min(92vw,320px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-charcoal/[0.08] bg-surface p-4 shadow-xl"
              >
                <p className="text-[13px] font-semibold text-charcoal">
                  O que {name} vê
                </p>
                <p className="mb-2 text-[11.5px] text-charcoal/50">
                  Responsável, supervisão e administradores sempre veem tudo.
                </p>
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
                <div className="mt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    className="btn-secondary !rounded-full !px-3 text-[12.5px]"
                    onClick={() => setOpen(false)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="btn-primary !rounded-full !px-3 text-[12.5px]"
                    onClick={() => void save()}
                    disabled={saving}
                  >
                    {saving ? "Salvando…" : "Salvar"}
                  </button>
                </div>
              </div>
            </>,
            document.body,
          )
        : null}
    </div>
  );
}
